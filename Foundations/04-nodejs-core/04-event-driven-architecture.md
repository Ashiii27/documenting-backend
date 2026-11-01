# Event-Driven Architecture

Node's model: **nothing happens until something is ready.** Instead of a thread
waiting for a socket, you register interest ("call me when data arrives") and the
event loop wakes your callback when the OS reports it.

```
        ┌──────────────────────── event loop (one thread) ───────────────────────┐
        │                                                                        │
  ┌─────┴─────┐   ┌──────────┐   ┌──────┐   ┌──────────────┐   ┌─────┐   ┌──────┐│
  │  timers   │→ │ pending  │→ │ idle │→ │     poll     │→ │check│→ │close ││
  │setTimeout │   │callbacks │   │prep  │   │  (blocks    │   │setIm │   │callbk││
  │setInterval│   │          │   │      │   │  for I/O)   │   │mediate│  │      ││
  └───────────┘   └──────────┘   └──────┘   └──────────────┘   └─────┘   └──────┘│
        │                                        │                               │
        └────────── microtasks drained between each phase ────────────────────────┘
                    process.nextTick + Promise callbacks
```

The loop runs forever: each iteration ("tick") checks timers, drains pending I/O
callbacks, and if there's nothing to do it **sleeps in `poll`** until the OS wakes
it. An idle Node process uses ~0% CPU precisely because it's blocked in the kernel,
not because it's doing nothing. That's the whole efficiency trick.

## 1. EventEmitter — the primitive

Node's own event system is a class in `node:events`.

```js
import { EventEmitter } from 'node:events';

const bus = new EventEmitter();

bus.on('order:created', (order) => console.log('handling', order.id));
bus.on('order:created', (order) => console.log('also handling', order.id));
bus.once('order:created', () => console.log('only the first time'));

bus.emit('order:created', { id: 42 });
```

### `emit` is synchronous

This is the single most important property, and the most commonly assumed-away:

```
$ node -e '
const { EventEmitter } = require("node:events");
const e = new EventEmitter();
e.on("ping", n => console.log("listener", n));
console.log("before emit");
e.emit("ping", 1);
console.log("after emit");'

before emit
listener 1
after emit
```

Listeners run **before `emit()` returns**, in registration order. Consequences:

- A slow listener blocks whatever called `emit` — a "publish" can be as slow as
  its slowest subscriber. If a listener does I/O synchronously, `emit` blocks.
- An `async` listener is **not awaited**:

  ```js
  e.on('go', async () => { await sleep(50); console.log('finished'); });
  e.emit('go');
  console.log('emit returned');
  // → 'emit returned'   then    'finished'
  ```

  So `emit()` tells you nothing about whether the work succeeded. If you need
  that, use `events.once` / `events.on` on an emitter whose listener calls back,
  a promise-returning method instead of an event, or `await` inside the emitter.

- Throwing inside a listener propagates to the `emit()` caller like a normal
  synchronous throw — one bad listener breaks the publisher.

### The `error` event is special

```js
const e = new EventEmitter();
e.emit('error', new Error('boom'));   // throws if nobody is listening
```

If an `error` event is emitted with no listener, Node throws the error — an
uncaught exception that will crash the process. That's deliberate (silent error
swallowing is worse), but it means **every emitter that can fail needs an
`error` listener**:

```js
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('port already in use — is another instance running?');
    process.exit(1);
  }
  throw err;
});
```

### API surface

```js
emitter.on(event, fn)            // subscribe (a.k.a. addListener)
emitter.once(event, fn)          // subscribe, auto-removed after first fire
emitter.off(event, fn)           // unsubscribe (a.k.a. removeListener) — SAME fn ref!
emitter.removeAllListeners(event)
emitter.emit(event, ...args)     // synchronous publish
emitter.listenerCount(event)
emitter.eventNames()
emitter.setMaxListeners(20)      // raise the warning threshold (default 10)
emitter.prependListener(event, fn)
```

`off` requires the **exact function reference** — `emitter.off('x', () => {})` does
nothing, because that's a new function. Store the handler:

```js
const onData = (d) => handle(d);
emitter.on('data', onData);
// later
emitter.off('data', onData);      // ✅
```

This inability to unsubscribe anonymous listeners is the #1 cause of leaks in
long-lived processes.

## 2. Ordering: macrotasks, microtasks, and `nextTick`

Three queues exist, and their relative order explains most "why did this run
first?" puzzles.

1. **`process.nextTick` queue** — highest priority, drained first.
2. **Microtask queue** — promise callbacks, `queueMicrotask`.
3. **Macrotask/timer queues** — `setTimeout`, `setImmediate`, I/O callbacks.

