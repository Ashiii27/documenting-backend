# The Event Loop

> This note covers the event loop as an **async-JavaScript** mechanism: call stack,
> queues, ordering, starvation. For the Node-specific machinery — libuv, the
> thread pool, `EventEmitter`, streams — see
> [Node.js core: event-driven architecture](../../Foundations/04-nodejs-core/04-event-driven-architecture.md).

## 1. The problem it solves

JavaScript has **one call stack**: one thing executes at a time. So how can a
server handle 10,000 connections?

By never waiting. If an operation can't complete immediately, it's handed to the
platform (OS, thread pool, network stack) and a callback is queued for when it's
done. The loop's job is to run the stack empty, then dispatch the next queued
callback.

```
              ┌─────────────────────────────┐
   tasks ────▶│  event loop (one thread)    │
              │                             │
              │  1. run the current stack   │
              │  2. drain MICROtasks        │
              │  3. take ONE macrotask      │
              │  4. drain microtasks again  │
              │  5. repeat forever          │
              └─────────────────────────────┘
```

## 2. The three pieces

| Piece | What it is | Examples |
|---|---|---|
| **Call stack** | the currently executing functions | your code, synchronously |
| **Microtask queue** | high-priority queue, drained **completely** between macrotasks | promise `.then`/`catch`/`finally`, `await` continuations, `queueMicrotask`, `MutationObserver` |
| **Macrotask (task) queue** | normal queue, **one per loop iteration** | `setTimeout`, `setInterval`, I/O callbacks, `setImmediate`, UI events |

The rule that explains every ordering question:

> **Drain the stack, then drain ALL microtasks, then take exactly ONE macrotask,
> then drain microtasks again.**

Microtasks are not "slightly higher priority" — they're drained until *empty*, and
any microtask that queues another microtask runs in the same drain. That's how a
microtask can starve the entire loop (§5).

## 3. Ordering, observed

```js
console.log('1 sync start');
setTimeout(() => console.log('6 setTimeout 0'), 0);
setImmediate(() => console.log('7 setImmediate'));
queueMicrotask(() => console.log('3 queueMicrotask'));
process.nextTick(() => console.log('2 nextTick'));
Promise.resolve().then(() => console.log('4 promise.then'));
console.log('5 sync end');
```

Verified output (CommonJS script, Node 22):

```
1 sync start
5 sync end          ← the entire synchronous body runs first
3 queueMicrotask
4 promise.then
2 nextTick          ← see the caveat below
6 setTimeout 0
7 setImmediate
```

Everything synchronous finishes before *any* callback. Then microtasks
(`queueMicrotask`, promise callbacks) run, then timers.

**Caveat — `nextTick` vs promises:** in a **CommonJS** script, `process.nextTick`
callbacks run **before** promise callbacks. In an **ESM entry module** the order
reverses (verified: `queueMicrotask`, `promise.then`, then `nextTick`), because
an ESM module body is itself evaluated inside a promise job. Details and the
mechanism are in
[timers & nextTick](./05-timers-and-nexttick.md) §4 — but the practical rule is
simple: **don't build correctness on `nextTick` vs promise ordering.**

`setTimeout(…, 0)` vs `setImmediate` in the main module is *also* not
deterministic; the timer's ~1 ms clamp means it can go either way. Inside an I/O
callback, `setImmediate` always wins:

```js
fs.readFile(__filename, () => {
  setTimeout(() => console.log('setTimeout'), 0);
  setImmediate(() => console.log('setImmediate'));
});
// → setImmediate, then setTimeout   (verified)
```

## 4. Node's loop has phases; the browser's has rendering

The single macrotask queue of the conceptual model becomes **ordered phases** in
Node:

```
   ┌─────────────┐
   │   timers    │  setTimeout / setInterval callbacks that are due
   ├─────────────┤
   │  pending    │  deferred system callbacks (e.g. TCP errors)
   ├─────────────┤
   │ idle/prepare│  internal housekeeping
   ├─────────────┤
   │    poll     │  ← the loop "waits" here: retrieve new I/O events,
   │             │    run I/O callbacks (fs, net, http)
   ├─────────────┤
   │    check    │  setImmediate callbacks
   ├─────────────┤
   │    close    │  socket/stream close handlers
   └─────────────┘
        ↑ microtasks drain between every phase
```

Practical consequences:

- `setImmediate` runs right after the **poll** phase → "as soon as I/O is done".
- `setTimeout(fn, 0)` runs in the **timers** phase → "next time we check timers".
- An idle process sleeps in **poll**, which is why a Node server uses ~0% CPU.

In a **browser**, after each macrotask the loop also **renders** (style, layout,
paint) and services input. That's why long tasks cause visible jank there, and
why `requestAnimationFrame` exists. Neither concept applies on the server.

## 5. Starvation: the failure mode nobody expects

Because microtasks are drained to completion, a self-scheduling microtask blocks
**everything** — timers, I/O, and even process exit.

