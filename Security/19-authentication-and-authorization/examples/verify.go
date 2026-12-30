// Check a token made by tokens.mjs. Run: node tokens.mjs | head -1 | go run verify.go
package main

import (
	"bufio"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"
)

var secret = []byte("for-learning-only-never-commit-a-real-one")

type Claims struct {
	Subject string `json:"sub"`
	Role    string `json:"role"`
	Expires int64  `json:"exp"`
}

func decodeJSON(part string, into any) error {
	raw, err := base64.RawURLEncoding.DecodeString(part)
	if err != nil {
		return err
	}
	return json.Unmarshal(raw, into)
}

func verify(token string) (Claims, error) {
	var claims Claims
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return claims, errors.New("not a token")
	}
	var head struct{ Alg string }
	if err := decodeJSON(parts[0], &head); err != nil || head.Alg != "HS256" {
		return claims, errors.New("wrong algorithm")
	}
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(parts[0] + "." + parts[1]))
	given, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || !hmac.Equal(given, mac.Sum(nil)) {
		return claims, errors.New("bad signature")
	}
	if err := decodeJSON(parts[1], &claims); err != nil {
		return claims, err
	}
	if claims.Expires <= time.Now().Unix() {
		return claims, errors.New("expired")
	}
	return claims, nil
}

func main() {
	line, _ := bufio.NewReader(os.Stdin).ReadString('\n')
	claims, err := verify(strings.TrimSpace(line))
	if err != nil {
		fmt.Println("go refuses it:", err)
		os.Exit(1)
	}
	fmt.Printf("go accepts it: %+v\n", claims)
}
