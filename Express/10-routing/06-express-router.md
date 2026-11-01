# `express.Router()` → modular routes

Once an app passes ~20 routes, one file stops working: it's 600 lines, every change
conflicts, and nobody can tell which endpoints exist.

`express.Router()` is a mini-app with only routing — no `listen`, no settings. You
define routes on it, export it, and **mount** it at a path:

```js
// routes/users.js
const router = require('express').Router();

router.get('/', listUsers);
router.get('/:id', getUser);

module.exports = router;
```

```js
// app.js
const users = require('./routes/users');
app.use('/users', users);           // GET /users/7 → router's '/:id'
```

> Verified on Express 5.3.0 / Node v22.22.3.

## 1. Mounting is prefix + delegation

```
request:  GET /users/7
              │
   app.use('/users', usersRouter)
              │  strip '/users'
              ▼
   router sees: GET /7   → matches router.get('/:id')
```

Inside the router, the visible path is only the remainder. Verified:

```console
$ curl http://localhost:3479/api/ping
{"ping":true,"baseUrl":"/api","path":"/ping"}
```

| Property | Value | Means |
|---|---|---|
| `req.baseUrl` | `/api` | the mount path |
| `req.path` | `/ping` | the remainder this router matched |
| `req.originalUrl` | `/api/ping` | the untouched URL |
| `req.url` | `/ping` | path + query, as the router sees it |

`req.originalUrl` is what you log; `req.baseUrl + req.path` reconstructs it.

## 2. The file layout that scales

```
src/
├── app.js                 # express(), global middleware, app.use(mounts)
└── routes/
    ├── index.js           # optional: mounts everything under /api/v1
    ├── users.js
    ├── posts.js
    └── health.js
```

```js
// src/routes/users.js
const express = require('express');
const router = express.Router();
const db = require('../db');

router.get('/', async (req, res) => {
  res.json(await db.users.list(req.query));
});

router.get('/:id', async (req, res) => {
  const user = await db.users.find(req.params.id);
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json(user);
});

module.exports = router;
```

```js
// src/app.js
const express = require('express');
const app = express();

app.use(express.json());
app.use('/users', require('./routes/users'));
app.use('/posts', require('./routes/posts'));
app.use('/health', require('./routes/health'));

module.exports = app;        // server.js calls app.listen()
```

Exporting `app` separately from `listen()` is what makes integration tests possible
(supertest can drive `app` without binding a port).

### Nesting routers

A router can mount other routers — the standard `/api/v1` grouping:

```js
const api = express.Router();
api.use('/users', require('./routes/users'));
api.use('/posts', require('./routes/posts'));
api.get('/health', (req, res) => res.json({ ok: true }));

app.use('/api/v1', api);
```

```
POST /api/v1/users/7/posts
      └─ /api/v1 ─┘└ users ┘└ /:id ┘└ posts ┘
```

Each level strips its own prefix before delegating. Verified: `/api/v1/users/9`
resolves through two mounted routers to `{ userId: '9' }`.

## 3. Router-level middleware

`router.use(...)` applies to **every route defined below it in that router**:

```js
const api = express.Router();

api.use((req, res, next) => {
  res.set('x-api', 'hit');           // verified: present on all /api responses
  next();
});

api.get('/ping', handler);           // x-api: hit
```

```console
$ curl -i http://localhost:3479/api/ping | grep -i x-api
x-api: hit
```

This is the cleanest place for auth on a whole resource family:

```js
router.use(requireAuth);
router.use(loadOwnership);           // 403 if the record isn't the caller's
```

Ordering works exactly like the app: middleware registered after a route does not
affect it. `router.use(mw)` before all routes = applies to all; after some routes =
applies to the rest.

A router is real middleware, so it can be mounted conditionally too:

```js
if (process.env.NODE_ENV !== 'production') {
  app.use('/debug', require('./routes/debug'));
}
```

That's the safe way to ship internal endpoints: they *don't exist* in production.

## 4. `mergeParams` — when a nested router needs the parent's params

By default a router starts with an **empty** `req.params`. Mount-path params belong
to the parent.

```js
const postsNoMerge = express.Router();                     // default: false
postsNoMerge.get('/', (req, res) => res.json({ params: req.params }));

const postsMerge = express.Router({ mergeParams: true });
postsMerge.get('/', (req, res) => res.json({ params: req.params }));

const users = express.Router();
users.use('/:userId/posts', postsNoMerge);
users.use('/:userId/postsM', postsMerge);
app.use('/users', users);
```

```console
$ curl http://localhost:3472/users/9/posts    → {"router":"no-merge","params":{}}
$ curl http://localhost:3472/users/9/postsM   → {"router":"merge","params":{"userId":"9"}}
```

