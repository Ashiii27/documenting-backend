# Promises (`.then`, `.catch`, `.finally`)

A promise is a **placeholder for a future value** that can be composed. Its value
is that it's a first-class object: you can pass it around, return it, `await` it,
and combine it with others.

## 1. States

```
                    ┌──────────┐
     new Promise →  │ pending  │
                    └────┬─────┘
               fulfill   │   reject
                  ┌──────┴──────┐
                  ▼             ▼
            ┌──────────┐  ┌──────────┐
            │ fulfilled│  │ rejected │   ← both are "settled"
            └──────────┘  └──────────┘
```

- **pending** → **fulfilled** (with a value) or **rejected** (with a reason).
- Settling is **permanent and final**: a settled promise never changes, and later
  calls to `resolve`/`reject` are ignored.
- "Fulfilled" and "resolved" are not identical in the spec (a promise can be
  *resolved to* another promise), but for daily use they're the same idea.

## 2. Creating one

```js
const p = new Promise((resolve, reject) => {
  // the "executor" runs SYNCHRONOUSLY, immediately
  setTimeout(() => resolve('value'), 100);
});

Promise.resolve(42);                 // already fulfilled
Promise.reject(new Error('nope'));   // already rejected
```

Verified — the executor is not deferred:

```js
console.log('1. before');
new Promise((res) => { console.log('2. executor runs SYNC'); res(1); });
console.log('3. after');
```

```
1. before
2. executor runs SYNC
3. after
```

Only the **callbacks** (`.then`, `await`) are deferred. The function you pass to
`new Promise` runs right now — which is why throwing inside it rejects the
promise, but also why heavy work placed there blocks the loop.

### Don't wrap things that are already promises

```js
// ❌ pointless wrapper: adds a tick and can swallow errors
function getUser(id) {
  return new Promise((resolve, reject) => {
    fetchUser(id).then(resolve, reject);
  });
}

// ✅ just return it
function getUser(id) {
  return fetchUser(id);
}
```

`new Promise` is for **callback-style or event-style** APIs that lack a promise
interface. Wrapping a promise in a promise is the "promise constructor
antipattern" — and it's a real bug source when the inner rejection isn't wired:

```js
// ❌ rejected promise that nobody handles → unhandledRejection
new Promise((resolve) => { doAsync().then(resolve); });
```

## 3. `.then` — chaining, not nesting

`then` returns a **new promise**, whose value is whatever your callback returns.
That's what makes chaining work.

```js
fetch('/user')
  .then((res) => res.json())
  .then((user) => user.id)
  .then((id) => db.find(id))
  .then((record) => console.log(record));
```

Rules of resolution:

| Callback returns | Next promise settles with |
|---|---|
| a plain value | that value (fulfilled) |
| `undefined` | `undefined` |
| a promise | **adopts** that promise — waits, then takes its value/rejection |
| a thenable | adopts it |
| throws | rejects with the thrown error |

Verified flattening:

```js
Promise.resolve(1).then((n) => Promise.resolve(n + 1)).then((n) => console.log(n));
// 2 — not "[object Promise]"
```

That adoption is why you can return a promise from inside `then` and keep a flat
chain. **The classic bug is forgetting the `return`:**

```js
// ❌ the inner fetch isn't awaited by the chain; the next then gets undefined
.then((user) => { fetch(`/orders/${user.id}`); })
.then((orders) => console.log(orders))       // undefined

// ✅
.then((user) => { return fetch(`/orders/${user.id}`); })
.then((res) => res.json())
```

Arrow functions with a body in braces need an explicit `return`. A formatter won't
save you; a linter (`no-floating-promises`-style rules) will.

## 4. `.catch` — where you put it matters

`catch` is just `.then(undefined, onRejected)`. It handles rejections from
**everything before it** in the chain, and nothing after.

```js
fetchUser(1)
  .then((u) => fetchOrders(u.id))
  .catch((err) => {
    console.error('either step failed:', err.message);
    return [];                        // recover with a default
  })
  .then((orders) => render(orders));  // ← runs even after an error
```

Two things people get wrong:

**(a) Errors after the `catch` are not caught by it.**

```js
fetchUser()
  .catch(() => ({}))          // catches only fetchUser
  .then((u) => u.missing.deep)  // this TypeError is NOT caught → unhandled
  .then(render);
```

Put a final `.catch` at the end of the chain (or `await` inside `try/catch`).

**(b) A `catch` can re-throw to keep failing upward:**

```js
.catch((err) => {
  log(err);
  throw err;              // rethrow: keeps the chain rejected
})
```

**Don't swallow:** `.catch(() => {})` turns a failure into silence. If you
genuinely want the default, return it explicitly and log:

```js
.catch((err) => { logger.warn({ err }, 'using empty default'); return []; })
```

## 5. `.finally` — cleanup that always runs

```js
showSpinner();
fetchData()
  .then(render)
  .catch(showError)
  .finally(hideSpinner);      // runs on success AND failure
```

Properties, all verified:

```js
Promise.resolve('VALUE')
  .finally(() => console.log('finally — receives no argument'))
  .then((v) => console.log('then got: ' + v));
// finally — receives no argument
// then got: VALUE        ← the value passes through unchanged
```

