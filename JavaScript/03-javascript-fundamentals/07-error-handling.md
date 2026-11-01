# Error Handling: `try` / `catch`

Errors in JavaScript are **values you can throw**, and the language does not
force you to declare them. That freedom is exactly why error handling is where
production code quality shows.

## 1. The mechanics

```js
try {
  risky();
} catch (err) {
  console.error('failed:', err.message);
} finally {
  cleanup();            // runs whether or not it threw
}
```

- The `try` block runs until something throws.
- The nearest enclosing `catch` receives the thrown value.
- `finally` runs on **every** exit path: success, throw, `return`, `break`,
  `continue`.

### `finally` beats `return`

```js
function f() {
  try { return 'from try'; }
  finally { return 'from finally'; }      // wins — returns 'from finally'
}
```

A `return` in `finally` discards the original return value *and* swallows any
in-flight exception. It's legal, occasionally useful for cleanup, and almost
always a bug. Same for `throw` in `finally` — it replaces the real error and
destroys the stack trace you needed.

### Optional catch binding

```js
try { JSON.parse(input); } catch { return null; }   // ES2019 — no (err) needed
```

Use it only when you genuinely don't care why it failed.

## 2. `throw`

```js
throw new Error('something broke');       // ✅ the normal case
throw new TypeError('expected a string');
throw new RangeError('index out of bounds');
```

You *can* throw any value — `throw 'nope'`, `throw 42`, `throw { code: 500 }` —
and it's always a mistake, because:

- a caught non-Error has no `.stack`, so you lose the stack trace;
- it has no `.message`, breaking every generic handler;
- `instanceof Error` checks silently fail.

**Rule: always throw an `Error` (or a subclass).** If you receive a non-Error in a
`catch`, normalise it:

```js
try {
  await handler();
} catch (e) {
  const err = e instanceof Error ? e : new Error(String(e));
  throw err;
}
```

### Built-in error types

| Type | Cause |
|---|---|
| `Error` | generic base class |
| `TypeError` | wrong type: `undefined.foo`, calling a non-function |
| `ReferenceError` | undefined variable (TDZ access) |
| `RangeError` | value out of range: `new Array(-1)`, stack overflow |
| `SyntaxError` | invalid code: `JSON.parse('{')`, bad `eval` |
| `URIError` | malformed URI: `decodeURIComponent('%')` |
| `AggregateError` | several errors at once (`Promise.any`, ES2021) |

These indicate **programmer mistakes**, not user errors. You generally don't
`catch` them for control flow — you fix the code. Catch `SyntaxError` around
`JSON.parse` specifically, because there it *is* input, not a bug.

## 3. Custom errors

```js
class AppError extends Error {
  constructor(message, { cause, statusCode = 500, code } = {}) {
    super(message, { cause });        // ES2022 — keeps the original error
    this.name = 'AppError';           // without this, name is "Error"
    this.statusCode = statusCode;
    this.code = code;
    Error.captureStackTrace?.(this, AppError);   // V8: trim this frame
  }
}

class NotFoundError extends AppError {
  constructor(what, id) {
    super(`${what} ${id} not found`, { statusCode: 404, code: 'NOT_FOUND' });
    this.name = 'NotFoundError';
  }
}

throw new NotFoundError('User', 42);
```

Why the `this.name` line matters: `err.toString()` gives `"Error: message"`
unless you set `name`, so logs lie about which class you threw.

`cause` preserves the chain:

```js
try {
  await db.query(sql);
} catch (e) {
  throw new AppError('could not load user', { cause: e });
}
// log: err.message + ' <- ' + err.cause?.message
```

Without `cause`, wrapping errors destroys the original — the single biggest cause
of undebuggable production errors.

## 4. What to do in a `catch`

The cardinal rule: **never silently swallow.**

```js
// ❌ the worst line in JavaScript
try { doThing(); } catch (e) {}

// ❌ nearly as bad — logs nothing, context lost
try { doThing(); } catch (e) { console.log('error'); }

// ✅ log with context, then rethrow or degrade deliberately
try { doThing(); } catch (e) {
  logger.error({ err: e, orderId }, 'charge failed');
  throw e;                       // or return a fallback, if that's genuinely safe
}
```

Three legitimate responses in a `catch`:

1. **Recover** — return a fallback (`queue.push()` failed → write to a file).
2. **Rethrow** (usually wrapped, with `cause`) — let a layer that *can* decide
   handle it.
3. **Degrade with a clear log** — non-critical enrichment fails, the core
   response still goes out.

Anything else is hiding a bug.

```js
// Bad: catch everything and turn it into 500, losing the distinction
catch (e) { res.status(500).json({ error: 'failed' }); }

// Better: classify
catch (e) {
  if (e instanceof NotFoundError) return res.status(404).json({ error: e.message });
  if (e instanceof ValidationError) return res.status(422).json(e.details);
  throw e;               // let the global handler deal with the unexpected
}
```

Also: **`catch` is narrowly scoped.** Wrap the specific operation that can fail,
not the entire request handler. A 200-line function inside one `try` tells you
nothing about what broke.

## 5. Async errors — where `try/catch` isn't enough

This is the part that breaks real applications.

```js
// ❌ doesn't catch anything
try {
  fetchData();        // returns a rejected promise
} catch (e) { }

// ✅ await inside try
try {
  await fetchData();
} catch (e) { }

// ✅ or handle the promise itself
fetchData().catch(handleError);
```

### The four async failure modes

