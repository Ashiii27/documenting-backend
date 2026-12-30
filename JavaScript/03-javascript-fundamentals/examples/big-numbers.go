// The same JSON in three languages. Only the id arrives differently.
//
//	go run big-numbers.go
package main

import (
	"encoding/json"
	"fmt"
)

func main() {
	text := []byte(`{"id": 1234567890123456789, "price": 19.99}`)

	var loose map[string]any // numbers become float64
	_ = json.Unmarshal(text, &loose)
	fmt.Printf("into map[string]any: %.0f\n", loose["id"])

	var strict struct{ ID int64 }
	_ = json.Unmarshal(text, &strict)
	fmt.Println("into a struct:      ", strict.ID)
}
