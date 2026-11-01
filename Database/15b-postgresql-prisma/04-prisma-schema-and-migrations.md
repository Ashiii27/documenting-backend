# 04. Prisma Schema & Migrations

> One file describes your database; a CLI turns it into SQL migrations and a
> typed client.

> ## ⚠️ Not executed here
> Prisma's CLI could not run in the build sandbox: it downloads query and schema
> engines from `binaries.prisma.sh`, which was blocked, and even
> `engineType = "client"` needs the schema engine. Everything below is Prisma's
> **documented** behaviour with current 6.x syntax — it is *not* captured
> output. Run it yourself before relying on the exact flags.
>
> **Pin the version:** `npm view prisma version` currently returns
> `8.0.0-rc.29` (a release candidate whose CLI changed). Use `prisma@6` /
> `@prisma/client@6` — this note targets **6.19.3**.

## Install

```bash
npm install --save-dev prisma@6
npm install @prisma/client@6
npx prisma init --datasource-provider postgresql
```

`prisma init` creates:

```
prisma/schema.prisma     ← the source of truth
.env                     ← DATABASE_URL (git-ignored)
```

Add `@prisma/client` as a **runtime** dependency — your app imports it.

## The schema file

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id        Int      @id @default(autoincrement())
  email     String   @unique
  name      String?
  posts     Post[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@map("users")
}

model Post {
  id       Int    @id @default(autoincrement())
  title    String
  views    Int    @default(0)
  author   User   @relation(fields: [authorId], references: [id], onDelete: Cascade)
  authorId Int

  @@index([authorId])
  @@map("posts")
}
```

Read it as a description of tables, not objects:

| Prisma | SQL |
|---|---|
| `model User` | `CREATE TABLE "User"` (or `users` with `@@map`) |
| `String` | `TEXT` |
| `Int` | `INTEGER` |
| `String?` | nullable (`name TEXT`) |
| `@id @default(autoincrement())` | `SERIAL PRIMARY KEY` |
| `@unique` | `UNIQUE` |
| `@default(now())` | `DEFAULT now()` |
| `@updatedAt` | maintained by Prisma Client, not by the DB |
| `@relation(...)` | `REFERENCES` + the scalar FK column |
| `Post[]` | virtual — no column; the back-relation |

### Types worth knowing

| Prisma | Postgres | Note |
|---|---|---|
| `String` | `TEXT` | `@db.VarChar(120)` to constrain |
| `Int` | `INTEGER` | `BigInt` for > 2^31 |
| `Float` | `DOUBLE PRECISION` | not for money |
| `Decimal` | `NUMERIC` | `@db.Decimal(10, 2)` for money |
| `Boolean` | `BOOLEAN` | |
| `DateTime` | `TIMESTAMPTZ` | always UTC in JS |
| `Json` | `JSONB` | |
| `Bytes` | `BYTEA` | |
| `Enum` | a real Postgres enum type | |

### Relations

```prisma
model Post {
  author   User @relation(fields: [authorId], references: [id])
  authorId Int
}
```

The rule that trips people up: **the foreign key must be a scalar field you
declare**. `fields: [authorId]` names the column; `references: [id]` names the
target. The other side gets `posts Post[]` with no annotation.

Many-to-many is implicit — Prisma creates the join table:

```prisma
model Post { tags Tag[] }
model Tag  { posts Post[] }
```

Use an explicit join model when the relationship carries data (`role` on a
membership):

```prisma
model PostTag {
  postId Int
  tagId  Int
  addedAt DateTime @default(now())
  post Post @relation(fields: [postId], references: [id])
  tag  Tag  @relation(fields: [tagId],  references: [id])
  @@id([postId, tagId])
}
```

## Migrations — the core workflow

```bash
npx prisma migrate dev --name add_priority
```

What it does, in order:

1. compares `schema.prisma` to the migration history
2. generates a new SQL file in `prisma/migrations/<timestamp>_add_priority/`
3. applies it to your **shadow database** first to check it
4. applies it to your dev database
5. regenerates the client

The generated SQL is plain, readable Postgres — commit it and review it:

```sql
-- prisma/migrations/20261101120000_add_priority/migration.sql
ALTER TABLE "posts" ADD COLUMN "priority" TEXT NOT NULL DEFAULT 'normal';
```

| Command | Use it for | Touches data? |
|---|---|---|
| `migrate dev --name x` | development: create + apply | may reset if drift detected |
| `migrate deploy` | production/CI: apply pending migrations only | no resets, no prompts |
| `migrate status` | what is pending | no |
| `migrate reset` | drop everything, replay all migrations | **destroys data** |
| `db push` | prototype: sync schema without migration files | no history |
| `db pull` | introspect an existing database into a schema | no |

**`migrate deploy` never resets and never generates.** That is why production
pipelines use it, and why `migrate dev` must never run there.

### The shadow database

`migrate dev` needs a second, empty database to replay migrations against. It
creates and drops one automatically **if your user has `CREATEDB`**. On hosted
providers this is the #1 migration error:

```
Error: P3014 Prisma Migrate could not create the shadow database.
```

Fixes, in order of preference: use a provider that allows it (Neon and Supabase
do), grant `CREATEDB`, or set `shadowDatabaseUrl` to a second database you
control.

### Drift

Drift = the real database does not match the migration history (someone ran
manual SQL, or used `db push`). Prisma warns and, in dev, offers to reset.
Production answer: never edit a database by hand; if you must, write the change
as a migration.

## `generate`

```bash
npx prisma generate
```

Regenerates `@prisma/client` from the schema: types, query methods, relation
names. It runs automatically after `migrate dev`, and belongs in `postinstall`
so deploys do not ship a stale client:

```json
{ "scripts": { "postinstall": "prisma generate" } }
```

A stale client produces the confusing error where a column exists in the
database but `prisma.user.create({ data: { newField } })` says the field does
not exist.

## Seeding

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}
```

