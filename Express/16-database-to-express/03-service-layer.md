# 03. Service Layer

> The layer that answers "what is true in this application" — and the only one
> allowed to decide that a duplicate title is a 409.

> **Verification:** the service below is the one that ran in this environment
> (Express 5.3.0, `pg`, PostgreSQL 18.6). Transcripts are captured output.

## Why a third layer

Controllers translate HTTP; models translate rows. Neither is a good home for
rules that span both:

```js
// where does this go?
"a task title must be unique across the whole system"
"creating a task must also write an audit row, atomically"
"a deleted task may not be updated"
"a duplicate-key error from Postgres must become a 409"
```

Put it in the controller and you duplicate it in the next endpoint that creates
a task. Put it in the model and the model needs to know about HTTP status
concepts. So: a service.

```
controller          "GET /tasks/7 failed"        → status code, JSON shape
    ▼
service             "there is no task 7"          → domain error
    ▼
model               "no rows"                     → null
```

Each layer converts the failure one step up into the vocabulary of its own
layer. That is the entire design.

## The service, for real

```js
// src/services/task.service.mjs
import { TaskModel } from '../models/task.model.mjs';
import { notFound, conflict } from '../errors.mjs';

const UNIQUE = '23505';

// Business rules live here — not in the controller, not in the model.
export const TaskService = {
  async list(query) {
    return TaskModel.list(query);
  },

  async get(id) {
    const task = await TaskModel.findById(id);
    if (!task) throw notFound('task');
    return task;
  },

  async create(input) {
    try {
      // two writes that must both happen, or neither
      return await TaskModel.withTransaction(async (client) => {
        const task = await TaskModel.create(input, client);
        await client.query('INSERT INTO task_events (task_id, kind) VALUES ($1,$2)', [task.id, 'created']);
        return task;
      });
    } catch (err) {
      if (err.code === UNIQUE) throw conflict(`a task titled "${input.title}" already exists`);
      throw err;
    }
  },

  async update(id, changes) {
    try {
      const task = await TaskModel.update(id, changes);
      if (!task) throw notFound('task');
      return task;
    } catch (err) {
      if (err.code === UNIQUE) throw conflict('another task already uses that title');
      throw err;
    }
  },

  async remove(id) {
    const ok = await TaskModel.remove(id);
    if (!ok) throw notFound('task');
  },
};
```

Read the `create` method again — it contains three things that belong nowhere
else:

1. **a transaction boundary** (two writes, one unit)
2. **a translation of a database error into a domain error** (`23505` → 409)
3. **a business fact** (titles are unique, and the message names the title)

## Domain errors

```js
// src/errors.mjs
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    if (details) this.details = details;
  }
}
export const notFound = (what = 'resource') => new HttpError(404, `${what} not found`);
export const conflict = (msg) => new HttpError(409, msg);
export const validationFailed = (details) => new HttpError(422, 'validation failed', details);
```

The service throws `HttpError`; the controller never sees a status code decision;
one middleware renders it:

```js
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  if (status >= 500) console.error(err);          // log the stack, once
  res.status(status).json({
    error: status >= 500 ? 'internal server error' : err.message,
    ...(err.details ? { details: err.details } : {}),
  });
}
```

Two rules encoded there:

- **500s never leak internals** — the client gets `internal server error`, the
  log gets the stack.
- **4xx messages are for humans** — a service-generated message is the API
  contract.

## Mapping database errors to HTTP

This table is the heart of the layer. It is the same table for every database,
just with different codes:

| Database signal | Meaning | Domain error | HTTP |
|---|---|---|---|
| Postgres `23505` / Mongo `11000` / Prisma `P2002` | unique violation | `conflict` | **409** |
| Postgres `23503` / Prisma `P2003` | foreign key violation | `unprocessable` | **422** |
| Postgres `23514` | check violation | `unprocessable` | **422** |
| Postgres `23502` | not-null violation | `unprocessable` | **422** |
| Mongo `ValidationError` | schema validation | `unprocessable` | **422** |
| Mongo `CastError` | bad id/value | `badRequest` | **400** |
| Postgres `40001` | serialization failure | retry, then 503 | 503 |
| no rows affected | not found | `notFound` | **404** |

