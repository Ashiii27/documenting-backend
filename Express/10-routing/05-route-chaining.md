# Route chaining (`app.route`)

Repeating the same path is the most common shape in a REST API:

```js
app.get('/tasks', listTasks);
app.post('/tasks', createTask);
app.put('/tasks/:id', replaceTask);
app.patch('/tasks/:id', updateTask);
app.delete('/tasks/:id', removeTask);
```

`app.route()` lets you declare the path **once** and hang the verbs off it:

```js
app.route('/tasks/:id')
  .get(getTask)
  .put(replaceTask)
  .patch(updateTask)
  .delete(removeTask);
```

> Verified on Express 5.3.0 / Node v22.22.3.

## 1. It's a chainable route object

`.route(path)` returns a `Route`, and each verb method returns the route again — so
the chain is just method chaining. That means you can keep a reference:

```js
const items = app.route('/items');

items.get(list).post(create);          // equivalent to app.get('/items', list) + app.post(...)
```

Two things this buys you:

- **One place to change the path.** Rename `/tasks` → `/v2/tasks` in a single line.
- **Visual grouping.** Reading the file, you can see which verbs a resource
  supports without scanning for the path string six times.

Verified chain (GET/POST/PUT/DELETE registered):

```console
GET     /tasks -> 200 {"verb":"GET"}
POST    /tasks -> 201 {"verb":"POST","body":{"t":1}}
PUT     /tasks -> 200 {"verb":"PUT"}
DELETE  /tasks -> 200 {"verb":"DELETE"}
PATCH   /tasks -> 404 <!DOCTYPE html><pre>Cannot PATCH /tasks</pre>
```

The `PATCH` line is the useful warning: **chaining doesn't add verbs you didn't
call.** The path exists, `PATCH` isn't registered, so Express falls through to the
404 handler — same as separate `app.get`/`app.post` calls.

## 2. `.all()` — middleware for every verb in the chain

The one thing chaining does that separate calls can't do as cleanly:

```js
const note = (req, res, next) => { req.trail = (req.trail || '') + 'shared>'; next(); };

app.route('/tasks')
  .all(note)                                  // runs for GET, POST, PUT, … on this path
  .get((req, res) => res.json({ verb: 'GET', trail: req.trail }))
  .post((req, res) => res.status(201).json({ verb: 'POST', trail: req.trail }));
```

```console
$ curl http://localhost:3478/tasks
{"verb":"GET","trail":"shared>"}

$ curl -X POST -d '{"a":1}' -H 'content-type: application/json' http://localhost:3478/tasks
{"verb":"POST","trail":"shared>"}
```

`.all()` is registered first, so it runs before the verb handlers — that's
route-scoped middleware: rate limiting, ownership checks, loading the record by
`:id`.

```js
app.route('/tasks/:id')
  .all(loadTask)                    // one DB lookup for every verb below
  .get((req, res) => res.json(req.task))
  .patch((req, res) => res.json({ ...req.task, ...req.body }))
  .delete((req, res) => { req.task.remove(); res.status(204).end(); });
```

Without chaining, `loadTask` has to be repeated on each registration, so it drifts.
This is the main reason to prefer `app.route()` over separate calls.

Note: `.all()` on a **route** is not the same as `app.all(path, mw)`. `app.all`
creates a new route that matches every verb; `.all()` attaches middleware to an
existing chained route. They behave similarly, but only `.all()` keeps everything
in one declaration.

## 3. `router.route()` — the same thing inside a router

```js
const router = express.Router();

router.route('/:id')
  .get((req, res) => res.json({ router: 'GET', params: req.params }))
  .patch((req, res) => res.json({ router: 'PATCH', body: req.body }));

app.use('/things', router);
```

```console
$ curl http://localhost:3478/things/3         → {"router":"GET","params":{"id":"3"}}
$ curl -X PATCH -d '{"x":1}' -H 'content-type: application/json' http://localhost:3478/things/3
                                               → {"router":"PATCH","body":{"x":1}}
```

This is the usual shape in practice: a resource router with one chained block per
path (see [06-express-router.md](./06-express-router.md)).

## 4. A full chained resource

