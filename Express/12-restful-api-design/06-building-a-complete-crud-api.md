# Building a complete CRUD API

The previous five notes are rules. This one is the implementation: a tasks API with
versioning, validation, 405s, conditional GET, a consistent error body, and no
framework magic beyond routing and middleware.

Everything below is the code that produced the transcripts in notes 01–05, running on
**Express 5.3.0 / Node v22.22.3**. Total: ~270 lines across seven files.

## 1. The shape

```
src/
├── server.js          listen(port) — nothing else
├── app.js             createApp(): wiring, mounts, middleware order
├── errors.js          HttpError + notFound/badRequest/unprocessable + handlers
├── validate.js        validateTask(body, { partial }) → { value } | { errors }
├── store.js           the data layer (a Map here; swap for a DB)
└── routes/
    ├── tasks.js       /tasks and /tasks/:id (v1)
    └── v2.js          the same data, a different contract
```

Three properties this split buys you:

- **`createApp()` without `listen()`** → tests can drive the app without binding a port.
- **`store.js` is swappable** → routes don't know whether it's a Map, Prisma, or Postgres.
- **`errors.js` is the only place that formats errors** → one shape, everywhere.

## 2. `store.js` — the data layer

Deliberately dumb. Note what it does *not* do: no HTTP, no validation, no status codes.

```js
'use strict';

const tasks = new Map();
let nextId = 1;
const now = () => new Date().toISOString();

function list({ done, q, limit, offset }) {
  let all = [...tasks.values()];
  if (done !== undefined) all = all.filter((t) => t.done === done);
  if (q) all = all.filter((t) => t.title.toLowerCase().includes(q.toLowerCase()));
  all.sort((a, b) => a.id - b.id);
  return { total: all.length, items: all.slice(offset, offset + limit) };
}

function find(id) { return tasks.get(id) ?? null; }

function create({ title, done = false }) {
  const task = { id: nextId++, title, done, createdAt: now(), updatedAt: now() };
  tasks.set(task.id, task);
  return task;
}

function replace(id, { title, done }) {
  const task = find(id);
  if (!task) return null;
  Object.assign(task, { title, done, updatedAt: now() });
  return task;
}

function patch(id, changes) {
  const task = find(id);
  if (!task) return null;
  Object.assign(task, changes, { updatedAt: now() });
  return task;
}

function remove(id) { return tasks.delete(id); }

module.exports = { list, find, create, replace, patch, remove };
```

`replace` vs `patch` look almost identical here *because the record is small* — with a
database they're very different queries, and with `replace` the omitted fields are
written as defaults. Keeping them separate in the store mirrors the HTTP semantics
(note 03 §4–5).

## 3. `errors.js` — one error shape

```js
'use strict';

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    if (details) this.details = details;
  }
}

const notFound = (what = 'resource') => new HttpError(404, `${what} not found`);
const badRequest = (details) => new HttpError(400, 'invalid request body', details);
const unprocessable = (details) => new HttpError(422, 'validation failed', details);

function notFoundHandler(req, res) {
  res.status(404).json({ error: 'not found', method: req.method, path: req.originalUrl });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status >= 500 ? 'internal server error' : err.message,
    ...(err.details ? { details: err.details } : {}),
  });
}

module.exports = { HttpError, notFound, badRequest, unprocessable, notFoundHandler, errorHandler };
```

Why this works with plain `throw` inside an async handler: Express 5 forwards rejected
promises to the error middleware, so `throw notFound('task')` needs no `try/catch` and
no `next(err)` ([Middleware](../11-middleware/07-error-handling-middleware.md) §1).

Note the `status >= 500` branch: 4xx messages reach the client, 5xx messages never do.

## 4. `validate.js` — parse, then act

