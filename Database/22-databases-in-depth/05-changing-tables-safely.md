# 05. Changing Tables Safely

> On your laptop every migration takes a moment. In production the same line can stop the whole
> site, because people are using the table while you change it.

> **Verification:** the timings come from [`examples/migrations.py`](./examples/migrations.py) on
> PostgreSQL 17 with 200,000 rows, while one user kept reading and another kept writing.

## Which changes block people?

"Reader waited" is the longest one simple `SELECT` had to wait:

| Change | Took | Reader waited | Writer waited |
|---|---|---|---|
| Add a column | 63 ms | 49 ms | 67 ms |
| Add a column with a fixed default | 60 ms | 64 ms | 82 ms |
| Add a column with a **random** default | 7,452 ms | **7,395 ms** | **7,418 ms** |
| Change `int` to `bigint` | 5,357 ms | **5,334 ms** | **5,331 ms** |
| `CREATE INDEX` | 5,280 ms | 29 ms | **5,308 ms** |
| `CREATE INDEX CONCURRENTLY` | 6,169 ms | 54 ms | 91 ms |
| Add a `CHECK` | 193 ms | 192 ms | 197 ms |
| Add a `CHECK` as `NOT VALID`, then validate | 383 ms | 43 ms | 52 ms |

That's with 200,000 rows. With 200 million, seconds become hours.

Look at the second and third rows. They're nearly the same line of SQL:

```sql
ALTER TABLE people ADD COLUMN b int  NOT NULL DEFAULT 0;           -- instant
ALTER TABLE people ADD COLUMN c uuid DEFAULT gen_random_uuid();    -- rewrites every row
```

With a fixed default, PostgreSQL notes the value once and applies it when rows are read. A random
default is different for every row, so it has to rewrite the whole table, and **nobody can even
read it** until that's done.

## The safe versions

**Always start with this.** [Note 03](./03-locks-and-deadlocks.md) shows why even an instant change
can block everyone if it has to wait for its lock:

```sql
SET lock_timeout = '2s';
```

**An index:**

```sql
CREATE INDEX CONCURRENTLY orders_customer ON orders (customer_id);
```

A little slower, and nobody is blocked. Two catches: it can't run inside a transaction, and many
migration tools open one for you, so look for the setting that turns it off. And if it fails, it
leaves a broken index behind that you have to drop before trying again.

**A rule on existing data:**

```sql
ALTER TABLE people ADD CONSTRAINT adult CHECK (age > 0) NOT VALID;  -- quick: checks new rows only
ALTER TABLE people VALIDATE CONSTRAINT adult;                       -- slower, blocks nobody
```

Foreign keys work the same way.

**A column that needs a value in every row:** add it empty, fill it in small batches, then add the
rule.

```sql
UPDATE people SET c = gen_random_uuid()
WHERE id IN (SELECT id FROM people WHERE c IS NULL LIMIT 1000);
-- repeat until it changes 0 rows, with a short pause each time
```

One giant `UPDATE` would lock every row it touches until the end, and leave a huge amount of
clean-up for the database.

## Two versions of your code run at once

This is the part that catches good engineers. During a deploy, old and new copies of your app run
side by side for a few minutes. **The table has to suit both.**

Say you rename `name` to `full_name`:

```
migration runs      → the column is now full_name
old code, running   → SELECT name …   ERROR: column "name" does not exist
```

It's a single, instant line of SQL, and it's still an outage. If you then need to roll the code
back, you can't.

The safe way is called **expand and contract**:

| Step | Table | Code |
|---|---|---|
| 1. Expand | add `full_name`, empty | still uses `name` |
| 2. Write both | | writes `name` **and** `full_name` |
| 3. Fill in | copy the old rows, in batches | |
| 4. Switch reading | | reads `full_name`, still writes both |
| 5. Stop writing the old one | | uses only `full_name` |
| 6. Contract | drop `name` | |

Every step is its own deploy, and you can stop or go back after any of them. It looks like a lot of
work for a rename. It is, which is why the most common answer to "can we rename this column?" is
"let's not".

The same steps work for changing a type, splitting a table, or moving to another database.

### Dropping a column

Deploy code that no longer mentions it, wait until every old copy is gone, then drop it. Watch out
for ORMs: many list **every** column they know about in each query, so a column you never use can
still break things when it disappears.

## `SELECT *` breaks during migrations

The first version of the test above crashed with this error:

```
psycopg.errors.FeatureNotSupported: cached plan must not change result type
```

The app had prepared `SELECT * FROM people`, a migration added a column, and the prepared query no
longer matched the table. Naming the columns you want avoids it. This is a good reason not to use
`SELECT *` in application code, along with not sending data you don't need.

## Before you run it in production

1. **Read the SQL**, even if a tool wrote it. Prisma, Django and the rest will happily generate a
   statement that locks the table.
2. **Try it on a copy** with a realistic number of rows, and time it.
3. **Ask what the old code will do** while the new table is live.
4. **Know how you'd undo it.** Dropping a column can't be undone, so take a backup and be sure you
   can restore it.
5. **Keep schema changes and big data changes separate.**
6. **Pick a quiet hour**, and have the "who is blocking whom" query from
   [note 03](./03-locks-and-deadlocks.md) ready.

Some tools check for dangerous statements in your pull requests. Look at
[Squawk](https://squawkhq.com/) for PostgreSQL, or `strong_migrations` if you use Rails.

## Running migrations from many servers

If each copy of your app runs migrations when it starts, ten copies will try at once. Most tools
take a lock to prevent that, but it also means a failed migration stops your app from starting. In
larger systems, run migrations as **one separate step before the deploy**.

## Pitfalls

- **Editing a migration that has already run.** Other databases have the old version. Write a new
  one.
- **Changing the production database by hand** "just this once". The migrations no longer describe
  reality.
- **Trusting a down migration.** It can bring back a column, but not the data that was in it.

## Cheat sheet

```
SET lock_timeout = '2s'                  first line, every time
instant        add a column, empty or with a fixed default
rewrites       random default, most type changes
index          CREATE INDEX CONCURRENTLY
rule           ADD CONSTRAINT … NOT VALID, then VALIDATE
fill data      small batches with pauses
rename, drop   expand → write both → fill → switch → contract

old and new code run together: the table must suit both
```

---

[← 04. Connection pools](./04-connection-pools.md) · [22 index](./README.md) · **Next:** [06. Column types that bite](./06-column-types-that-bite.md) →
