# 16. Connecting Database to Express

> Up to now, everything was in one function: read the request, check it, SQL, rules, answer. It works. Then a second way to borrow a book is added, and somebody copies 40 lines.

> **Verification:** all of it was run with Express 5.3, `pg` 8, zod 4 and PostgreSQL 17. The tests in [`examples/`](./examples/) pass, and they caught five faults that I planted.

## Notes

| # | Note | The thing courses forget |
|---|---|---|
| 1 | [MVC](./01-mvc-pattern.md) | what is the "V" if there's no web page? |
| 2 | [Routes, controllers, models](./02-routes-controllers-models.md) | who may know whom? |
| 3 | [The service layer](./03-service-layer.md) | one copy, 17 loans |
| 4 | [Checking data](./04-data-validation-zod-joi.md) | an innocent `.partial()` that overwrites data |

**New to this?** Do the [databases](../../Database/) first. Then read these in order.

## The example: a library

One copy of "Dune". Three rules:

1. A copy that's gone can't be borrowed.
2. At most three books per person.
3. Nobody has the same book twice.

Sounds like an afternoon's work. But what happens if twenty people click on "borrow" at the same moment? That's exactly the kind of question that shows whether an app is built well.

```mermaid
flowchart LR
  r["request"] --> a["routes<br/>HTTP"] --> v["validate<br/>is it readable?"] --> s["service<br/><b>the rules</b>"] --> m["repository<br/>SQL"] --> d[("PostgreSQL")]
  class s good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

| File | Knows |
|---|---|
| [`loans.routes.mjs`](./examples/src/loans/loans.routes.mjs) | HTTP. No rules, no SQL |
| [`validate.mjs`](./examples/src/validate.mjs) | what input may look like |
| [`loans.service.mjs`](./examples/src/loans/loans.service.mjs) | **the rules.** No HTTP, no SQL |
| [`loans.repository.mjs`](./examples/src/loans/loans.repository.mjs) | SQL. No rules |
| [`errors.mjs`](./examples/src/errors.mjs) | which rule becomes which status code |
| [`app.mjs`](./examples/src/app.mjs) | puts the parts together |

## Try it

```console
$ cd Express/16-database-to-express/examples
$ docker compose up -d --wait        # PostgreSQL, only for your own computer
$ npm ci
$ npm test
$ npm run wrong                      # how not to do it
$ npm start -- --reset               # fresh tables, then the server
$ curl -X POST -H 'content-type: application/json' -d '{"bookId":1,"memberId":1}' http://localhost:3000/loans
```

`docker compose down -v` removes the database again.

---

[← 15. MongoDB and Mongoose](../../Database/15-mongodb-mongoose/) · [Express](../README.md) · **Next:** [01. MVC](./01-mvc-pattern.md) →
