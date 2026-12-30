# 02. SQL vs NoSQL (Overview)

> "NoSQL is faster." "SQL doesn't scale." You'll hear both in your first week. Neither is true like that.

## 1. A shop, told twice

**As tables (SQL).** Each thing is in the database exactly once. Numbers connect them:

| people: id | name |
|---|---|
| 1 | Ada |
| 2 | Bob |
| 3 | Cem |

| orders: id | person_id | item | cents |
|---|---|---|---|
| 1 | 1 | tea | 500 |
| 2 | 1 | cup | 900 |
| 3 | 2 | tea | 500 |

**As documents (one kind of NoSQL).** What belongs together is together:

```js
{ _id: 1, name: 'Ada', orders: [{ item: 'tea', cents: 500 }, { item: 'cup', cents: 900 }] }
{ _id: 2, name: 'Bob', orders: [{ item: 'tea', cents: 500 }] }
```

Think of an office. Tables are card indexes: one for people, one for orders, and each card says where to continue. Documents are folders: in Ada's folder is everything about Ada.

## 2. Two questions, two winners

**"Show me everything about Ada."** With folders: open one folder, done. With card indexes, you have to put cards together (a `JOIN`).

**"How much tea did we sell?"** With card indexes: go through one box. With folders: open **all the folders** and leaf through each one.

[`shapes.mjs`](./examples/shapes.mjs) does both. The point is this:

> Documents are built for **one** question, and that one is easy. Tables are built for **all** questions, and each one is a bit of work.

If you know exactly today how you'll read the data for the next few years, documents are great. Usually, you don't know.

## 3. What if something changes?

The tea is now called "green tea".

```mermaid
flowchart LR
  subgraph t["tables"]
    a["products<br/>1 row"] --> b["changed everywhere"]
  end
  subgraph d["documents with copies"]
    c["200,000 orders,<br/>each with the name"] --> e["change all of them,<br/>or live with two names"]
  end
  class b good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

Storing each fact only once is called **normalising**. It's not a law. An invoice, for example, **must** keep the old name and the old price. That's not a copy but a different fact: "that's what it was called when it was bought".

## 4. NoSQL is more than documents

The word only says what it's not. Behind it are very different things:

| Kind | Like | Examples | Used for |
|---|---|---|---|
| Documents | folders | MongoDB, Firestore | contents of varying shape |
| Key and value | a cloakroom: number in, coat out | Redis, DynamoDB | cache, sessions |
| Wide columns | huge tables across many computers | Cassandra | messages, measurements |
| Graph | a network of threads | Neo4j | who knows whom, over five corners |
| Search | the index of a book | Elasticsearch, OpenSearch | full text search |

## 5. Four myths

**"NoSQL is faster."** At what? One folder by its number: yes, hardly any work. The question about tea: rather not. And an index makes more of a difference than the kind of database: in [note 1](./01-why-we-need-databases.md), it was 600 times.

**"SQL doesn't scale."** One PostgreSQL server on a good computer does thousands of queries per second. That's enough for far more companies than you'd think. What's true: spreading **writing** over many computers is easier with some NoSQL databases, because they were built for it.

**"NoSQL has no schema."** It does. It's only written elsewhere: in your code, spread over all the places that read the data. After two years, there are four kinds of documents in there, and each place has to cope with all of them.

**"NoSQL has no transactions."** MongoDB has had them since 2018, also across several documents. They're just not the normal case there.

## 6. They've moved closer together

PostgreSQL can store JSON, search in it, and put an index on it:

```sql
SELECT * FROM products WHERE details @> '{"colour": "green"}';
```

And MongoDB can check a schema and put documents together (`$lookup`). So today, the question is rather: **what do I do most of the time?**

A common mixture: everything that has rules and connections, in proper columns. What's different for each row (the properties of a product: shoe size here, screen size there), in **one** JSON column.

## 7. ACID, CAP and other capital letters (For later)

You'll need these in interviews:

**ACID** is the promise of a transaction:

| | In plain words |
|---|---|
| **A**tomicity | all or nothing |
| **C**onsistency | the rules hold before and after |
| **I**solation | others don't see anything half-finished |
| **D**urability | done means done, even after a power cut |

⚠️ "Isolation" has several levels, and by default you don't get the strictest one. [Topic 22](../22-databases-in-depth/02-transactions-and-isolation.md) shows what gets through.

**CAP** says: if the network between two parts of a database is broken, it has to choose. Either it says "I can't answer right now" (consistent), or it answers with possibly old data (available). It's **not** "choose two of three": broken networks aren't something you can choose not to have.

**Eventually consistent** means: a copy may lag behind a little. You change your name, load the page again, and it's still the old one. For likes, that's fine. For account balances, it's not. This happens with SQL too, as soon as you read from [copies](../../SystemDesign/32-system-design/).

## Practice

Which would you choose, and why?

1. An online bank
2. A cache for weather data that's valid for ten minutes
3. A tool for forms where every customer invents their own fields
4. A chat with billions of messages, always read as "the last 50 of this conversation"

<details>
<summary>Answers</summary>

1. SQL. Many rules, everything's connected, all or nothing.
2. Key and value (Redis). One question, one key, and it may get lost.
3. Both work. Documents, or PostgreSQL with one JSON column for the invented fields. The second is often better, since customers, bills and rights are normal tables.
4. At the start, SQL without problems: an index on `(conversation, time)` answers exactly this question. With billions, it becomes a case for wide columns: a single, well-known question, and very much writing. Discord, for example, went from MongoDB to Cassandra to ScyllaDB.

</details>

## Cheat sheet

```
tables      each fact once. All questions possible, some work for each
documents   what belongs together is together. Easy for one question

things with many connections and rules    → tables
always read as a whole, varying shape     → documents
a bit of both                             → PostgreSQL with a JSON column

ACID     the promise of a transaction
CAP      only matters when the network is broken
eventually consistent    may lag behind a little
```

---

[← 01. Why databases?](./01-why-we-need-databases.md) · [14 index](./README.md) · **Next:** [03. Which one?](./03-choosing-a-database.md) →
