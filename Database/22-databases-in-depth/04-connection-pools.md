# 04. Connection Pools

> The API is frozen, the database is nearly idle, and nothing is in the logs. It's usually the
> pool.

> **Verification:** the comparison below comes from [`examples/pool.py`](./examples/pool.py) on
> PostgreSQL 17.

## Why pools exist

Opening a database connection is slow: a network connection, encryption, a password check, and a
new process on the PostgreSQL server that uses several megabytes of memory. Doing that for every
request would waste most of your time.

So the app opens a few connections once and shares them:

```mermaid
flowchart LR
  w["15 requests<br/>waiting"] -.-> r
  r["5 requests<br/>being served"] -->|"borrow"| p["pool<br/>5 connections"]
  p -->|"give back"| r
  p <--> db[("PostgreSQL")]
```

If all five are in use, the next request waits. That's the design working. It becomes a problem
when connections come back slowly.

## The mistake, measured

Twenty people check out at once. The pool has five connections, a request gives up after waiting
one second, and the payment provider takes half a second to answer.

```python
def holding_the_connection(pool):
    with pool.connection() as db:
        db.execute("SELECT 1")
        call_payment_provider()      # the connection sits idle, and nobody else can use it
        db.execute("SELECT 1")

def giving_it_back_first(pool):
    with pool.connection() as db:
        db.execute("SELECT 1")
    call_payment_provider()
    with pool.connection() as db:
        db.execute("SELECT 1")
```

```
holding_the_connection   1.8s  {'ok': 15, 'no connection in time': 5}
giving_it_back_first     0.9s  {'ok': 20}
```

Same work, same pool, same database. In the first version five customers got an error, while the
database had almost nothing to do. The exact number depends on timing: a second run failed nine.

It gets worse on a bad day. If the provider slows from half a second to ten, every connection is
stuck waiting for it, and pages that have nothing to do with payments stop working too.

> **Hold a connection only while you're talking to the database.**

Giving it back means the work is now two transactions, so ask what happens if the program dies
between them. The usual answer is to save the order as `pending` first, call the provider, then
mark it `paid`, and have a job that checks on orders stuck in `pending`.

## How big should the pool be?

Smaller than you'd think. A useful formula:

```
connections needed = requests per second × seconds each one holds a connection

200 requests per second × 0.02 s = 4 connections
```

Start at around 10 per server and measure. If queries are slow, a bigger pool usually makes it
worse, because more of them compete for the same CPU and disk.

### Do the multiplication

PostgreSQL allows 100 connections by default. Each copy of your app has **its own** pool:

```
4 servers × 2 processes × pool of 20 = 160 connections     ← over the limit
```

Everything works until the day you scale up or deploy, when old and new copies run side by side.
Then you see:

```
FATAL: sorry, too many clients already
```

Count the workers, scheduled jobs, migrations and your own `psql` session as well.

### Many small servers, or serverless

Serverless functions can start hundreds of copies, each wanting a connection. Put a **pooler**
such as PgBouncer in between. It accepts thousands of connections and shares a few real ones. Most
hosted databases offer one.

In its usual *transaction* mode, you may get a different real connection for every transaction. So
anything that lives longer than a transaction stops working as you'd expect: `SET`, session
advisory locks, `LISTEN`, and temporary tables.

## Settings to change

| Setting | Why | Reasonable start |
|---|---|---|
| Maximum size | the default may be too small, or unlimited | 10 |
| How long to wait for a connection | so requests fail quickly and don't pile up | 2 to 5 s |
| Maximum age of a connection | so they move to a new database after a failover | 30 min |
| Query timeout | one bad query shouldn't hold a connection for an hour | 5 to 30 s |

Defaults differ, and some will surprise you:

| Library | Maximum size by default | Wait for a free one by default |
|---|---|---|
| Node `pg` | 10 | **forever** |
| Python SQLAlchemy | 5, plus 10 extra when busy | 30 s |
| Go `database/sql` | **unlimited** | as long as your context allows |
| Java HikariCP | 10 | 30 s |
| C# Npgsql | 100 | 15 s |

These come from each library's documentation and can change between versions, so check yours. The
Node one explains many "the API hangs with no error" reports: the pool is empty and every request
waits politely for ever.

```js
// Node
const pool = new Pool({ max: 10, connectionTimeoutMillis: 3000, maxLifetimeSeconds: 1800 });
```

```go
// Go
db.SetMaxOpenConns(10)
db.SetMaxIdleConns(10) // the default is 2, so connections are constantly closed and reopened
db.SetConnMaxLifetime(30 * time.Minute)
```

## Finding a leak

A **leak** is a connection that's borrowed and never returned, usually because an error skipped
the line that returns it. The pattern: fine after a restart, then slower and slower, then frozen.

```js
const db = await pool.connect();
const { rows } = await db.query(sql);     // throws…
db.release();                             // …so this never runs
```

Always return it in a `finally` block (Node, Java), `with` (Python), `defer` (Go) or `using` (C#).

To see what the connections are doing:

```sql
SELECT state, count(*), max(now() - state_change) AS longest
FROM pg_stat_activity
WHERE datname = current_database()
GROUP BY state;
```

Many `idle in transaction` means your code is holding them. Many `active` means slow queries. Your
pool library can also report how many requests are waiting. Put that number on a dashboard: it
rises **before** users start to notice.

## Pitfalls

- **Creating a pool inside a request handler.** One pool per process, made at startup.
- **A nested borrow:** holding one connection while asking the pool for a second. With enough
  requests, everyone holds one and waits for another, and nothing ever moves.
- **Making the pool bigger** as the first response to slowness.
- **A health check that needs a connection.** When the pool is full it fails, your servers get
  restarted, and the outage gets worse.

## Cheat sheet

```
needed = requests/second × seconds held
total  = servers × processes × pool size  <  max_connections (100)

hold a connection only while talking to the database
always give it back: finally / with / defer / using
always set: max size, wait timeout, query timeout, maximum age

frozen API + idle database  → pool is empty: slow outside call, or a leak
```

---

[← 03. Locks and deadlocks](./03-locks-and-deadlocks.md) · [22 index](./README.md) · **Next:** [05. Changing tables safely](./05-changing-tables-safely.md) →
