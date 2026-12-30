# 01. Why We Need Databases

> "Why a database? I write it to a file, that works." It does. Until two people come at the same time.

## 1. Try it: a file against a database

[`file-or-database.mjs`](./examples/file-or-database.mjs) saves 50 orders that arrive at the same moment. Once in a JSON file, once in SQLite, a small database that's built into Node:

```console
$ node file-or-database.mjs
50 orders at once    file: 1 left, 0 errors    database: 50 left
```

49 customers have paid, and nobody knows about them. **No error**, nothing in the log. The same in Python, where the writing really happens in parallel. I ran it five times:

```console
$ python3 file-or-database.py
50 orders at once    file: 8 left, 29 errors    database: 50 left, 0 errors
$ python3 file-or-database.py
50 orders at once    file: broken, 39 errors    database: 50 left, 0 errors
```

Three times, 8 or 9 orders were left. Twice, the file itself was broken: two had written into it at the same moment. Then all the older orders are gone, too.

## 2. Why?

```mermaid
sequenceDiagram
  participant A as Ada's order
  participant F as orders.json
  participant B as Bob's order
  A->>F: read → [ ]
  B->>F: read → [ ]
  A->>F: write → [Ada]
  B->>F: write → [Bob]
  Note over F: Ada is gone
```

Both read the same old version. Whoever writes last wins. This is called a **lost update**, and you'll meet it again and again: with files, with caches, and [even with databases](../../Express/16-database-to-express/03-service-layer.md), if you use them wrongly.

The database does it differently. You don't say "here's the whole list, save it", but "**add this**". And it does these requests in an orderly way.

## 3. What else you get

**Finding.** One order among 200,000, in milliseconds:

| | Node | Python |
|---|---|---|
| file: read and search | 100 | 1852 |
| database, without index | 12 | 107 |
| database, with index | **0.02** | **0.16** |

An **index** is like the one at the back of a book: you don't leaf through it all, you look up the page. [Topic 22](../22-databases-in-depth/01-indexes-and-query-plans.md) shows how it works.

**Refusing.** The database knows a few rules of its own and doesn't let anybody break them:

```
database refuses -500: CHECK constraint failed: cents > 0
```

Why's that better than an `if` in your code? Because it holds for **everybody**: for your app, for the second app, for the script that a colleague writes at midnight, and also if two come at once.

**Surviving a power cut.** If the power fails while a file is being written, you have half a file. A database first writes down what it's going to do, in a kind of diary, and only then does it. After the restart, it looks into the diary, and finishes or undoes what was in progress.

**All or nothing.** Take money from one account, add it to the other: both happen, or neither. That's a **transaction**.

**Asking questions you didn't know yesterday.** "How much did people from Bremen spend in March?" That's one line of SQL. With files, it's a small program.

## 4. When is a file the right choice?

Quite often!

- settings (`.env`, `config.json`)
- things written by people and kept in Git
- pictures, videos, PDFs. They don't belong in the database at all: file in a [file store](../../BeyondREST/26-realtime-webhooks-uploads/), and only its address in the database
- logs: append only, never change

The question that decides: **do several write at the same time, or do I have to search in it?** If so, take a database.

## 5. In between: SQLite

SQLite is a real database, with SQL, transactions and indexes. But there's no server: it's one file, and a library that knows how to deal with it. It's in every phone and every browser.

| Good for | Not for |
|---|---|
| learning, small tools, phone apps | several servers that share the data |
| tests | very many people writing at once: only one may write at any time |
| websites on **one** server, also with many visitors | |

⚠️ In a container without a [volume](../../Operations/28-docker-cicd-deployment/), the file is gone after the next update. This applies to all databases, but with SQLite many don't think of it.

## Things people get wrong

- **"I only have few visitors."** Two are enough. One person who double-clicks is enough.
- **Checking in the app that an email is unique.** Between looking and saving, there's a gap. Only a rule in the database (`UNIQUE`) closes it.
- **Money as a decimal number.** `0.1 + 0.2` isn't `0.3`. Take whole cents.
- **A backup that nobody ever restored.** That's not a backup, it's a hope.

## Practice

1. Run the example. Change 50 to 2. Is the file right now?
2. A friend suggests: "I'll put `await` in front of each save, so they come one after the other." When does that help, and when doesn't it?

<details>
<summary>Answers</summary>

1. No: 1 left. Two are enough.
2. It helps inside **one** loop. But orders come from different requests, and they don't wait for each other. You'd need a queue for the whole program. And as soon as the program runs twice (two servers, or during an update), that doesn't help either, because the two queues know nothing of each other.

</details>

## Cheat sheet

```
file       settings, pictures, logs. One writes, nobody searches
SQLite     a real database in one file. One server, or an app
server     PostgreSQL, MySQL, … several apps, many at once

lost update      two read the same, both write. No error!
index            finds without reading everything
constraint       a rule that nobody can get around
transaction      all or nothing
```

---

[← 14 index](./README.md) · **Next:** [02. SQL and NoSQL](./02-sql-vs-nosql.md) →
