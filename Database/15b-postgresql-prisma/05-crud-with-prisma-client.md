# 05. CRUD with Prisma Client

> `prisma.post.create(...)` instead of SQL — typed, autocompleted, and still
> generating exactly the query you would have written.

> ## ⚠️ Not executed here
> Prisma could not run in the build sandbox (engine downloads blocked, see
> [04](./04-prisma-schema-and-migrations.md)). The API below is Prisma 6
> documented behaviour with correct syntax, **not** captured output. The
> Postgres semantics underneath it *are* verified — the SQL in
> [01](./01-sql-basics.md) and [02](./02-tables-relationships-joins.md) ran for
> real.

## The client

```js
// src/db/prisma.mjs
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis;
export const prisma = globalForPrisma.__prisma ?? new PrismaClient({
  log: ['warn', 'error'],          // add 'query' to see the SQL
});
if (process.env.NODE_ENV !== 'production') globalForPrisma.__prisma = prisma;
```

One instance per process. In a script:

```js
await prisma.$connect();
// …work…
await prisma.$disconnect();
```

A long-running server does not need either — the client connects lazily and
keeps a pool.

## CREATE

```js
const user = await prisma.user.create({
  data: { email: 'ada@x.io', name: 'Ada' },
});
// { id: 1, email: 'ada@x.io', name: 'Ada', createdAt: … }
```

Nested writes insert a parent and children in one transaction:

```js
const user = await prisma.user.create({
  data: {
    email: 'ada@x.io',
    posts: {
      create: [{ title: 'hello', views: 100 }, { title: 'world', views: 65 }],
    },
  },
  include: { posts: true },          // return them too
});
```

Connect an existing related row instead of creating one:

```js
await prisma.post.create({
  data: { title: 'third', author: { connect: { id: 1 } } },
});
// or with the scalar, only if you declared authorId and used the unchecked form:
// data: { title: 'third', authorId: 1 }
```

Bulk insert:

```js
const result = await prisma.post.createMany({
  data: [{ title: 'a' }, { title: 'b' }],
  skipDuplicates: true,
});
// { count: 2 }
```

`createMany` returns a count, not the rows — Postgres `INSERT … RETURNING` is
only used by `create`/`createManyAndReturn` (6.x+).

## READ

```js
// by unique field — throws if missing
const user = await prisma.user.findUnique({ where: { email: 'ada@x.io' } });

// by any field — returns null
const user = await prisma.user.findFirst({ where: { name: 'Ada' } });

// list
const posts = await prisma.post.findMany({
  where: { views: { gte: 50 }, title: { contains: 'wor', mode: 'insensitive' } },
  orderBy: { views: 'desc' },
  take: 20,
  skip: 0,
});
```

`findUnique` vs `findFirst` matters: **`findUnique` only accepts unique fields**
(`@id`, `@unique`) and is the one that can return `null` for "not found" without
a full scan. Use it for id lookups and for upserts.

### Where operators

```js
where: {
  views: { gt: 0, lte: 100, not: 5 },
  title: { startsWith: 'A', contains: 'do', endsWith: 's', mode: 'insensitive' },
  createdAt: { gte: new Date('2026-01-01'), lt: new Date('2027-01-01') },
  author: { email: { endsWith: '@x.io' } },     // filter on a relation
  OR: [{ views: { gt: 200 } }, { title: { contains: 'urgent' } }],
  NOT: { title: 'draft' },
  tags: { some: { label: 'docs' } },            // to-many: some/every/none
}
```

| Need | Operator |
|---|---|
| `IS NULL` | `{ field: null }` |
| `IS NOT NULL` | `{ NOT: { field: null } }` |
| `IN` | `{ field: { in: [1, 2] } }` |
| case-insensitive | `{ mode: 'insensitive' }` (Postgres) |
| relation exists | `{ posts: { some: {} } }` |

## SELECT and INCLUDE

```js
// only these columns
await prisma.user.findMany({ select: { id: true, email: true } });

// all columns + relations
await prisma.user.findMany({ include: { posts: true } });

// nested with options
await prisma.user.findMany({
  include: {
    posts: { where: { views: { gt: 0 } }, orderBy: { views: 'desc' }, take: 3 },
  },
});
```

`select` and `include` are mutually exclusive at the same level (nesting them is
fine). `select` is how you avoid shipping `passwordHash` — the same discipline
as Mongoose's `select`/`toJSON`.

## UPDATE

```js
// by unique field
const user = await prisma.user.update({
  where: { id: 1 },
  data: { name: 'Ada L.' },
});

// partial update of many
const { count } = await prisma.post.updateMany({
  where: { views: { lt: 10 } },
  data: { views: 10 },
});

// atomic numeric operations
await prisma.post.update({
  where: { id: 1 },
  data: { views: { increment: 1 } },     // also decrement, multiply, divide
});

// atomic set-returning
await prisma.post.update({ where: { id: 1 }, data: { views: { set: 0 } } });
```

`update` throws `P2025` if the row does not exist; `updateMany` returns
`{ count: 0 }`. In a controller the first maps to 404:

```js
try {
  const post = await prisma.post.update({ where: { id }, data });
} catch (err) {
  if (err.code === 'P2025') return res.status(404).json({ error: 'post not found' });
}
```

### Upsert

```js
const tag = await prisma.tag.upsert({
  where: { label: 'docs' },
  update: {},
  create: { label: 'docs' },
});
```

One round trip, atomic at the database level — the same guarantee as
`INSERT … ON CONFLICT`. `where` must be a unique field.

> ⚠️ An empty `update: {}` is legal and returns the existing row unchanged. Guard
> against empty PATCH bodies in your validation layer — the same bug that reset
> fields in the Express app in [16/04](../../Express/16-database-to-express/04-data-validation-zod-joi.md).