Same for app-level mounts — verified: `app.use('/orgs/:orgId', orgRouter)` gives
`{}` inside `orgRouter`:

```console
$ curl http://localhost:3479/orgs/42/members → {"params":{}}
```

The fix is `express.Router({ mergeParams: true })` on the **router that needs to
see** the ancestor's param. Note the precedence subtlety: with mergeParams, a param
of the same name declared in the child wins.

## 5. 404s and errors, scoped

A router can own its own 404 for its prefix:

```js
api.use((req, res) => res.status(404).json({ where: 'api router', path: req.path }));
```

```console
$ curl http://localhost:3479/api/anything    → {"where":"api router","path":"/anything"}
$ curl http://localhost:3479/elsewhere       → {"where":"app","path":"/elsewhere"}
```

The router's handler only runs for requests that reached the router, i.e. under
`/api`. Anything else continues down the app's stack. Useful when an API prefix
should return JSON while the rest of the app serves HTML.

Error handlers are the same idea, with four arguments:

```js
// routes/users.js
router.use((err, req, res, next) => {
  if (err.code === 'NOT_FOUND') return res.status(404).json({ error: 'no such user' });
  next(err);                    // ← pass on anything you don't own
});
```

**Always call `next(err)`** for errors you don't recognise. Swallowing them turns a
500 into an empty 404 and hides bugs for months.

## 6. Router options

```js
express.Router({
  caseSensitive: true,    // /Users ≠ /users
  strict: true,           // /thing ≠ /thing/
  mergeParams: true,      // inherit ancestor params
});
```

Verified with a router mounted at `/strict` using the first two:

```console
/strict/thing   -> 200
/strict/thing/  -> 404      ← strict
/strict/THING   -> 404      ← caseSensitive
```

At app level the same two knobs exist as `app.set('case sensitive routing', true)` /
`app.set('strict routing', true)`. Defaults are `false` for both, so `/items/` and
`/ITEMS` normally hit the `/items` route (verified: both 200).

Opinion: leave them `false`. Trailing-slash strictness generates support tickets and
breaks clients that append `/`.

## 7. Common shapes

**Resource router with a chained block per path** (see
[05-route-chaining.md](./05-route-chaining.md)):

```js
router.route('/').get(list).post(create);
router.route('/:id').all(load).get(show).put(replace).delete(destroy);
```

**Versioned API**

```js
app.use('/api/v1', require('./routes/v1'));
app.use('/api/v2', require('./routes/v2'));
```

Versioning by mount path means both versions can share middleware and models, and a
`Sunset` header or deprecation warning can be attached per version.

**Feature router**

```js
app.use('/billing', require('./features/billing/routes'));
```

Routes, controllers, and services live together; you can delete the folder and the
feature is gone — no archaeology in a shared `routes/` directory.

**Shared middleware per router**

```js
const admin = express.Router();
admin.use(requireAuth, requireRole('admin'));
admin.get('/stats', stats);
admin.get('/users', adminList);
app.use('/admin', admin);
```

One line of auth for the whole area, and it's impossible to add an admin route
"forgetting" the check — the check is on the mount.

## 8. Pitfalls

- **Mount order.** `app.use('/users', users)` before `app.use('/users/me', me)` means
  `me` never runs — routers are tried in order, like routes.
- **Expecting parent params** → `mergeParams: true`.
- **`router.listen()`** — doesn't exist; only `app` listens.
- **Mounting the same router twice** with state — routers are stateless, so mounting
  twice is fine, but middleware runs twice.
- **A catch-all inside a router** swallowing the app's 404 handler — intended for its
  prefix, but surprising if the mount path is `/`.
- **Defining routes after `module.exports`** — works, but nothing registers them.
- **Circular requires** (`routes/users.js` requires `app.js` which requires it) — pass
  what you need (db, config) as a module, or a factory function.
- **One giant `routes/index.js`** — that's the file you were trying to escape.

## 9. Cheat sheet

```js
const router = express.Router();
const router = express.Router({ mergeParams: true, caseSensitive: true, strict: true });

router.get('/:id', h);
router.use(mw);                  // all routes below, in this router
router.route('/x').get(a).post(b);

app.use('/users', router);       // mount (prefix)
api.use('/users', usersRouter);  // nest

req.baseUrl      // '/users'
req.path         // '/7'
req.originalUrl  // '/api/v1/users/7'
```

```
file per resource → routes/users.js exports a Router
app.js           → app.use mounts; exports app (no listen) for tests
404 per prefix   → router.use((req,res)=>…) before leaving the router
```
