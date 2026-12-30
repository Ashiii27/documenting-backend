// Read all settings in one place, check them, and stop at once if something's wrong.
//
//	go run config.go
package main

import (
	"errors"
	"fmt"
	"os"
	"strconv"
)

type Config struct {
	Port          int
	Debug         bool
	DatabaseURL   string
	SessionSecret string
}

func readConfig(env func(string) string) (Config, error) {
	var problems []error

	text := func(name string, minLength int) string {
		value := env(name)
		if value == "" {
			problems = append(problems, fmt.Errorf("- %s is missing", name))
		} else if len(value) < minLength {
			problems = append(problems, fmt.Errorf("- %s is too short (at least %d)", name, minLength))
		}
		return value
	}
	number := func(name string, fallback, low, high int) int {
		raw := env(name)
		if raw == "" {
			return fallback
		}
		value, err := strconv.Atoi(raw)
		if err != nil || value < low || value > high {
			problems = append(problems, fmt.Errorf("- %s must be a whole number from %d to %d, not %q", name, low, high, raw))
		}
		return value
	}
	yesNo := func(name string, fallback bool) bool {
		switch raw := env(name); raw {
		case "":
			return fallback
		case "true", "false":
			return raw == "true"
		default:
			problems = append(problems, fmt.Errorf("- %s must be true or false, not %q", name, raw))
			return fallback
		}
	}

	config := Config{
		Port:          number("PORT", 3000, 1, 65535),
		Debug:         yesNo("DEBUG", false),
		DatabaseURL:   text("DATABASE_URL", 1),
		SessionSecret: text("SESSION_SECRET", 32),
	}
	return config, errors.Join(problems...)
}

func main() {
	config, err := readConfig(os.Getenv)
	if err != nil {
		fmt.Fprintf(os.Stderr, "The settings are wrong:\n%v\n", err)
		os.Exit(1)
	}
	fmt.Printf("fine: port %d, debug %t\n", config.Port, config.Debug)
}
