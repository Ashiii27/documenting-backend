# 03. Choosing a Database

> The wrong way: pick the database with the best marketing, then design the
> schema around it. The right way: describe your access patterns, then pick.

## Start with access patterns, not brands

Answer these six questions *in writing* before you install anything. Most bad
choices become obvious while you write the answers.

1. **What is the unit of read?** A whole object (a post with comments) or a
   projection across many objects (all orders over £100 this month)?
2. **How dense are the relationships?** Two tables, or forty with many-to-many
   join tables?
3. **Whose invariants must hold?** Does "an account balance can never go
   negative" or "an email is unique" have to be true under concurrency?
4. **Read/write ratio?** 100:1 (cache and index aggressively) or 1:1 (write
   throughput dominates)?
5. **Scale, honestly.** Tens of thousands of rows with 20 req/s, or billions
   with bursty traffic? Most apps are in the first bucket and never leave it.
6. **Who operates it?** You at 3 a.m., or a managed service with a pager?

## The default answer

```
New application, unknown future, one team
        └──► PostgreSQL

Local-first / embedded / tests / single-process CLI
        └──► SQLite

Documents genuinely are the unit AND access is by key/hierarchy
        └──► MongoDB

Cache, sessions, rate limiting, job queue
        └──► Redis (alongside, never as the system of record)
```

If you cannot justify deviating from Postgres, do not deviate. It handles
JSON, full-text search, geospatial data, queues (with `SKIP LOCKED`), and
vector embeddings. Boring and correct beats clever and fragile.

## The options, with "pick when"

| Database | Model | Pick when | Avoid when |
|---|---|---|---|
| **PostgreSQL** | relational + JSONB | default for anything with relationships, money, or reporting | you need effortless multi-region writes |
| **MySQL / MariaDB** | relational | you inherit it, or the ecosystem you use assumes it | you want Postgres's type system and JSON |
| **SQLite** | relational, embedded | mobile/desktop apps, tests, single-node services, prototyping | more than one writer process over the network |
| **MongoDB** | document | content trees, catalogues with varying shapes, event payloads, fast iteration | heavily relational data with many cross-entity queries and invariants |
| **Redis** | key-value, in-memory | caching, sessions, counters, rate limits, queues, leaderboards | durability and querying are requirements |
| **DynamoDB / Cassandra** | wide-column KV | predictable access patterns at very large write volume, multi-region | you need ad-hoc queries you did not design the keys for |
| **ClickHouse / BigQuery** | columnar OLAP | analytics over huge append-only event data | transactional OLTP workloads |
| **Elasticsearch / OpenSearch** | inverted index | full-text search, log search, faceting | you want a source of truth |
| **Neo4j** | graph | traversals several hops deep are the core feature | anything else |

## A worked example

> *A recipe app: users create recipes; recipes have many ingredients and steps;
> users can rate and comment; search by ingredient; feed shows latest.*

| Question | Answer | Consequence |
|---|---|---|
| Unit of read | one recipe, complete (ingredients + steps) | documents look attractive |
| Relationships | users → recipes → ratings/comments; ingredient ↔ recipe many-to-many | relational wins |
| Invariants | "one rating per user per recipe" must hold | unique constraint, not app check |
| Read/write | read-heavy | index + cache |
| Search | by ingredient | join table or `GIN` index — both easy in Postgres |

Verdict: **Postgres**. You can model a recipe as a `JSONB` column (keeping the
document feel) while ratings and comments live as normal tables with real
constraints. Same reason MongoDB would be *defensible* — the deciding factor is
the "one rating per user" invariant.

## Polyglot persistence: the right way to say no

"Use the right tool for each job" is true and usually premature. Adding a second
database means:

- a second backup/restore story
- a second consistency boundary (now you need outbox/CDC or you will drift)
- a second thing to monitor, upgrade, and page someone about
- a second source of truth in incident reviews

Adopt a second store when one of these is demonstrably true:

1. A workload needs a guarantee the primary cannot give (e.g. sub-millisecond
   cache reads at scale).
2. The primary is measurably the bottleneck, and you have the numbers.
3. The data is genuinely a different kind (search index over the primary,
   analytics warehouse fed by CDC).

Until then, the honest answer is "Postgres can do that adequately".

## Non-technical forces that decide more than they should

| Force | Reality |
|---|---|
| Team familiarity | A well-run Postgres beats a badly-run Mongo, always |
| Hiring | More people know SQL |
| Hosting | Managed Postgres is available everywhere; check your deploy target |
| Cost model | Serverless DBs bill per request — fine at 0, brutal at scale |
| Compliance | Some sectors want point-in-time recovery and audit trails from day one |

## Migration is the hidden cost

Everything above is cheap to change early and expensive later. Practical rules:

- Wrap database access behind a model/repository layer
  ([topic 16](../../Express/16-database-to-express/)) so swapping is a rewrite of
  one directory, not of every controller.
- Do not leak database-specific query objects (`ObjectId`, Mongo query
  operators) into your HTTP layer.
- Keep the domain logic independent of the driver. If your business rule is
  written as a SQL string inside a route handler, you have married the database.

## Pitfalls

- **Benchmarking your own app before it exists.** Use others' published
  numbers for capacity planning, not for architecture.
- **Choosing by scale you do not have.** "We might need to shard" is not a
  reason to give up joins today.
- **Using the primary database as an analytics engine.** Reporting queries will
  fight your request traffic for locks and memory; run them on a replica.
- **Treating Redis as storage.** Without persistence configured, a restart is a
  data loss event.
- **Ignoring the "who operates it" question.** The best database for you is one
  you can back up, restore, and upgrade.

## Cheat sheet

```
Default                        → PostgreSQL
Embedded / single-writer       → SQLite
Cache / sessions / queues      → Redis (secondary)
Documents are the read unit    → MongoDB
Huge write volume, fixed keys  → DynamoDB / Cassandra
Analytics over events          → ClickHouse / BigQuery
Full-text / faceted search     → Elasticsearch (secondary)

Ask first: unit of read · relationship density · invariants ·
           read/write ratio · real scale · who operates it

Second database = second source of truth. Justify it with numbers.
```

---

[← 02. SQL vs NoSQL](./02-sql-vs-nosql.md) · [14 index](./README.md) · **Next:** [04. ORM / ODM Concept](./04-orm-odm-concept.md) →
