# 16. Connecting Database to Express

> A route handler that talks to a database is the default shape of a beginner
> Express app. This topic is about the next step: keeping that handler honest.

## Notes

| # | Note | Covers |
|---|------|--------|
| 01 | [MVC Pattern](./01-mvc-pattern.md) | Model / View / Controller, and what "View" means for a JSON API |
| 02 | [Separating Routes → Controllers → Models](./02-routes-controllers-models.md) | the folder layout, wiring, dependency direction |
| 03 | [Service Layer](./03-service-layer.md) | business logic, transactions, mapping DB errors to HTTP |
| 04 | [Data Validation with Joi or Zod](./04-data-validation-zod-joi.md) | schema validation at the boundary, including the Express 5 trap |

## Verification status

The reference app in notes 02–04 **was written and run** in this environment:

| Piece | Verified |
|---|---|
| Express 5.3.0 + `pg` + real PostgreSQL 18.6 (PGlite over the wire protocol) | **Yes** |
| All endpoints below (201/204/404/409/422 responses, `Location` header) | **Yes** |
| Zod 4.6.7 validation, including query coercion | **Yes** |
| Joi 18.3.1 comparison | **Yes** |
| Express 5 `req.query` getter limitation | **Yes** — it bit us, see 04 |

Transcripts are real. Where a lesson depends on a database that could not run
here (MongoDB, Prisma), the note links to
[Database 15](../../Database/15-mongodb-mongoose/) or
[15b](../../Database/15b-postgresql-prisma/) and says so.

## The shape we are building towards

```
request
   │
   ▼
┌─────────────┐   ┌──────────────┐   ┌─────────────┐   ┌──────────┐
│   routes    │──►│ controllers  │──►│  services   │──►│  models  │
│ (URL → fn)  │   │ (HTTP ⇄ data)│   │ (rules, tx) │   │ (SQL/ORM)│
└─────────────┘   └──────────────┘   └─────────────┘   └──────────┘
        ▲                                     │
        │                                     ▼
   middleware                            database
   (auth, validation, errors)
```

Each layer knows only about the one below it. That single rule is what makes a
database swappable and a service testable.

## The app used throughout

```
src/
├── app.mjs                     express app; no listen()
├── server.mjs                  listen() + graceful shutdown
├── errors.mjs                  HttpError, notFound, conflict, validationFailed
├── db/
│   ├── pool.mjs                pg Pool
│   └── migrate.mjs             schema (tasks + task_events)
├── schemas/
│   └── task.schema.mjs         zod: create / update / list-query
├── middleware/
│   ├── validate.mjs            schema checking → req.validated
│   └── error.mjs               404 + central error handler
├── models/
│   └── task.model.mjs          SQL only
├── services/
│   └── task.service.mjs        rules, transactions, DB error → domain error
├── controllers/
│   └── task.controller.mjs     req/res only
└── routes/
    └── task.routes.mjs         URL → controller
```

## Prerequisites

- [10. Routing](../10-routing/), [11. Middleware](../11-middleware/),
  [12. RESTful API Design](../12-restful-api-design/)
- A database — follow [Database 15b](../../Database/15b-postgresql-prisma/03-setting-up-postgresql.md)
  to get one running, or use the Prisma/Mongoose variants of the model layer
- Node 18+ (top-level `await`, ESM)

## Version notes

- **Express 5.3.0.** Two breaking changes matter here: `req.query` is a
  getter-only property (note 04), and async errors are forwarded automatically —
  no more `try/catch` + `next(err)` boilerplate in every handler.
- **Zod 4.6.7.** `err.errors` is now `err.issues`.
- **`pg` 8.x.** De facto Postgres driver.

---

[← Express index](../README.md) · **Next:** [01. MVC Pattern](./01-mvc-pattern.md) →
