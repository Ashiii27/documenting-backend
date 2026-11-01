# The `next()` function

`next` is the only reason Express works. It's a callback into the router that says
*"I'm done — continue down the stack"*, and it takes an optional argument that
changes **where** the stack continues.

```js
next()          // → the next middleware or route
next(err)       // → skip to the error handlers
next('route')   // → skip the rest of this route's handlers
next('router')  // → leave this router entirely
```

> Verified on Express 5.3.0 / Node v22.22.3.

## 1. `next()` — continue

```js
app.use((req, res, next) => {
  console.log('before');
  next();
  console.log('after');          // runs immediately, before the route's handler
});
```

Two things about that ordering, both surprising:

- `next()` is **synchronous**. It returns after the downstream chain has run (or
  has been suspended by an async handler). The `console.log('after')` executes
  *after* the route handler in the simple case.
- The response may or may not have been sent by then. Code after `next()` runs in
  an indeterminate state — which is why **nothing important belongs after it**.

```js
app.use((req, res, next) => {
  next();
  res.set('x-after', '1');        // ❌ may throw ERR_HTTP_HEADERS_SENT
});
```

If you need "after the response", use the event, not the code position:

```js
res.on('finish', () => { /* headers and body are flushed */ });
```

## 2. `next(err)` — jump to the error handlers

Any error handed to `next()` skips every remaining normal middleware and route, and
runs the **error-handling middleware** (four arguments) found after it:

```js
app.get('/boom', (req, res, next) => next(new Error('kaboom')));

app.use((err, req, res, next) => {
  res.status(500).json({ handled: true, message: err.message });
});
```

```console
$ curl http://localhost:3481/boom
{"handled":true,"message":"kaboom"}
```

That's the whole mechanism. Some consequences worth knowing:

- **`next(err)` is how async code reports failures.** Anything you `catch` must end
  in `next(err)`; otherwise the request hangs.
- **`next(err)` skips routes too**, including ones that would otherwise match the
  path. Once you're in error mode, only 4-argument functions run.
- **`next()` with a falsy value is a normal continue:** `next(null)`, `next(undefined)`,
  `next(0)` and `next('')` all mean "no error". `next('route')` and `next('router')`
  are special strings. Everything else is an error.
- In Express 5, `throw` inside an `async` function is equivalent to `next(err)`
  (verified). In Express 4 it is not.

## 3. `next('route')` — skip the rest of this route

Useful when a route has several handlers and an early one decides this route isn't
the right one:

```js
app.get('/skip',
  (req, res, next) => { req.trail = ['first']; next('route'); },   // bails out
  (req, res) => res.json({ never: true }));                        // never runs

app.get('/skip', (req, res) => res.json({ fallback: true, trail: req.trail }));
```

```console
$ curl http://localhost:3481/skip
{"fallback":true,"trail":["first"]}
```

The first route's second handler was skipped, and the **next matching route** was
tried. Classic uses:

- **Conditional route variants**: if a request has `?admin=1`, handle it with a
  different handler chain on the same path.
- **Parameterised pre-checks**: a `loadUser` that says "not my route, try the next
  one" instead of returning a 404.

It only makes sense inside a **route** (`app.get(...)` with multiple handlers). It's
not a way to skip middleware registered with `app.use()`.

## 4. `next('router')` — leave the router

Introduced with the Express 5 router. Inside a mounted router, it abandons the whole
router and continues in the parent app's stack:

```js
const r = express.Router();
r.use((req, res, next) => {
  if (req.query.skip === '1') return next('router');       // leave /r entirely
  next();
});
r.get('/inside', (req, res) => res.json({ where: 'router' }));
app.use('/r', r);
app.use('/r/inside', (req, res) => res.json({ where: 'app, after the router' }));
```

```console
$ curl http://localhost:3486/r/inside
{"where":"router"}

$ curl "http://localhost:3486/r/inside?skip=1"
{"where":"app, after the router"}
```

That's how a router scoped to a tenant/subdomain can say "not mine, try the next
mount" without faking a 404.

## 5. Forgetting `next()` — the silent hang

```js
app.get('/hang', (req, res, next) => { /* forgets next() */ });
```

```console
$ curl -s --max-time 2 -w "%{exitcode} %{http_code}" http://localhost:3481/hang
28 000
```

