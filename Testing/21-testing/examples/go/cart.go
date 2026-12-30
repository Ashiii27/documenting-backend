// Package cart splits a bill so that the parts always add up to the total.
package cart

import "errors"

func Split(cents, people int) ([]int, error) {
	if people < 1 {
		return nil, errors.New("people must be 1 or more")
	}
	if cents < 0 {
		return nil, errors.New("cents must be 0 or more")
	}
	parts := make([]int, people)
	for i := range parts {
		parts[i] = cents / people
		if i < cents%people {
			parts[i]++
		}
	}
	return parts, nil
}