```js
// routes/tasks.js
const express = require('express');
const router = express.Router();
const db = require('../db');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const loadTask = wrap(async (req, res, next) => {
  const task = await db.tasks.find(req.params.id);
  if (!task) return res.status(404).json({ error: 'not found' });
  req.task = task;
  next();
});

router
  .route('/')
  .get(wrap(async (req, res) => res.json(await db.tasks.list(req.query))))
  .post(wrap(async (req, res) => {
    const task = await db.tasks.create(req.body);
    res.status(201).location(`/tasks/${task.id}`).json(task);
  }));

router
  .route('/:id')
  .all(loadTask)
  .get((req, res) => res.json(req.task))
  .put(wrap(async (req, res) => {
    const { title, done } = req.body;
    if (typeof title !== 'string') return res.status(400).json({ error: 'title required' });
    res.json(await db.tasks.replace(req.params.id, { title, done: Boolean(done) }));
  }))
  .patch(wrap(async (req, res) => res.json(await db.tasks.update(req.params.id, req.body))))
  .delete(wrap(async (req, res) => {
    await db.tasks.remove(req.params.id);
    res.status(204).end();
  }));

module.exports = router;
```

Nine lines shorter than the scattered version, and every verb for `/:id` shares the
same existence check.

## 5. Chaining with `next`, arrays, and error flow

Verb methods accept the same handler signatures as `app.get` — multiple handlers,
arrays of handlers:

```js
app.route('/admin/reports')
  .all(requireAuth, requireRole('admin'))
  .get(validateQuery(ReportQuery), generateReport);
```

Errors thrown (or rejections) inside any handler in the chain skip to the error
middleware, exactly as elsewhere. In Express 5 that includes **async** handlers:

```console
/boom      -> {"handledBy":"error middleware","message":"async boom"}
/boom-sync -> {"handledBy":"error middleware","message":"sync boom"}
```

With Express 4 you'd need a `wrap()`/`express-async-handler` for the async case; in
v5 it's automatic. If you're on v4, keep the `wrap` helper shown above — it's
harmless in v5 too.

## 6. When *not* to chain

- **One verb per path** — `app.get('/health', h)` is clearer than a chain of one.
- **Different middleware per verb on the same path**, where the middleware isn't
  shared:

  ```js
  app.get('/profile', cacheFor(60), getProfile);       // clearer unchained
  app.post('/profile', requireAuth, updateProfile);
  ```

  A chain with `.all()` would force the middleware onto both.
- **Paths differ.** `app.route()` is per-path; `/items` and `/items/:id` are two
  chains.
- **Route files that a code generator reads.** Some tooling (Swagger generators,
  newer `@nestjs`-style patterns) inspects `app.get` calls; chaining hides them.

Chain when the verbs genuinely belong to one resource path and share setup. Don't
chain to save keystrokes.

## 7. Pitfalls

- **Assuming chaining implies all verbs.** It doesn't; unregistered verbs 404.
- **Putting `.all()` last.** Handlers run in registration order — `.all()` after
  `.get()` won't run for GET.
- **Thinking `.all()` scopes to the whole app.** It scopes to that route's path
  only; use `router.use()` for broader scoping.
- **No 405.** Even with a chain, an unsupported verb yields 404. If the API contract
  needs 405, compute the allowed set yourself:

  ```js
  const ALLOWED = { '/tasks': 'GET, POST, PUT, DELETE' };
  app.use((req, res) => {
    const allow = ALLOWED[req.path];
    if (allow) return res.status(405).set('Allow', allow).json({ error: 'method not allowed' });
    res.status(404).json({ error: 'not found' });
  });
  ```

- **Forgetting `next()` in `.all()` middleware.** The request hangs until the client
  times out — no error, no log line saying why.

## 8. Cheat sheet

```js
app.route('/tasks')
  .all(mwForEveryVerb)        // must come first
  .get(getAll)
  .post(create)
  .put(replace)
  .patch(update)
  .delete(remove);

router.route('/:id').all(load).get(show).delete(destroy);

const r = app.route('/x');            // the route object, reusable
```

```
chained verbs only = registered verbs (others 404)
.all() runs in registration order → put it first
same API as app.get: multiple handlers, arrays, async
```
