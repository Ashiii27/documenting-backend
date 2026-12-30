// A small command with options.     go run greet.go --name Ada --times 2
package main

import (
	"flag"
	"fmt"
	"os"
)

func main() {
	name := flag.String("name", "world", "who to greet")
	times := flag.Int("times", 1, "how often")
	flag.Parse()

	if *times < 1 {
		fmt.Fprintln(os.Stderr, "--times must be a whole number from 1")
		os.Exit(2)
	}
	for range *times {
		fmt.Printf("Hello, %s!\n", *name)
	}
}
