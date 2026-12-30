# 02. Tables, Relationships & Joins

> Foreign keys, the four join types, and the errors that prove your constraints
> are doing their job.

> **Verification:** all DDL, constraint errors, joins, transactions and index
> output below ran on PostgreSQL 18.6 (PGlite). Messages are verbatim.

## A small, realistic schema

```sql
CREATE TABLE users (
  id    SERIAL PRIMARY KEY,
  name  TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  CONSTRAINT users_name_check CHECK (length(name) >= 2)
);

CREATE TABLE posts (
  id      SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title   TEXT NOT NULL,
  views   INT NOT NULL DEFAULT 0,
  CONSTRAINT posts_views_check CHECK (views >= 0)
);
```

Three relationships to recognise:

```
one-to-many       users 1 ──── * posts        (posts.user_id)
many-to-many      posts * ──── * tags         (join table: post_tags)
one-to-one        users 1 ──── 1 profiles     (unique FK on profiles.user_id)
```

Many-to-many always needs a join table — it is not an optional implementation
detail:

```sql
CREATE TABLE tags (
  id    SERIAL PRIMARY KEY,
  label TEXT NOT NULL UNIQUE
);

CREATE TABLE post_tags (
  post_id INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  tag_id  INT NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);
```

The composite primary key is what makes "this tag is already on this post" a
database-level guarantee.

All four tables together. A line that splits into three at one end means "many":

```mermaid
erDiagram
  users ||--o{ posts : "writes"
  posts ||--o{ post_tags : "has"
  tags ||--o{ post_tags : "is used in"
  users {
    int id PK
    text name
    text email UK
  }
  posts {
    int id PK
    int user_id FK
    text title
    int views
  }
  post_tags {
    int post_id PK, FK
    int tag_id PK, FK
  }
  tags {
    int id PK
    text label UK
  }
```

## Constraint errors you will actually see

These are the four you will hit in the first week, verbatim:

```
duplicate key value violates unique constraint "users_email_key"
violates check constraint "users_name_check"
violates foreign key constraint "posts_user_id_fkey"
null value in column "name" of relation "users" violates not-null constraint
```

Read them as design feedback:

| Error | Means | Usual fix |
|---|---|---|
| unique violation | two writers tried the same value | handle it → HTTP **409** |
| check violation | a rule you wrote was broken | validate earlier → **422** |
| foreign key violation | pointing at a row that does not exist | validate the reference → **422**/400 |
| not-null violation | a required field was omitted | validate the body → **422** |

In Postgres they arrive as a **SQLSTATE code** you can switch on:

| Code | Meaning |
|---|---|
| `23505` | unique violation |
| `23503` | foreign key violation |
| `23514` | check violation |
| `23502` | not-null violation |
| `40001` | serialization failure (retry) |
| `42P01` | undefined table |

That is exactly the mapping the service layer does in
[Express 16/03](../../Express/16-database-to-express/03-service-layer.md).

## `ON DELETE` — what happens to children

```sql
user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE
```

| Clause | On parent delete |
|---|---|
| `RESTRICT` (default) | refuse the delete |
| `CASCADE` | delete the children too |
| `SET NULL` | orphan them deliberately (column must be nullable) |
| `SET DEFAULT` | reset to the column default |
| `NO ACTION` | like `RESTRICT`, checked at end of statement |

Choosing `CASCADE` for posts-on-user-delete is normal. Choosing it for
"invoices referencing a customer" deletes your accounting history — use
`RESTRICT` and soft-delete the customer instead.

## JOINs

Given three users and three posts:

```sql
SELECT u.name, p.title
FROM users u
JOIN posts p ON p.user_id = u.id
ORDER BY u.name;
```

| Join | Keeps |
|---|---|
| `INNER JOIN` / `JOIN` | rows with a match on both sides |
| `LEFT JOIN` | all left rows, `NULL`s where the right has no match |
| `RIGHT JOIN` | mirror of left |
| `FULL OUTER JOIN` | everything from both sides |
| `CROSS JOIN` | every combination (rarely wanted, occasionally useful) |

The one you need to internalise is `LEFT JOIN` because it is how "zero" is
expressed in SQL. Measured output:

```sql
SELECT u.name, COUNT(p.id) AS posts, COALESCE(SUM(p.views), 0) AS views
FROM users u
LEFT JOIN posts p ON p.user_id = u.id
GROUP BY u.id, u.name
ORDER BY u.name;
```

```
 name  | posts | views
-------+-------+-------
 Ada   |     2 |   165
 Alan  |     0 |     0
 Grace |     1 |   300
```

Two subtleties visible in that result:

1. **`COUNT(p.id)`, not `COUNT(*)`.** With `LEFT JOIN`, `COUNT(*)` counts the
   NULL-padded row and reports `1` for Alan. Counting a column skips NULLs.
2. **`COALESCE(SUM(...), 0)`.** `SUM` over no matching rows is `NULL`.

