# Error-handling middleware

An error handler is a middleware with **four** parameters:

```js
app.use((err, req, res, next) => {
  res.status(500).json({ error: 'something broke' });
});
```

The extra parameter is the entire mechanism — Express uses arity to decide whether a
function is a normal middleware or an error handler. That one design decision causes
three of the most common Express bugs, all covered below.

> Verified on Express 5.3.0 / Node v22.22.3.

## 1. How errors reach the handler

```
  route handler throws  ─┐
  next(new Error(...))   ├─▶  skip every normal middleware and route
  rejected promise (v5)  ─┘         │
                                    ▼
                       (err, req, res, next)  ← only 4-arity functions run
```

Any of these deliver an error:

```js
app.get('/a', (req, res, next) => next(new Error('explicit')));        // next(err)

app.get('/b', () => { throw new Error('thrown sync'); });               // throw

app.get('/c', async () => { throw new Error('thrown async'); });        // Express 5

app.get('/d', (req, res, next) => {
  fs.readFile('nope', (err) => { if (err) return next(err); });         // callback
});
```

Verified — both the sync and async forms arrive at the error handler:

```console
$ curl http://localhost:3481/boom        → {"handled":true,"message":"kaboom"}
$ curl http://localhost:3481/async-boom  → {"handled":true,"message":"async kaboom"}
```

On Express 4 the async one hung the request: a rejected promise in a handler was an
unhandled rejection, and Express never knew. If you're on v4, wrap:

```js
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
app.get('/c', wrap(async (req, res) => { … }));
```

## 2. It must be registered after the routes

Express walks the stack in order. An error handler mounted before the route that
throws is never reached — the error keeps moving forward and falls out of the stack
to the **default** handler.

```js
app.use('/after', (err, req, res, next) => res.status(500).json({ caught: true }));  // too early
app.get('/after/fail', (req, res, next) => next(new Error('uncaught')));
```

```console
$ curl http://localhost:3486/after/fail
status=500
<!DOCTYPE html> … <pre>Error: uncaught
```

That's the default HTML error page — proof the custom handler didn't run. Nothing was
"wrong" with the handler except its position.

**Rule: error handlers go last, after the 404 handler.** Last is *also* how you get a
single place that sees every failure.

## 3. Arity, and the three ways to break it

Express checks `fn.length === 4`. Verified consequences:

**(a) A 4-argument function registered as a route is skipped:**

```js
app.get('/four-arg', (a, b, c, d) => { b.json({ shouldNotRun: true }); });
```

```console
$ curl -o /dev/null -w "%{http_code}" http://localhost:3487/four-arg
404
```

```
<pre>Cannot GET /four-arg</pre>
```

The route existed but never ran — Express treated it as an error handler, and there
was no error.

**(b) A 4-argument function used as normal middleware is skipped** — verified: it
never logged.

**(c) Default parameters break the count:**

```js
app.use((err, req, res, next = () => {}) => { … });   // ❌ fn.length === 3 → normal middleware
```

`Function.length` stops at the first default value, so the function looks like a
3-argument middleware and gets called with `(req, res, next)` — your `err` is actually
`req`.

Lint rule of thumb: never add defaults or rest args to an error handler.

## 4. Status codes: `err.status` / `err.statusCode`

Express's default handler uses `err.status` or `err.statusCode`, falling back to
`500`:

```console
statusCode=418 -> 418     (verified, no custom handler)
status=401    -> 401      (verified)
plain Error   -> 500      (verified)
```

So the cheapest useful convention is to attach a status where the error is raised:

```js
class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// anywhere in a handler
throw new HttpError(404, 'task not found');
throw new HttpError(422, 'invalid payload', issues);
```

```js
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);                  // log the stack
  res.status(status).json({
    error: status >= 500 ? 'internal server error' : err.message,
    ...(err.details ? { details: err.details } : {}),
  });
});
```

Two properties worth preserving:

- **4xx messages go to the client; 5xx don't.** A 500 message is a stack trace
  someone didn't mean to publish.
- **`err.details`** (field-level validation errors) is the one exception you usually
  want exposed on a 422.

## 5. The default handler, and why you want your own

With no custom handler, Express's `finalhandler` responds with HTML. In development
it includes the stack; in production it doesn't:

```console
$ curl http://localhost:3492/server-error           # NODE_ENV unset
<pre>Error: db password is hunter2
    at /tmp/mw/m13.js:4:44
    at Layer.handleRequest (…)
```

```console
$ NODE_ENV=production curl http://localhost:3492/server-error
<pre>Internal Server Error

$ NODE_ENV=production curl http://localhost:3492/client-error
<pre>Bad Request
```

