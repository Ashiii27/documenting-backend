# What is middleware?

A middleware is a plain function with three parameters:

```js
function middleware(req, res, next) { … }
```

| Argument | What it is |
|---|---|
| `req` | the request — **the same object** every middleware sees, so you can attach to it |
| `res` | the response — also shared, so headers set early survive |
| `next` | the function that hands control to the next middleware |

That's the entire contract. Express keeps an array of these functions per app and
per router, and walks it in registration order for each request.

> Verified on Express 5.3.0 / Node v22.22.3.

## 1. The two legal endings

Every middleware must do **exactly one** of these:

```js
// (a) end the request
app.use((req, res, next) => {
  if (!req.get('authorization')) {
    return res.status(401).json({ error: 'no token' });   // ← response sent, chain stops
  }
  next();
});

// (b) pass control on
app.use((req, res, next) => {
  req.startedAt = Date.now();
  next();                                                  // ← continue
});
```

A third option exists — `next(err)` — which jumps to the error handlers (note 02).

What you must **not** do is neither. Verified:

```console
$ curl -s --max-time 2 http://localhost:3481/hang
curl_exit=28 http=000
```

`curl` exit 28 is a timeout; the server never responded because the handler returned
without calling `next()` and without sending anything. The connection stays open
until the client gives up. In production this looks like "the app randomly hangs on
one endpoint" and shows up in logs as nothing at all.

## 2. `req` and `res` are shared and mutable

That's the mechanism behind every "attach the user for later" pattern:

```js
function requireAuth(req, res, next) {
  const token = req.get('authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'missing token' });
  try {
    req.user = verifyJwt(token);          // ← attached for every handler below
    next();
  } catch {
    next(new Error('invalid token'));     // → error handler
  }
}

app.get('/me', requireAuth, (req, res) => {
  res.json(req.user);                     // available because middleware ran first
});
```

The same applies to `res`: headers set in a middleware are already queued when the
route responds.

```js
app.use((req, res, next) => {
  res.set('X-Request-Id', crypto.randomUUID());   // present on whatever response comes later
  next();
});
```

Conventions worth adopting:

- Namespace your additions (`req.locals` is Express's own, `res.locals` is for
  templates): use `req.user`, `req.requestId`, `req.logger` — not `req.data`.
- **Only add, don't overwrite** (`req.body = …` in a middleware is confusing).
- Treat `req.x !== undefined` as "an earlier middleware ran", not as a guarantee.

## 3. What middleware is used for

Almost every cross-cutting concern:

| Use | Typical middleware |
|---|---|
| parse the body | `express.json()`, `express.urlencoded()` |
| serve files | `express.static()` |
| log requests | `morgan('dev')` |
| security headers | `helmet()` |
| cross-origin access | `cors()` |
| authn / authz | your own `requireAuth`, `requireRole('admin')` |
| rate limiting | `express-rate-limit` |
| request ids | your own, or `express-request-id` |
| compression | `compression()` |
| cookies | `cookie-parser` |
| error reporting | `Sentry.Handlers.requestHandler()` |
| validation | schema middleware, or in-handler |
| 404 / errors | your own, last in the stack |

If a piece of code runs for **more than one route** and doesn't produce a specific
response body, it wants to be middleware.

## 4. Three ways to register the same function

```js
// application-level, every request
app.use(logger);

// application-level, path prefix
app.use('/api', logger);

// route-level, this route only
app.get('/users/:id', logger, handler);

// route-level, several middleware
app.get('/users/:id', logger, requireAuth, validate, handler);

// array form
app.get('/users/:id', [logger, requireAuth], handler);
```

Verified — the array form runs left to right:

```console
$ curl http://localhost:3486/arr
{"order":["one","two"]}
```

All four forms end up in the same ordered stack; the differences are *which requests*
they apply to (note 03 vs note 04).

## 5. Categories, and why the distinction matters

| Category | Registered with | Scope |
|---|---|---|
| Application-level | `app.use`, `app.get/post/…` | the whole app, or a path prefix |
| Router-level | `router.use`, `router.get/…` | that router's mount path |
| Built-in | `express.json/urlencoded/static/raw/text` | wherever you mount them |
| Third-party | `cors()`, `morgan()`, `helmet()` | wherever you mount them |
| Error-handling | **four** arguments | wherever you mount them, after routes |

