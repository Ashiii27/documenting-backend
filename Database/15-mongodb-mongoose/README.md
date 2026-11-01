# 15. MongoDB + Mongoose (NoSQL Path)

> Documents, collections, and the object-document mapper that gives Mongo a
> schema — enforced where your application can see it.

## Notes

| # | Note | Covers |
|---|------|--------|
| 01 | [MongoDB Basics & Setup](./01-mongodb-basics-and-setup.md) | documents, collections, `_id`, local + Atlas setup |
| 02 | [Connecting with Mongoose](./02-connecting-with-mongoose.md) | `mongoose.connect`, env vars, lifecycle, errors |
| 03 | [Schemas & Models](./03-schemas-and-models.md) | schema types, options, casting, defaults |
| 04 | [CRUD with Mongoose](./04-crud-with-mongoose.md) | create / find / findById / findByIdAndUpdate / findByIdAndDelete |
| 05 | [Validation](./05-validation.md) | built-in validators, custom validators, messages |
| 06 | [Schema Methods & Statics](./06-methods-and-statics.md) | instance methods, statics, virtuals, `toJSON` |
| 07 | [Populate](./07-populate.md) | `ref`, `populate`, embed vs reference, N+1 |

## Verification status — read this first

The build environment for these notes had **no MongoDB server available**
(no `mongod` binary, and the download host was blocked). So be precise about
what is and is not executed output:

| Area | Verified by running? |
|---|---|
| Schema definition, casting (`"42"` → `42`, trimming/lowercasing) | **Yes** — `mongoose@9.11.4` |
| Validation matrix (required, min, max, enum, match, custom, messages) | **Yes** |
| `ValidationError` shape, `errors` paths | **Yes** |
| Defaults, virtuals, instance methods, statics, `toJSON` transform | **Yes** |
| `save()`, `find()`, `findByIdAndUpdate()`, `populate()` | **No** — needs a live server |
| Index creation, transactions, Atlas behaviour | **No** |

Everywhere a transcript would require a server, the note shows the code and
describes the defined behaviour instead of pretending it ran. Where you see a
real output block, it was executed.

You can reproduce the verified parts with no database at all — `new Model({...}).validate()`
is pure JavaScript. That is exactly why the schema layer is worth learning
first: most Mongoose bugs are schema bugs, and they are cheapest to find.

## Why Mongoose exists at all

MongoDB itself is schemaless: any document can have any shape. That flexibility
moves every integrity check into your code, where it is duplicated, forgotten,
and inconsistent between services. Mongoose's pitch is:

- declare the shape once, in one place
- get casting, validation, and defaults for free
- keep the document model, add the discipline

```
        without Mongoose                     with Mongoose
  db.users.insertOne({ age: "42" })     User.create({ age: "42" })
  // stored as the string "42"          // cast to number 42
  // or maybe 42, or "42", or null      // or rejected with a ValidationError
```

## Recommended order

Read 01–03 before writing any code — 03 is the one that changes how you think.
Then 04 (CRUD), 05 (validation), and 07 (populate) in that order. 06 is a
reference you will come back to.

## Prerequisites

- [Express → 12. RESTful API](../../Express/12-restful-api-design/) — the CRUD you
  are about to build sits behind these routes
- [JavaScript → 06. Async JavaScript](../../JavaScript/06-async-javascript/) —
  every Mongoose call returns a promise (or a thenable query)
- A MongoDB instance: Docker (easiest), Atlas free tier, or a local install

## Version notes (Mongoose 9)

- `document.validateSync()` is **deprecated** — use `await doc.validate()`
- Callbacks are gone; everything is promise-based
- `strictQuery` defaults changed across v6→v7→v9; do not rely on old blog posts
- `mongoose.set('debug', true)` still the fastest way to see real queries
- `findByIdAndUpdate` still does **not** run validators unless you pass
  `runValidators: true`

---

[← Database index](../README.md) · **Next:** [01. MongoDB Basics & Setup](./01-mongodb-basics-and-setup.md) →