```js
'use strict';

function validateTask(body, { partial = false } = {}) {
  const errors = [];
  const value = {};

  if (body === undefined || body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: [{ field: 'body', message: 'expected a JSON object' }] };
  }

  const hasTitle = Object.prototype.hasOwnProperty.call(body, 'title');
  const hasDone = Object.prototype.hasOwnProperty.call(body, 'done');

  if (hasTitle || !partial) {
    if (typeof body.title !== 'string' || body.title.trim() === '') {
      errors.push({ field: 'title', message: 'required, must be a non-empty string' });
    } else if (body.title.length > 120) {
      errors.push({ field: 'title', message: 'must be 120 characters or fewer' });
    } else {
      value.title = body.title.trim();
    }
  }

  if (hasDone || (!partial && body.done !== undefined)) {
    if (typeof body.done !== 'boolean') errors.push({ field: 'done', message: 'must be a boolean' });
    else value.done = body.done;
  }

  if (errors.length) return { errors };

  const unknown = Object.keys(body).filter((k) => !['title', 'done'].includes(k));
  return { value, unknown };
}

module.exports = { validateTask };
```

The contract is `{ value } | { errors }`, which is what makes the route code read like
English. Two details worth copying:

- **`value` contains only known fields** — the route never spreads `req.body` into the
  store, so mass assignment is structurally impossible.
- **`partial` changes the required-ness of `title`**, which is the only difference
  between `PUT` and `PATCH` validation here.

Swap in `zod` and the routes don't change:

```js
const Task = z.object({ title: z.string().min(1).max(120), done: z.boolean().optional() });
const parsed = Task.safeParse(req.body);
if (!parsed.success) throw unprocessable(parsed.error.issues.map(toFieldError));
```

## 5. `routes/tasks.js` — the resource

```js
'use strict';

const express = require('express');
const store = require('../store');
const { validateTask } = require('../validate');
const { notFound, badRequest, unprocessable } = require('../errors');

const router = express.Router();

const allow = (...methods) => {
  const advertised = [...methods, 'HEAD', 'OPTIONS'];
  return (req, res, next) => {
    if (req.method === 'OPTIONS') return res.set('Allow', advertised.join(', ')).status(204).end();
    if (methods.includes(req.method) || req.method === 'HEAD') return next();
    res.set('Allow', advertised.join(', '))
      .status(405)
      .json({ error: 'method not allowed', allow: advertised });
  };
};

const parseId = (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'id must be a positive integer' });
  }
  req.taskId = id;
  next();
};

const requireJson = (req, res, next) => {
  if (!req.is('application/json')) {
    return res.status(415).json({ error: 'expected content-type: application/json' });
  }
  next();
};

router
  .route('/tasks')
  .all(allow('GET', 'POST'))
  .get((req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const done = req.query.done === undefined ? undefined : req.query.done === 'true';
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;

    const { total, items } = store.list({ done, q, limit, offset });
    res.json({ data: items, meta: { total, limit, offset, hasMore: offset + items.length < total } });
  })
  .post(requireJson, (req, res) => {
    if (req.body === undefined) throw badRequest([{ field: 'body', message: 'empty body' }]);
    const { value, errors, unknown } = validateTask(req.body);
    if (errors) throw unprocessable(errors);
    if (unknown?.length) console.warn('ignoring unknown fields:', unknown);

    const task = store.create({ title: value.title, done: value.done ?? false });
    res.status(201).location(`/api/v1/tasks/${task.id}`).json(task);
  });

router
  .route('/tasks/:id')
  .all(allow('GET', 'PUT', 'PATCH', 'DELETE'), parseId)
  .get((req, res) => {
    const task = store.find(req.taskId);
    if (!task) throw notFound('task');
    res.json(task);
  })
  .put(requireJson, (req, res) => {
    const { value, errors } = validateTask(req.body);
    if (errors) throw unprocessable(errors);
    const task = store.replace(req.taskId, { title: value.title, done: value.done ?? false });
    if (!task) throw notFound('task');
    res.json(task);
  })
  .patch(requireJson, (req, res) => {
    const { value, errors } = validateTask(req.body, { partial: true });
    if (errors) throw unprocessable(errors);
    if (Object.keys(value).length === 0) throw badRequest([{ field: 'body', message: 'no updatable fields' }]);
    const task = store.patch(req.taskId, value);
    if (!task) throw notFound('task');
    res.json(task);
  })
  .delete((req, res) => {
    if (!store.remove(req.taskId)) throw notFound('task');
    res.status(204).end();
  });

module.exports = { router };
```

Read it as four layers per route, in order:

