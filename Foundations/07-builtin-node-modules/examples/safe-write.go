// Replace a file so that nobody ever sees half of it.     go run safe-write.go
package main

import (
	"fmt"
	"os"
	"path/filepath"
)

func safeWrite(file string, data []byte) error {
	draft, err := os.CreateTemp(filepath.Dir(file), "draft-*") // in the same folder!
	if err != nil {
		return err
	}
	defer os.Remove(draft.Name()) // does nothing if the rename worked
	if _, err := draft.Write(data); err != nil {
		draft.Close()
		return err
	}
	if err := draft.Close(); err != nil {
		return err
	}
	return os.Rename(draft.Name(), file) // all or nothing
}

func main() {
	folder, err := os.MkdirTemp("", "safe-write-")
	if err != nil {
		panic(err)
	}
	defer os.RemoveAll(folder) // only the folder created above

	settings := filepath.Join(folder, "settings.json")
	for _, text := range []string{`{"tea": "Assam"}`, `{"tea": "Darjeeling"}`} {
		if err := safeWrite(settings, []byte(text)); err != nil {
			panic(err)
		}
	}
	text, _ := os.ReadFile(settings)
	files, _ := os.ReadDir(folder)
	fmt.Println(string(text), "and files in the folder:", len(files))
}
