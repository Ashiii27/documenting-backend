# 02. SQL vs NoSQL (Overview)

> Two data models, not two religions. The differences are concrete and they
> show up in your code within a week.

## The two models in one picture

```
RELATIONAL (SQL)                        DOCUMENT (NoSQL)
┌─────────────────────────┐             ┌─────────────────────────┐
│ users                   │             │ users (collection)      │
│ ┌────┬───────┬────────┐ │             │ ┌─────────────────────┐ │
│ │ id │ name  │ email  │ │             │ │ { _id, name, email, │ │
│ ├────┼───────┼────────┤ │             │ │   address: {...},   │ │
│ │ 1  │ Ada   │ a@x.io │ │             │ │   tags: [...] }     │ │
│ │ 2  │ Grace │ g@x.io │ │             │ └─────────────────────┘ │
│ └────┴───────┴────────┘ │             │   one document = one    │
│                         │             │   complete aggregate    │
│ posts                   │             └─────────────────────────┘
│ ┌────┬─────────┬───────┐│
│ │ id │ user_id │ title ││              -> related data is either
│ ├────┼─────────┼───────┤│                 EMBEDDED (inside the doc)
│ │ 1  │ 1       │ hello ││                 or REFERENCED (an _id)
│ └────┴─────────┴───────┘│
└─────────────────────────┘
   rows joined at query time          documents fetched as a unit
```

**SQL**: data is normalised into tables; relationships are foreign keys; you
reassemble shape at read time with `JOIN`.

**NoSQL / document**: data is stored in the shape you read it; related data is
embedded when it belongs together, referenced when it is large or shared.

## Same data, two shapes

Relational — one query, one row per user with an aggregate:

```sql
SELECT u.name, COUNT(p.id) AS posts, COALESCE(SUM(p.views), 0) AS views
FROM users u
LEFT JOIN posts p ON p.user_id = u.id
GROUP BY u.id, u.name
ORDER BY u.name;
```

Real output from topic 15b's dataset:

```
 name  | posts | views
-------+-------+-------
 Ada   |     2 |   165
 Alan  |     0 |     0
 Grace |     1 |   300
```

Note `Alan | 0 | 0` — a user with no posts still appears, because `LEFT JOIN`
plus `COALESCE` expresses "zero is meaningful". Getting that right in every
query is the daily tax of the relational model.

Document — the same relationship, embedded, so it is one read with no join:

```js
{ _id: ObjectId('...'), name: 'Ada', posts: [
    { title: 'hello', views: 100 },
    { title: 'world', views: 65 }
] }
```

Here `Alan` is simply a document with `posts: []`. The "zero" case stops being
a query problem.

## The comparison that matters

| Dimension | SQL (Postgres, MySQL) | Document (MongoDB) |
|---|---|---|
| Schema | enforced at write (`ALTER TABLE` to change) | enforced by app / Mongoose (schema-on-read) |
| Relationships | foreign keys + `JOIN` | embedding or `ref` + populate / `$lookup` |
| Multi-row atomicity | native, mature (`BEGIN … COMMIT`) | multi-document transactions exist (4.0+) but are the exception, not the idiom |
| Query flexibility | arbitrary — the query planner handles what you did not anticipate | great for the access patterns you designed for; awkward across collections |
| Scaling | vertical primarily; read replicas; sharding exists but is work | horizontal sharding built in |
| Data shape change | migration required | old and new shapes coexist |
| Integrity guarantees | strong by default | opt-in (schema validation, unique indexes) |
| Best fit | related, query-heavy, correctness-critical | hierarchical, self-contained documents, high write volume |

## Three myths worth killing

**"NoSQL is faster."** For a single document fetch, yes — no join, no planner.
For "all users who posted in the last week, with their post counts, sorted",
a relational database with an index will usually beat a Mongo aggregation.
Speed follows access pattern, not category.

**"SQL doesn't scale."** Postgres runs multi-terabyte systems. The reason
people say this is that *sharding* document stores is easier than sharding
Postgres — but most apps never shard; they scale reads with replicas.

**"Schemaless means no schema."** It means the schema lives in your code and in
your data's history rather than in the database. You still have one; it is just
unenforced, which is why Mongoose exists (topic [15](../15-mongodb-mongoose/)).

## The convergence you should know about

The two worlds borrowed from each other, and the line is blurrier than the
2020s marketing suggested:

- Postgres has `JSONB`: store a document, index it, query into it, still get
  transactions. `SELECT * FROM events WHERE payload->>'type' = 'signup'`
- MongoDB has schema validation (`$jsonSchema`), multi-document transactions,
  and `$lookup` (joins).
- Both have full-text search, geospatial indexes, and change streams/`LISTEN`.

So "which model" is often really "which *default* do I want for my data" — not
which features exist.

## ACID vs BASE, briefly

| | ACID (typical SQL) | BASE (typical NoSQL marketing) |
|---|---|---|
| A | Atomic — all or nothing | Basically Available |
| C | Consistent — invariants hold | Soft state |
| I | Isolated — concurrent txns don't interfere | Eventually consistent |
| D | Durable | — |

Reality check: MongoDB defaults to reading from the primary with strong
consistency, and Postgres allows `READ COMMITTED` reads that are not
serialisable. Neither label tells you what a specific query will observe. Read
the isolation documentation for the operation you are writing.

## Pitfalls

- **Choosing a document store to avoid designing a schema.** You will design
  it, three months later, inside your controllers, with no migration path.
- **Embedding things that grow without bound.** A document has a 16 MB limit in
  MongoDB. An array that gains one element per request will hit it.
- **Joining in application code because "NoSQL has no joins".** That is the N+1
  problem (see [04](./04-orm-odm-concept.md)), and it is slower than the join
  you were avoiding.
- **Assuming transactions are unavailable in Mongo.** They exist; they are just
  slower and rarer, so design so you do not need them.
- **Assuming SQL forces normalisation.** Denormalising a read-heavy reporting
  table is normal practice.

## Cheat sheet

```
Need strong multi-table invariants, ad-hoc queries, reporting?
    → relational
Data is a tree/document you always fetch whole, shape varies per record?
    → document

Related data belongs together & is bounded   → embed
Related data is shared, large, or unbounded  → reference (ref + populate)

"0 related rows" is meaningful                → LEFT JOIN + COALESCE
                                                (embedding: just an empty array)

Postgres JSONB = document flexibility + relational guarantees
```

---

[← 01. Why We Need Databases](./01-why-we-need-databases.md) · [14 index](./README.md) · **Next:** [03. Choosing a Database](./03-choosing-a-database.md) →