Verified: production never leaks the message — not even for a 4xx. Good for security,
useless for an API client that needs `{"error": "..."}`. That's the actual argument for
writing your own handler: **API shape**, not just leakage.

## 6. `res.headersSent` — the error after the response started

Some failures happen after bytes are already on the wire (streaming a file, writing a
partial response, an `await` after `res.write`). You cannot send a JSON error now — the
headers are gone.

```js
app.get('/partial', (req, res, next) => {
  res.write('partial...');
  next(new Error('failed mid-write'));
});
```

Verified:

```console
$ curl -s http://localhost:3487/partial
status=200 body=[partial...]
```

```
[err] failed mid-write | headersSent=true
```

The response stayed `200` with a truncated body, and the client saw the connection
close. That's the correct outcome — you can't retroactively make it a 500.

The guard to put in every error handler:

```js
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);       // let Express destroy the connection
  res.status(err.status || 500).json({ error: 'something went wrong' });
});
```

`next(err)` here hands the error to the default handler, which closes the socket
rather than pretending everything is fine.

## 7. Chaining handlers, and throwing inside one

Multiple error handlers run in order; `next(err)` delegates:

```js
app.use((err, req, res, next) => { console.log('stage 1', err.message); next(err); });
app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message }));
```

```console
[stage 1] first failure
[stage 2] first failure
```

```console
$ curl http://localhost:3492/delegate
{"stage":2,"status":500,"message":"first failure"}
```

Verified for both delegation and status propagation (`err.status = 400` → 400).

Throwing **inside** an error handler is also caught by Express 5 — but with no handler
left, it goes to the default page:

```console
$ curl http://localhost:3482/err-in-err
status=500
<pre>Error: thrown in error mw
```

Practical use of chaining: a logging handler first, a response handler second.

```js
app.use(errorLogger);       // logs, then next(err)
app.use(errorResponder);    // builds the client response
```

## 8. Logging, and not logging twice

```js
function errorLogger(err, req, res, next) {
  const status = err.status || err.statusCode || 500;
  const line = {
    id: req.id,
    method: req.method,
    path: req.originalUrl,
    status,
    message: err.message,
    stack: status >= 500 ? err.stack : undefined,
  };
  if (status >= 500) console.error(JSON.stringify(line));
  else console.warn(JSON.stringify(line));
  next(err);
}
```

Rules:

- **Log once.** If the logger also responds, a later handler can't. If two handlers
  log, you get duplicates per error.
- **Always include `req.id`** so a client error report maps to a log line.
- **Don't log 4xx as errors.** They're client mistakes; they're also how attackers
  probe your API. Rate-limit and move on.
- **Forward to Sentry/etc. only for 5xx**, and with the id.

## 9. What is *not* an error

A 404 for an unknown route is normal control flow — register it as ordinary
middleware, **before** the error handler:

```js
app.use((req, res) => res.status(404).json({ error: 'not found' }));   // 3 args
app.use((err, req, res, next) => { … });                                // 4 args, last
```

Same for 401/403/404/422 produced deliberately in a handler — just respond:

```js
if (!user) return res.status(404).json({ error: 'not found' });
```

Reserve `next(err)` for things that went wrong, not for decisions you made.

## 10. Pitfalls

- **Handler mounted before the routes** → never runs (verified: default HTML page).
- **Three parameters** (`(err, req, res)`) → treated as ordinary middleware, so it
  runs for every request and responds to everything with 500.
- **Default/rest parameters** → `fn.length` drops below 4; same bug, harder to see.
- **A 4-arity function on a route** → silently skipped; the route 404s.
- **No `return` before a second response attempt** → `ERR_HTTP_HEADERS_SENT`.
- **Sending `err.stack` to clients** → information disclosure. In production Express
  already hides it; your own handler must too.
- **Not checking `res.headersSent`** → `ERR_HTTP_HEADERS_SENT` inside the error
  handler, masking the original error.
- **Forgetting `next(err)` in a router-scoped handler** → the app-level handler never
  sees the error.
- **Using the error handler as your only 404** → every unknown URL is logged as a
  server error.

## 11. Cheat sheet

```js
// signature — four arguments, no defaults
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);           // response already started
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'internal server error' : err.message });
});

// raise
next(new Error('boom'));
next(new HttpError(404, 'not found'));
throw new HttpError(422, 'invalid', issues);       // sync or async (v5 catches both)

// delegate between handlers
app.use(loggerThenNext);
app.use(responder);
```

```
position: after all routes AND after the 404
arity:    4 exactly — no defaults, no rest
4xx → message to client · 5xx → generic + log the stack
```