Get either wrong and your "user has 0 posts" shows up as `1` or `null`.

### Joins vs N+1

```js
// N+1: 1 + 50 queries
const posts = await pool.query('SELECT * FROM posts LIMIT 50');
for (const p of posts.rows) {
  p.author = (await pool.query('SELECT * FROM users WHERE id = $1', [p.user_id])).rows[0];
}

// 1 query
const { rows } = await pool.query(`
  SELECT p.*, u.name AS author_name
  FROM posts p JOIN users u ON u.id = p.user_id
  LIMIT 50
`);
```

The join is one round trip; the loop is fifty. Same data, ~50× the latency.
This is the same lesson `populate` teaches on the document side
([15/07](../15-mongodb-mongoose/07-populate.md)), except here the database does
it in one plan.

## Normalisation, in three sentences

Store each fact once, in the table that owns it. Reference other facts by id
rather than copying them. Denormalise deliberately, for read performance, with
a plan to keep the copy current.

| Normal form | Rule of thumb |
|---|---|
| 1NF | no repeating groups / no comma-separated lists in a column |
| 2NF | every non-key column depends on the whole key |
| 3NF | no non-key column depends on another non-key column |

Most application schemas are 3NF plus a few deliberate denormalisations
(`post_count` on a user, for instance).

## Indexes

```sql
CREATE INDEX idx_posts_user_id ON posts (user_id);
CREATE UNIQUE INDEX idx_users_email ON users (email);   -- UNIQUE already does this
CREATE INDEX idx_posts_title_lower ON posts (lower(title));
```

Index the columns you filter and join on. Foreign keys are **not** automatically
indexed in Postgres (unlike MySQL) — if you join or delete by `user_id`
routinely, index it.

Check with `EXPLAIN`:

```sql
EXPLAIN SELECT * FROM posts WHERE user_id = 1;
```

At toy data sizes you will see:

```
Seq Scan on posts  (cost=0.00..1.03 rows=3 width=…)
```

A sequential scan on a 3-row table is *correct* — the planner is right that
reading three rows is cheaper than an index lookup. Do not conclude "indexes do
nothing" from a toy table; test with realistic volume (`EXPLAIN ANALYZE` plus
thousands of rows, or `SET enable_seqscan = off` to compare).

## Transactions

```js
const client = await pool.connect();
try {
  await client.query('BEGIN');
  await client.query('UPDATE accounts SET balance = balance - 100 WHERE id = 1');
  await client.query('UPDATE accounts SET balance = balance + 100 WHERE id = 2');
  await client.query('COMMIT');
} catch (err) {
  await client.query('ROLLBACK');
  throw err;
} finally {
  client.release();          // never forget: the pool has a fixed size
}
```

Rollback was verified: with two rows committed, a transaction that inserted a
third row and then failed left the table at **2** rows — not 3.

Rules:

- `BEGIN`/`COMMIT` must run on the **same client**, not on `pool.query` (which
  may hand you a different connection each time)
- always `release()` in `finally`, or the pool drains and requests hang
- keep transactions short; long ones hold locks and block other writers
- serialisation failures (`40001`) are normal under concurrency — retry them

## Pitfalls

- **`COUNT(*)` after a `LEFT JOIN`** — counts NULL-padded rows. Count a column.
- **Forgetting `GROUP BY` columns** — Postgres errors (some databases do not,
  and silently pick a row).
- **Joining on a non-indexed column** at scale.
- **Missing `ON DELETE` policy** — the delete fails at 3 a.m. with a FK error.
- **Implicit casts killing indexes** — `WHERE id = '42'` is fine, but
  `WHERE created_at::date = '2026-01-01'` is not index-usable; compare ranges
  instead.
- **N+1 loops** — the most common performance bug in ORM-era code.
- **`SELECT *` across a join** — duplicate column names silently overwrite each
  other in the result object.

## Cheat sheet

```
relationships  one-to-many: child.fk REFERENCES parent(id)
               many-to-many: join table with composite PRIMARY KEY
               one-to-one: UNIQUE fk

ON DELETE      RESTRICT (default) · CASCADE · SET NULL

joins          JOIN · LEFT JOIN (+ COUNT(col), COALESCE(SUM,0)) · FULL · CROSS

sqlstate       23505 unique → 409 · 23503 fk → 422 · 23514 check → 422
               23502 not-null → 422 · 40001 serialization → retry

transactions   client = await pool.connect(); BEGIN … COMMIT/ROLLBACK; release()

indexes        CREATE INDEX ON t (col) · foreign keys are NOT auto-indexed
explain        EXPLAIN ANALYZE SELECT …   (Seq Scan on 3 rows is fine)
```

---

[← 01. SQL Basics](./01-sql-basics.md) · [15b index](./README.md) · **Next:** [03. Setting Up PostgreSQL](./03-setting-up-postgresql.md) →
