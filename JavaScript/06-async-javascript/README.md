# Asynchronous JavaScript (Deep Dive)

JavaScript's concurrency model in five parts: how a callback becomes a promise,
how a promise becomes `await`, and how the event loop decides what runs next.

## Contents

1. [Callbacks & callback hell](./01-callbacks-and-callback-hell.md) — the
   error-first convention, why nesting is the symptom rather than the disease,
   and the four callback bugs.
2. [Promises](./02-promises.md) — states, `.then` chaining, `.catch` placement,
   `.finally`, the combinators, unhandled rejections.
3. [Async / Await](./03-async-await.md) — what the keywords do, error handling,
   sequential vs parallel, the traps.
4. [The Event Loop](./04-event-loop.md) — call stack, microtasks, macrotasks,
   starvation, and why async I/O doesn't rescue a blocked loop.
5. [Timers & `nextTick`](./05-timers-and-nexttick.md) — `setTimeout`,
   `setInterval`, `setImmediate`, `queueMicrotask`, `process.nextTick`, and the
   full priority table.

## The one diagram

```
sync code runs to completion
        │
        ▼
   drain ALL microtasks        ← promise callbacks, await continuations,
        │                        queueMicrotask, (nextTick first, in CJS)
        ▼
   take ONE macrotask          ← a timer, an I/O callback, setImmediate
        │
        ▼
   drain ALL microtasks again
        │
        └──────────────▶ repeat forever
```

Everything else follows from that loop:

- **Synchronous code always runs first**, no matter how the async code is written.
- **Microtasks are drained to completion**, which is why a recursive
  `queueMicrotask` can hang the process (verified: not even timers fire).
- **One macrotask per turn**, which is why `setTimeout(fn, 0)` still waits for
  everything already queued.

## The progression, on one example

```js
// 1. Callbacks
getUser(id, (err, user) => {
  if (err) return fail(err);
  getOrders(user.id, (err, orders) => {
    if (err) return fail(err);
    render(user, orders);
  });
});

// 2. Promises
getUser(id)
  .then((user) => getOrders(user.id))
  .then(([user, orders]) => render(user, orders))
  .catch(fail);

// 3. Async/await
try {
  const user = await getUser(id);
  const orders = await getOrders(user.id);
  render(user, orders);
} catch (err) {
  fail(err);
}
```

Same three steps, one error handler, and the last one has a usable stack trace.

## The five things most people get wrong

| Mistake | Where it bites | Fix |
|---|---|---|
| `try/catch` without `await` | rejection escapes silently | `await`, or `.catch()` |
| `async` callback to `forEach` | nothing is awaited, errors vanish | `for...of` or `await Promise.all(arr.map(fn))` |
| Missing `return` in `.then` | next step receives `undefined` | return the promise |
| Independent `await`s in sequence | latency adds up needlessly | `Promise.all` |
| `.catch(() => {})` | failures become invisible | log and/or rethrow |

## Where the depth lives

- **libuv, the thread pool, `EventEmitter`, streams** →
  [Node.js core](../../Foundations/04-nodejs-core/04-event-driven-architecture.md)
  and [blocking vs non-blocking](../../Foundations/04-nodejs-core/03-blocking-vs-non-blocking.md).
- **Error-handling patterns** (custom errors, `cause`, `AggregateError`) →
  [JS error handling](../03-javascript-fundamentals/07-error-handling.md).
- **Promises as a language feature** (microtasks, closures) →
  [JS functions](../03-javascript-fundamentals/02-functions.md).

## Version notes

| Feature | Needs |
|---|---|
| `Promise.allSettled`, `Promise.any` | Node 12.9 / 15 |
| `Promise.withResolvers()` | Node 22 (ES2024) |
| `AbortSignal.timeout()` | Node 17.3 |
| Top-level `await` | Node 14.8 (ESM only) |
| `for await...of` | Node 10 |

Examples here were run on **Node v22.22.3**; quoted outputs are actual
observations, not illustrations.