```
allow(...)      is this method supported here?        405 / OPTIONS
requireJson     is the content type acceptable?       415
parseId         is the id well-formed?                400
validateTask    are the values acceptable?            422
handler         talk to the store, return a status    200/201/204/404
```

Each layer is a separate middleware because each answers a different question with a
different status code. That's what "proper status codes" looks like in code: the status
is decided at the layer that knows, not at the bottom.

## 6. `app.js` — wiring and order

```js
'use strict';

const express = require('express');
const { router } = require('./routes/tasks');
const v2 = require('./routes/v2');
const { notFoundHandler, errorHandler } = require('./errors');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  const v1 = express.Router();
  v1.use(router);
  v1.use(notFoundHandler);

  app.use('/api/v1', (req, res, next) => {
    res.set('Deprecation', 'true');
    res.set('Sunset', 'Wed, 01 Jul 2026 00:00:00 GMT');
    res.set('Link', '</api/v2>; rel="successor-version"');
    next();
  }, v1);

  const v2Router = express.Router();
  v2Router.use('/', v2.router);
  v2Router.use(notFoundHandler);
  app.use('/api/v2', v2Router);

  app.use(notFoundHandler);   // anything outside /api/v1 and /api/v2
  app.use(errorHandler);      // last, four arguments
  return app;
}

module.exports = { createApp };
```

```js
// server.js
const { createApp } = require('./app');
const PORT = process.env.PORT || 3000;
createApp().listen(PORT, () => console.log(`listening on ${PORT}`));
```

The order is the middleware order from
[note 08 of the middleware topic](../11-middleware/08-execution-order.md): parser →
routes → 404 → errors.

## 7. The full lifecycle, by curl

```console
# create
$ curl -i -X POST -H 'content-type: application/json' -d '{"title":"write docs"}' \
       http://localhost:3498/api/v1/tasks
HTTP/1.1 201 Created
Location: /api/v1/tasks/1
{"id":1,"title":"write docs","done":false,"createdAt":"…","updatedAt":"…"}

# list
$ curl 'http://localhost:3498/api/v1/tasks?limit=2&offset=0'
{"data":[{"id":1,…},{"id":2,…}],"meta":{"total":3,"limit":2,"offset":0,"hasMore":true}}

# read one (with a conditional revalidation)
$ curl -o /dev/null -w '%{http_code}\n' -H 'If-None-Match: W/"78-5LHK…"' \
       http://localhost:3498/api/v1/tasks/1
304

# replace (omitted fields reset)
$ curl -X PUT -H 'content-type: application/json' -d '{"title":"only title"}' \
       http://localhost:3498/api/v1/tasks/2
{"id":2,"title":"only title","done":false,…}

# partial update (untouched fields preserved)
$ curl -X PATCH -H 'content-type: application/json' -d '{"done":true}' \
       http://localhost:3498/api/v1/tasks/2
{"id":2,"title":"only title","done":true,…}

# delete, then delete again
$ curl -o /dev/null -w '%{http_code} (body %{size_download} bytes)\n' -X DELETE \
       http://localhost:3498/api/v1/tasks/1
204 (body 0 bytes)
$ curl -X DELETE http://localhost:3498/api/v1/tasks/1
404 {"error":"task not found"}
```

And the failure paths:

```console
$ curl -X POST -H 'content-type: application/json' -d '{}' http://localhost:3498/api/v1/tasks
422 {"error":"validation failed","details":[{"field":"title","message":"required, must be a non-empty string"}]}

$ curl -X POST -H 'content-type: text/plain' -d 'hi' http://localhost:3498/api/v1/tasks
415 {"error":"expected content-type: application/json"}

$ curl -X POST -H 'content-type: application/json' -d '{"title":' http://localhost:3498/api/v1/tasks
400 {"error":"Unexpected end of JSON input"}

$ curl http://localhost:3498/api/v1/tasks/abc
400 {"error":"id must be a positive integer"}

$ curl -X PUT -H 'content-type: application/json' -d '{}' http://localhost:3498/api/v1/tasks
405 Allow: GET, POST, HEAD, OPTIONS

$ curl -X OPTIONS http://localhost:3498/api/v1/tasks/1
204 Allow: GET, PUT, PATCH, DELETE, HEAD, OPTIONS

$ curl http://localhost:3498/api/v1/nope
404 {"error":"not found","method":"GET","path":"/api/v1/nope"}
```

