# 15. MongoDB + Mongoose (NoSQL Path)

> A login form sends an object instead of an email address. The database answers: "Sure, here's Ada." Nobody has guessed a password.

> **Verification:** everything was run with Mongoose 9.14 and MongoDB 8.3 on Node 26. The output comes from [`examples/`](./examples/).

## Notes

| # | Note | The thing courses forget |
|---|---|---|
| 1 | [MongoDB basics](./01-mongodb-basics-and-setup.md) | what belongs in one document, and what doesn't |
| 2 | [Connecting](./02-connecting-with-mongoose.md) | why your app waits ten seconds and then gives up |
| 3 | [Schemas and models](./03-schemas-and-models.md) | a February 30 that turns into March 2 |
| 4 | [Reading and writing](./04-crud-with-mongoose.md) | one typing mistake in a filter, and everybody matches |
| 5 | [Checking data](./05-validation.md) | a price of -5, although `min: 1` is there |
| 6 | [Methods, virtuals, hooks](./06-methods-and-statics.md) | the hook that didn't encrypt the password |
| 7 | [Populate](./07-populate.md) | orders of customers who no longer exist |

**New to this?** Do [PostgreSQL](../15b-postgresql-prisma/) first: it's asked for more often, and it makes many things here clearer. Then notes 1 to 5, and 7.

## The shop, this time as documents

```mermaid
flowchart LR
  subgraph o["an order"]
    a["customer: → Ada<br/>items:<br/>  2 × tea, 500<br/>  1 × cup, 900"]
  end
  c["customer<br/>Ada"]
  p["product<br/>tea, 550 today"]
  a -->|"reference"| c
  a -.->|"name and price<br/>copied"| p
```

In SQL, that was [four tables](../15b-postgresql-prisma/). Here there are three collections, because the lines of an order are **inside** the order.

## Start

```console
$ cd Database/15-mongodb-mongoose/examples
$ docker compose up -d --wait
$ npm ci
$ npm run demo
$ npm run traps
```

## ⚠️ Beware of old tutorials

Mongoose has thrown out a lot. If you copy something from 2020, this is what you'll get in version 9:

| In the tutorial | Now |
|---|---|
| `User.findOne(…, (err, user) => …)` | callbacks are gone: `await` |
| `pre('save', function (next) { …; next(); })` | `TypeError: next is not a function`. Take `async function ()` |
| `useNewUrlParser: true`, `useUnifiedTopology: true` | leave them out |
| `{ new: true }` | deprecated: `{ returnDocument: 'after' }` |
| `doc.remove()` | `doc.deleteOne()` |
| `validateSync()` | deprecated: `await doc.validate()` |

---

[← 15b. PostgreSQL and Prisma](../15b-postgresql-prisma/) · [Database](../README.md) · **Next:** [01. MongoDB basics](./01-mongodb-basics-and-setup.md) →
