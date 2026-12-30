"""Row locks, job queues, deadlocks, and the queue that forms behind a lock."""
import os
import threading
import time

import psycopg

URL = os.environ["DATABASE_URL"]


def connect(**kwargs):
    return psycopg.connect(URL, **kwargs)


with connect(autocommit=True) as db:
    db.execute("DROP TABLE IF EXISTS accounts, jobs")
    db.execute("CREATE TABLE accounts (id int PRIMARY KEY, balance int NOT NULL)")
    db.execute("INSERT INTO accounts VALUES (1, 100), (2, 100)")
    db.execute("CREATE TABLE jobs (id int PRIMARY KEY, done boolean NOT NULL DEFAULT false)")
    db.execute("INSERT INTO jobs SELECT n FROM generate_series(1, 6) AS n")

print("1. FOR UPDATE makes the second person wait")
a, b = connect(), connect()
a.execute("SELECT balance FROM accounts WHERE id = 1 FOR UPDATE")
threading.Timer(0.5, a.commit).start()
start = time.perf_counter()
b.execute("SELECT balance FROM accounts WHERE id = 1 FOR UPDATE")
print(f"   waited {time.perf_counter() - start:.1f}s")
b.rollback()

print("2. SKIP LOCKED gives two workers different jobs")
take = "SELECT id FROM jobs WHERE NOT done ORDER BY id LIMIT 2 FOR UPDATE SKIP LOCKED"
print("   worker A:", [row[0] for row in a.execute(take)])
print("   worker B:", [row[0] for row in b.execute(take)])
a.rollback(), b.rollback()

print("3. Two transfers in opposite directions")
results = {}


def transfer(name, db, first, second):
    try:
        db.execute("UPDATE accounts SET balance = balance - 10 WHERE id = %s", (first,))
        time.sleep(0.3)
        db.execute("UPDATE accounts SET balance = balance + 10 WHERE id = %s", (second,))
        db.commit()
        results[name] = "ok"
    except psycopg.Error as err:
        db.rollback()
        results[name] = f"{err.sqlstate} {err.diag.message_primary}"


threads = [
    threading.Thread(target=transfer, args=("1 to 2", a, 1, 2)),
    threading.Thread(target=transfer, args=("2 to 1", b, 2, 1)),
]
[t.start() for t in threads]
[t.join() for t in threads]
for name, result in sorted(results.items()):
    print(f"   {name}: {result}")

print("4. A slow report, a harmless ALTER TABLE, and an innocent reader")
report, admin, reader = connect(), connect(autocommit=True), connect(autocommit=True)
report.execute("SELECT count(*) FROM accounts")  # the transaction stays open


def alter():
    admin.execute("ALTER TABLE accounts ADD COLUMN note text")


blocked = threading.Thread(target=alter)
blocked.start()
time.sleep(0.3)
reader.execute("SET lock_timeout = '1s'")
try:
    reader.execute("SELECT * FROM accounts WHERE id = 2")
    print("   reader: ok")
except psycopg.Error as err:
    print(f"   reader: {err.sqlstate} {err.diag.message_primary}")
report.rollback()
blocked.join()
reader.execute("SELECT * FROM accounts WHERE id = 2")
print("   reader, after the report ends: ok")
for db in (a, b, report, admin, reader):
    db.close()
