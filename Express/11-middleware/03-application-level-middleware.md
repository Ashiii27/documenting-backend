# Application-level middleware

"Application-level" means bound to the **`app`** object — it runs for requests at the
app's level, either globally or under a path prefix.

```js
app.use(mw)                 // every request
app.use('/api', mw)         // requests under /api
app.get('/users', mw, h)     // one route
```

> Verified on Express 5.3.0 / Node v22.22.3.

## 1. `app.use(mw)` — every request, every method

```js
app.use((req, res, next) => {
  req.startedAt = Date.now();
  next();
});
```

No path, no method filter: this runs for `GET /`, `POST /api/users/7`, `OPTIONS`
preflights, everything. Use it for the things that genuinely apply everywhere:

```js
app.use(helmet());
app.use(morgan('dev'));
app.use(express.json());
app.use(requestId);
```

Because there's no path, `app.use(mw)` also **matches every method**, unlike
`app.get(path, mw)` which only runs for GET. That's why `express.json()` is mounted
with `app.use` — a `POST` and a `PUT` both need the body parsed.

## 2. `app.use('/api', mw)` — a path prefix

The middleware runs when the request path **starts with** the mount path, at a
segment boundary:

```js
app.use('/api', (req, res, next) => {
  res.set('x-prefix', 'ran');
  next();
});
```

| Request | Runs? |
|---|---|
| `/api` | ✅ |
| `/api/thing` | ✅ |
| `/api/v1/users/7` | ✅ |
| `/apix` | ❌ — not a segment boundary (verified: no header) |

### The prefix is stripped for the middleware

Verified — headers set from inside the middleware:

```console
$ curl -i http://localhost:3489/api/thing
x-prefix: ran
x-seen-path: /thing          ← req.path
x-seen-url: /thing           ← req.url
x-base: /api                 ← req.baseUrl
```

So inside `app.use('/api', mw)`, `req.url` is the **remainder**. This is exactly how
routers work (`app.use('/api', router)` → the router sees `/thing`), and it's why
`req.originalUrl` exists: it's the only one that still has `/api/thing`.

```js
// log the full URL, not the remainder
console.log(req.method, req.originalUrl);
```

### Several prefixes at once

```js
app.use(['/one', '/two'], mw);
```

Verified: `/one/x` ran the middleware, `/three/z` didn't.

## 3. Route-level middleware (still application-level)

The third-and-later arguments of `app.get` are middleware limited to that route:

```js
app.get('/users/:id', requireAuth, validateId, (req, res) => {
  res.json({ id: req.params.id, user: req.user });
});
```

```js
app.get('/users/:id', [requireAuth, validateId], handler);   // array form
```

Verified: `app.get('/arr', [one, two], h)` ran `one` then `two` →
`{"order":["one","two"]}`.

Key differences from `app.use`:

| | `app.use(mw)` | `app.get(path, mw, h)` |
|---|---|---|
| Methods | all | GET only |
| Path match | prefix | exact route match |
| `req.url` inside | remainder after prefix | full path |
| Runs if no route matched | yes | no |
| Can call `next('route')` | not useful | yes |

That last row is the interesting one: `next('route')` — see
[02-next-function.md](./02-next-function.md) §3.

## 4. Order is the whole API

```js
app.use(a);
app.use(b);
app.get('/x', c);
app.use(d);
```

`/x` runs **a → b → c → d**, but `c` only for `/x` and `d` only if nothing responded.
That's it — there's no configuration, no priority, no dependency graph. The file
reads top to bottom and so does the server.

Which means moving one line changes behaviour:

```js
// ❌ routes registered before the parser
app.post('/early', (req, res) => res.json({ body: req.body ?? 'undefined' }));
app.use(express.json());
```

```console
$ curl -X POST -H 'content-type: application/json' -d '{"a":1}' http://localhost:3486/early
{"body":"undefined","typeof":"undefined"}
```