## 8. What the responses guarantee

| Guarantee | Where it comes from |
|---|---|
| Every error has `{ error, … }` | `errorHandler` + `notFoundHandler` |
| `details[]` for field problems | `validateTask` → `unprocessable` |
| 5xx never leaks messages | the `status >= 500` branch |
| `201` always has `Location` | `.location()` in the create handler |
| `204` never has a body | `.end()` |
| `405` always has `Allow` (+ `OPTIONS`) | `allow()` middleware |
| bad ids fail before the store | `parseId` |
| wrong content type fails before validation | `requireJson` |
| lists are capped | `min(max(limit,1),100)` |
| revalidation is cheap | Express `ETag` + `If-None-Match` |
| v1 and v2 share one dataset | one `store`, two serialisers |

## 9. Testing it

`createApp()` exists so tests can import the app:

```js
// test/tasks.test.js  — node --test, no extra dependencies
const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');

let server, base;

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});

test.after(() => server.close());

test('creates a task with 201 and a Location header', async () => {
  const res = await fetch(`${base}/api/v1/tasks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'from test' }),
  });
  assert.equal(res.status, 201);
  assert.match(res.headers.get('location'), /\/api\/v1\/tasks\/\d+$/);
  const task = await res.json();
  assert.equal(task.title, 'from test');
  assert.equal(task.done, false);
});

test('rejects an invalid body with 422 and field details', async () => {
  const res = await fetch(`${base}/api/v1/tasks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(res.status, 422);
  const body = await res.json();
  assert.equal(body.details[0].field, 'title');
});

test('returns 405 with Allow for an unsupported method', async () => {
  const res = await fetch(`${base}/api/v1/tasks`, { method: 'PUT' });
  assert.equal(res.status, 405);
  assert.match(res.headers.get('allow'), /GET/);
});

test('v1 and v2 expose the same record under different field names', async () => {
  const created = await (await fetch(`${base}/api/v1/tasks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'shared', done: true }),
  })).json();

  const v1 = await (await fetch(`${base}/api/v1/tasks/${created.id}`)).json();
  const v2 = await (await fetch(`${base}/api/v2/tasks/${created.id}`)).json();

  assert.equal(v1.title, 'shared');
  assert.equal(v2.item.name, 'shared');
  assert.equal(v2.item.completed, true);
});
```

Because the store is a module-level singleton, tests share state — fine for a
well-ordered suite, but the first thing you'd change for real: make `store` a factory
(`createStore()`) and hang it off the app.

## 10. Where to take it next

| Gap | Next step |
|---|---|
| data evaporates on restart | replace `store.js` with SQLite/Postgres; the routes don't change |
| no auth | `app.use('/api', requireAuth)`; scope every query by `req.user.orgId` |
| no rate limit | `express-rate-limit` per IP or per key |
| no pagination cursors | `WHERE id > $cursor ORDER BY id LIMIT n` — stable under inserts |
| no docs | generate OpenAPI from the route table in this note, or hand-write `openapi.yaml` |
| no observability | `morgan` + a request id + `errorHandler` logging with the same id |
| CORS for browsers | `cors({ origin: [ … ] })` — see [Middleware §6](../11-middleware/06-third-party-middleware.md) |
| one process, one core | stateless already, so run N replicas behind a proxy |

## 11. Checklist for your own CRUD API

- [ ] plural nouns, ids in the path, filters in the query (note 02)
- [ ] `POST 201+Location`, `GET 200`, `PUT/PATCH 200`, `DELETE 204` (note 03)
- [ ] `400` malformed, `404` missing, `405 + Allow`, `415` wrong type, `422` invalid
      values (note 04)
- [ ] one error shape, `details[]` for fields, no 5xx messages (note 04 §6)
- [ ] validation returns *only* known fields — never spread `req.body` into a store
- [ ] list endpoints capped, with `total`/`hasMore`
- [ ] `/api/v1` from day one, even if you never ship a v2 (note 05)
- [ ] `createApp()` separate from `listen()`, and at least one test per status code
- [ ] `HEAD` and `OPTIONS` actually work (they don't, by default, once you add a
      405 handler or a catch-all 404)