## DELETE

```js
const post = await prisma.post.delete({ where: { id: 1 } });      // P2025 if missing
const { count } = await prisma.post.deleteMany({ where: { views: 0 } });
await prisma.post.deleteMany();                                   // ⚠️ deletes everything
```

Deletes cascade according to `ON DELETE` in the schema (`onDelete: Cascade` on
the relation). Without it, deleting a user with posts fails at the FK — the same
error SQL gives, wrapped as `P2003`.

## Pagination

```js
// offset — simple, gets slower deep
const page = await prisma.post.findMany({ skip: 40, take: 20, orderBy: { id: 'asc' } });

// cursor — stable and fast
const page = await prisma.post.findMany({
  take: 20,
  skip: 1,                       // skip the cursor row itself
  cursor: { id: lastSeenId },
  orderBy: { id: 'asc' },
});
```

`skip`/`take` compiles to `OFFSET`/`LIMIT`; `cursor` compiles to a `WHERE` on
the ordering column — which is why it stays fast at page 5,000.

## Transactions

Two forms:

```js
// 1. sequential — all or nothing, no shared logic
const [user, post] = await prisma.$transaction([
  prisma.user.create({ data: { email: 'b@x.io' } }),
  prisma.post.create({ data: { title: 'tx', authorId: 1 } }),
]);

// 2. interactive — read, decide, write
await prisma.$transaction(async (tx) => {
  const from = await tx.account.findUnique({ where: { id: 1 } });
  if (from.balance < 100) throw new Error('insufficient funds');
  await tx.account.update({ where: { id: 1 }, data: { balance: { decrement: 100 } } });
  await tx.account.update({ where: { id: 2 }, data: { balance: { increment: 100 } } });
});
```

Rules:

- Inside an interactive transaction, **use `tx`, never `prisma`** — queries on
  `prisma` run outside the transaction and are not rolled back.
- Keep them short; the default timeout is 5 s (`timeout` option to change it).
- Throwing rolls back. Catching the error *inside* the callback does not.

## Error codes

```js
try {
  await prisma.user.create({ data: { email: 'dup@x.io' } });
} catch (err) {
  // PrismaClientKnownRequestError
  console.log(err.code, err.meta);
}
```

| Code | Meaning | HTTP |
|---|---|---|
| `P2002` | unique constraint failed (`meta.target: ['email']`) | **409** |
| `P2025` | record not found (`update`/`delete`) | **404** |
| `P2003` | foreign key constraint failed | **422** |
| `P2000` | value too long for the column | **422** |
| `P2014` | relation violation (required relation would break) | **409** |
| `P1001` | cannot reach the database server | 503 |

This is the mapping the service layer encodes in
[16/03](../../Express/16-database-to-express/03-service-layer.md) — it is the
Prisma-shaped cousin of Postgres's `23505` → 409.

## A controller with Prisma

```js
export const TaskController = {
  async list(req, res) {
    const { limit, offset } = req.validated.query;
    const [items, total] = await Promise.all([
      prisma.task.findMany({ orderBy: { id: 'asc' }, take: limit, skip: offset }),
      prisma.task.count(),
    ]);
    res.json({ data: items, meta: { total, limit, offset } });
  },
  async create(req, res) {
    const task = await prisma.task.create({ data: req.validated.body });
    res.status(201).location(`/api/v1/tasks/${task.id}`).json(task);
  },
  async update(req, res) {
    try {
      const task = await prisma.task.update({
        where: { id: Number(req.params.id) },
        data: req.validated.body,
      });
      res.json(task);
    } catch (err) {
      if (err.code === 'P2025') return res.status(404).json({ error: 'task not found' });
      throw err;
    }
  },
  async destroy(req, res) {
    try {
      await prisma.task.delete({ where: { id: Number(req.params.id) } });
      res.status(204).end();
    } catch (err) {
      if (err.code === 'P2025') return res.status(404).json({ error: 'task not found' });
      throw err;
    }
  },
};
```

## Pitfalls

- **Using `prisma` instead of `tx`** inside an interactive transaction.
- **`findUnique` with a non-unique field** — type error at compile time, or
  `findFirst` needed.
- **Unbounded `findMany()`** — no `take` means the whole table, serialised into
  memory.
- **`createMany` returning no rows** — it returns a count.
- **A new `PrismaClient` per request** — connection exhaustion
  (*too many clients already*).
- **Not handling `P2025`** — a deleted-then-deleted id becomes a 500 instead of
  a 404.
- **N+1 through relations** — `findMany({ include: { posts: true } })` is 2
  queries (fine); a loop calling `prisma.post.findMany` per user is not.
- **Assuming `@updatedAt` moves on raw SQL updates** — it is set by the client.

## Cheat sheet

```
create    create({ data }) · createMany({ data, skipDuplicates }) → { count }
nested    data: { posts: { create: [...] } } · { connect: { id } }
read      findUnique({ where: { id } })        ← unique fields only
          findFirst / findMany({ where, orderBy, take, skip, cursor })
          select { }  vs  include { }          (one or the other, per level)
update    update({ where, data }) → P2025 if missing
          updateMany → { count } · { increment: 1 } · upsert({ where, update, create })
delete    delete → P2025 if missing · deleteMany → { count }
tx        $transaction([...])  |  $transaction(async (tx) => { … use tx only … })
errors    P2002 409 · P2025 404 · P2003 422 · P1001 503
```

---

[← 04. Prisma Schema & Migrations](./04-prisma-schema-and-migrations.md) · [15b index](./README.md) · **Next:** [Express → 16. Connecting Database to Express](../../Express/16-database-to-express/) →