```json
// package.json
{ "prisma": { "seed": "node prisma/seed.mjs" } }
```

```js
// prisma/seed.mjs
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

await prisma.post.deleteMany();
await prisma.user.deleteMany();
await prisma.user.create({
  data: {
    email: 'ada@x.io',
    name: 'Ada',
    posts: { create: [{ title: 'hello', views: 100 }, { title: 'world', views: 65 }] },
  },
});
await prisma.$disconnect();
```

Run with `npx prisma db seed`. Nested `create` inside `create` is how you insert
a parent and its children in one call — and it is transactional.

## Editing the schema safely

| Change | Migration risk |
|---|---|
| add a nullable column | safe |
| add a `NOT NULL` column **with a default** | safe (Postgres 11+) |
| add a `NOT NULL` column without a default on a populated table | fails |
| rename a column | Prisma sees drop + add → **data loss**; rename in SQL by hand |
| change a type (`TEXT` → `INT`) | needs `USING`, edit the generated SQL |
| add a `UNIQUE` index | fails if duplicates exist — clean data first |

Always read the generated `migration.sql` before committing. Prisma will happily
generate `DROP COLUMN` for something you thought was a rename.

## Where Prisma lives in the app

```
src/
├── db/prisma.mjs          ← one PrismaClient instance
├── models/                ← (or use Prisma directly)
├── services/              ← business logic, transactions
├── controllers/
└── routes/
```

```js
// src/db/prisma.mjs
import { PrismaClient } from '@prisma/client';
const globalForPrisma = globalThis;
export const prisma = globalForPrisma.__prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.__prisma = prisma;
```

Same singleton reasoning as the Mongoose connection
([15/02](../15-mongodb-mongoose/02-connecting-with-mongoose.md)): one client per
process, reused across hot reloads and serverless invocations.

## Pitfalls

- **Running `migrate dev` in production** — it may reset the database.
- **Committing without the `migrations/` folder** — `migrate deploy` then has
  nothing to apply.
- **Fixing drift with `db push`** — leaves no history; the next `migrate dev`
  wants a reset.
- **Renaming fields** — Prisma generates drop+add. Rename in SQL.
- **Forgetting `prisma generate` in CI** — runtime errors about missing fields.
- **`@updatedAt` is client-side** — a raw SQL update will not touch it.
- **One `PrismaClient` per request** — exhausts the connection pool.
- **Version mismatch** — `prisma` and `@prisma/client` must be the same version;
  `npm ls prisma @prisma/client` should show identical numbers.

## Cheat sheet

```
init      npx prisma init --datasource-provider postgresql
schema    generator client { provider = "prisma-client-js" }
          datasource db { provider = "postgresql"  url = env("DATABASE_URL") }

dev       npx prisma migrate dev --name <change>    (creates + applies + generates)
ci/prod   npx prisma migrate deploy                 (applies pending only)
status    npx prisma migrate status
proto     npx prisma db push                        (no history — dev only)
inspect   npx prisma studio                         (GUI)
types     npx prisma generate                       (+ postinstall)

model     id Int @id @default(autoincrement())
          email String @unique · name String?
          createdAt DateTime @default(now()) · updatedAt DateTime @updatedAt
          author User @relation(fields: [authorId], references: [id])
          @@index([authorId])  @@map("posts")

shadow db P3014 → needs CREATEDB or shadowDatabaseUrl
```

---

[← 03. Setting Up PostgreSQL](./03-setting-up-postgresql.md) · [15b index](./README.md) · **Next:** [05. CRUD with Prisma Client](./05-crud-with-prisma-client.md) →
