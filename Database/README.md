# Database

> Everything from "why does my data disappear when the process restarts" to
> "how does an Express handler talk to Postgres through a service layer".

This section covers the persistence layer. It sits between the Express notes
(routing, middleware, REST) and the parts of the curriculum that assume you can
store something and get it back later.

## What is in here

| # | Topic | Folder | Status |
|---|-------|--------|--------|
| 14 | Data Persistence Concepts | [`14-data-persistence-concepts/`](./14-data-persistence-concepts/) | Complete |
| 15 | MongoDB + Mongoose (NoSQL path) | [`15-mongodb-mongoose/`](./15-mongodb-mongoose/) | Complete |
| 15b | PostgreSQL + Prisma (SQL path) | [`15b-postgresql-prisma/`](./15b-postgresql-prisma/) | Complete |
| 22 | Databases in Depth (after either path) | [`22-databases-in-depth/`](./22-databases-in-depth/) | Complete |

The final piece — wiring a database into an Express app (MVC, controllers,
services, validation) — lives in the Express section because it is a web-layer
concern:

- [Express → 16. Connecting Database to Express](../Express/16-database-to-express/)

## Why two database paths?

The curriculum outline lists 15 and 15b joined by "--- OR ---", i.e. pick one.
This repo documents **both**, because they teach different things and the pair
is more useful than either alone:

- The **SQL path (15b)** teaches the relational model: tables, foreign keys,
  joins, transactions, and the fact that the database enforces integrity.
- The **document path (15)** teaches aggregation and the object-document
  mapper: documents, embedding vs referencing, schema-level validation, and
  the populate problem.

Topic [14](./14-data-persistence-concepts/) is the shared on-ramp: what a
database buys you, SQL vs NoSQL, how to choose, and what an ORM/ODM actually
does. Read it before either branch.

## Suggested orders

Straight through the SQL path (most common for Node jobs):

```
14 → 15b (01 SQL basics → 02 joins → 03 setup → 04 Prisma schema → 05 Prisma CRUD) → Express 16
```

Straight through the document path:

```
14 → 15 (01 basics → 02 connect → 03 schemas → 04 CRUD → 05 validation → 06 methods → 07 populate) → Express 16
```

Both, in parallel, comparing as you go:

```
14 → 15b/01 + 15/01 → 15b/02 + 15/03 → 15b/05 + 15/04 → Express 16
```

## Verification status (read this before copying code)

Every note states what was executed and what was not. The short version:

| Claim type | Verified here? | How |
|---|---|---|
| SQL syntax, constraints, joins, transactions | **Yes** | Real PostgreSQL 18.6 (PGlite, wasm) |
| SQL from Node via `pg` | **Yes** | Real Postgres wire protocol |
| Mongoose schemas, casting, validation, virtuals, statics, `toJSON` | **Yes** | Real `mongoose@9.11.4`, no server needed |
| Mongoose driver ops (`save`, `find`, `populate`) | **No** | No MongoDB server available in the build sandbox |
| Prisma schema, migrations, Prisma Client calls | **No** | Prisma's engine download is blocked in the sandbox |

Where something could not be executed, the note says so inline. Do not read a
Prisma transcript in this section as "ran on my machine" — it is documented
defined behaviour, clearly labelled.

## Prerequisites

- Node 18+ (the examples use ESM and top-level `await`)
- For 15b: either Docker, or a local PostgreSQL install, or a hosted instance
  (Neon / Supabase / Railway all have free tiers)
- For 15: either a local `mongod`/Docker, or a MongoDB Atlas free cluster

## Version notes

| Tool | Version used | Note |
|---|---|---|
| PostgreSQL | 18.6 | PGlite 0.5.14 is PostgreSQL compiled to wasm |
| `pg` | 8.x | The classic Node Postgres driver |
| `mongoose` | 9.11.4 | v9 removed several v6/v7 aliases — see topic 15 |
| `prisma` / `@prisma/client` | **6.19.3** | npm `latest` is now 8.0.1 and needs a different setup; pin 6.19.3 |
| `zod` | 4.6.7 | Error objects are `issues[]`, not `errors[]` |
| `joi` | 18.3.1 | Still the most common alternative in Express codebases |

## Where this connects

- [Express → 11. Middleware](../Express/11-middleware/) — the validation
  middleware in topic 16 is an ordinary middleware
- [Express → 12. RESTful API Design](../Express/12-restful-api-design/) — the
  status codes the service layer maps database errors onto
- [JavaScript → 06. Asynchronous JavaScript](../JavaScript/06-async-javascript/)
  — every database call here is a promise

---

**Next:** [14. Data Persistence Concepts](./14-data-persistence-concepts/) →