Observed in a **CommonJS** script:

```js
setTimeout(() => console.log('setTimeout 0'), 0);
setImmediate(() => console.log('setImmediate'));
process.nextTick(() => console.log('nextTick'));
Promise.resolve().then(() => console.log('promise.then'));
```

```
nextTick
promise.then
setTimeout 0
setImmediate
```

`nextTick` before promises before timers — the documented order, because the
nextTick queue is drained before the microtask queue at the end of the current
operation.

### Two caveats that break the simple story

**(a) In an ESM entry module, microtasks run *before* `nextTick`.** Observed with
the same body in a `.mjs` file:

```
queueMicrotask
promise.then
nextTick
```

Why: an ESM module body is itself evaluated as part of a promise job. When the body
finishes, the current microtask drain continues (running your queued microtasks)
before control returns to the outer loop that would drain the nextTick queue.

**(b) A `nextTick` scheduled *inside* a microtask runs after the microtask queue
drains:**

```js
Promise.resolve()
  .then(() => { console.log('promise 1'); process.nextTick(() => console.log('nextTick from promise')); })
  .then(() => console.log('promise 2'));
// → promise 1, promise 2, nextTick from promise
```

**Practical takeaway:** don't build correctness on subtle `nextTick` vs promise
ordering. Use `nextTick` only for "after the current operation completes"
semantics in library code, and prefer `queueMicrotask` when you just need "later
in this tick, before I/O" — it's the portable, browser-compatible choice.

### `setTimeout(…, 0)` vs `setImmediate`

In the **main module** the order between them is not guaranteed (timers are
clamped to ~1 ms, and it depends on how much of that millisecond has elapsed).
Inside an **I/O callback**, `setImmediate` always wins:

```js
fs.readFile(__filename, () => {
  setTimeout(() => console.log('setTimeout'), 0);
  setImmediate(() => console.log('setImmediate'));
});
// → setImmediate, then setTimeout   (the check phase comes right after poll)
```

So: **`setImmediate` means "as soon as the current I/O phase finishes"**;
`setTimeout(fn, 0)` means "next timer phase, at least ~1 ms away".

### `setTimeout` is a minimum, not a promise

```js
setTimeout(() => {}, 100);     // "not before 100ms" — could be 500ms
```

If the loop is busy or blocked, the timer fires late. Never use timers for
correctness (scheduling order between requests); they're coarse scheduling only.
This is also why "timer drift" compounds in `setInterval` chains — prefer
self-scheduling `setTimeout` when intervals matter.

## 3. How Node's own APIs are event-driven

Every core module is an emitter:

```js
// HTTP server — one emitter per server, and one per request
server.on('connection', (socket) => {});
server.on('request', (req, res) => {
  req.on('data', (chunk) => {});
  req.on('end', () => {});
  req.on('error', (err) => {});
  res.on('finish', () => {});          // response fully sent
});

// Streams
readable.on('data', (chunk) => {});
readable.on('end', () => {});
readable.on('error', (err) => {});
readable.pipe(writable);

// Sockets
socket.on('connect', () => {});
socket.on('data', () => {});
socket.on('close', () => {});
socket.on('timeout', () => {});

// Process
process.on('SIGTERM', () => gracefulShutdown());
process.on('uncaughtException', (err) => { log(err); process.exit(1); });
process.on('unhandledRejection', (reason) => { log(reason); });
```

## 4. Streams: events with backpressure

A stream is an event emitter with a memory contract. The `data` event fires per
chunk, so you never hold the whole payload:

```js
import { createReadStream } from 'node:fs';

const stream = createReadStream('huge.log');
stream.on('data', (chunk) => process(chunk));
stream.on('end', () => console.log('done'));
stream.on('error', (err) => console.error('failed', err));
```

Why not `readFile`? Because a 2 GB file must fit in memory as one Buffer. With a
stream you hold one ~64 KB chunk at a time.

The critical detail: **`data` events ignore your consumer's speed.** If you pipe
into a slow destination, either memory grows (if the destination buffers) or you
need backpressure:

```js
// ✅ pipeline handles errors, cleanup, and backpressure
import { pipeline } from 'node:stream/promises';
await pipeline(
  createReadStream('in.log'),
  zlib.createGzip(),
  createWriteStream('out.gz')
);
```

`pipeline` (or `stream.pipeline`) is preferred over `.pipe()` because `.pipe()`
does not forward errors or clean up sources on failure. Use `pipeline` unless you
have a specific reason not to.

## 5. Events vs callbacks vs promises

