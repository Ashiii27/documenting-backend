# 04. ORM / ODM Concept

> An ORM is a translator between objects in your language and rows in a table.
> It is never free, and it is rarely the bottleneck you think it is.

## What the words mean

| Term | Stands for | Maps | Example |
|---|---|---|---|
| **ORM** | Object-Relational Mapper | objects ↔ **tables/rows** | Prisma, TypeORM, Sequelize, Drizzle, Hibernate |
| **ODM** | Object-Document Mapper | objects ↔ **documents** | Mongoose |
| **Query builder** | — | method calls ↔ SQL strings | Kysely, Drizzle, `knex` |
| **Driver** | — | protocol ↔ JS values | `pg`, `mysql2`, `mongodb` |

```
your code
   │  taskService.create({ title })          ← domain objects
   ▼
ORM / ODM                                   ← mapping, validation, relations
   │  INSERT INTO tasks (title) VALUES ($1)  ← or a BSON document
   ▼
driver (pg / mongodb)
   │  the wire protocol
   ▼
database
```

## The spectrum, not a binary

```
raw SQL + driver          query builder           full ORM              ODM
──────────────────────────────────────────────────────────────────────────────►
more control                                        more convenience
less safety                                   more magic, more abstraction

pg.query('select…', [id])   db('tasks')…      prisma.task.findUnique   Task.findById
```

All four are legitimate. Most real projects sit somewhere in the middle and
escape downward for specific queries.

## What you actually get

| Feature | Concrete benefit |
|---|---|
| Mapping | `row.created_at` (snake_case string) becomes `task.createdAt` (Date) automatically |
| Query API | `Task.findById(id)` instead of `SELECT * FROM tasks WHERE id = $1` |
| Relations | `include: { posts: true }` / `populate('author')` |
| Validation hooks | Mongoose validators; Prisma type constraints + DB constraints |
| Migrations | `prisma migrate dev` generates versioned SQL from schema changes |
| Parameterisation | Values are bound, never interpolated — SQL injection becomes structurally hard |
| Typing | Prisma generates TypeScript types from the schema |

That last row is worth dwelling on. Compare:

```js
// never do this
await pool.query(`SELECT * FROM users WHERE email = '${email}'`);
// email = "' OR '1'='1"  →  every user returned
```

```js
await pool.query('SELECT * FROM users WHERE email = $1', [email]);  // bound
await prisma.user.findUnique({ where: { email } });                 // also bound
```

An ORM is not what makes you safe — *parameter binding* is. ORMs just make the
safe form the path of least resistance.

## The costs, honestly

### N+1 queries

The classic failure. Load 50 posts, then loop for each author:

```js
const posts = await Post.findAll();
for (const p of posts) p.author = await User.findById(p.authorId);  // 50 queries
```

51 round trips instead of 1. The relational fix is a join; the document fix is
`populate` (topic [15](../15-mongodb-mongoose/07-populate.md)), which batches
into a second query. An ORM will happily let you write the N+1 version — and
lazy-loading ORMs will *do it for you*, invisibly.

### Abstraction leaks

Sooner or later you need `SELECT … FOR UPDATE`, a window function, a recursive
CTE, or a bulk `COPY`. Every ORM has an escape hatch (`$queryRaw`,
`pool.query`), and using it is not a failure — pretending you will never need
it is.

### Schema drift and "magic"

- Model definitions drift from the real schema if migrations are run by hand.
- Hooks/middleware fire at surprising times (Mongoose `pre('save')` does not run
  on `updateOne`).
- Errors arrive in library-specific shapes (`ValidationError`, `PrismaClientKnownRequestError`),
  which you must map to HTTP status codes yourself.

### Performance you cannot see

`findMany()` with `include` may generate a query with multiple joins you never
wrote, or a separate query per relation. Read the SQL (`DEBUG=prisma:query`,
Mongoose `debug: true`) at least once per endpoint.

## Mongoose vs Prisma, side by side

| | Mongoose (ODM) | Prisma (ORM) |
|---|---|---|
| Schema lives in | JS/TS code (`new Schema({...})`) | `schema.prisma` file, a DSL |
| Migration story | none — shape is enforced at write time | `migrate dev` generates SQL migrations |
| Validation | rich, in the model | types + DB constraints; app-level validation is usually zod/joi |
| Relations | `ref` + explicit `populate()` | `include`, declared in schema |
| Raw access | `Model.collection.find()` | `$queryRaw` |
| Typing | via generics/`@types/mongoose` | generated, first-class |
| Mental model | "documents with rules" | "typed tables with a client" |

Neither is "the ORM". They map different databases, so the comparison is
mostly about what each database lets you enforce.

## When to skip the ORM

Use the driver (or raw SQL) when:

- the query is analytical (aggregations, window functions, `GROUPING SETS`)
- you are moving bulk data (`COPY`, `INSERT … SELECT`)
- the ORM's generated SQL is measurably wrong for the job (check `EXPLAIN`)
- you need database-specific features the mapper does not model

Keep the ORM for the 90% of CRUD where it is genuinely faster to write and
safer to run.

## Where ORMs fit in an Express app

```
route → controller → service → model (ORM) → database
```

The ORM lives at the **model** layer, not in routes or controllers (topic
[16](../../Express/16-database-to-express/)). If `prisma` or `Task.find()` appears
inside a controller, the abstraction boundary has already failed — swapping the
database would mean editing every handler.

## Pitfalls

- **Leaking ORM types upward** — `res.json(doc)` on a Mongoose document exposes
  `__v`, internal fields, and sometimes passwords. Use `.select()`/`toJSON`
  transforms (topic 15/06).
- **Trusting `unique: true` in Mongoose** — it is an index, not a validator. It
  surfaces as a duplicate-key error (code `11000`), not a `ValidationError`.
- **N+1 by accident** — any `for` loop containing an `await` on the model is a
  red flag.
- **Running migrations from application startup** — two instances start, both
  migrate, one crashes. Migrations belong in the deploy pipeline.
- **Assuming transactions wrap ORM calls automatically** — they do not;
  Prisma needs `$transaction`, `pg` needs an explicit client.

## Cheat sheet

```
ORM  = objects ↔ tables     (Prisma, TypeORM, Sequelize)
ODM  = objects ↔ documents  (Mongoose)
Both = mapping + query API + relations + (some) validation

Safety comes from parameter binding, not from the ORM.

Watch for:
  N+1        → loop + await on a relation
  leaks      → ORM objects returned straight to res.json
  drift      → schema changed without a migration
  hidden SQL → check DEBUG=prisma:query or mongoose debug:true

Escape hatch is fine: $queryRaw / pool.query / Model.collection
```

---

[← 03. Choosing a Database](./03-choosing-a-database.md) · [14 index](./README.md) · **Next:** [15. MongoDB + Mongoose](../15-mongodb-mongoose/) →
