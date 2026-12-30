// A middleware measures how long a request takes. The handler needs 300 ms.
package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"time"
)

func timing(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		fmt.Printf("after next: %d ms\n", time.Since(start).Milliseconds())
	})
}

func main() {
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(300 * time.Millisecond)
		fmt.Fprint(w, "done")
	})
	server := httptest.NewServer(timing(handler))
	res, err := http.Get(server.URL)
	if err != nil {
		panic(err)
	}
	res.Body.Close()
	server.Close()
}
