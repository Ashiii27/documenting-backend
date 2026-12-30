package main

import (
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

type Book struct {
	ID     int64  `json:"id"`
	Title  string `json:"title"`
	Author string `json:"author"`
	Pages  int    `json:"pages"`
}

type FieldError struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

type APIError struct {
	Status  int          `json:"-"`
	Code    string       `json:"code"`
	Message string       `json:"message"`
	Details []FieldError `json:"details,omitempty"`
}

func (e *APIError) Error() string { return e.Message }

func badRequest(message string) error {
	return &APIError{Status: 400, Code: "bad_request", Message: message}
}

func notFound(message string) error {
	return &APIError{Status: 404, Code: "not_found", Message: message}
}

func invalid(details ...FieldError) error {
	return &APIError{Status: 422, Code: "validation_failed", Message: "the book is not valid", Details: details}
}

// ---- storage ---------------------------------------------------------------

// Store needs a lock: net/http runs every request in its own goroutine, and two
// goroutines writing to a map at once will crash the program.
type Store struct {
	mu     sync.Mutex
	books  []Book // a slice, because Go maps have no fixed order
	nextID int64
}

func (s *Store) Add(b Book) (Book, error) {
	s.mu.Lock() // held for the check and the save, so nobody can get in between
	defer s.mu.Unlock()
	if slices.ContainsFunc(s.books, func(other Book) bool { return other.Title == b.Title }) {
		return Book{}, &APIError{Status: 409, Code: "conflict", Message: fmt.Sprintf("a book called %q already exists", b.Title)}
	}
	s.nextID++
	b.ID = s.nextID
	s.books = append(s.books, b)
	return b, nil
}

func (s *Store) Get(id int64) (Book, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, b := range s.books {
		if b.ID == id {
			return b, nil
		}
	}
	return Book{}, notFound("no such book")
}

func (s *Store) Delete(id int64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	before := len(s.books)
	s.books = slices.DeleteFunc(s.books, func(b Book) bool { return b.ID == id })
	if len(s.books) == before {
		return notFound("no such book")
	}
	return nil
}

func (s *Store) List(limit, offset int) ([]Book, int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	start := min(offset, len(s.books))
	end := min(start+limit, len(s.books))
	page := make([]Book, 0, end-start) // make, not var: a nil slice becomes null in JSON
	return append(page, s.books[start:end]...), len(s.books)
}

// ---- checking input --------------------------------------------------------

func parseBook(w http.ResponseWriter, r *http.Request) (Book, error) {
	var b Book
	err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 100<<10)).Decode(&b)
	var wrongType *json.UnmarshalTypeError
	if errors.As(err, &wrongType) {
		// Don't send wrongType.Type to the client: it can name your internal types.
		return b, invalid(FieldError{cmp.Or(wrongType.Field, "body"), "has the wrong type"})
	}
	if err != nil {
		return b, badRequest("the body is not valid JSON")
	}
	b.Title, b.Author = strings.TrimSpace(b.Title), strings.TrimSpace(b.Author)
	var details []FieldError
	if b.Title == "" {
		details = append(details, FieldError{"title", "must not be empty"})
	}
	if b.Author == "" {
		details = append(details, FieldError{"author", "must not be empty"})
	}
	if b.Pages < 1 {
		details = append(details, FieldError{"pages", "must be 1 or more"})
	}
	if details != nil {
		return b, invalid(details...)
	}
	return b, nil
}

func queryNumber(r *http.Request, name string, fallback, low, high int) (int, error) {
	text := r.URL.Query().Get(name)
	if text == "" {
		return fallback, nil
	}
	n, err := strconv.Atoi(text)
	if err != nil || n < low || n > high {
		return 0, badRequest(fmt.Sprintf("%s must be a number from %d to %d", name, low, high))
	}
	return n, nil
}

func pathID(r *http.Request) (int64, error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil {
		return 0, badRequest("id must be a number")
	}
	return id, nil
}

// ---- routes ----------------------------------------------------------------

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body)
}

// handler lets each route return an error instead of writing one itself.
type handler func(w http.ResponseWriter, r *http.Request) error

func (h handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	err := h(w, r)
	if err == nil {
		return
	}
	var apiErr *APIError
	if !errors.As(err, &apiErr) {
		log.Println("unexpected error:", err)
		apiErr = &APIError{Status: 500, Code: "internal_error", Message: "something went wrong"}
	}
	writeJSON(w, apiErr.Status, map[string]any{"error": apiErr})
}

func routes(store *Store) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /health", handler(func(w http.ResponseWriter, r *http.Request) error {
		writeJSON(w, 200, map[string]string{"status": "ok"})
		return nil
	}))
	mux.Handle("GET /books", handler(func(w http.ResponseWriter, r *http.Request) error {
		limit, err := queryNumber(r, "limit", 20, 1, 100)
		if err != nil {
			return err
		}
		offset, err := queryNumber(r, "offset", 0, 0, 1_000_000)
		if err != nil {
			return err
		}
		page, total := store.List(limit, offset)
		writeJSON(w, 200, map[string]any{"data": page, "total": total})
		return nil
	}))
	mux.Handle("POST /books", handler(func(w http.ResponseWriter, r *http.Request) error {
		input, err := parseBook(w, r)
		if err != nil {
			return err
		}
		book, err := store.Add(input)
		if err != nil {
			return err
		}
		w.Header().Set("Location", fmt.Sprintf("/books/%d", book.ID))
		writeJSON(w, 201, book)
		return nil
	}))
	mux.Handle("GET /books/{id}", handler(func(w http.ResponseWriter, r *http.Request) error {
		id, err := pathID(r)
		if err != nil {
			return err
		}
		book, err := store.Get(id)
		if err != nil {
			return err
		}
		writeJSON(w, 200, book)
		return nil
	}))
	mux.Handle("DELETE /books/{id}", handler(func(w http.ResponseWriter, r *http.Request) error {
		id, err := pathID(r)
		if err != nil {
			return err
		}
		if err := store.Delete(id); err != nil {
			return err
		}
		w.WriteHeader(204)
		return nil
	}))
	mux.Handle("/", handler(func(w http.ResponseWriter, r *http.Request) error {
		return notFound("no such URL")
	}))
	return mux
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}
	server := &http.Server{
		Addr:              ":" + port,
		Handler:           routes(&Store{}),
		ReadHeaderTimeout: 5 * time.Second, // Go sets no limits unless you do
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
	}
	log.Printf("listening on http://localhost:%s", port)
	log.Fatal(server.ListenAndServe())
}
