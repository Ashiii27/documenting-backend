// /users/{id} is registered first, /users/me second. Who answers GET /users/me?
package main

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /users/{id}", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "the user with id %q", r.PathValue("id"))
	})
	mux.HandleFunc("GET /users/me", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, "you")
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	for _, method := range []string{"GET", "DELETE"} {
		req, _ := http.NewRequest(method, server.URL+"/users/me", nil)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			panic(err)
		}
		body, _ := io.ReadAll(res.Body)
		res.Body.Close()
		if method == "GET" {
			fmt.Println("GET    ", string(body))
		} else {
			fmt.Println("DELETE ", res.StatusCode)
		}
	}
}
