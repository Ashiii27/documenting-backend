# 02. Separating Routes → Controllers → Models

> Three folders, one direction of dependency, and a request that never surprises
> you.

> **Verification:** the code in this note is the app that ran in this
> environment — Express 5.3.0, `pg`, real PostgreSQL 18.6. All transcripts are
> captured output.

## Routes: URL → function

```js
// src/routes/task.routes.mjs
import { Router } from 'express';
import { TaskController } from '../controllers/task.controller.mjs';
import { validate } from '../middleware/validate.mjs';
import { createTaskSchema, updateTaskSchema, listTaskQuerySchema } from '../schemas/task.schema.mjs';

export const router = Router();

router
  .route('/tasks')
  .get(validate({ query: listTaskQuerySchema }), TaskController.list)
  .post(validate({ body: createTaskSchema }), TaskController.create);

router.get('/tasks/:id/events', TaskController.events);

router
  .route('/tasks/:id')
  .get(TaskController.show)
  .patch(validate({ body: updateTaskSchema }), TaskController.update)
  .delete(TaskController.destroy);
```

A route file should read like a table of contents. If it contains an `if`, move
it out. Notice what is **not** here: no SQL, no business rules, no response
shaping.

Mounted once:

```js
// src/app.mjs
import express from 'express';
import { router } from './routes/task.routes.mjs';
import { notFoundHandler, errorHandler } from './errors.mjs';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  app.use('/api/v1', router);        // version prefix lives in one place
  app.use(notFoundHandler);
  app.use(errorHandler);             // last, four arguments
  return app;
}
```

A factory instead of a module-level `app` is what makes the test suite able to
create a fresh app per test file.

## Controllers: HTTP ⇄ data

```js
// src/controllers/task.controller.mjs
import { TaskService } from '../services/task.service.mjs';

// Controllers translate HTTP <-> service calls. No SQL, no business rules.
export const TaskController = {
  async list(req, res) {
    const q = req.validated.query;
    const { items, total } = await TaskService.list(q);
    res.json({
      data: items,
      meta: { total, limit: q.limit, offset: q.offset, hasMore: q.offset + items.length < total },
    });
  },

  async show(req, res) {
    res.json(await TaskService.get(Number(req.params.id)));
  },

  async events(req, res) {
    res.json({ data: await TaskService.events(Number(req.params.id)) });
  },

  async create(req, res) {
    const task = await TaskService.create(req.validated.body);
    res.status(201).location(`/api/v1/tasks/${task.id}`).json(task);
  },

  async update(req, res) {
    res.json(await TaskService.update(Number(req.params.id), req.validated.body));
  },

  async destroy(req, res) {
    await TaskService.remove(Number(req.params.id));
    res.status(204).end();
  },
};
```

Note how short these are. `show` is one line because "not found → 404" is
*thrown* by the service and handled once, centrally.

Rules that keep controllers honest:

- they may throw — Express 5 forwards rejected promises to the error middleware
- they own status codes and headers
- they never build SQL and never decide business rules
- they translate between `req`/`res` and plain values

> This reference app serialises rows directly to keep the diff small. In a real
> API add the `taskView` function from [01. MVC Pattern](./01-mvc-pattern.md) —
> it is the only thing stopping `password_hash`-style mistakes, and it is where
> `created_at` becomes `createdAt` for the client.

## Models: data and persistence only

```js
// src/models/task.model.mjs
import { query, pool } from '../db/pool.mjs';

// The model owns SQL. Nothing above it knows what a "SQL" is.
export const TaskModel = {
  async list({ limit, offset, done, sort, order }) {
    const where = done === undefined ? '' : 'WHERE done = $3';
    const params = done === undefined ? [limit, offset] : [limit, offset, done];
    const sql = `
      SELECT id, title, done, priority, created_at, updated_at
        FROM tasks ${where}
       ORDER BY ${sort} ${order}
       LIMIT $1 OFFSET $2`;
    const { rows } = await query(sql, params);

    const { rows: [{ count }] } = await query(
      `SELECT count(*)::int AS count FROM tasks ${done === undefined ? '' : 'WHERE done = $1'}`,
      done === undefined ? [] : [done],
    );
    return { items: rows, total: count };
  },

  async findById(id) {
    const { rows } = await query('SELECT * FROM tasks WHERE id = $1', [id]);
    return rows[0] ?? null;
  },

  async create({ title, done, priority }, client = null) {
    const run = (client ?? pool).query.bind(client ?? pool);
    const { rows } = await run(
      `INSERT INTO tasks (title, done, priority) VALUES ($1,$2,$3)
       RETURNING id, title, done, priority, created_at, updated_at`,
      [title, done, priority],
    );
    return rows[0];
  },

  async update(id, changes) {
    const fields = Object.keys(changes);
    if (fields.length === 0) return this.findById(id);
    const sets = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
    const { rows } = await query(
      `UPDATE tasks SET ${sets}, updated_at = now() WHERE id = $1
       RETURNING id, title, done, priority, created_at, updated_at`,
      [id, ...fields.map((f) => changes[f])],
    );
    return rows[0] ?? null;
  },

  async remove(id) {
    const { rowCount } = await query('DELETE FROM tasks WHERE id = $1', [id]);
    return rowCount > 0;
  },
};
```

