"""Which schema changes stop your users, measured on a table of 200,000 rows."""
import os
import threading
import time

import psycopg

URL = os.environ["DATABASE_URL"]

SETUP = """
DROP TABLE IF EXISTS people;
CREATE TABLE people (id int PRIMARY KEY, name text, age int);
INSERT INTO people SELECT n, 'name ' || n, 30 FROM generate_series(1, 200000) AS n;
"""

CHANGES = [
    ("add a column", ["ALTER TABLE people ADD COLUMN a text"]),
    ("add a column with a fixed default", ["ALTER TABLE people ADD COLUMN b int NOT NULL DEFAULT 0"]),
    ("add a column with a random default", ["ALTER TABLE people ADD COLUMN c uuid DEFAULT gen_random_uuid()"]),
    ("change int to bigint", ["ALTER TABLE people ALTER COLUMN age TYPE bigint"]),
    ("create an index", ["CREATE INDEX people_name ON people (name)"]),
    ("create an index concurrently", ["CREATE INDEX CONCURRENTLY people_name2 ON people (name)"]),
    ("add a check", ["ALTER TABLE people ADD CONSTRAINT adult CHECK (age > 0)"]),
    ("add a check, NOT VALID, then validate", [
        "ALTER TABLE people ADD CONSTRAINT adult2 CHECK (age > 0) NOT VALID",
        "ALTER TABLE people VALIDATE CONSTRAINT adult2",
    ]),
]


def longest_waits(statements):
    """Run the change while one user reads and another writes. Return the worst waits."""
    worst, stop = {"read": 0.0, "write": 0.0}, threading.Event()

    def user(kind, sql):
        with psycopg.connect(URL, autocommit=True) as db:
            while not stop.is_set():
                start = time.perf_counter()
                db.execute(sql)
                worst[kind] = max(worst[kind], time.perf_counter() - start)
                time.sleep(0.005)

    # Named columns and not SELECT *: with *, adding a column breaks prepared statements with
    # "cached plan must not change result type".
    users = [
        threading.Thread(target=user, args=("read", "SELECT id, name FROM people WHERE id = 7")),
        threading.Thread(target=user, args=("write", "UPDATE people SET name = 'x' WHERE id = 7")),
    ]
    [u.start() for u in users]
    time.sleep(0.2)
    worst.update(read=0.0, write=0.0)
    with psycopg.connect(URL, autocommit=True) as db:
        start = time.perf_counter()
        for sql in statements:
            db.execute(sql)
        took = time.perf_counter() - start
    stop.set()
    [u.join() for u in users]
    return took, worst["read"], worst["write"]


with psycopg.connect(URL, autocommit=True) as db:
    db.execute(SETUP)
print(f"{'change':<40}{'took':>8}{'reader waited':>16}{'writer waited':>16}")
for name, statements in CHANGES:
    took, read, write = longest_waits(statements)
    print(f"{name:<40}{took * 1000:>5.0f} ms{read * 1000:>13.0f} ms{write * 1000:>13.0f} ms", flush=True)
