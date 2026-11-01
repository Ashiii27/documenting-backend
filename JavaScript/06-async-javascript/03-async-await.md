# Async / Await

`async`/`await` is **syntax over promises**, not a replacement for them. An
`async` function always returns a promise; `await` is `.then` with better
ergonomics and a real stack.

```js
async function loadUser(id) {
  const res = await fetch(`/users/${id}`);   // pauses THIS function
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();                          // returning a promise → adopted
}
```

## 1. What the keywords actually do

### `async` = "this function returns a promise"

```js
async function f() { return 42; }
f() instanceof Promise;        // true

async function g() { throw new Error('x'); }
g().catch((e) => console.log(e.message));   // 'x' — throw becomes rejection
```

A `throw` inside an `async` function becomes a **rejected promise**, not a
synchronous throw. That's why `try/catch` around the *call site* doesn't help
unless you `await`.

### `await` = "suspend here, resume as a microtask"

`await` pauses only the **function**, never the thread. The event loop keeps
running everything else.

Verified:

```js
async function f() { log('5. inside async before await'); await null; log('7. after await null'); }
log('4. before calling f()');
const p = f();
log('6. f() returned (it was suspended)');
```

```
4. before calling f()
5. inside async before await
6. f() returned (it was suspended)
7. after await null
```

Two facts from that output: the function body runs **synchronously** until the
first `await`, and `f()` returns a pending promise at that point. `await null`
(not even a promise) still yields — awaiting any value defers at least one
microtask.

## 2. Error handling

```js
try {
  const user = await getUser(id);
  const orders = await getOrders(user.id);
  return { user, orders };
} catch (err) {
  logger.error({ err }, 'load failed');
  throw err;                     // or return a safe default
} finally {
  span.end();                    // cleanup on every path
}
```

This is the biggest practical win over callbacks: **one `try` covers every
`await` in it**, and each `await` rethrows into the same place.

Two important asymmetries:

```js
// ❌ try/catch does NOT catch this rejection — the promise is floating
try {
  getUser(id);            // missing await: nothing throws here
} catch (e) { /* never runs */ }

// ✅
try {
  await getUser(id);
} catch (e) { /* works */ }
```

```js
// ❌ awaiting a call inside a callback loses the outer try
try {
  items.forEach(async (i) => {
    await save(i);        // rejection here is NOT caught by the outer try
  });
} catch (e) { /* won't see it */ }
```

Rule: **`await` must be inside the `try`, and the `try` must be in the same
function as the `await`.**

## 3. Sequential vs parallel — the performance bug hiding in plain sight

```js
// ❌ 3 awaits = 3 x latency (~900ms if each is 300ms)
const user = await getUser(id);
const orders = await getOrders(id);
const items = await getItems(id);

// ✅ independent work in parallel (~300ms)
const [user, orders, items] = await Promise.all([getUser(id), getOrders(id), getItems(id)]);
```

The reason to be careful: sequential `await` is the **default text you'd write**,
and it's correct but slower. Reviewing for "independent awaits" is one of the
highest-value things you can do to a request handler.

```js
// Sequential is REQUIRED when there's a data dependency
const user = await getUser(id);
const orders = await getOrders(user.id);        // needs user.id

// …or when you must respect rate limits / a single connection
for (const id of ids) await process(id);
```

For bounded parallelism over many items:

```js
// naive: 5000 concurrent requests → sockets exhausted / rate limited
await Promise.all(ids.map(fetchItem));

// bounded: at most 5 in flight
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);      // errors propagate
    }
  });
  await Promise.all(workers);
  return out;
}
```

(Libraries do this too — `p-limit`, `p-map`. Write it once for the notes, use a
library in production.)

## 4. `await` in loops

| Construct | Works? | Notes |
|---|---|---|
| `for (const x of arr) await f(x)` | ✅ | sequential, with `break`/`continue` |
| `for await (const x of asyncIterable)` | ✅ | async iterators/streams |
| `arr.map(async (x) => f(x))` | ⚠️ | returns an array of **promises** — `await Promise.all(...)` |
| `arr.forEach(async (x) => f(x))` | ❌ | fire-and-forget; nothing awaits it, errors vanish |
| `arr.reduce(async ...)` | ❌ | accumulator becomes a promise — avoid |

Verified `forEach` behaviour:

```
forEach:
forEach returned immediately        ← the loop did not wait
  forEach item 1
  forEach item 2
  forEach item 3
```

All three started at once and finished together. With `for...of` you get strictly
one at a time and the loop actually waits:

```
for...of:
  for...of item 1
  for...of item 2
  for...of item 3
for...of done
```

## 5. Async iteration

```js
async function* countdown(n) {
  for (let i = n; i > 0; i--) {
    await new Promise((r) => setTimeout(r, 5));
    yield i;
  }
}

for await (const v of countdown(3)) console.log(v);   // 3, 2, 1  (verified)
```

`for await` is the correct way to consume streams and paginated APIs:

```js
for await (const chunk of readable) {
  process(chunk);            // backpressure handled by the stream
}

for await (const page of paginate('/users')) {
  for (const u of page.items) save(u);
}
```

