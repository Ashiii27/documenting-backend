// 50 people try to buy the last ticket. Run: go run race.go
package main

import (
	"fmt"
	"sync"
	"sync/atomic"
	"time"
)

func sell(useLock bool) string {
	var (
		wg    sync.WaitGroup
		mu    sync.Mutex
		stock atomic.Int64
		sold  atomic.Int64
	)
	stock.Store(1)
	for range 50 {
		wg.Go(func() {
			if useLock {
				mu.Lock()
				defer mu.Unlock()
			}
			if stock.Load() > 0 {
				time.Sleep(time.Millisecond) // stands in for a database call
				stock.Add(-1)
				sold.Add(1)
			}
		})
	}
	wg.Wait()
	return fmt.Sprintf("sold %d, stock left %d", sold.Load(), stock.Load())
}

func main() {
	fmt.Println("no lock:  ", sell(false))
	fmt.Println("with lock:", sell(true))
}
