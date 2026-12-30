# The same library in Python: 20 people want the last copy at the same moment.
# Start: uv run --with "psycopg[binary]" borrow.py      (needs the database from compose.yaml)
import os
import pathlib
from concurrent.futures import ThreadPoolExecutor

import psycopg

URL = os.environ.get("DATABASE_URL", "postgres://postgres:learn@127.0.0.1:5442/library")


class RuleError(Exception):
    pass


def look_then_write(db, member):
    if db.execute("SELECT copies FROM books WHERE id = 1").fetchone()[0] < 1:
        raise RuleError("no_copy_left")
    db.execute("UPDATE books SET copies = copies - 1 WHERE id = 1")
    db.execute("INSERT INTO loans (book_id, member_id, due_on) VALUES (1, %s, now())", [member])


def in_one_step(db, member):
    if db.execute("UPDATE books SET copies = copies - 1 WHERE id = 1 AND copies > 0").rowcount == 0:
        raise RuleError("no_copy_left")
    db.execute("INSERT INTO loans (book_id, member_id, due_on) VALUES (1, %s, now())", [member])


def attempt(borrow, member):
    try:
        with psycopg.connect(URL) as db:  # one transaction: all of it, or nothing
            borrow(db, member)
        return True
    except RuleError:
        return False


schema = pathlib.Path(__file__).with_name("schema.sql").read_text().replace("CHECK (copies >= 0)", "")
for borrow in (look_then_write, in_one_step):
    with psycopg.connect(URL) as db:
        db.execute(schema)
        db.execute("INSERT INTO books (title, copies) VALUES ('Dune', 1)")
        db.execute("INSERT INTO members (name) SELECT 'member ' || n FROM generate_series(1, 20) n")
    with ThreadPoolExecutor(20) as people:
        loans = sum(people.map(lambda member: attempt(borrow, member), range(1, 21)))
    print(f"{borrow.__name__}: 1 copy, {loans} loans")
