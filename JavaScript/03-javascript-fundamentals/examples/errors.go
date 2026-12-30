// Three kinds of trouble, and what each of them should become.
//
//	go run errors.go
package main

import (
	"encoding/json"
	"errors"
	"fmt"
)

type Order struct {
	ID       int    `json:"id"`
	Customer string `json:"customer"`
}

type NotFoundError struct{ What string }

func (e *NotFoundError) Error() string { return e.What + " does not exist" }

func databaseFind(id int) (*Order, error) {
	switch id {
	case 1:
		return &Order{1, "Ada"}, nil
	case 13:
		return nil, errors.New("connect ECONNREFUSED 10.0.0.5:5432")
	default:
		return nil, nil
	}
}

func findOrder(id int) (*Order, error) {
	order, err := databaseFind(id)
	if err != nil {
		return nil, fmt.Errorf("could not load order %d: %w", id, err) // %w keeps the reason!
	}
	if order == nil {
		return nil, &NotFoundError{fmt.Sprintf("order %d", id)}
	}
	return order, nil
}

type answer struct {
	Status int `json:"status"`
	Body   any `json:"body"`
}

func handle(id int) answer {
	order, err := findOrder(id)
	if notFound, ok := errors.AsType[*NotFoundError](err); ok {
		return answer{404, map[string]string{"error": notFound.Error()}}
	}
	if err != nil {
		fmt.Println("  log:    ", err)                                         // for us
		return answer{500, map[string]string{"error": "something went wrong"}} // for the visitor
	}
	return answer{200, order}
}

func main() {
	for _, id := range []int{1, 2, 13} {
		text, _ := json.Marshal(handle(id))
		fmt.Printf("order %d: %s\n", id, text)
	}
}
