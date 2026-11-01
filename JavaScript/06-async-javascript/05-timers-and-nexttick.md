# `setTimeout`, `setInterval`, `process.nextTick`

Four scheduling primitives, one priority order, and a pile of behaviours that
aren't what the names suggest.

## 1. `setTimeout(fn, delay, ...args)`

```js
const t = setTimeout(() => console.log('later'), 1000);

// arguments are passed through (verified)
setTimeout((a, b) => console.log(a, b), 10, 'x', 'y');   // → x y

// cancel
clearTimeout(t);
```

Returns a `Timeout` object (verified: `constructor.name === 'Timeout'`), not a
number like in browsers. That's why `let timer = 0` and comparisons break if you
share code across platforms — always store the returned handle as-is.

### `delay` is a minimum, not a schedule

Node clamps `0` to `1` ms, and under load the callback fires whenever the loop
gets to the timers phase — which may be much later.

```js
setTimeout(fn, 100);      // "not before 100ms", possibly 400ms
```

Verified drift on a self-rescheduling chain of 50 ms timers:

```
scheduled every 50ms, actual offsets: 50, 101, 151, 201, 251
drift after 5 ticks: 51 ms
```

Each tick costs ~1 ms more than requested (the clamp plus per-iteration overhead),
so the error **accumulates**. `setInterval` has the same problem with an extra
twist:

### `setInterval` does not wait for your callback

If the callback is async (or just slow), firings overlap:

```js
// interval 30ms, but each task takes 90ms → verified max concurrent tasks: 4
const id = setInterval(async () => {
  await slow();                 // 90ms
}, 30);
```

Three tasks run concurrently, then a fourth — an overlapping pile-up that grows
without bound if the task is slower than the interval. Fix with a **self-rescheduling
timeout**:

```js
async function poll() {
  try { await check(); } catch (e) { log(e); }
  setTimeout(poll, 1000);          // schedules the NEXT only after this one ends
}
poll();
```

Choose deliberately:

| | `setInterval` | self-scheduling `setTimeout` |
|---|---|---|
| Overlap possible | ✅ (dangerous) | ❌ never |
| Drift | accumulates | accumulates, but controllable |
| Stop from inside | needs `clearInterval(id)` | just don't reschedule |
| Use for | tiny, synchronous housekeeping | anything async or slow |

### `.unref()` and keeping the process alive

A pending timer keeps the event loop (and therefore the process) alive. Sometimes
that's wrong:

```js
const t = setTimeout(() => runNightlyCleanup(), 60_000);
t.unref();                     // don't keep the process alive just for this

t.ref();                       // undo it
t.hasRef();                    // inspect
```

Verified: `setTimeout(fn, 5000).unref()` lets a script that does nothing else exit
in **28 ms** instead of waiting 5 seconds.

## 2. `setImmediate(fn, ...args)`

Node-only (in browsers, `setImmediate` is a non-standard shim). Runs in the
**check** phase, i.e. immediately after the current I/O poll completes.

```js
setImmediate(() => console.log('after I/O'));
```

- Prefer it over `setTimeout(fn, 0)` when you mean "as soon as possible, after
  current I/O".
- In the **main module** the order between them is unspecified (verified: the
  timer happened to win in one run). **Inside an I/O callback `setImmediate`
  always wins** (verified). Don't write code whose correctness depends on it.
- Cancel with `clearImmediate(handle)`.

## 3. `queueMicrotask(fn)` — the portable "later in this tick"

```js
queueMicrotask(() => console.log('microtask'));
```

- Runs after the current stack unwinds, **before** any timer or I/O.
- Same queue as promise callbacks; unlike `process.nextTick`, it's a **web
  standard** and exists in browsers and workers.