| Mechanism | Shape | Best for |
|---|---|---|
| Callback | one result, once | single async operation (legacy) |
| Promise / `await` | one result, once | sequential async logic |
| Event | many results, zero or more listeners | something that happens repeatedly |
| Stream | many chunks + backpressure | data too big to buffer |
| `worker` message | request/response across threads | CPU offload |

Rule: **one outcome → promise; many outcomes → event; large payload → stream.**
Using an event for a single result ("done" listener) is a shape mismatch; use
`events.once`:

```js
import { once } from 'node:events';
await once(server, 'listening');        // promise that resolves on the event
```

## 6. Designing with events — the traps

### 1. Lost events (emit before subscribe)

```js
const bus = new EventEmitter();
startSomethingThatEmitsFast(bus);        // may emit before we subscribe
bus.on('ready', () => {});               // too late — never fires
```

Events have no persistence. If the state matters after the fact, you want a
**value**, not an event: a promise, a queue with replay, or a stored flag. This is
the classic race in module-level setup code.

### 2. Listener leaks

```js
// ❌ a new listener per request, never removed → memory leak + MaxListenersExceededWarning
app.get('/x', (req) => {
  bus.on('tick', () => doSomething(req));
});

// ✅ subscribe once at startup
bus.on('tick', tickHandler);

// ✅ or scope the lifetime and clean up
function withListener(req) {
  const h = () => doSomething(req);
  bus.on('tick', h);
  req.on('close', () => bus.off('tick', h));
}
```

The warning `MaxListenersExceededWarning: Possible EventEmitter memory leak
detected. 11 tick listeners added` is almost always a real leak — don't silence it
with `setMaxListeners(0)` without understanding it.

### 3. Unbounded fan-out and ordering

Listeners run in registration order, synchronously. There is no retry, no
persistence, and no delivery guarantee: **if the process crashes, in-flight events
are lost.** For anything that must happen (payments, emails, webhooks), use a real
queue (SQS, RabbitMQ, Kafka) — an in-process `EventEmitter` is not a message
broker.

### 4. Throwing listeners

One throwing listener prevents later listeners from running and propagates out of
`emit`. Wrap risky listener bodies in `try/catch`, or isolate them.

## 7. Scaling the model: one loop isn't one core

The event loop uses **one core**. To use a machine, run more loops:

```js
// cluster: N processes sharing one port, each with its own loop and memory
import cluster from 'node:cluster';
import { availableParallelism } from 'node:os';

if (cluster.isPrimary) {
  for (let i = 0; i < availableParallelism(); i++) cluster.fork();
  cluster.on('exit', (worker) => { console.warn('worker died', worker.process.pid); cluster.fork(); });
} else {
  startServer();      // each worker listens on the same port; the OS balances
}
```

- **`cluster`** — separate processes, separate memory, ~1 loop per core. Best for
  ordinary web services (no shared state needed). This is what PM2 does under the
  hood.
- **`worker_threads`** — threads sharing memory via `SharedArrayBuffer`, for CPU
  offload with cheaper startup than a process.
- **Containers/orchestrators** — usually the modern answer: run N replicas and let
  Kubernetes balance, instead of clustering inside one container.

In containers, size the pool from **`os.availableParallelism()`**, not
`os.cpus().length` — the latter reports host cores and will over-fork under a CPU
limit.

## 8. Mental checklist

- [ ] Everything I/O-bound is non-blocking; the loop is never stalled
- [ ] `emit` understood as synchronous; async listeners not relied upon
- [ ] An `error` listener exists on every emitter that can fail
- [ ] Listeners that outlive a request are removed on `close`/`abort`
- [ ] `once` used for single-shot results; events only for repeats
- [ ] Streams use `pipeline`, not bare `.pipe()`, when errors matter
- [ ] Critical work goes through a durable queue, not an in-process emitter
- [ ] Event-loop lag is exported as a metric
- [ ] Worker/cluster count matches `availableParallelism()`
- [ ] Timers treated as minimums, never as ordering guarantees

## 9. Cheat sheet

```js
import { EventEmitter, once } from 'node:events';
const e = new EventEmitter();
e.on('x', fn);            // sync, before emit returns
e.once('x', fn);
e.off('x', fn);           // needs the same reference
e.emit('x', payload);
await once(e, 'x');       // one-shot promise

process.nextTick(fn);     // before promises (see caveats)
queueMicrotask(fn);       // portable microtask
setImmediate(fn);         // after the current I/O phase
setTimeout(fn, 0);        // next timer phase, ≥1ms

// Loop phases: timers → pending → idle/prepare → poll → check → close
// Microtasks drain between every phase.
```
