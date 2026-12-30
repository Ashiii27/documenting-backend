// Three questions to slow services: one after the other, or all at once?
//
//	go run one-after-the-other.go
package main

import (
	"fmt"
	"sync"
	"time"
)

func ask(name string, wait time.Duration) string {
	time.Sleep(wait)
	return name
}

func measure(label string, work func()) {
	start := time.Now()
	work()
	fmt.Printf("%-20s %d ms\n", label, time.Since(start).Round(10*time.Millisecond).Milliseconds())
}

func main() {
	measure("one after the other", func() {
		ask("customer", 300*time.Millisecond)
		ask("orders", 200*time.Millisecond)
		ask("weather", 100*time.Millisecond)
	})
	measure("all at once", func() {
		var wg sync.WaitGroup
		wg.Go(func() { ask("customer", 300*time.Millisecond) })
		wg.Go(func() { ask("orders", 200*time.Millisecond) })
		wg.Go(func() { ask("weather", 100*time.Millisecond) })
		wg.Wait()
	})
}
