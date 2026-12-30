// Calls every broken endpoint and prints what Go reports.
// Run server.mjs first, then: go run client.go
package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"syscall"
	"time"
)

const base = "http://localhost:4310"

func explain(err error) string {
	var dns *net.DNSError
	var syntax *json.SyntaxError
	switch {
	case errors.As(err, &dns):
		return "DNS lookup failed"
	case errors.Is(err, syscall.ECONNREFUSED):
		return "connection refused"
	case errors.Is(err, syscall.ECONNRESET):
		return "connection reset"
	case os.IsTimeout(err):
		return "timeout"
	case errors.Is(err, io.ErrUnexpectedEOF):
		return "body was cut off"
	case errors.Is(err, io.EOF):
		return "server closed without answering"
	case errors.As(err, &syntax):
		return "response was not JSON"
	}
	return "unknown"
}

func main() {
	client := &http.Client{Timeout: time.Second} // the default client never times out
	cases := [][2]string{
		{"ok", base + "/ok"},
		{"error", base + "/error"},
		{"html-error", base + "/html-error"},
		{"slow", base + "/slow"},
		{"empty", base + "/empty"},
		{"reset", base + "/reset"},
		{"cut-off", base + "/cut-off"},
		{"refused", "http://localhost:4399/"},
		{"dns", "http://api.invalid/"},
	}
	for _, c := range cases {
		res, err := client.Get(c[1])
		if err != nil {
			fmt.Printf("%-11s %s | %v\n", c[0], explain(err), err)
			continue
		}
		var body any
		err = json.NewDecoder(res.Body).Decode(&body)
		res.Body.Close()
		if err != nil {
			fmt.Printf("%-11s %d %s | %v\n", c[0], res.StatusCode, explain(err), err)
			continue
		}
		fmt.Printf("%-11s %d %v\n", c[0], res.StatusCode, body)
	}
}
