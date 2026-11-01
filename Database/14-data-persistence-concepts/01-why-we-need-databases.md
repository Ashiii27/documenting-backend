# 01. Why We Need Databases

> A file on disk already persists data. So why does every production service
> end up with a database?

## The honest starting point

For a lot of things, a file *is* the right answer:

| Situation | Use a file |
|---|---|
| Config (`package.json`, `.env`) | Yes |
| Build artefacts, caches, logs | Yes |
| A CLI tool remembering last state | Yes |
| One process, one writer, no concurrent readers | Yes |
| Human-edited data | Yes |

The moment two things can write at once, or you need to ask a question the file
format cannot answer cheaply, the file stops being a database and becomes a
liability.

## What a database actually provides

### 1. Durability on purpose

`fs.writeFile` gives you no guarantees about *when* bytes hit the disk. Power
loss after the write call but before the OS flushes can leave you with a
truncated file. Databases use write-ahead logging: they record intent, flush
that, and only then mutate the main structure. If the process dies mid-write,
recovery replays or discards the log. You never see a half-written row.

### 2. Concurrency without lost updates

This is the one that bites first. Here is a JSON file used as a counter, with
three concurrent callers doing the classic read-modify-write:

```js
async function incrementFile() {
  const { value } = JSON.parse(await readFile('counter.json', 'utf8'));
  await delay(50);                          // any await between read and write
  await writeFile('counter.json', JSON.stringify({ value: value + 1 }));
}

await Promise.all([incrementFile(), incrementFile(), incrementFile()]);
```

Measured:

```
file after 3 concurrent increments : 1 (expected 3)
postgres after 3 concurrent increments: 3 (expected 3)
```

Two increments vanished. Every caller read `0`, every caller wrote `1`. Nothing
errored, nothing warned — the data is just gone. This is a **lost update**, and
in a file it is silent and routine.

The Postgres version used a single statement (`SET value = value + 1`), which
the database executes atomically. Even with plain read-modify-write, a database
gives you the tools to fix this (`SELECT … FOR UPDATE`, transactions, optimistic
versioning) — a file gives you nothing.

> This demo ran in one Node process. Across processes it is worse: the file can
> be *corrupted*, not merely stale, because two writers interleave at the byte
> level.

### 3. Querying without loading everything

A file forces you to load and filter in application code — `O(n)` on every
request. A database maintains indexes, so `WHERE email = $1` is a lookup, not a
scan. The difference is invisible at 100 rows and fatal at 10 million.

### 4. Constraints instead of conventions

The most underrated feature. A database refuses to store states your
application considers impossible:

```
duplicate key value violates unique constraint "users_email_key"
violates check constraint "users_name_check"
violates foreign key constraint "posts_user_id_fkey"
null value in column "name" of relation "users" violates not-null constraint
```

Those four lines are real output (topic [15b](../15b-postgresql-prisma/)).
Every one is a bug that would have silently corrupted a file-based store. With
constraints in the schema, an application bug becomes a 500 in development
instead of bad data in production for six months.

Unique indexes also do something application-level checks cannot: they are
correct under concurrency. `if (!await userExists(email)) { await create() }`
has a race window; `UNIQUE` does not.

### 5. The rest of the list

- **Transactions** — all-or-nothing across multiple tables (money moves,
  order + inventory)
- **Access control** — per-user grants, audited access
- **Backups and replication** — a file gets `cp`, a database gets point-in-time
  recovery
- **Scale-out** — connection pooling, replicas, partitioning
- **Ecosystem** — migrations, admin UIs, ORMs, monitoring

## What you pay

Databases are not free:

| Cost | Detail |
|---|---|
| Operational surface | A server to run, back up, upgrade, monitor |
| Schema discipline | Changing shape later means a migration |
| Network latency | A query is a round trip (~0.1–1 ms local, more remote) |
| Cognitive load | Transactions, indexes, isolation levels, N+1 |
| Money | Managed instances cost more than a disk |

This is why SQLite exists: most of the guarantees, none of the server. If your
app is one process on one machine, SQLite is a real database and probably the
right one.

## The decision

```
Do more than one writer touch this data?          ── no ──► file is fine
        │ yes
        ▼
Do you need to query it in more than one way?     ── no ──► key-value store
        │ yes
        ▼
Do the relationships matter (references,
invariants, "never orphan a post")?               ── yes ─► relational DB
        │ no
        ▼
Are documents the natural unit (a post with
its comments, fetched whole)?                     ── yes ─► document DB
```

Notice the question is never "which database is fastest". It is always "what
shape is my data, and who else is writing it".

## Pitfalls

- **"It works in dev"** — a single-user dev machine never triggers concurrency
  bugs. Test with load, or design for concurrency from the start.
- **Using the production database as a queue** — polling a table for work is a
  trap at scale; use a real queue (or at least `SKIP LOCKED`).
- **Storing money in a float** — use `NUMERIC`/`DECIMAL` (Postgres) or integer
  minor units. `0.1 + 0.2` problems are real and permanent.
- **Trusting the client** — validation in the frontend is UX. Validation in the
  database is correctness. You need both, and they are not the same check.
- **No backup restore test** — an untested backup is a rumour.
- **Modelling in the app and hoping the DB agrees** — if the invariant matters,
  encode it as a constraint.

## Cheat sheet

```
File          → config, logs, caches, single-writer CLI state
SQLite        → embedded relational; mobile, desktop, small services, tests
Postgres      → default general-purpose relational choice
MongoDB       → documents are the unit; evolving shapes; hierarchical data
Redis         → cache, sessions, rate limits, queues — not your system of record

Lost update   → two writers, read-modify-write, silent data loss
Constraints   → UNIQUE / CHECK / NOT NULL / FOREIGN KEY = invariants enforced
                by the only component that sees all writers
Transactions  → all-or-nothing; needed whenever two rows must agree
```

---

[← 14. Data Persistence Concepts](./README.md) · **Next:** [02. SQL vs NoSQL](./02-sql-vs-nosql.md) →
