# 15b. PostgreSQL + Prisma (SQL Path)

> Tables, foreign keys, joins, transactions — then a typed client that writes
> the SQL for you.

## Notes

| # | Note | Covers |
|---|------|--------|
| 01 | [SQL Basics](./01-sql-basics.md) | `SELECT`, `INSERT`, `UPDATE`, `DELETE`, parameters |
| 02 | [Tables, Relationships & Joins](./02-tables-relationships-joins.md) | DDL, constraints, FK, `JOIN`, transactions, indexes |
| 03 | [Setting Up PostgreSQL](./03-setting-up-postgresql.md) | local, Docker, hosted, `psql`, connection strings |
| 04 | [Prisma Schema & Migrations](./04-prisma-schema-and-migrations.md) | `schema.prisma`, `migrate dev/deploy`, `generate` |
| 05 | [CRUD with Prisma Client](./05-crud-with-prisma-client.md) | create / find / update / delete, relations, transactions |

## Verification status — read this first

This is the note set where the distinction between *executed* and *documented*
matters most.

| Area | Verified by running? |
|---|---|
| SQL: `CREATE TABLE`, constraints, `INSERT … RETURNING`, `UPDATE`, `DELETE` | **Yes** — real PostgreSQL 18.6 |
| Constraint violation messages (unique, check, FK, not-null) | **Yes** |
| `JOIN`, `LEFT JOIN` with aggregates, `GROUP BY` | **Yes** |
| Transactions and rollback | **Yes** |
| Indexes and `EXPLAIN` | **Yes** (with a caveat about toy data sizes) |
| Talking to Postgres from Node with `pg` | **Yes** — over the real wire protocol |
| Prisma schema, `migrate`, `generate`, Prisma Client calls | **No** — see below |

The sandbox had no PostgreSQL install, so SQL ran on **PGlite 0.5.14** —
PostgreSQL 18.6 compiled to WebAssembly — and Node connected to it through
`@electric-sql/pglite-socket`, which speaks the actual Postgres wire protocol.
Every SQL transcript below is therefore genuine PostgreSQL output, not a
simulation:

```
PostgreSQL 18.6 (PGlite 0.5.14) on wasm3
```

**Prisma could not run at all.** Its CLI downloads query/schema engines from
`binaries.prisma.sh`, which was blocked, and even `engineType = "client"` needs
the schema engine. So notes 04 and 05 describe Prisma's defined behaviour with
correct, current syntax, and are explicitly *not* presented as captured output.
Verify them on your machine before trusting them in production.

## Version warning

An unpinned `npm install prisma` now gives you **8.0.1**, which does not match
these notes. From version 7, `PrismaClient` needs a driver adapter and the database
URL moves from `schema.prisma` to `prisma.config.ts`; version 8 changes the CLI
again. Pin version 6 while you follow along:

```bash
npm install --save-dev prisma@6
npm install @prisma/client@6
```

The notes target **Prisma 6.19.3**. If you are on 5.x, most of it works. To move to
a newer version later, follow Prisma's
[version 7 upgrade guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7)
first.

## Why bother with raw SQL if you will use Prisma?

Because Prisma is a query builder over SQL, and every leaky abstraction leaks in
the direction of the thing underneath. The errors you will debug most often are
Postgres errors wearing Prisma's clothes:

```
duplicate key value violates unique constraint "users_email_key"
```

That is a Postgres message, surfaced by Prisma as `P2002`. Knowing which is
which is the difference between a five-minute fix and an afternoon.

## Recommended order

01 → 02 → 03 → 04 → 05. Notes 01 and 02 need no software installed — read them
first and run the SQL when you have 03 done.

## Prerequisites

- [Express → 16. Connecting Database to Express](../../Express/16-database-to-express/)
  is the natural sequel
- PostgreSQL 14+ (the output here is 18.6; nothing used is newer than 12)
- Node 18+ and `pg` (8.x) for the driver examples

---

[← Database index](../README.md) · **Next:** [01. SQL Basics](./01-sql-basics.md) →
