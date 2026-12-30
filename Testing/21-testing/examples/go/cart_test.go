package cart

import (
	"math/rand/v2"
	"slices"
	"testing"
)

func TestSplit(t *testing.T) {
	tests := map[string]struct {
		cents, people int
		want          []int
		fails         bool
	}{
		"divides evenly":  {cents: 100, people: 4, want: []int{25, 25, 25, 25}},
		"leftover cent":   {cents: 100, people: 3, want: []int{34, 33, 33}},
		"nothing to pay":  {cents: 0, people: 2, want: []int{0, 0}},
		"nobody":          {cents: 100, people: 0, fails: true},
		"negative amount": {cents: -5, people: 2, fails: true},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			got, err := Split(tt.cents, tt.people)
			if (err != nil) != tt.fails {
				t.Fatalf("error = %v, want an error: %v", err, tt.fails)
			}
			if !slices.Equal(got, tt.want) {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}
}

func TestPartsAlwaysAddUp(t *testing.T) {
	for range 2000 {
		cents, people := rand.IntN(100_000), 1+rand.IntN(20)
		parts, _ := Split(cents, people)
		sum := 0
		for _, part := range parts {
			sum += part
		}
		if sum != cents {
			t.Fatalf("Split(%d, %d) adds up to %d", cents, people, sum)
		}
	}
}
