"""Read all settings in one place, check them, and stop at once if something's wrong.

    python config.py
"""

import os
import sys
from collections.abc import Mapping
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Config:
    port: int
    debug: bool
    database_url: str = field(repr=False)  # repr=False: print(config) doesn't show it
    session_secret: str = field(repr=False)


def read_config(env: Mapping[str, str]) -> Config:
    problems: list[str] = []

    def text(name: str, min_length: int = 1) -> str:
        value = env.get(name, "")
        if value == "":
            problems.append(f"{name} is missing")
        elif len(value) < min_length:
            problems.append(f"{name} is too short (at least {min_length})")
        return value

    def number(name: str, fallback: int, low: int, high: int) -> int:
        raw = env.get(name) or str(fallback)
        if not raw.isascii() or not raw.isdigit() or not low <= int(raw) <= high:
            problems.append(f'{name} must be a whole number from {low} to {high}, not "{raw}"')
            return fallback
        return int(raw)

    def yes_no(name: str, fallback: bool) -> bool:
        raw = env.get(name) or str(fallback).lower()
        if raw not in ("true", "false"):
            problems.append(f'{name} must be true or false, not "{raw}"')
        return raw == "true"

    config = Config(
        port=number("PORT", 3000, 1, 65535),
        debug=yes_no("DEBUG", False),
        database_url=text("DATABASE_URL"),
        session_secret=text("SESSION_SECRET", 32),
    )
    if problems:
        raise ValueError("The settings are wrong:\n- " + "\n- ".join(problems))
    return config


if __name__ == "__main__":
    try:
        settings = read_config(os.environ)
    except ValueError as error:
        sys.exit(str(error))
    print(f"fine: port {settings.port}, debug {str(settings.debug).lower()}")