```js
// 1. Unhandled rejection — crashes Node by default (or logs in browsers)
somePromiseThatRejects();
// → UnhandledPromiseRejection, and in Node ≥15 the process exits

// 2. Fire-and-forget async in forEach — nobody awaits, errors vanish
items.forEach(async (i) => { await save(i); });

// 3. Missing await — the try/catch catches nothing, and the function
//    returns before the work finishes
async function bad() {
  try { return fetchData(); }        // returns a pending promise
  catch (e) {}                        // never runs
}

// 4. Async middleware without next() — hangs the request forever
```

### Correct patterns

```js
// Sequential, fail-fast
for (const item of items) {
  try { await save(item); }
  catch (e) { logger.warn({ err: e, item }, 'skipping item'); }
}

// Concurrent, all-or-nothing
const results = await Promise.all(items.map(save));

// Concurrent, tolerate failures (ES2021)
const settled = await Promise.allSettled(items.map(save));
for (const r of settled) {
  if (r.status === 'rejected') logger.warn({ err: r.reason }, 'save failed');
}

// First success wins, all failed → AggregateError
const fastest = await Promise.any([a(), b()]);

// Node-level safety net (log, then exit — state is suspect)
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'unhandled rejection');
  process.exitCode = 1;
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'uncaught exception');
  process.exit(1);        // do NOT keep running — the process is in an unknown state
});
```

Note on `uncaughtException`: the accepted practice is to log and **exit**, letting
your process supervisor restart the process. Continuing after an uncaught
exception means running with corrupted state.

### `AggregateError`

```js
try {
  await Promise.any([fail1(), fail2()]);
} catch (e) {
  console.error(e.name);        // 'AggregateError'
  console.error(e.errors);      // [Error1, Error2]
}
```

## 6. Retries, timeouts, and cancellation

Errors from the network are the normal case on a backend, not the exception.

```js
async function withRetry(fn, { attempts = 3, baseMs = 100 } = {}) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (!isRetryable(e) || i === attempts - 1) break;
      const delay = baseMs * 2 ** i * (0.5 + Math.random());   // jitter
      await new Promise(r => setTimeout(r, delay));
    }
  }
  throw lastErr;
}
```

Rules: retry only **transient** failures (network errors, `429`, `503`,
`ETIMEDOUT`) and only **idempotent** operations; add jitter; cap attempts; respect
`Retry-After`.

Timeouts need explicit work, because a promise has no built-in deadline:

```js
const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`timeout after ${ms}ms`)), ms)),
  ]);

// Modern and better: AbortSignal.timeout (Node 17.3+)
await fetch(url, { signal: AbortSignal.timeout(5000) });
```

Without timeouts, one slow dependency consumes your connection pool and takes the
whole service down.

## 7. Errors across boundaries

### HTTP handlers

One central error handler, not a `try/catch` in every route:

```js
// Express 5 / async handlers
app.get('/users/:id', async (req, res, next) => {
  try {
    const user = await getUser(req.params.id);
    if (!user) throw new NotFoundError('User', req.params.id);
    res.json(user);
  } catch (e) { next(e); }
});

// Single place that maps error types → status codes
app.use((err, req, res, next) => {
  const status = err.statusCode ?? 500;
  if (status >= 500) logger.error({ err, reqId: req.id }, 'request failed');
  res.status(status).json({
    error: status >= 500 ? 'internal error' : err.message,   // don't leak internals
  });
});
```

Two rules: never leak stack traces or SQL to clients (return a request ID and log
the detail), and never return `200` with an error body — see
[status codes](../../Foundations/01-how-the-internet-works/06-status-codes.md).

### Validation vs exceptions

Bad input is not exceptional — it's expected traffic. Return a result, don't throw:

```js
// Prefer this for expected, high-volume outcomes
const parsed = schema.safeParse(body);
if (!parsed.success) return res.status(422).json({ errors: parsed.error.issues });
```

Throwing is for the unexpected. If 20% of your requests produce an exception,
exceptions are the wrong control flow and you're paying for stack capture on
every one of them.

## 8. Error hygiene checklist

- [ ] Throw `Error` subclasses, never strings or plain objects
- [ ] Set `this.name` in custom error classes
- [ ] Use `cause` when wrapping
- [ ] No empty `catch` blocks — log, rethrow, or recover deliberately
- [ ] `catch` scoped to the operation, not the whole function
- [ ] Every `await` is inside a `try` or has a `.catch`
- [ ] No `async` callbacks passed to `forEach`
- [ ] `unhandledRejection` / `uncaughtException` handlers log and exit
- [ ] Timeouts on all outbound calls; retries only for idempotent operations
- [ ] Validation errors → structured `4xx`, not thrown `500`s
- [ ] Client responses never contain stack traces or internal messages
- [ ] Log entries include the error object plus context (request id, user id)

## 9. Cheat sheet

```js
try { } catch (e) { } finally { }        // finally always runs
try { } catch { }                        // optional binding
throw new Error('msg', { cause: e })     // ES2022
e.message / e.name / e.stack / e.cause

class MyError extends Error {
  constructor(m, o) { super(m, o); this.name = 'MyError'; }
}

await Promise.all([...])                 // fail fast
await Promise.allSettled([...])          // no throws, inspect .status
await Promise.race([...])                // first to settle
await Promise.any([...])                 // first to fulfil

AbortSignal.timeout(5000)                // timeouts
process.on('unhandledRejection', fn)
```