- The callback takes **no arguments** — you can't see the value or the error.
- The value/rejection **passes through** unaffected.
- **If the callback throws** (or returns a rejected promise), it **replaces** the
  outcome:

  ```js
  Promise.resolve('original')
    .finally(() => { throw new Error('from finally'); })
    .catch((e) => console.log(e.message));   // 'from finally'
  ```

So `finally` is for closing sockets, hiding spinners, releasing locks — never for
transforming values.

## 6. The combinators

```js
// All succeed → array of values, in input order (not completion order)
const [user, orders, items] = await Promise.all([getUser(1), getOrders(1), getItems()]);

// Fail-fast: rejects with the FIRST rejection.
// ⚠️ the other promises keep running; their results are just discarded.
await Promise.all([a(), b()]);

// Never rejects. You inspect each outcome.
const results = await Promise.allSettled([a(), b()]);
// [{ status: 'fulfilled', value }, { status: 'rejected', reason }]

// First to SETTLE (fulfil or reject) — a race, not a timeout helper by itself
await Promise.race([fetchData(), timeout(1000)]);

// First to FULFIL; rejects with AggregateError if all reject
await Promise.any([mirrorA(), mirrorB()]);
// → AggregateError with .errors
```

Notes that matter in practice:

- **`Promise.all` rejects early but doesn't cancel.** If `a()` is a slow write,
  it continues. For cancellation you need `AbortController`, not promises.
- **`Promise.all` preserves input order** in the results array, regardless of
  which finished first. Don't rely on completion order — use
  `allSettled`/`race` semantics explicitly if you need it.
- **`Promise.race` with a never-resolving promise is not a timeout** — it leaks a
  timer and leaves the loser running. Use `AbortSignal.timeout(ms)` for real
  cancellation.
- **An empty `Promise.all([])`** resolves immediately with `[]`; `Promise.any([])`
  rejects with an `AggregateError`.

Superseded but still seen: `Promise.allSettled` replacements for `catch`-per-item:

```js
// before allSettled
const results = await Promise.all(items.map((i) => save(i).catch((e) => ({ error: e }))));

// after
const results = await Promise.allSettled(items.map(save));
```

## 7. `Promise.withResolvers` (ES2024, Node 22+)

Extracting `resolve`/`reject` without the `new Promise` wrapper:

```js
const { promise, resolve, reject } = Promise.withResolvers();

emitter.once('done', resolve);
emitter.once('error', reject);

const result = await promise;
```

Verified available (`typeof Promise.withResolvers === 'function'`). This is the
idiomatic way to convert an event-based API into a promise.

## 8. Unhandled rejections are not warnings

```js
Promise.reject(new Error('nobody catches me'));    // exit code 1 in Node
```

Verified: that one-liner exits with status **1**. Node treats it as fatal
(since v15); browsers log it. Either way it's a bug — a promise you never
attached a handler to, or one whose handler you attached too late.

```js
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'unhandled rejection');
  process.exitCode = 1;          // or just exit(1); state is suspect
});
```

## 9. Timing: `.then` callbacks are microtasks

```js
console.log('a');
Promise.resolve().then(() => console.log('b'));   // microtask
setTimeout(() => console.log('c'), 0);            // macrotask
console.log('d');
// a, d, b, c
```

Microtasks run before timers, and the microtask queue is drained completely before
the next macrotask. That's why a long `.then` chain can starve timers (see
[Event Loop](./04-event-loop.md) §5).

Interleaving gotcha:

```js
Promise.resolve('VALUE')
  .finally(() => log('finally'))
  .then((v) => log('then: ' + v));
```

Each `.then`/`.catch`/`.finally` is its own microtask, so a long chain adds real
ticks. `await` in a loop of 1000 items adds ~1000 microtask pauses — measurable in
tight loops, irrelevant for I/O.

## 10. Common mistakes checklist

- [ ] `return` inside `.then` when the value comes from a promise (the #1 bug)
- [ ] No `new Promise` around an existing promise-returning function
- [ ] A terminal `.catch` (or `try/catch`) on every chain that can reject
- [ ] Not using `.catch(() => {})` to silence errors
- [ ] `finally` for cleanup only — never transforming values
- [ ] `Promise.all` for independent work; `allSettled` when partial failure is OK
- [ ] Cancellation via `AbortController`, not by abandoning promises
- [ ] `process.on('unhandledRejection')` configured to log and exit
- [ ] Prefer `await` for readability; `.then` for short transforms or when you
      need a promise chain as a value

## 11. Cheat sheet

```js
new Promise((resolve, reject) => {})       // executor runs sync
Promise.resolve(v) / Promise.reject(e)
p.then(onFulfilled, onRejected)            // returns a NEW promise
p.catch(onRejected)                        // = then(undefined, fn)
p.finally(fn)                              // no args, passes value through
Promise.all(iterable)                      // fail-fast, ordered results
Promise.allSettled(iterable)               // never rejects
Promise.race(iterable)                     // first to settle
Promise.any(iterable)                      // first to fulfil, else AggregateError
Promise.withResolvers()                    // { promise, resolve, reject }
```
