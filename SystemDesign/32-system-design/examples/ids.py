"""Which kind of id? 300,000 rows each, in PostgreSQL. Run: python3 ids.py  (Python 3.14 for uuid7)"""
import os
import uuid

import psycopg

ROWS = 300_000
KINDS = {
    "bigint, counting up": ("bigint", lambda i: i),
    "UUID v4, random": ("uuid", lambda i: uuid.uuid4()),
    "UUID v7, starts with time": ("uuid", lambda i: uuid.uuid7()),
}
with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as db:
    for name, (kind, make) in KINDS.items():
        ids = [make(i) for i in range(ROWS)]
        db.execute("DROP TABLE IF EXISTS demo_ids")
        db.execute(f"CREATE TABLE demo_ids (id {kind} PRIMARY KEY)")
        db.execute("CHECKPOINT")
        start_position = db.execute("SELECT pg_current_wal_lsn()").fetchone()[0]
        for first in range(0, ROWS, 5000):  # many small transactions, as in real life
            with db.cursor().copy("COPY demo_ids FROM STDIN") as copy:
                copy.write("".join(f"{i}\n" for i in ids[first : first + 5000]))
        size, log = db.execute("SELECT pg_relation_size('demo_ids_pkey') / 1048576.0, pg_wal_lsn_diff(pg_current_wal_lsn(), %s) / 1048576.0", (start_position,)).fetchone()
        print(f"{name:<27} index {size:5.1f} MB   written to the log {log:6.0f} MB", flush=True)
    db.execute("DROP TABLE demo_ids")
