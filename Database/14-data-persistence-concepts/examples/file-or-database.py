# A JSON file against a database, twice. Nothing to install: SQLite is built into Python.
import json
import pathlib
import sqlite3
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

folder = pathlib.Path(tempfile.mkdtemp(prefix="shop-"))
file = folder / "shop.json"
db_path = folder / "shop.db"
db = sqlite3.connect(db_path)

# 1. 50 orders arrive at the same moment.
file.write_text("[]")
db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, email TEXT, cents INTEGER CHECK (cents > 0))")
db.commit()


def save_to_file(i):
    orders = json.loads(file.read_text())
    orders.append({"email": f"a{i}@example.com", "cents": 500})
    file.write_text(json.dumps(orders))


def save_to_database(i):
    with sqlite3.connect(db_path, timeout=30) as own:
        own.execute("INSERT INTO orders (email, cents) VALUES (?, ?)", (f"a{i}@example.com", 500))


def errors(work):
    with ThreadPoolExecutor(50) as pool:
        return sum(1 for f in [pool.submit(work, i) for i in range(50)] if f.exception())


file_errors, db_errors = errors(save_to_file), errors(save_to_database)
try:
    kept = f"{len(json.loads(file.read_text()))} left"
except json.JSONDecodeError:
    kept = "broken"
count = db.execute("SELECT count(*) FROM orders").fetchone()[0]
print(f"50 orders at once    file: {kept}, {file_errors} errors    database: {count} left, {db_errors} errors")

# 2. Find one order among 200,000.
many = [{"id": i, "email": f"b{i}@example.com", "cents": 500} for i in range(200_000)]
file.write_text(json.dumps(many))
db.executemany("INSERT INTO orders (email, cents) VALUES (:email, :cents)", many)
db.commit()
wanted = "b150000@example.com"


def timed(label, work):
    work()
    start = time.perf_counter()
    work()
    print(f"{label:<26} {(time.perf_counter() - start) * 1000:8.2f} ms")


def search():
    return db.execute("SELECT email FROM orders WHERE email = ?", (wanted,)).fetchone()


timed("file: read and search", lambda: next(o for o in json.loads(file.read_text()) if o["email"] == wanted))
timed("database: without index", search)
db.execute("CREATE INDEX orders_email ON orders (email)")
timed("database: with index", search)

# 3. Nonsense.
try:
    db.execute("INSERT INTO orders (email, cents) VALUES ('ada@example.com', -500)")
except sqlite3.IntegrityError as err:
    print("database refuses -500:", err)