Move `app.use(express.json())` above the route and the same request parses. Same
code, different order, different behaviour — verified in
[08-execution-order.md](./08-execution-order.md).

## 5. A production-shaped stack

```js
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const app = express();

// --- infrastructure: applies to everything, depends on nothing below
app.disable('x-powered-by');            // drop the framework fingerprint
app.set('trust proxy', 1);              // behind nginx/heroku → correct req.ip
app.use(helmet());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false }));

// --- request context
app.use(requestId);
app.use(timing);

// --- routes
app.use('/api/v1', apiRouter);

// --- 404 + errors (order matters; see notes 07 and 08)
app.use((req, res) => res.status(404).json({ error: 'not found' }));
app.use(errorHandler);
```

Why this order:

1. **Security and logging before anything that can fail** — you want the headers on
   error responses too, and you want failed requests in the access log.
2. **Parsers before routes** — routes read `req.body`.
3. **Auth after parsing, before routes** — auth may need a body (e.g. login).
4. **ID/timing before routes** — so every log line has them.
5. **404 then errors** — the 404 is a normal middleware; the error handler is for
   failures from any of the above.

`app.disable('x-powered-by')` is a one-liner worth remembering: by default Express
sends `X-Powered-By: Express`, which is free reconnaissance.

## 6. Middleware that enriches the request

The application level is where cross-cutting request context belongs:

```js
const { randomUUID } = require('node:crypto');

app.use((req, res, next) => {
  req.id = req.get('x-request-id') || randomUUID();
  res.set('x-request-id', req.id);
  next();
});

app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(JSON.stringify({
      id: req.id, method: req.method, path: req.originalUrl,
      status: res.statusCode, ms: +ms.toFixed(1),
    }));
  });
  next();
});
```

That JSON-per-line format is what log aggregators (Loki, Datadog, CloudWatch) want:
one object per request, with the id that also appears in your error responses.

## 7. Conditional middleware

Mounting is just code, so you can mount by environment:

```js
if (process.env.NODE_ENV !== 'production') {
  app.use('/debug', require('./routes/debug'));      // doesn't exist in prod
  app.use(require('morgan')('dev'));
}

// feature flag
if (config.features.betaApi) app.use('/beta', betaRouter);
```

The safety property is real: in production the route is **absent**, not guarded by a
runtime check that someone might forget.

## 8. Pitfalls

- **Mounting the body parser after the routes** → `req.body` is `undefined`.
- **Using `app.get(path, mw)` when you meant `app.use(path, mw)`** → the middleware
  silently never runs for POST.
- **Forgetting the prefix is stripped** → `req.path` inside an `/api` middleware is
  `/thing`, and logging it loses the prefix. Log `req.originalUrl`.
- **Duplicate parsers** (`app.use(express.json())` twice, or in a router too) →
  wasted work; the second sees an already-consumed stream.
- **Global middleware with side effects** → a `POST` that mutates state runs even for
  `OPTIONS` preflights.
- **Sending a response in a global middleware without `return`** → the route runs
  too → `ERR_HTTP_HEADERS_SENT`.
- **Assuming `req.ip` is the client** — behind a proxy it's the proxy until you set
  `trust proxy`.
- **Fat global middleware** that needs route params (`req.params` is `{}` at
  application level, since no route has matched yet).

## 9. Cheat sheet

```js
app.use(mw)                     // all methods, all paths
app.use('/api', mw)             // prefix, all methods; req.url is the remainder
app.use(['/a', '/b'], mw)       // several prefixes
app.use(mw1, mw2)               // several, in order
app.get('/x', mw, handler)      // GET only, exact route
app.get('/x', [mw1, mw2], h)    // array form
app.disable('x-powered-by')
app.set('trust proxy', 1)

req.path / req.url   // prefix-stripped inside a mounted middleware
req.baseUrl          // the mount path
req.originalUrl      // the full original URL — use this in logs
```
