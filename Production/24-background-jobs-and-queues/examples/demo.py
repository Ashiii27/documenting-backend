"""Watch jobs succeed, retry, give up, and survive a crash. Run: python3 demo.py"""
import os
import time

import psycopg

import jobs


class PowerCut(BaseException):
    """The worker dies. Not an Exception, so nothing in the queue can catch it and tidy up."""


emails, flaky_tries, crashed = [], [], set()


def crash_once(name):
    if name not in crashed:
        crashed.add(name)
        raise PowerCut  # the work is finished, and nobody wrote that down


def receipt(payload):
    emails.append(payload["order"])
    if payload.get("crash"):
        crash_once("receipt")


def points(payload):
    db.execute("UPDATE demo_points SET careless = careless + 10")
    crash_once("points")


def points_once(payload):
    with db.transaction():  # the note "I did this" and the work itself: both, or neither
        new = db.execute(
            "INSERT INTO demo_handled (key) VALUES (%s) ON CONFLICT DO NOTHING RETURNING key", (payload["key"],)
        ).fetchone()
        if new:
            db.execute("UPDATE demo_points SET careful = careful + 10")
    crash_once("points_once")


def flaky(payload):
    flaky_tries.append(1)
    if len(flaky_tries) < 3:
        raise ConnectionError("mail server is busy")


def poison(payload):
    int(payload["amount"])


HANDLERS = {f.__name__: f for f in (receipt, points, points_once, flaky, poison)}

with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as db:
    db.execute("DROP TABLE IF EXISTS jobs, demo_points, demo_handled")
    db.execute(jobs.SCHEMA)
    db.execute("CREATE TABLE demo_points (careless int, careful int)")
    db.execute("INSERT INTO demo_points VALUES (0, 0)")
    db.execute("CREATE TABLE demo_handled (key text PRIMARY KEY)")
    jobs.add(db, "receipt", {"order": 1})
    jobs.add(db, "flaky", {})
    jobs.add(db, "poison", {"amount": "ten"})
    jobs.add(db, "receipt", {"order": 2, "crash": True})
    jobs.add(db, "points", {})
    jobs.add(db, "points_once", {"key": "order-2-points"})

    start = time.perf_counter()
    while db.execute("SELECT EXISTS (SELECT 1 FROM jobs WHERE status IN ('ready', 'running'))").fetchone()[0]:
        try:
            result = jobs.run_one(db, HANDLERS, lease=1, max_attempts=4, base=0.2)
        except PowerCut:
            print(f"{time.perf_counter() - start:4.1f} s  *** the worker died after the work, before saving 'done' ***")
            continue
        if result:
            job_id, kind, attempt, outcome = result
            print(f"{time.perf_counter() - start:4.1f} s  job {job_id} {kind:<12} try {attempt}  {outcome}")
        else:
            time.sleep(0.05)

    careless, careful = db.execute("SELECT careless, careful FROM demo_points").fetchone()
    print("\nemails sent for orders:", emails)
    print(f"points added: careless {careless}, careful {careful}")
    print("the dead pile:", db.execute("SELECT id, kind, attempts, last_error FROM jobs WHERE status = 'dead'").fetchone())
    db.execute("DROP TABLE jobs, demo_points, demo_handled")
