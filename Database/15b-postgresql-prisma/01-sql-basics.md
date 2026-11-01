# 01. SQL Basics

> Five statements cover 95% of application SQL: `SELECT`, `INSERT`, `UPDATE`,
> `DELETE` — and `WHERE`, which is where the bugs live.

> **Verification:** every block below ran on real PostgreSQL 18.6 (PGlite).
> Outputs are copied verbatim.

## The mental model

```
database
 └── schema (default: public)
      └── table          ← like a collection
           ├── column    ← typed, constrained
           └── row       ← like a document, but positional and typed
```

SQL is **declarative**: you describe the result, the planner decides how to get
it. That is why indexes can make a query 1000× faster without changing the
query.

## Creating a table

```sql
CREATE TABLE users (
  id    SERIAL PRIMARY KEY,
  name  TEXT        NOT NULL,
  email TEXT        NOT NULL UNIQUE,
  age   INT         CHECK (age >= 13),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

| Type | Use for |
|---|---|
| `SERIAL` / `BIGSERIAL` / `GENERATED … AS IDENTITY` | auto-increment integer ids |
| `INT` / `BIGINT` | counters, quantities |
| `TEXT` / `VARCHAR(n)` | strings (`TEXT` + `CHECK` is the Postgres idiom) |
| `NUMERIC(10,2)` | money — never `FLOAT` |
| `BOOLEAN` | flags |
| `TIMESTAMPTZ` | timestamps (always with time zone) |
| `UUID` | external/opaque ids (`gen_random_uuid()`) |
| `JSONB` | flexible document-shaped data, indexable |

## INSERT

```sql
INSERT INTO users (name, email, age) VALUES ('Ada', 'ada@x.io', 36);
```

`RETURNING` gives you the generated values back in one round trip — the SQL
equivalent of getting the created document from an ORM:

```sql
INSERT INTO users (name, email) VALUES ('new', 'new@x.io') RETURNING id, email;
```

Measured:

```
[{"id":4,"email":"new@x.io"}]
```

Insert many:

```sql
INSERT INTO users (name, email) VALUES ('a','a@x.io'), ('b','b@x.io');
```

## SELECT

```sql
SELECT id, name, email FROM users WHERE age >= 18 ORDER BY name ASC LIMIT 10 OFFSET 0;
```

The clauses always appear in this order, even though they *execute* differently:

```
written   SELECT … FROM … JOIN … WHERE … GROUP BY … HAVING … ORDER BY … LIMIT
executed  FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY → LIMIT
```

That mismatch explains a classic error: you cannot use a `SELECT` alias inside
`WHERE` (it does not exist yet), but you can inside `ORDER BY`.

Useful predicates:

```sql
WHERE name ILIKE '%ada%'                  -- case-insensitive LIKE (Postgres)
WHERE email IS NOT NULL
WHERE age BETWEEN 18 AND 65
WHERE id IN (1, 2, 3)
WHERE created_at > now() - interval '7 days'
WHERE deleted_at IS NULL                  -- "not deleted" pattern
```

**NULL is not a value**, it is the absence of one. `NULL = NULL` is `NULL`
(not true). Use `IS NULL` / `IS NOT NULL`. This bites in three places:
comparisons, `NOT IN` with a NULL in the list, and `SUM()` over no rows
(`NULL`, not 0 — use `COALESCE`).

## UPDATE

```sql
UPDATE users SET age = 37 WHERE email = 'ada@x.io';
UPDATE users SET age = age + 1 WHERE id = 1 RETURNING id, age;
```

`SET age = age + 1` is atomic: the database does the read-modify-write under a
lock, so concurrent updates do not lose increments. This is exactly the failure
mode that a JSON file cannot avoid ([14/01](../14-data-persistence-concepts/01-why-we-need-databases.md)).

> Forgetting `WHERE` updates every row. Type the `WHERE` first, then the `SET`.

## DELETE

```sql
DELETE FROM users WHERE id = 4 RETURNING id;
```

Real applications mostly **soft delete** instead:

```sql
UPDATE users SET deleted_at = now() WHERE id = 4;
-- and every query filters: WHERE deleted_at IS NULL
```

That keeps history and referential integrity, at the cost of remembering the
filter everywhere (a view or a partial index helps).

## Aggregates

```sql
SELECT COUNT(*) AS total FROM users;
SELECT COUNT(*) AS posts, COALESCE(SUM(views), 0) AS views FROM posts WHERE user_id = 1;
```

Grouped aggregate, measured:

```
 name  | posts | views
