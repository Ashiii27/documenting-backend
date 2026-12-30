// From a list of orders to a small report: filter, group, add up, sort.
//
//	go run report.go
package main

import (
	"cmp"
	"fmt"
	"slices"
)

type Item struct {
	Name            string
	Cents, Quantity int
}

type Order struct {
	Customer string
	Paid     bool
	Items    []Item
}

type Row struct {
	Customer      string
	Orders, Cents int
}

func (o Order) Total() (sum int) {
	for _, item := range o.Items {
		sum += item.Cents * item.Quantity
	}
	return sum
}

func main() {
	orders := []Order{
		{"Ada", true, []Item{{"Assam", 450, 2}}},
		{"Bob", true, []Item{{"Sencha", 690, 1}, {"Cup", 1200, 2}}},
		{"Ada", false, []Item{{"Cup", 1200, 9}}},
		{"Ada", true, []Item{{"Sencha", 690, 3}}},
	}

	perCustomer := map[string]*Row{}
	for _, order := range orders {
		if !order.Paid {
			continue
		}
		row, ok := perCustomer[order.Customer]
		if !ok {
			row = &Row{Customer: order.Customer}
			perCustomer[order.Customer] = row
		}
		row.Orders++
		row.Cents += order.Total()
	}

	var report []*Row
	for _, row := range perCustomer {
		report = append(report, row)
	}
	slices.SortFunc(report, func(a, b *Row) int { return cmp.Compare(b.Cents, a.Cents) })
	for _, row := range report {
		fmt.Printf("%s  %d orders  %.2f\n", row.Customer, row.Orders, float64(row.Cents)/100)
	}
}
