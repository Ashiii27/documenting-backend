# 14. Data Persistence Concepts

> Before you type `mongoose.connect` or `prisma migrate`, you should be able to
> answer: *what is a database buying me that a JSON file is not?*

## Notes

| # | Note | What it answers |
|---|------|-----------------|
| 01 | [Why We Need Databases](./01-why-we-need-databases.md) | What a database gives you that `fs.writeFile` does not |
| 02 | [SQL vs NoSQL](./02-sql-vs-nosql.md) | The two data models, honestly compared |
| 03 | [Choosing a Database](./03-choosing-a-database.md) | A decision procedure that starts from your access patterns |
| 04 | [ORM / ODM Concept](./04-orm-odm-concept.md) | What Prisma and Mongoose actually do, and what they cost |

## The four jobs of a persistence layer

Every storage decision is a trade-off between these four jobs. A database is
worth its operational cost when you need more than one of them.

```
        ┌──────────────────────────────────────────────┐
        │  1. STORE      bytes survive the process      │
        │  2. STRUCTURE  relationships, schema, types   │
        │  3. QUERY      find things without scanning   │
        │  4. CONSTRAIN  refuse invalid states          │
        └──────────────────────────────────────────────┘
```

A JSON file does job 1 only, and does it badly under concurrency. A relational
database does all four and makes you pay in schema discipline and migrations.
That sentence is the whole topic; the notes below are the evidence.

## Recommended order

Read 01 → 02 → 03 → 04 in sequence. Then branch to
[MongoDB](../15-mongodb-mongoose/) or [PostgreSQL](../15b-postgresql-prisma/).

If you already know which database you are using, read 01 and 04 and skip to
your branch. If you are unsure, 02 and 03 are the ones that matter.

## Prerequisites

- [Node.js Essentials](../../Foundations/05-nodejs-essentials/) — you need to know
  what a process is before "the data disappears when the process exits" means
  anything
- [Asynchronous JavaScript](../../JavaScript/06-async-javascript/) — all database
  drivers are async

---

[← Database index](../README.md) · **Next:** [01. Why We Need Databases](./01-why-we-need-databases.md) →
