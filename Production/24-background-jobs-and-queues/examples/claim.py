"""Four workers share one list of 200 jobs. Three ways to pick the next one.
Run: python3 claim.py   (uses a throwaway PostgreSQL, see the README)"""
import os
import threading
import time
from collections import Counter

import psycopg

URL = os.environ["DATABASE_URL"]
JOBS, WORKERS = 200, 4


def careless(db):
    row = db.execute("SELECT id FROM demo_jobs WHERE NOT done ORDER BY id LIMIT 1").fetchone()
    if row:
        work(row[0])
        db.execute("UPDATE demo_jobs SET done = true WHERE id = %s", row)
    return row


def locking(db, extra=""):
    with db.transaction():
        row = db.execute(f"SELECT id FROM demo_jobs WHERE NOT done ORDER BY id LIMIT 1 FOR UPDATE {extra}").fetchone()
        if row:
            work(row[0])
            db.execute("UPDATE demo_jobs SET done = true WHERE id = %s", row)
    return row


def skip_locked(db):
    return locking(db, "SKIP LOCKED")


def work(job_id):
    runs[job_id] += 1
    time.sleep(0.01)  # sending an email, say


def worker(pick):
    with psycopg.connect(URL, autocommit=True) as db:
        while True:
            if not pick(db) and db.execute("SELECT NOT EXISTS (SELECT 1 FROM demo_jobs WHERE NOT done)").fetchone()[0]:
                return


print(f"{JOBS} jobs, {WORKERS} workers, 10 ms of work each")
for name, pick in [("careless", careless), ("FOR UPDATE", locking), ("SKIP LOCKED", skip_locked)]:
    with psycopg.connect(URL, autocommit=True) as db:
        db.execute("DROP TABLE IF EXISTS demo_jobs")
        db.execute("CREATE TABLE demo_jobs (id int PRIMARY KEY, done boolean NOT NULL DEFAULT false)")
        db.execute("INSERT INTO demo_jobs SELECT generate_series(1, %s)", (JOBS,))
    runs = Counter()
    threads = [threading.Thread(target=worker, args=[pick]) for _ in range(WORKERS)]
    start = time.perf_counter()
    [t.start() for t in threads]
    [t.join() for t in threads]
    seconds = time.perf_counter() - start
    twice = sum(1 for count in runs.values() if count > 1)
    print(f"{name:<12} work done {sum(runs.values()):>4} times   jobs run more than once {twice:>4}   {seconds:.1f} s")
with psycopg.connect(URL, autocommit=True) as db:
    db.execute("DROP TABLE demo_jobs")
