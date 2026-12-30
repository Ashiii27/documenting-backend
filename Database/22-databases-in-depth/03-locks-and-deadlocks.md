# 03. Locks and Deadlocks

> The database locks things all the time without telling you. You notice when a request hangs and
> the CPU is doing nothing.

> **Verification:** all output comes from [`examples/locks.py`](./examples/locks.py) on
> PostgreSQL 17.

## Who waits for whom

PostgreSQL is generous by default:

- Reading never waits for writing, and writing never waits for reading.
- Two people changing **different** rows don't wait for each other.
- Two people changing the **same** row do. The second waits until the first commits or rolls back.

You can also take the row lock early, before you change anything:

```sql
SELECT balance FROM accounts WHERE id = 1 FOR UPDATE;
```

With a second person asking for the same row while the first holds it for half a second:

```
waited 0.6s
```

By default there's **no limit** on that wait. If the first person's program is stuck, the second
one is too, and so is everyone after them.

## A job queue in one query

Suppose several workers take jobs from a table. With a plain `FOR UPDATE`, they would all queue up
for the first job. `SKIP LOCKED` tells each one to take what's free:

```sql
SELECT id FROM jobs
WHERE NOT done
ORDER BY id
LIMIT 2
FOR UPDATE SKIP LOCKED;
```

```
worker A: [1, 2]
worker B: [3, 4]
```

No job is handed out twice and nobody waits. If a worker crashes, its transaction ends, the locks
disappear, and the jobs are free again. For many companies this is the only queue they need, and
several job libraries (River for Go, pg-boss for Node, Solid Queue for Rails) are built on it.

## Deadlock: each waiting for the other

Two transfers happen at once, in opposite directions:

```mermaid
flowchart TD
  t1["Transfer 1 → 2"] -.->|"waits for"| a2[("account 2")]
  a2 -->|"locked by"| t2["Transfer 2 → 1"]
  t2 -.->|"waits for"| a1[("account 1")]
  a1 -->|"locked by"| t1
```

Neither can ever finish. PostgreSQL notices after about a second and ends one of them. You can't
choose which: running this twice ended a different one each time.

```
1 to 2: ok
2 to 1: 40P01 deadlock detected
```

**The fix is to always lock in the same order.** If every transfer locks the lower id first, the
second one simply waits its turn:

```sql
SELECT id FROM accounts WHERE id IN (2, 1) ORDER BY id FOR UPDATE;
```

The same applies to updating many rows: sort them before you start. Deadlocks often come from two
batch jobs walking the same table in different orders.

Even so, treat `40P01` as something to retry, as in
[note 02](./02-transactions-and-isolation.md). You can't rule it out completely.

## The queue behind a lock

This one takes down real websites, and it looks impossible the first time you see it. Three
things happen:

1. A report runs a slow `SELECT` on `accounts`. That's harmless.
2. Someone runs `ALTER TABLE accounts ADD COLUMN note text`. It normally takes milliseconds.
3. A user runs an ordinary `SELECT` on `accounts`.

```
reader: 55P03 canceling statement due to lock timeout
reader, after the report ends: ok
```

The ordinary read was blocked. Why?

```mermaid
flowchart TD
  others["every other user<br/>waits too"] -->|"behind"| user["a user: SELECT<br/>waits"]
  user -->|"behind"| alter["ALTER TABLE: waits<br/>wants the whole table"]
  alter -->|"behind"| report["the report: slow SELECT<br/>holds a weak lock"]
  report --> table[("accounts")]
  class alter,user,others bad
  class report good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

`ALTER TABLE` needs the table to itself, so it queues behind the report. New readers can't jump
the queue, so they line up behind the `ALTER`. The `ALTER` hasn't even begun, and the site is
down until the report finishes.

The defence is one line before any schema change:

```sql
SET lock_timeout = '2s';
ALTER TABLE accounts ADD COLUMN note text;
```

If it can't get the lock within two seconds it gives up, the queue clears, and you try again
later. [Note 05](./05-changing-tables-safely.md) covers schema changes in full.

## Seeing who is blocking whom

Save this somewhere. When "everything is stuck", it finds the cause:

```sql
SELECT waiting.pid                              AS waiting,
       left(waiting.query, 60)                  AS wants,
       blocking.pid                             AS blocked_by,
       blocking.state,
       now() - blocking.xact_start              AS open_for,
       left(blocking.query, 60)                 AS last_query
FROM pg_stat_activity AS waiting
JOIN LATERAL unnest(pg_blocking_pids(waiting.pid)) AS b(pid) ON true
JOIN pg_stat_activity AS blocking ON blocking.pid = b.pid;
```

If `state` is `idle in transaction`, some program ran `BEGIN` and forgot about it. You can stop a
query with `pg_cancel_backend(pid)`, and close the whole connection with
`pg_terminate_backend(pid)`. Look at what it is first, because it could be a backup.

## Locking something that isn't a row

Sometimes the thing to protect isn't in a table, such as "only one server may run the nightly
report". An **advisory lock** is a lock on a number you choose:

```sql
SELECT pg_try_advisory_lock(42);     -- true: you have it. false: someone else does
```

It's released when the connection closes, so a crashed server can't hold it forever. Be careful
with a connection pooler such as PgBouncer in transaction mode: the connection isn't yours for
long, so use `pg_try_advisory_xact_lock` inside a transaction.

## Pitfalls

- **No `lock_timeout` on migrations.**
- **`FOR UPDATE` with a join** locks the rows of **every** table in it. Say which one you mean:
  `FOR UPDATE OF orders`.
- **Holding a lock while calling another service.**
- **Updating one busy row from every request**, such as a global view counter. Everyone queues for
  it. Insert a row per event and add them up later.

## Cheat sheet

```
FOR UPDATE                lock these rows until I commit
FOR UPDATE NOWAIT         fail at once if they're taken
FOR UPDATE SKIP LOCKED    take the free ones: a job queue
40P01                     deadlock: lock in a fixed order, and retry
55P03                     gave up waiting (lock_timeout)
SET lock_timeout = '2s'   before every schema change
pg_blocking_pids(pid)     who is in the way
```

---

[← 02. Transactions and isolation](./02-transactions-and-isolation.md) · [22 index](./README.md) · **Next:** [04. Connection pools](./04-connection-pools.md) →