The model returns rows or `null`. It does not know about `res`, and it does not
know what status code "no rows" deserves.

Two details worth copying:

- **`${sort} ${order}` is interpolated** — safe *only* because the zod schema
  restricts both to a fixed enum (`id | title | created_at`, `asc | desc`).
  Never interpolate anything a user can type freely.
- **`${sets}` is built from `Object.keys(changes)`** — safe only because the
  update schema has `strict()` and a known set of keys. A free-form body here is
  a SQL-injection hole and a "set `id = 999`" hole at once.

## The dependency graph

```
routes ──► controllers ──► services ──► models ──► db
              │                │            │
              ▼                ▼            ▼
           views           errors.mjs    schema (SQL)
```

- `models` imports **nothing** from the layers above it
- `services` import models; they never import `express`
- `controllers` import services and views; they never import `pg`
- `routes` import controllers and schemas

That is what lets you test a service with a fake model, and lets you swap
Postgres for Mongo by rewriting one directory.

## Measured behaviour of the finished app

```bash
curl -i -X POST -H 'content-type: application/json' \
     -d '{"title":"write docs","priority":"high"}' localhost:3500/api/v1/tasks
```

```
HTTP/1.1 201 Created
Location: /api/v1/tasks/1
{"id":1,"title":"write docs","done":false,"priority":"high",
 "created_at":"2026-11-01T17:57:27.278Z","updated_at":"2026-11-01T17:57:27.278Z"}
```

Pagination and coercion in one call:

```bash
curl 'localhost:3500/api/v1/tasks?limit=5&done=false&sort=title&order=desc'
```

```json
{
  "data": [{ "id": 1, "title": "write docs", "done": false, "priority": "high", … }],
  "meta": { "total": 1, "limit": 5, "offset": 0, "hasMore": false }
}
```

`limit=5` arrived as the string `"5"` and left the schema as the number `5` —
that is the zod `coerce` doing its job (note 04).

The full status-code surface, all exercised:

| Request | Result |
|---|---|
| `POST` valid | `201` + `Location` + body |
| `POST` duplicate title | `409 {"error":"a task titled \"write docs\" already exists"}` |
| `POST` invalid body | `422` with field-level details |
| `GET ?limit=1000` | `422` `limit: Too big: expected number to be <=100` |
| `PATCH {"done":true}` | `200`, `updated_at` advanced, `priority` preserved |
| `PATCH {}` | `422` `(root): at least one field is required` |
| `DELETE` existing | `204` |
| `DELETE` again | `404 {"error":"task not found"}` |
| `GET /tasks/1/events` | `200` `{"data":[{"id":1,"kind":"created","at":"…"}]}` |

## Wiring, in order

```js
// src/server.mjs
import { app } from './app.mjs';
import { migrate } from './db/migrate.mjs';

await migrate();                               // schema before traffic
const server = app.listen(process.env.PORT ?? 3000, '0.0.0.0');

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close();
    pool.end().finally(() => process.exit(0));
  });
}
```

`app.mjs` exports the app without listening — that is what makes supertest and
any HTTP-level test possible without binding a port.

## Pitfalls

- **Routes importing the model directly.** It works, and it is exactly how the
  controller layer quietly disappears.
- **`Number(req.params.id)` everywhere but nowhere validated.** `Number('abc')`
  is `NaN`; the model then sends `NaN` to Postgres and you get a 500 instead of a
  400.
- **Putting the version prefix in every route** (`/api/v1/…` × 5) instead of on
  the router mount.
- **Response shaping in three places.** One `view` function, used everywhere.
- **`express.json()` mounted after the routes** — bodies arrive `undefined`.
- **The error handler before the routes** — it never runs.
- **Business logic in a `pre('save')` hook only** — see
  [Database 15/06](../../Database/15-mongodb-mongoose/06-methods-and-statics.md)
  for why update paths bypass it.

## Cheat sheet

```
routes       URL → controller, one table of contents, no logic
controllers  req/res ⇄ plain values, status codes, headers
services     rules, transactions, cross-model work
models       SQL/ORM only, return rows or null
views        public shape — column names never leak

mount        app.use('/api/v1', router)
order        json → routes → notFound → errorHandler
listen       server.mjs (app.mjs exports app, no listen)
```

---

[← 01. MVC Pattern](./01-mvc-pattern.md) · [16 index](./README.md) · **Next:** [03. Service Layer](./03-service-layer.md) →
