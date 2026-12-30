"""The same ideas in Python, plus one that is special to it. Run: python3 holes.py"""
import json
import pickle
import sqlite3
import subprocess
from pathlib import Path

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE users (name TEXT, secret TEXT);
CREATE TABLE products (name TEXT, price INT);
INSERT INTO users VALUES ('ada', 'ada-api-key');
INSERT INTO products VALUES ('tea', 3);
""")
search = "x' UNION SELECT name, secret FROM users --"
print("SQL, careless:    ", db.execute(f"SELECT name, price FROM products WHERE name = '{search}'").fetchall())
print("SQL, safe:        ", db.execute("SELECT name, price FROM products WHERE name = ?", (search,)).fetchall())

name = "photo.png; echo HACKED"
print("command, careless:", subprocess.run(f"echo {name}", shell=True, capture_output=True, text=True).stdout.split("\n")[:2])
print("command, safe:    ", subprocess.run(["echo", name], capture_output=True, text=True).stdout.split("\n")[:1])

uploads = Path("/srv/app/uploads")
wanted = (uploads / "../../../etc/passwd").resolve()
print("path, careless:   ", uploads / "/etc/passwd", " ← an absolute path replaces everything before it")
print("path, safe:       ", wanted if wanted.is_relative_to(uploads) else "refused")


class Surprise:
    def __reduce__(self):  # tells pickle what to call when loading
        return (print, ("pickle, careless:  this ran just because the data was loaded",))


pickle.loads(pickle.dumps(Surprise()))
print("json, safe:       ", json.loads('{"only": "data, never code"}'))