Exit 28 = curl's timeout. No response, no error, no log line. On the server side the
request simply never completes; the socket is held until the client gives up or the
server times out. In production this is "the endpoint sometimes hangs" with nothing
in the logs.

Symptoms and causes:

| Symptom | Cause |
|---|---|
| request never responds | missing `next()`, or `next()` inside an `if` branch that wasn't taken |
| request never responds (async) | `await` threw and nobody called `next(err)` |
| response truncated | `next()` called twice, or writing after the response ended |

Node's default `server.requestTimeout` (300s in Node 22) eventually kills the
hung request, so users see a 408-ish timeout after five minutes — far too late to
be useful.

## 6. Calling `next()` twice

Express doesn't guard against it. Verified:

```js
app.get('/twice',
  (req, res, next) => { next(); next(); },              // ← twice
  (req, res) => res.json({ which: 'first' }),
  (req, res) => res.json({ which: 'second' }));
```

```console
$ curl http://localhost:3482/twice
{"which":"first"}
```

The client sees the first handler's response. On the server, the second handler
fired anyway and tried to respond again:

```
Error [ERR_HTTP_HEADERS_SENT]: Cannot set headers after they are sent to the client
    at ServerResponse.setHeader (node:_http_outgoing:700:11)
    at ServerResponse.json (/tmp/mw/node_modules/express/lib/response.js:249:15)
```

Typical causes:

- `next()` in both branches of an `if/else` that can both run (missing `return`).
- `next()` after `res.json(...)` in the same function.
- A library calling `next` twice — usually a wrapper around an async function.

The fix is always the same: **exactly one ending per code path**, and `return` after
sending a response:

```js
app.use((req, res, next) => {
  if (!req.get('authorization')) return res.status(401).json({ error: 'no token' });
  next();
});
```

## 7. `next` and async — the shape that works

```js
app.get('/users/:id', async (req, res, next) => {
  try {
    const user = await db.users.find(req.params.id);
    if (!user) return next();                 // "no such route" → 404 downstream
    res.json(user);
  } catch (err) {
    next(err);                                // ✅ always hand off
  }
});

// Express 5: this is equivalent
app.get('/users/:id', async (req, res) => {
  const user = await db.users.find(req.params.id);   // rejection → error handler
  if (!user) return res.status(404).json({ error: 'not found' });
  res.json(user);
});
```

Notice the two different "not found" idioms:

- `return next()` → continue searching other routes, ending at a 404 handler.
- `res.status(404).json(...)` → handle it right here.

Both are legitimate; pick one per project.

Also: don't hold a reference to `next` and call it later than you mean to. A
`setTimeout(() => next(), 100)` after the response has gone out is the same double-
send bug with extra steps.

## 8. Reference table

| Call | Effect | Typical use |
|---|---|---|
| `next()` | next matching middleware/route | continue |
| `next(err)` | jump to error middleware | failures |
| `next('route')` | next **route** with same path | skip this handler chain |
| `next('router')` | exit the current router | "not my mount" |
| *(nothing)* | request hangs | bug |
| `next()` twice | double response → `ERR_HTTP_HEADERS_SENT` | bug |

```js
// the pattern to internalise
function mw(req, res, next) {
  if (res.headersSent) return next();     // someone already responded
  next();
}
```

## 9. Pitfalls

- **No `next()` on some path** → hang (curl exit 28). Check every `if` branch.
- **`next()` without `return` after `res.json`** → double send.
- **`next(err)` inside a `try` that also has a `catch` that swallows** → the error
  vanishes.
- **Calling `next()` in a `res.on('finish')`** → the response is over.
- **`next('route')` outside a route** — only meaningful within a route's handler
  chain.
- **Assuming `next()` is async.** It's synchronous; code after it runs before you
  think it does.
- **Passing a string that isn't `'route'`/`'router'`** → treated as an error with a
  string message (`next('oops')` → error `'oops'`).

## 10. Cheat sheet

```js
next()                 // continue down the stack
next(err)              // skip to (err, req, res, next)
next('route')          // skip this route's remaining handlers
next('router')         // leave the mounted router

if (!auth) return res.status(401).json({ error: 'nope' });   // end + return
if (bad) return next(err);                                    // delegate
```

```
one ending per path
return after you respond
async: try/catch → next(err)   (or let Express 5 catch the rejection)
after the response? res.on('finish'), not code after next()
```