The categories are conventions, not types — everything is the same function shape.
The only structural distinction Express cares about is **arity**: four parameters
means "error handler" (note 07).

## 6. A middleware from scratch

```js
// request-id.middleware.js
const { randomUUID } = require('node:crypto');

module.exports = function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  req.id = incoming || randomUUID();
  res.set('x-request-id', req.id);       // echo it back for support tickets
  next();
};
```

```js
// timing.middleware.js
module.exports = function timing(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {                            // fires when the response is done
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  next();                                             // ← don't wait for the response
};
```

That second one shows the important subtlety: a middleware can schedule work for
**after** the response. `res.on('finish')` runs when the last byte is flushed, which
is where timing and access logs belong — not after `next()`, which runs too early.

## 7. Factory functions: parameterised middleware

A middleware that needs configuration is a function returning a middleware:

```js
const requireRole = (role) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'not authenticated' });
  if (req.user.role !== role) return res.status(403).json({ error: 'forbidden' });
  next();
};

app.get('/admin/users', requireAuth, requireRole('admin'), listUsers);
```

Forgetting the extra call is a classic bug:

```js
app.get('/admin', requireRole, …);      // ❌ passes the factory itself; it never calls next
app.get('/admin', requireRole('admin'), …);  // ✅
```

Worse, `requireRole` (the factory) has arity 1, so Express happily treats it as a
middleware and silently calls it with `req` as `role` — no error, nothing happens.

## 8. Async middleware

In Express 5, a rejected promise from a middleware goes to the error handlers
automatically:

```js
app.use(async (req, res, next) => {
  req.user = await db.users.findByToken(req.get('authorization'));   // throw → error handler
  next();
});
```

Verified — both forms reach the error middleware:

```console
$ curl http://localhost:3482/async-boom   → {"handled":true,"message":"async kaboom"}
$ curl http://localhost:3482/boom         → {"handled":true,"message":"kaboom"}
```

On Express 4 this was not true: a rejected promise became an unhandled rejection and
the request hung. If you're maintaining v4 code, wrap:

```js
const asyncMw = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
```

Two async rules that still apply in v5:

- `next()` must be called on **every** path, including inside `try/catch` blocks you
  handle yourself.
- Don't `catch` an error and swallow it — `next(err)` or rethrow.

## 9. Pitfalls

- **No `next()`, no response** → the request hangs until the client times out
  (verified: `curl` exits 28).
- **`next()` after sending a response** → the next handler runs and tries to respond
  again: `ERR_HTTP_HEADERS_SENT` (verified in note 02).
- **Fat middleware.** Parsing business logic into a global middleware makes the
  request path untraceable. Keep them small and single-purpose.
- **Order-dependent globals.** A middleware that assumes `req.user` exists will
  break the moment it's mounted above `requireAuth`.
- **Mutating shared state.** Module-level `let currentUser` in a middleware is a
  cross-request data leak under concurrency. Put it on `req`.
- **Swallowing errors** with an empty `catch` — the request hangs.
- **Forgetting the factory call** for parameterised middleware (`requireRole` vs
  `requireRole('admin')`).

## 10. Cheat sheet

```js
// shape
function mw(req, res, next) { /* ... */ next(); }
const factory = (option) => (req, res, next) => { /* uses option */ next(); };
function errMw(err, req, res, next) { /* four args = error handler */ }

// register
app.use(mw);                    // every request
app.use('/api', mw);            // path prefix
app.get('/x', mw, handler);     // one route
app.get('/x', [mw1, mw2], h);   // array, in order
router.use(mw);                 // one router's routes

// endings
res.status(401).json(…);        // end it
next();                         // continue
next(err);                      // jump to error handlers
next('route');                  // skip this route's remaining handlers
next('router');                 // leave this router
```

```
every middleware: exactly one ending
req/res are shared → attach context, don't stash it in module scope
res.on('finish') for after-the-fact work (timing, audit logs)
```