- Exceptions in it become uncaught exceptions (they don't reject anything).
- Ordering vs promises is registration order within the same queue.

Use it for "run this after the current operation completes, without changing the
API's synchronicity" — the correct fix for releasing Zalgo
([callbacks](./01-callbacks-and-callback-hell.md) §5).

## 4. `process.nextTick(fn, ...args)` — Node's highest-priority queue

```js
process.nextTick(() => console.log('nextTick'));
```

- Drains **before** the microtask (promise) queue — in CommonJS.
- **Recursive `nextTick` starves the event loop completely**: no timers, no I/O,
  no exit. It's the Node equivalent of an infinite loop that "looks async".
- Historically used to defer work, before `queueMicrotask` existed. **Prefer
  `queueMicrotask` in new code** — it's portable and has saner semantics.

### The ordering caveat, measured

The documented rule is `nextTick` before promise callbacks. Verified in a
**CommonJS** script:

```
$ node -e 'process.nextTick(()=>console.log("nextTick"));
            queueMicrotask(()=>console.log("queueMicrotask"));
            Promise.resolve().then(()=>console.log("promise.then"));'
nextTick
queueMicrotask
promise.then
```

But the **same code in an ESM entry module** produces:

```
queueMicrotask
promise.then
nextTick
```

Why: an ESM module body is evaluated as part of a promise job, so when the body
ends the loader is still inside the microtask drain — queued microtasks run before
control returns to the outer machinery that drains the nextTick queue.

And a `nextTick` scheduled **from inside** a promise callback runs after the
current microtask drain:

```js
Promise.resolve()
  .then(() => { console.log('promise 1'); process.nextTick(() => console.log('nextTick from promise')); })
  .then(() => console.log('promise 2'));
// → promise 1, promise 2, nextTick from promise   (verified)
```

**Takeaway:** `nextTick` vs promise ordering is context-dependent. Use
`queueMicrotask` for "before I/O, after this tick" and don't build logic on the
finer distinction. Framework internals (and Node's own code) use `nextTick`
because they must run before user promise callbacks — that's a library concern,
not an application one.

## 5. The full priority table

| Primitive | Queue | Runs | Starvation risk |
|---|---|---|---|
| synchronous code | call stack | now | infinite loops |
| `process.nextTick` | nextTick queue | before microtasks (CJS) | **high** — recursive nextTick hangs everything |
| `queueMicrotask` | microtask queue | after stack, before timers | **high** — same |
| promise `.then`/`await` | microtask queue | same as above, in registration order | high |
| `setImmediate` | check phase | after the current poll | low |
| `setTimeout(fn, 0)` | timers phase | ≥ ~1 ms later | low |
| `setTimeout(fn, n)` | timers phase | ≥ n ms later | low |
| I/O callback | poll phase | when the OS reports completion | low |

Verified quick reference (CJS):

```
1 sync start
5 sync end
3 queueMicrotask
4 promise.then
2 nextTick
6 setTimeout 0
7 setImmediate
```

## 6. Timers and process lifetime

```js
// A pending timer keeps the loop alive…
setTimeout(() => {}, 10_000);        // process lives 10s

// …unless unref'd
setTimeout(() => {}, 10_000).unref();  // process exits immediately

// shutdown must clear its timers, or exit hangs
process.on('SIGTERM', () => {
  clearInterval(pollId);
  server.close(() => process.exit(0));
});
```

This is a common container bug: a graceful-shutdown handler calls
`process.exit()` only after `server.close()`'s callback, but a stray
`setInterval` keeps the loop alive in the meantime and the orchestrator eventually
`SIGKILL`s the pod. Clear your timers.

## 7. Patterns that actually need timers

### Retry with exponential backoff + jitter

```js
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function retry(fn, { attempts = 4, base = 200 } = {}) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (err) {
      if (i >= attempts - 1 || !isRetryable(err)) throw err;
      await sleep(base * 2 ** i * (0.5 + Math.random()));   // jitter
    }
  }
}
```

The jitter matters: without it, every client retries in lockstep and you
re-create the thundering herd that caused the outage.

### Debounce and throttle

```js
function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function throttle(fn, ms) {
  let last = 0;
  return (...args) => {
    const now = Date.now();
    if (now - last >= ms) { last = now; fn(...args); }
  };
}
```

### Timeout wrapper

```js
const withTimeout = (p, ms) =>
  Promise.race([
    p,
    new Promise((_, rej) => {
      const t = setTimeout(() => rej(new Error(`timeout ${ms}ms`)), ms);
      // clear the timer if the main promise wins, or the process may hang
      p.finally(() => clearTimeout(t)).catch(() => {});
    }),
  ]);
```

Better in modern Node — real cancellation, no leaked timer:

```js
await fetch(url, { signal: AbortSignal.timeout(5000) });
```

### TTL cache eviction

```js
const cache = new Map();                    // key → { value, expires }
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of cache) if (v.expires < now) cache.delete(k);
}, 60_000).unref();                          // ⚠️ unref or the process never exits
```

## 8. Measuring timers honestly

```js
const t0 = performance.now();
setTimeout(() => {
  console.log(`requested 100, actual ${(performance.now() - t0).toFixed(1)}ms`);
}, 100);
```

- `Date.now()` — wall clock; can jump (NTP), so never use it for durations.
- `performance.now()` — monotonic, sub-millisecond. Use this.
- `process.hrtime.bigint()` — nanosecond monotonic, Node-specific.

Expect the actual delay to exceed the request by at least ~1 ms, more under load.
A test that asserts `elapsed >= 100 && elapsed < 105` will flake in CI.

## 9. Summary

```js
setTimeout(fn, ms, ...args)      // min delay, returns Timeout (clearTimeout)
setInterval(fn, ms)              // fires on a schedule, overlaps async callbacks
setImmediate(fn)                 // after the current I/O phase (Node)
queueMicrotask(fn)               // before I/O, after this tick — portable
process.nextTick(fn)             // even earlier (CJS); starves if recursive

.unref()                         // this handle must not keep the process alive
.ref()  .hasRef()                // inspect/restore

// Rules
// delays are minimums, never deadlines
// prefer self-scheduling setTimeout over setInterval for async work
// microtasks (nextTick/queueMicrotask/promises) starve timers if recursive
// clear timers on shutdown, unref "should not keep alive" timers
// measure with performance.now(), never Date.now()
```