Async generators compose like sync ones and preserve ordering — unlike
`Promise.all` over a huge array, they process one item at a time.

## 6. Top-level await

```js
// ESM only (and `node --input-type=module -e`)
const config = await loadConfig();     // no wrapping async IIFE needed
```

Rules:

- Works in **ES modules** only — in CommonJS you need an async IIFE:
  ```js
  (async () => { const c = await loadConfig(); })();
  ```
- It makes your module's importers wait, so a module with TLA can't be
  `require()`d (`ERR_REQUIRE_ASYNC_MODULE`).
- Use it for one-time setup (config, DB connection), and prefer exporting a
  lazy `init()` if you need control over timing.

## 7. The `await` traps

### (a) Floating promises (missing `await`)

```js
async function handler() {
  saveAuditLog(event);      // ❌ floating: errors lost, may not finish before exit
  return result;
}

// ✅ await it, or explicitly fire-and-forget with error handling
await saveAuditLog(event);
void saveAuditLog(event).catch(logError);    // the `void` says "intentional"
```

Lint for it (`@typescript-eslint/no-floating-promises`) — it catches real bugs.

### (b) `async` callback in a sync API

```js
// ❌ Express <5, and any callback-style API
app.get('/x', async (req, res) => { throw new Error('boom'); });
// the rejection is unhandled; the request hangs

// ✅
app.get('/x', async (req, res, next) => {
  try { await doWork(); res.json({ ok: true }); }
  catch (err) { next(err); }
});
```

### (c) Awaiting inside a loop that could be parallel

Covered in §3. Also the reverse: `Promise.all` over 10,000 items with no limit.

### (d) Forgetting that `async` returns a promise

```js
const user = getUser(id);          // a Promise, not a user
console.log(user.name);            // undefined

// also: in a condition
if (getUser(id)) { }               // ALWAYS true — a promise is truthy
```

### (e) Zombie awaits / deadlocks

```js
let resolveOuter;
const p = new Promise((res) => { resolveOuter = res; });

async function outer() {
  await p;              // waits forever if nothing resolves it
  resolveOuter();       // unreachable
}
```

Also common: awaiting a mutex you already hold, or a promise that can only be
resolved by the very code you're blocking.

### (f) `await` doesn't make CPU work concurrent

```js
for (const item of huge) {
  await tick();             // yields between items…
  expensiveSync(item);      // …but this still blocks while it runs
}
```

Yielding between iterations improves fairness; it does not make synchronous work
non-blocking. Use `worker_threads` for real offloading (see
[Node core](../../Foundations/04-nodejs-core/03-blocking-vs-non-blocking.md)).

## 8. Cancellation

Promises have no `cancel`. Cancellation is cooperative, via `AbortSignal`:

```js
const ac = new AbortController();

// passed into the operation
await fetch(url, { signal: ac.signal });
await readFile(path, { signal: ac.signal });

// cancelled from elsewhere — e.g. on client disconnect
req.on('close', () => ac.abort());

// a timeout is just a pre-configured signal
await fetch(url, { signal: AbortSignal.timeout(5000) });
```

Verified that timers can be wired to a signal:

```js
const ac = new AbortController();
const t = setTimeout(() => console.log('never'), 1000);
ac.signal.addEventListener('abort', () => { clearTimeout(t); console.log('cancelled'); });
setTimeout(() => ac.abort(), 50);
// → cancelled
```

Abandoning a promise (letting it run and ignoring the result) is **not**
cancellation — it still consumes the connection/CPU and can still throw.

## 9. Async functions and the promise they return

```js
async function a() { return 1; }              // Promise<1>
async function b() { return Promise.resolve(1); }   // Promise<1> — flattened, not nested
async function* c() { yield 1; }              // async iterator, not a promise

// An async function's return value is adopted exactly like .then's
```

And one subtlety worth knowing: an `async` function's rejection is attached to its
returned promise, so `void`-ing the call is the only way to lose it — which is why
floating promises are dangerous and easy to create.

## 10. Style guidance

- Prefer `await` for anything multi-step or with cleanup.
- Use `.then` for a single short transform, or when you need a promise as a value:
  ```js
  const json = fetchUser(id).then((u) => u.name);
  ```
- Never mix: `.then(async () => …)` inside an `await` chain makes two stack traces
  and confuses error ownership.
- Keep one `try/catch` per operation boundary (per request, per job) — not per
  line, and not one giant `try` around a 200-line function.

## 11. Cheat sheet

```js
async function f() { }                 // always returns a promise
await p                                // suspends this function only
try { await p } catch (e) { }          // the only way try/catch works
const [a, b] = await Promise.all([x(), y()]);     // parallel
for (const i of items) await f(i);                // sequential
await Promise.all(items.map(f));                   // parallel over a list
for await (const chunk of stream) { }              // async iteration
await fetch(url, { signal: AbortSignal.timeout(5000) });   // cancellation
void doIt().catch(logErr);                         // deliberate fire-and-forget
```
