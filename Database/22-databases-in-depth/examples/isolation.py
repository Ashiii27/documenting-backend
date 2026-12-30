"""Two people change the same data at once, at different isolation levels."""
import os

import psycopg

URL = os.environ["DATABASE_URL"]


def setup():
    with psycopg.connect(URL, autocommit=True) as db:
        db.execute("DROP TABLE IF EXISTS accounts, doctors")
        db.execute("CREATE TABLE accounts (id int PRIMARY KEY, balance int NOT NULL)")
        db.execute("INSERT INTO accounts VALUES (1, 100)")
        db.execute("CREATE TABLE doctors (name text PRIMARY KEY, on_call boolean NOT NULL)")
        db.execute("INSERT INTO doctors VALUES ('Ada', true), ('Alan', true)")


def one(db, sql, args=()):
    return db.execute(sql, args).fetchone()[0]


def outcome(action):
    try:
        action()
        return "ok"
    except psycopg.Error as err:
        return f"{err.sqlstate} {err.diag.message_primary}"


def two_sessions(level):
    a, b = psycopg.connect(URL), psycopg.connect(URL)
    a.isolation_level = b.isolation_level = level
    return a, b


def lost_update(level):
    """Both read 100. One takes 30, the other takes 50. 20 should be left."""
    setup()
    a, b = two_sessions(level)
    seen_by_a = one(a, "SELECT balance FROM accounts WHERE id = 1")
    seen_by_b = one(b, "SELECT balance FROM accounts WHERE id = 1")
    a.execute("UPDATE accounts SET balance = %s WHERE id = 1", (seen_by_a - 30,))
    a.commit()

    def finish_b():
        b.execute("UPDATE accounts SET balance = %s WHERE id = 1", (seen_by_b - 50,))
        b.commit()

    result = outcome(finish_b)
    b.rollback()
    left = one(a, "SELECT balance FROM accounts WHERE id = 1")
    print(f"  {level.name:<16} balance {left:<4} second buyer: {result}")
    a.close(), b.close()


def write_skew(level):
    """At least one doctor must stay on call. Both check, then both leave."""
    setup()
    a, b = two_sessions(level)
    for db in (a, b):
        assert one(db, "SELECT count(*) FROM doctors WHERE on_call") == 2  # safe to leave
    a.execute("UPDATE doctors SET on_call = false WHERE name = 'Ada'")
    b.execute("UPDATE doctors SET on_call = false WHERE name = 'Alan'")
    first, second = outcome(a.commit), outcome(b.commit)
    a.rollback(), b.rollback()
    left = one(a, "SELECT count(*) FROM doctors WHERE on_call")
    print(f"  {level.name:<16} doctors on call: {left}  Ada: {first}  Alan: {second}")
    a.close(), b.close()


def changing_read(level):
    setup()
    a, b = two_sessions(level)
    before = one(a, "SELECT balance FROM accounts WHERE id = 1")
    b.execute("UPDATE accounts SET balance = 999 WHERE id = 1")
    b.commit()
    after = one(a, "SELECT balance FROM accounts WHERE id = 1")
    print(f"  {level.name:<16} first read {before}, second read {after}")
    a.close(), b.close()


Level = psycopg.IsolationLevel
print("Same question twice in one transaction:")
for level in (Level.READ_COMMITTED, Level.REPEATABLE_READ):
    changing_read(level)
print("Lost update:")
for level in (Level.READ_COMMITTED, Level.REPEATABLE_READ):
    lost_update(level)
print("Write skew:")
for level in (Level.READ_COMMITTED, Level.REPEATABLE_READ, Level.SERIALIZABLE):
    write_skew(level)
