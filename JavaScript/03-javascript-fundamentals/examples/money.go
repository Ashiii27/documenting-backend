// Money without rounding surprises: whole cents, never 19.99.
//
//	go run money.go
package main

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
)

var amount = regexp.MustCompile(`^([0-9]{1,12})(?:\.([0-9]{1,2}))?$`)

// toCents turns "19.99" into 1999. It works on the text, so nothing gets rounded on the way.
func toCents(text string) (int64, error) {
	match := amount.FindStringSubmatch(text)
	if match == nil {
		return 0, fmt.Errorf("not an amount: %q", text)
	}
	cents := match[2] + strings.Repeat("0", 2-len(match[2]))
	return strconv.ParseInt(match[1]+cents, 10, 64)
}

func show(cents int64) string { return fmt.Sprintf("%d.%02d", cents/100, cents%100) }

// split shares an amount between some people. Nobody loses a cent, and nobody finds one.
func split(cents int64, people int) []int64 {
	each, left := cents/int64(people), cents%int64(people)
	shares := make([]int64, people)
	for i := range shares {
		shares[i] = each
		if int64(i) < left {
			shares[i]++
		}
	}
	return shares
}

func main() {
	a, b, price := 0.1, 0.2, 19.99
	fmt.Println("0.1 + 0.2      =", a+b)
	fmt.Println("19.99 * 100    =", price*100)
	cents, _ := toCents("19.99")
	fmt.Println("toCents(19.99) =", cents)
	ten, _ := toCents("10.00")
	var parts []string
	for _, share := range split(ten, 3) {
		parts = append(parts, show(share))
	}
	fmt.Println("10.00 for 3    =", strings.Join(parts, " + "))
	for _, bad := range []string{"19,99", "-5", "1e3", ""} {
		if _, err := toCents(bad); err != nil {
			fmt.Println(err)
		}
	}
}
