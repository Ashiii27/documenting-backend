# 01. MongoDB Basics & Setup

> In SQL you ask: "How is this connected?" In MongoDB you ask: "What do I read together?" Whoever keeps designing tables here gets the disadvantages of both.

**New to this?** Sections 1 to 4.

## 1. Folders instead of card indexes

| SQL | MongoDB |
|---|---|
| table | collection |
| row | document |
| column | field |
| `id` | `_id` |
| `JOIN` | either inside already, or `populate` |

A document looks like JSON and may contain lists and objects:

```js
{
  _id: ObjectId('6b354be96cc1f0c04b99a980'),
  customer: ObjectId('6b354be96cc1f0c04b99a97e'),          // a pointer to another document
  items: [                                                  // a list, right inside
    { product: ObjectId('…'), name: 'tea', cents: 500, pieces: 2 },
    { product: ObjectId('…'), name: 'cup', cents: 900, pieces: 1 }
  ],
  createdAt: ISODate('2026-12-30T18:20:42Z')
}
```

Two orders in the same collection may look completely different. That's freedom, and it's also why [Mongoose](./03-schemas-and-models.md) exists.

## 2. The big question: inside, or a pointer?

```mermaid
flowchart TD
  a{{"does it make sense<br/>without the other?"}} -->|"no"| b{{"can it grow<br/>without limit?"}}
  a -->|"yes"| r["<b>pointer</b><br/>its own collection"]
  b -->|"no"| i["<b>inside</b>"]
  b -->|"yes"| r
  class i good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

| | Inside or pointer? | Why |
|---|---|---|
| the lines of an order | inside | meaningless without the order, and there are few |
| the customer of an order | pointer | has a life of their own |
| addresses of a customer | inside | few, always read with them |
| comments on a video | pointer | there could be a million |
| name and price in the order | **copied** | that's what it was called and cost on that day |

⚠️ **A document may have at most 16 MB.** I tried it: `object to insert too large. size in bytes: 17000030, max size: 16777216`. That sounds like a lot, but `comments: [...]` in a popular video gets there. And long before that, it's slow, because the whole document is read and written each time. This is the most frequent design mistake with MongoDB: **a list that only ever grows.**

An order, by the way, is saved in one go: either with all its lines, or not at all. In SQL, you needed a transaction for that.

## 3. `_id` isn't a text

If you don't give one, a document gets an `ObjectId`: 12 bytes, written as 24 characters. The first ones are the time of creation, so sorting by `_id` nearly means sorting by age.

```js
order.customer === '6b354be96cc1f0c04b99a97e'         // false, always!
order.customer.equals('6b354be96cc1f0c04b99a97e')     // true
String(order.customer) === '6b354be96cc1f0c04b99a97e' // true
```

⚠️ The first line is a nasty one when checking rights: `if (order.customer !== req.user.id)` is **always** true. So nobody gets in, somebody "repairs" it by taking out the check, and now everybody gets in.

An `ObjectId` can be guessed more easily than you'd think, because time and a counter are in it. So it's no secret. [Check who's allowed](../../Security/19-authentication-and-authorization/04-who-may-do-what.md).

## 4. Start it

```yaml
services:
  db:
    image: mongo:8
    command: ["--replSet", "rs0", "--bind_ip_all"]
    ports: ["127.0.0.1:27018:27017"]
    volumes: ["mongo-data:/data/db"]
```

The complete file with the start-up check is in [`examples/`](./examples/compose.yaml).

**What's `--replSet`?** Normally, MongoDB runs on three servers that copy from each other: a *replica set*. Transactions only work with that. For learning, one server is enough, but it has to believe it's a group of one. Without it, you get this for the first transaction, which nobody understands:

```
This MongoDB deployment does not support retryable writes. Please add retryWrites=false …
```

(The advice in it doesn't help, by the way. What's missing is the replica set.)

⚠️ **There's no password here.** For your own computer, with `127.0.0.1:` in front of the port, that's fine. On a server it's a catastrophe: tens of thousands of open MongoDBs have been emptied by programs that search the internet for them, with a ransom note left behind. So online: a password (`MONGO_INITDB_ROOT_USERNAME` and `…_PASSWORD`), and not reachable from outside.

**Without Docker:** [MongoDB Atlas](https://www.mongodb.com/atlas) has a free database online. You get an address with `mongodb+srv://`. If the connection doesn't work, nearly always one of these is the reason: your IP address isn't allowed yet, or there are special characters in the password (`@` → `%40`). Don't allow `0.0.0.0/0` (everybody) for anything real.

## 5. Look around

```console
$ docker compose exec db mongosh shop
shop> db.orders.findOne()
shop> db.products.find({ cents: { $lt: 1000 } }).sort({ cents: -1 })
shop> db.products.find({ 'details.colour': 'green' })
shop> db.orders.find({ 'items.name': 'cup' })
```

You ask with an object that looks like the thing you're looking for. With a dot, you get into the inside, even into lists.

| | |
|---|---|
| `$lt`, `$gte`, `$ne` | less, at least, not equal |
| `$in: ['a', 'b']` | one of them |
| `$or: [{…}, {…}]` | one or the other |
| `$exists: true` | the field is there |

⚠️ `{ city: null }` finds documents where `city` is `null` **and** those where it's missing.

## 6. Indexes here as well

20,000 documents, search by name:

| | Documents looked at |
|---|---|
| without an index | 20,000 |
| with `createIndex({ name: 1 })` | **1** |

```js
db.customers.find({ name: 'Ada' }).explain('executionStats')
// COLLSCAN = read everything    IXSCAN = with an index
```

What you learn about [indexes in PostgreSQL](../22-databases-in-depth/01-indexes-and-query-plans.md) also applies here, nearly word for word, including the order of several fields.

## Practice

Inside, or a pointer? A school: classes, pupils, marks, and the timetable of a class.

<details>
<summary>Answer</summary>

- **Pupils:** a collection of their own. They change class.
- **Classes:** a collection of their own, and the pupil has a pointer to the class. Not the other way round with a list in the class: when a pupil moves, you'd have to change two places.
- **Timetable:** inside the class. It has 40 entries at most, and you always see it as a whole.
- **Marks:** that depends on what's read. "All the marks of one pupil", a few hundred over the years: possible inside. "All the marks of the last maths test" as well: then better a collection of their own. If in doubt, a pointer.

And honestly: many connections, fixed rules. This school belongs in PostgreSQL.

</details>

## Cheat sheet

```
collection > document > field
what do I read together?         that belongs together
no life of its own, limited      inside
own life, or unlimited           pointer
16 MB per document               no lists that only grow
ObjectId: .equals(), never ===
--replSet                        or there are no transactions
127.0.0.1: in front of the port, and online always a password
explain: COLLSCAN bad, IXSCAN good
```

---

[← 15 index](./README.md) · **Next:** [02. Connecting](./02-connecting-with-mongoose.md) →
