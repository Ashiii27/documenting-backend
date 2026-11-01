# Routing

A route is three things: **a method, a path, and a handler**.

```js
app.get('/users/:id', (req, res) => {
  res.json({ id: req.params.id });
});
```

Everything in this topic is a variation on that sentence — how the path is matched
(`req.params`), how the query string is parsed (`req.query`), how the body is
parsed (`req.body`), which methods answer it, and how to keep the list from becoming
a 900-line file.

| # | Note | Covers |
|---|------|--------|
| 01 | [HTTP methods](./01-http-methods.md) | GET, POST, PUT, PATCH, DELETE, `app.all`, HEAD/OPTIONS |
| 02 | [Route parameters](./02-route-parameters.md) | `req.params`, ordering, optional params, wildcards |
| 03 | [Query strings](./03-query-strings.md) | `req.query`, the parser change in v5, coercion |
| 04 | [Request body](./04-request-body.md) | `express.json()`, `req.body` being `undefined`, 400/413 |
| 05 | [Route chaining](./05-route-chaining.md) | `app.route()`, grouping a resource |
| 06 | [`express.Router()`](./06-express-router.md) | modular routes, `baseUrl`, `mergeParams` |

> Verified on **Express 5.3.0**, Node **v22.22.3**. Every request/response pair
> below was produced by running a server and calling it with `curl`.

## Read this before following any Express tutorial

**Express 5 changed the router.** npm installs 5.x by default now, and the routing
syntax most posts use **throws at startup**:

| Pattern | Express 4 | Express 5.3.0 |
|---|---|---|
| `app.get('*')` | works | ❌ `Missing parameter name at index 1: *` |
| `app.get('/files/*')` | works | ❌ `Missing parameter name at index 8: /files/*` |
| `app.get('/files/*splat')` | n/a | ✅ `req.params.splat` = `['a','b','c']` |
| `app.get('/opt/:id?')` | works | ❌ `Unexpected ? at index 8: /opt/:id?` |
| `app.get('/opt{/:id}')` | n/a | ✅ `req.params.id` or `{}` |
| `app.get('/n/:id(\\d+)')` | works | ❌ `Unexpected ( at index 8: /n/:id(\d+)` |

Those messages are verbatim. There is no deprecation warning — the app simply fails
to boot. Details and replacements are in
[02-route-parameters.md](./02-route-parameters.md).

Three more v5 behaviours that differ from every v4 tutorial (all verified in the
notes that follow):

- `req.body` is **`undefined`** when no body parser matched — v4 gave `{}`.
- `req.query` uses a **simple** parser by default, so `?filter[name]=x` produces the
  key `"filter[name]"`, not a nested object.
- **Async errors are caught**: a rejected promise in a handler goes to your error
  middleware automatically.

## The whole topic in one file

```js
const express = require('express');

const app = express();
app.use(express.json());                    // ← req.body (note 04)

app.get('/items', listItems);               // ← methods   (note 01)
app.post('/items', createItem);
app.get('/items/:id', getItem);             // ← params    (note 02)
//                   ^ GET /items?limit=10  ← query     (note 03)

app.route('/tasks')                         // ← chaining  (note 05)
  .get(listTasks)
  .post(createTask);

app.use('/api/v1', apiRouter);              // ← Router()  (note 06)
app.listen(3000);
```

## The request pipeline

```
  POST /api/v1/users/7/posts?draft=true
        │
        ▼
  ┌─────────────────────────────────────────────┐
  │ app.use(...) middleware, in order           │  parse body, log, auth
  └─────────────────────────────────────────────┘
        │
        ▼
  ┌─────────────────────────────────────────────┐
  │ router: match method + path                 │
  │   /api/v1  → mounted router                 │
  │   /users   → users router                   │
  │   /:id     → req.params = { id: '7' }       │
  │   /posts   → posts router (mergeParams)     │
  └─────────────────────────────────────────────┘
        │
        ▼
  req.method  = 'POST'
  req.params  = { id: '7' }            from the path
  req.query   = { draft: 'true' }      from ?...
  req.body    = { ... }                from the body, if parsed
  req.baseUrl = '/api/v1/users'
  req.path    = '/7/posts'
```

Four different sources of input, four different trust levels, four different
validation stories. That's the whole topic.

## Where these notes sit

Express is a framework, so it lives here rather than in
[Foundations/](../../Foundations/) — that folder is deliberately framework-free.
Prerequisites, in order:

1. [Built-in Node Modules → `http`](../../Foundations/07-builtin-node-modules/03-http.md)
   — what `express` is wrapping.
2. [How the Internet Works](../../Foundations/01-how-the-internet-works/) — HTTP
   methods and status codes.
3. [JavaScript → Asynchronous JavaScript](../../JavaScript/06-async-javascript/) —
   handlers are async.
4. [npm](../../npm/) — installing Express, `npm run dev` while you curl it.
