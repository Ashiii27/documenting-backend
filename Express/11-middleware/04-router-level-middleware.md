# Router-level middleware

The same middleware function, mounted on an `express.Router()` instead of the app.
The difference is **scope**: it runs only for requests that reach that router.

```js
const router = express.Router();
router.use(requireAuth);            // applies to every route below, in this router
router.get('/stats', stats);
app.use('/admin', router);          // and only for /admin/*
```

> Verified on Express 5.3.0 / Node v22.22.3.

## 1. `router.use(mw)` — everything in this router

```js
const api = express.Router();

api.use((req, res, next) => {
  res.set('x-api', 'hit');
  next();
});

api.get('/ping', (req, res) => res.json({ ping: true }));
api.get('/users', listUsers);

app.use('/api', api);
```

```console
$ curl -i http://localhost:3479/api/ping | grep -i x-api
x-api: hit
```

Every route in `api` gets the header; nothing outside `/api` does. That's the whole
value proposition: **the mount point is the boundary**.

| Concern | App-level | Router-level |
|---|---|---|
| auth for an admin area | `app.use('/admin', requireAuth)` | `router.use(requireAuth)` |
| rate limit one API surface | mount-path check inside the mw | `router.use(limiter)` |
| JSON only for the API | `app.use('/api', express.json())` | `router.use(express.json())` |
| 404 scoped to a prefix | manual path check | `router.use(notFound)` |

Both are legitimate. The router version keeps the concern next to the routes it
protects — and survives a copy of the folder into another app.

## 2. Ordering inside a router

`router.use()` follows the same rule as `app.use()`: **it affects only what is
registered after it.**

```js
router.get('/public', publicHandler);   // ← no auth
router.use(requireAuth);
router.get('/private', privateHandler); // ← auth
```

That's how you mix public and protected endpoints in one router without repeating
the middleware. It is also the most common source of accidental unauthenticated
endpoints: someone appends `router.get('/admin', …)` **above** the `router.use`
line.

Defensive habit: put middleware at the top, or split the router.

```js
const publicRouter = express.Router();
const privateRouter = express.Router();

privateRouter.use(requireAuth);
privateRouter.get('/orders', listOrders);

router.use(publicRouter);
router.use(privateRouter);
```

## 3. `router.param()` — middleware keyed to a parameter

Runs whenever a route in this router has that param in its path, before the route
handler:

```js
const router = express.Router();

router.param('id', (req, res, next, raw) => {
  if (!/^\d+$/.test(raw)) return res.status(400).json({ error: 'bad id' });
  req.resourceId = Number(raw);
  next();
});

router.get('/:id', show);
router.get('/:id/edit', edit);        // also runs the param middleware
```

Verified — the callback fires per matching route, in registration order:

```console
$ curl http://localhost:3488/things/7
{"where":"route A","id":"7","calls":1}

$ curl http://localhost:3488/things/7/edit
{"where":"route B","id":"7","calls":2}       ← ran again for this route

$ curl http://localhost:3488/things/check/0
{"error":"id 0 invalid"}                     ← second router.param rejected it
```

Signature: `(req, res, next, value)` — note the **value is the 4th argument**, and
the handler has four arguments. Don't confuse this with an error handler: it is
registered with `router.param`, not `router.use`.

When it's worth it:

- numeric/uuid validation for a whole resource family, once
- loading the record so the handlers don't each hit the DB
- slug normalisation (`req.params.slug.toLowerCase()`)

When it isn't: a single route. An inline middleware is clearer.

## 4. Mount-order matters across routers

```js
app.use('/users', usersRouter);
app.use('/users', adminUsersRouter);     // only reached if usersRouter calls next()
```

Routers are tried in mount order and behave like one long middleware chain: the
first one that responds wins, otherwise `next()` continues into the next mount.

This is a feature — a router can be a "catch-all" for its prefix:

```js
app.use('/api', apiRouter);        // normal API routes
app.use('/api', (req, res) => res.status(404).json({ error: 'unknown endpoint' }));
```

…and it's a hazard when the first router ends every request (a router-level 404
handler stops anything mounted later for the same prefix).

## 5. Different stacks per mount

The same router code can be mounted twice with different middleware around it:

```js
const users = require('./routes/users');

app.use('/users', publicCache, users);                    // cached, public
app.use('/admin/users', requireAuth, users);              // authenticated
```

Because `users` only defines routes, the surrounding stack decides the policy. That's
composition — and the reason routers should stay free of app-level concerns like
"which port am I on".

## 6. Error handling inside a router

```js
const router = express.Router();

router.get('/:id', async (req, res) => {
  const user = await db.users.find(req.params.id);
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json(user);
});

// router-scoped error handler: only errors raised inside this router
router.use((err, req, res, next) => {
  if (err.code === 'INVALID_ID') return res.status(400).json({ error: 'bad id' });
  next(err);                                  // ← delegate everything else
});
```

Two rules:

- **Always `next(err)`** for errors you don't own, or the app-level handler never
  sees them and your 500s turn into silent failures or hangs.
- Errors raised in a router **bubble up the app stack**, so a single app-level error
  handler still covers everything (note 07).

Async errors are caught automatically in Express 5, including inside routers.

## 7. Router-level 404s

```js
api.use((req, res) => res.status(404).json({ where: 'api router', path: req.path }));
```

```console
$ curl http://localhost:3479/api/anything    → {"where":"api router","path":"/anything"}
$ curl http://localhost:3479/elsewhere       → {"where":"app","path":"/elsewhere"}
```

The router's handler only runs for requests that **reached the router** — i.e. under
`/api`. This is how an API prefix returns JSON while the rest of the site returns
HTML.

Note `req.path` inside the router is the remainder (`/anything`), not the full path.

## 8. Middleware ordering cheat sheet

```
app.use(A)                 A runs for everything
app.use('/api', B)         A → B for /api/*,  A for everything else
app.use('/api', apiRouter) A → B → [router: C → D → route]
app.use(E)                 A → B → router → E        (E only if nothing responded)
app.use(errHandler)        last, 4-arity, catches everything above
```

## 9. Pitfalls

- **Routes added above `router.use(auth)`** → unauthenticated endpoints.
- **A router-level 404 that ends the request** → app-level middleware mounted later
  never runs for that prefix.
- **Mounting a router before the body parser** → `req.body` undefined inside it.
- **`router.param` with a 3-argument signature** → it's treated differently; the
  value comes fourth.
- **Swallowing errors** in a router error handler instead of `next(err)`.
- **Putting app-wide concerns (CORS, helmet) in a router** → they only apply under
  that mount, which is rarely what you want.
- **Circular requires** between routers — mount them in `app.js`, not inside each
  other.

## 10. Cheat sheet

```js
const router = express.Router();
router.use(mw);                    // every route below, in this router
router.param('id', validate);      // (req,res,next,value)
router.use((err,req,res,next)=>{});  // router-scoped error handler → next(err)
router.use((req,res)=>{});         // router-scoped 404

app.use('/api', router);           // mount
app.use('/api', heavyLimiter, router);  // mount with extra middleware

req.baseUrl     // '/api'
req.path        // remainder, e.g. '/users'
```

```
scope = mount point
order inside a router matters exactly like order in app.js
auth middleware at the TOP, or split public/private routers
```
