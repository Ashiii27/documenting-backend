// One slow request. Does everybody else have to wait?     go run blocked.go
package main

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"time"
)

func calculate(d time.Duration) { // keeps the processor busy, like a big report
	for end := time.Now().Add(d); time.Now().Before(end); {
	}
}

func main() {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/calculate":
			calculate(500 * time.Millisecond)
		case "/wait":
			time.Sleep(500 * time.Millisecond) // like waiting for a database
		}
		fmt.Fprint(w, "ok")
	}))
	defer server.Close()

	ask := func(path string) time.Duration {
		start := time.Now()
		res, err := http.Get(server.URL + path)
		if err != nil {
			panic(err)
		}
		io.Copy(io.Discard, res.Body)
		res.Body.Close()
		return time.Since(start)
	}

	ask("/health") // open the connection first
	for _, slow := range []string{"/wait", "/calculate"} {
		done := make(chan struct{})
		go func() { ask(slow); close(done) }()
		time.Sleep(50 * time.Millisecond)
		fmt.Printf("while somebody asks for %-10s  /health takes %d ms\n", slow, ask("/health").Milliseconds())
		<-done
	}
}