```js
setTimeout(() => console.log('timer finally ran'), 0);
const end = Date.now() + 50;
function spin() { queueMicrotask(spin); }
spin();
```

Verified: this program **never printed anything and never exited** — it had to be
killed by a 5-second `timeout` (exit code 124). Not even the 50 ms `setTimeout`
that would have printed a report fired. The loop was permanently inside the
microtask drain.

The same shape appears in real code as:

```js
function pump() { Promise.resolve().then(pump); }     // ❌ starves everything
while (true) { await Promise.resolve(); }             // ❌ same, disguised
```

Yielding to microtasks is **not** yielding to I/O. To let the loop breathe, yield
to a **macrotask**:

```js
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const chunk of chunks) {
  process(chunk);
  await sleep(0);          // a real yield: timers, I/O, and other requests run
}
```

And if you block **synchronously**, even that won't save you:

```js
let ticks = 0;
setInterval(() => ticks++, 10);      // expect ~35 fires in 350ms
const end = performance.now() + 300;
while (performance.now() < end) {}   // block for 300ms
// verified: the interval fired 5 times, not ~35
```

## 6. Async I/O doesn't rescue a blocked loop

The most commonly misunderstood consequence, measured directly:

```js
fs.readFileSync('big.dat');                     // 10.6ms — caller waits

const t = performance.now();
fs.readFile('big.dat', () => {                  // returns in 0.33ms
  console.log('callback after', performance.now() - t, 'ms');
});
while (performance.now() < t + 300) {}          // block the loop for 300ms
```

Observed: `callback after 316.5ms`. The read finished long before that — the loop
was busy, so the callback couldn't be dispatched.

**Non-blocking I/O protects you from waiting on I/O. Nothing protects you from
your own CPU work.** For CPU-bound tasks you need `worker_threads`, a child
process, or a queue — see
[blocking vs non-blocking](../../Foundations/04-nodejs-core/03-blocking-vs-non-blocking.md).

## 7. Concurrency vs parallelism, stated once

| | Concurrency | Parallelism |
|---|---|---|
| Meaning | many tasks in progress, interleaved | many tasks executing **at the same instant** |
| Node default | ✅ one thread, event loop | ❌ needs workers/processes |
| Good for | I/O-bound work (waiting) | CPU-bound work (computing) |
| Cost | near zero per idle connection | a thread/process per core |

A Node server is superb at I/O-bound concurrency because waiting costs almost
nothing. It is *not* magically parallel: one core per process, and any
long-running computation serialises everything behind it.

## 8. Practical model for reading async code

When you look at any async function, mentally draw this:

```
sync until the first await ──▶ yields (returns a promise)
   ↑                                │
   └──── resumes as a microtask ────┘   …repeat per await
```

Three things follow, and they answer most "why did this run in that order?"
questions:

1. **Everything before the first `await` runs synchronously.**
2. **Each `await` is a microtask boundary** — the rest of the function is queued,
   not run now.
3. **Microtasks beat timers**, so `await`-heavy code interleaves before any
   `setTimeout` fires.

Verified example — a `.then` registered on a promise that only resolves after
another microtask runs later than you'd guess:

```js
const p = f();                  // f suspends at `await null`
p.then(() => log('later'));     // queued only AFTER f's continuation runs
```

Observed ordering: the `await` continuation printed **before** the `.then` on its
own promise — because `p` couldn't settle until `f` had finished resuming.

## 9. Operational implications

- **Latency = queue time + work time.** Under load, requests queue in the loop; a
  10 ms handler is fine, ten 10 ms handlers in a row is a 100 ms wait for the
  last one.
- **Measure event-loop lag**, not just response times:
  ```js
  import { monitorEventLoopDelay } from 'node:perf_hooks';
  const h = monitorEventLoopDelay({ resolution: 10 });
  h.enable();   // h.percentile(99) → lag in ms
  ```
  A 200 ms synchronous block shows up as ~209 ms max lag (verified).
- **Timers are minimums, not schedules.** A 1 s timer can fire at 1.3 s under load.
  Never use timers for ordering or for correctness-critical windows.
- **Shutdown needs care.** Pending timers keep the process alive; `unref()` them
  if they shouldn't:
  ```js
  setTimeout(check, 60_000).unref();   // won't hold the process open
  ```

## 10. Cheat sheet

```
Order:  sync code → microtasks (promise/await/queueMicrotask) → one macrotask
        → microtasks → next macrotask …

Microtask: Promise.then/catch/finally, await continuations, queueMicrotask
Macrotask: setTimeout, setInterval, setImmediate, I/O callbacks

Node phases: timers → pending → idle/prepare → poll → check → close
             (microtasks drain after every phase and every callback)

setImmediate  = after the current I/O phase
setTimeout(0) = next timers phase, ≥ ~1ms
Yielding to microtasks ≠ yielding to I/O
```