Measured, through the real stack:

```bash
curl -X POST -d '{"title":"write docs"}' …   # second time
```

```
409 {"error":"a task titled \"write docs\" already exists"}
```

The message came from the service. The `409` came from `HttpError`. The JSON
came from one middleware. Nothing in the controller or model knows any of it.

## Transactions with a shared client

A transaction only works if every statement runs on **the same connection**.
That is why `create` passes `client` down into the model:

```js
// model
async create({ title, done, priority }, client = null) {
  const run = (client ?? pool).query.bind(client ?? pool);
  const { rows } = await run('INSERT INTO tasks … RETURNING …', [title, done, priority]);
  return rows[0];
}
```

```js
// model helper
async withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();                 // without this the pool drains
  }
}
```

The payoff is observable. After two successful creates **and one duplicate
attempt**, the audit table holds exactly one row per task:

```
{"data":[{"id":1,"kind":"created","at":"2026-11-01T18:00:53.952Z"}]}
{"data":[{"id":2,"kind":"created","at":"2026-11-01T18:00:53.970Z"}]}
```

The failed insert rolled back its `task_events` row. Without the transaction you
would find orphan audit rows for tasks that were never created — a bug that
shows up weeks later as "impossible" data in a report.

## What belongs in a service

| Belongs | Does not belong |
|---|---|
| "a title must be unique" | `res.status(409)` |
| "create task + audit row atomically" | `req.body` access |
| "soft-deleted tasks are invisible" | SQL strings |
| "only the owner may update" | JSON shape decisions |
| retry on serialization failure | express imports |

If a service ever imports `express`, a boundary has leaked. It should be callable
from a CLI, a queue worker, or a test with no HTTP at all.

## Testing a service without a server

The point of the layer, in one test:

```js
import { describe, it, expect, vi } from 'vitest';
import { TaskModel } from '../src/models/task.model.mjs';

vi.spyOn(TaskModel, 'findById').mockResolvedValue(null);

const { TaskService } = await import('../src/services/task.service.mjs');

it('404s on a missing task', async () => {
  await expect(TaskService.get(999)).rejects.toMatchObject({ status: 404 });
});
```

No Express, no database, no HTTP. Then one integration test hits the real
endpoint to prove the wiring — that is the right ratio.

## When to skip it

- A pure CRUD app where every service method is `return Model.x(...)` with no
  rules. The indirection buys nothing yet.
- A prototype you will throw away.

Add the layer at the first sign of any of: a rule that spans two models, a
transaction, an error that needs translating, or the same rule wanted by two
endpoints. That moment arrives earlier than people expect — in this app it
arrived at "creation also writes an audit row".

## Pitfalls

- **Pass-through services** that add a file per model and nothing else. If it
  only forwards, delete it until it earns its keep.
- **Services that return `res.json`** — now they need HTTP to be tested.
- **Mixing `req` into services** — accept plain arguments (`{ title }`), not
  `req.body`.
- **Losing the transaction client** by calling `query()` (the pool) inside a
  transactional flow — the statement runs outside the transaction and survives
  the rollback.
- **Catching the error inside the transaction callback** — the commit proceeds.
  Re-throw.
- **Leaking the SQLSTATE into the API** — `23505` means nothing to a client.
- **Logging 4xx as errors** — your error budget and alerts become noise.

## Cheat sheet

```
controller  → status codes, headers, JSON shape           no rules
service     → rules, transactions, error translation      no req/res, no SQL
model       → SQL/ORM                                     no status codes

translate   23505 / 11000 / P2002  → 409 conflict
            23503 / P2003          → 422
            23514 / 23502          → 422
            no rows                → 404
            unknown                → rethrow → 500 (logged, not exposed)

transaction client = await pool.connect()
            BEGIN → fn(client) → COMMIT | ROLLBACK → release() in finally

Smell test:  does the service import express?  → boundary leaked
             is the service only `return Model.x()`? → delete it until needed
```

---

[← 02. Separating Routes → Controllers → Models](./02-routes-controllers-models.md) · [16 index](./README.md) · **Next:** [04. Data Validation with Joi or Zod](./04-data-validation-zod-joi.md) →
