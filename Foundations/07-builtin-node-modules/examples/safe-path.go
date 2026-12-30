// A visitor sends a file name. Does it stay inside our folder?     go run safe-path.go
package main

import (
	"fmt"
	"path/filepath"
)

func insideFolder(folder, name string) (string, bool) {
	if !filepath.IsLocal(name) || filepath.Clean(name) == "." {
		return "", false
	}
	return filepath.Join(folder, name), true
}

func main() {
	for _, name := range []string{"photo.jpg", "a/../photo.jpg", "../../etc/passwd", "/etc/passwd", "../uploads-old/x", "."} {
		target, ok := insideFolder("/srv/uploads", name)
		if !ok {
			target = "NO"
		}
		fmt.Printf("%-20s %s\n", name, target)
	}
}