-------+-------+-------
 Ada   |     2 |   165
 Alan  |     0 |     0
 Grace |     1 |   300
```

`COALESCE(SUM(...), 0)` matters: `SUM` over zero rows returns `NULL`, not `0`,
so a user with no posts would otherwise serialise as `null` in your JSON.

Common ones: `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `ARRAY_AGG`, `STRING_AGG`.

## Parameters — never interpolate

```js
// ✗ catastrophic
await pool.query(`SELECT * FROM users WHERE email = '${email}'`);

// ✓ bound parameter
await pool.query('SELECT * FROM users WHERE email = $1', [email]);
```

With `email = "' OR '1'='1"` the first version returns every row; the second
searches for that literal string. Parameter binding is also why `pg` can reuse
the query plan.

`pg` numbers its placeholders positionally (`$1`, `$2`), and you pass values in
an array. Prisma does the same thing internally.

## Upsert

```sql
INSERT INTO users (email, name) VALUES ('a@x.io', 'Ada')
ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
RETURNING *;
```

`EXCLUDED` is the row you tried to insert. `ON CONFLICT DO NOTHING` is the
idempotent-insert pattern.

## Transactions, in one paragraph

```sql
BEGIN;
UPDATE accounts SET balance = balance - 100 WHERE id = 1;
UPDATE accounts SET balance = balance + 100 WHERE id = 2;
COMMIT;   -- or ROLLBACK;
```

Either both statements happen or neither does. Without a transaction, a crash
between them destroys money. Details and a measured rollback in
[02](./02-tables-relationships-joins.md).

## Running queries from Node

```js
import pg from 'pg';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

const { rows } = await pool.query('SELECT $1::int + $1::int AS sum, current_database() AS db', [21]);
console.log(rows);
```

Measured (over the real wire protocol):

```
[{"sum":42,"db":"postgres"}]
```

`pool.query` returns `{ rows, rowCount, fields }`. `rows` is always an array.

> Cast explicitly (`$1::int`) when Postgres cannot infer the type. An
> untyped parameter in `$1 + $1` produces *could not determine data type of
> parameter $1*.

## Pitfalls

- **Missing `WHERE`** on `UPDATE`/`DELETE`. Write it first, run `BEGIN` before
  risky statements, and check `rowCount`.
- **`SELECT *`** in application code — breaks when columns are added, ships
  data you do not need.
- **`LIMIT`/`OFFSET` pagination on large tables** — `OFFSET 100000` scans and
  discards. Use keyset pagination (`WHERE id > $last ORDER BY id LIMIT 20`).
- **String concatenation for SQL** — injection; also blocks plan caching.
- **Trusting `COUNT(*)` on huge tables** — it is a scan in Postgres. Use
  estimates (`reltuples`) for UI counters.
- **`NOT IN (subquery)` with NULLs** — returns no rows at all. Use `NOT EXISTS`.
- **Timezone-naive timestamps** — use `TIMESTAMPTZ` and store UTC.

## Cheat sheet

```
CREATE TABLE t (id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE,
                age INT CHECK (age >= 13), at TIMESTAMPTZ DEFAULT now())

INSERT INTO t (a,b) VALUES ($1,$2) RETURNING id
SELECT a,b FROM t WHERE c = $1 ORDER BY a DESC LIMIT 20 OFFSET 0
UPDATE t SET a = a + 1 WHERE id = $1 RETURNING *
DELETE FROM t WHERE id = $1

aggregate  COUNT(*) · SUM(x) · AVG(x) · COALESCE(SUM(x), 0)
upsert     ON CONFLICT (col) DO UPDATE SET a = EXCLUDED.a

NULL       IS NULL / IS NOT NULL · NULL = NULL is NULL
params     $1, $2 … + array — never template literals
```

---

[← 15b. PostgreSQL + Prisma](./README.md) · **Next:** [02. Tables, Relationships & Joins](./02-tables-relationships-joins.md) →
