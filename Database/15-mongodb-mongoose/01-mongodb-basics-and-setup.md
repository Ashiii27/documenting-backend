# 01. MongoDB Basics & Setup

> A database of JSON-ish documents. No tables, no rows, no joins by default —
> and fewer safety nets than you are used to.

## The vocabulary

| MongoDB | Relational equivalent | Notes |
|---|---|---|
| Database | Database | A server hosts many |
| Collection | Table | A group of documents; no enforced shape |
| Document | Row | A single object, max 16 MB |
| Field | Column | Can itself be a nested object or array |
| `_id` | Primary key | Auto-generated if omitted |
| Index | Index | Explicitly created (Mongoose helps) |
| — | `JOIN` | Embedding, `populate()` or `$lookup` |

```
mongodb://localhost:27017/shop
   │          │         │      └── database
   │          │         └── default database
   │          └── host:port
   └── scheme
```

## What a document looks like

```js
{
  _id: ObjectId("65f1c0a2b7e4d3a1c8f9e012"),
  title: "Write docs",
  done: false,
  priority: "high",
  tags: ["docs", "writing"],            // array of strings
  author: { name: "Ada", email: "ada@x.io" },   // embedded object
  comments: [                            // array of subdocuments
    { body: "nice", at: ISODate("2026-11-01T10:00:00Z") }
  ],
  createdAt: ISODate("2026-11-01T09:59:00Z")
}
```

Three things to internalise:

1. **Related data can live inside the document.** That is why reads are fast —
   one lookup returns the whole tree.
2. **Arrays are first-class.** Ordering, nesting, and arrays of objects are all
   normal.
3. **Nothing here is enforced by the server** unless you add schema validation.
   `done` could be a string in the next document.

## BSON types you will actually meet

JSON has no dates, no binary, no integers distinct from floats. MongoDB stores
**BSON**, which does:

| BSON type | JS value | Gotcha |
|---|---|---|
| `ObjectId` | `new ObjectId()` | not a string — compare with `.equals()` or `.toString()` |
| `Date` | `Date` | stored as UTC ms; always send ISO strings over HTTP |
| `Int32` / `Int64` / `Double` | `number` | `Int64` loses precision past 2^53 — use `Long`/`Decimal128` for money |
| `Decimal128` | `Decimal128` | the correct choice for currency |
| `String` | `string` | UTF-8 |
| `Object` | `object` | embedded document |
| `Array` | `Array` | can mix types (don't) |
| `Null` | `null` | distinct from "missing field" |

> "Missing field" and `null` behave differently in queries (`{x: null}` matches
> both, `{x: {$exists: false}}` matches only the former). This distinction
> causes real bugs; prefer explicit `null`.

## `_id` and ObjectId

If you do not supply `_id`, the driver generates an `ObjectId`: 12 bytes made of

```
4 bytes  timestamp (seconds)   ← creation time, free
5 bytes  random per process
3 bytes  incrementing counter
```

Consequences worth knowing:

- `_id` is roughly time-ordered, which is why it makes a decent default sort key
- you can extract creation time: `doc._id.getTimestamp()`
- it is **not** a UUID; do not expose it as a security token
- comparing `doc._id === "65f1..."` is always false — use `doc._id.equals(id)`
  or `String(doc._id)`

## Setting up MongoDB

### Option A — Docker (recommended for development)

```bash
docker run -d --name mongo \
  -p 27017:27017 \
  -v mongo-data:/data/db \
  mongo:7

docker logs -f mongo        # wait for "Waiting for connections"
```

The volume is what makes it a database rather than a scratchpad: without
`-v`, `docker rm` deletes everything.

### Option B — MongoDB Atlas (free tier, no local install)

1. Create a free M0 cluster at <https://cloud.mongodb.com>
2. **Database Access** → add a user (username + password)
3. **Network Access** → add your IP, or `0.0.0.0/0` for a throwaway dev cluster
4. **Connect → Drivers** → copy the `mongodb+srv://…` string

```
mongodb+srv://<user>:<password>@cluster0.ab1cd.mongodb.net/shop?retryWrites=true&w=majority
```

Two Atlas-specific traps:

- The password must be **URL-encoded** if it contains `@ : / ? # [ ] %`.
  `p@ss` becomes `p%40ss`.
- The database name goes **before** the `?`, not in the query string.

### Option C — local install

Follow the platform packages (`brew tap mongodb/brew && brew install mongodb-community`,
or the official apt repo), then `brew services start mongodb-community` /
`sudo systemctl start mongod`. This is the least reproducible option; prefer
Docker unless you have a reason.

## The connection string, decoded

```
mongodb://user:pass@host1:27017,host2:27017/shop?replicaSet=rs0&authSource=admin&retryWrites=true&w=majority
└──┬───┘ └───┬───┘ └──────┬──────────────┘ └─┬┘ └──────────────┬─────────┘
 scheme   credentials    hosts + port      database          options
```

| Option | Meaning |
|---|---|
| `authSource` | which database holds the user (often `admin`) |
| `replicaSet` | required for transactions and change streams |
| `retryWrites` | driver retries a transient failed write once |
| `w=majority` | write concern: acknowledge after a majority persisting |
| `tls=true` | required by most hosted providers |
| `directConnection=true` | bypass topology discovery (single-node dev) |

Use `mongodb+srv://` for Atlas: it resolves SRV DNS records to the host list.

## Inspecting the database

`mongosh` is the shell:

```js
use shop
db.tasks.insertOne({ title: "write docs", done: false })
db.tasks.find({ done: false }).limit(5).sort({ createdAt: -1 })
db.tasks.countDocuments({})
db.tasks.createIndex({ title: 1 }, { unique: true })
db.tasks.getIndexes()
db.tasks.explain("executionStats").find({ title: "write docs" })
show collections
```

`explain("executionStats")` is the equivalent of SQL's `EXPLAIN`. Look at
`totalDocsExamined` vs `nReturned`: if they differ wildly, you are missing an
index.

MongoDB Compass (the GUI) and `mongosh` are both optional, but you will want one
of them the first time a document looks wrong.

## The mindset shift

In SQL you design tables and let queries assemble shape. In Mongo you design
**the read**. Concretely:

- if the UI shows a post with its comments, store the comments inside the post
- if a comment is edited independently, by many users, and needs its own
  permissions, do **not** embed it — reference it

That decision (embed vs reference) is the whole modelling skill, and it is the
subject of [07. Populate](./07-populate.md).

## Pitfalls

- **16 MB document limit** — unbounded arrays (one element per request) will hit
  it. If it can grow without limit, reference it.
- **No transactions on a standalone server** — transactions require a replica
  set. Docker single-node with `--replSet rs0` counts; a plain `mongod` does not.
- **Case-sensitive collection names** — `tasks` ≠ `Tasks`; pick a convention
  (Mongoose pluralises model `Task` → collection `tasks`).
- **Assuming unique means validated** — a unique index produces a duplicate-key
  error at write time, not a friendly validation message.
- **Leaving Atlas network access open** in anything that matters.
- **Storing dates as strings** — you lose range queries and sorting. Store
  `Date`, serialise to ISO on the way out.

## Cheat sheet

```
URI     mongodb://user:pass@host:27017/dbname?authSource=admin
        mongodb+srv://user:pass@cluster0.xxx.mongodb.net/dbname?retryWrites=true&w=majority

Docker  docker run -d --name mongo -p 27017:27017 -v mongo-data:/data/db mongo:7

Doc     { _id: ObjectId, field: value, nested: {...}, list: [...] }
        max 16 MB — embed bounded data, reference unbounded data

Shell   mongosh → show dbs · show collections · db.c.find() · explain()

_id     ObjectId is not a string: String(id) / id.equals(x)
Dates   store Date, send ISO strings, never store formatted text
```

---

[← 15. MongoDB + Mongoose](./README.md) · **Next:** [02. Connecting with Mongoose](./02-connecting-with-mongoose.md) →
