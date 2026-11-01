# `node:events` — The EventEmitter Pattern

`EventEmitter` is Node's implementation of the observer pattern, and it's the
backbone of the whole runtime: servers, streams, sockets, `process`, and the
child-process APIs are all emitters. Learn it once, recognise it everywhere.

```js
import { EventEmitter } from 'node:events';
```

## 1. The basics

```js
const bus = new EventEmitter();
bus.on('order:created', (order) => console.log('created', order.id));
bus.emit('order:created', { id: 42 });       // → created 42
```

An emitter is a **map from event name to a list of functions**. `emit` calls them.
That's it — there is no delivery guarantee, no persistence, no retry, and no
queueing.

## 2. `emit` is synchronous

Verified:

```js
bus.on('ping', (n) => console.log('listener', n));
console.log('before');
bus.emit('ping', 1);
console.log('after');
```

```
before
listener 1
after
```

Consequences:

- Listeners run **before `emit()` returns**, in registration order.
- A slow listener slows down the emitter. If a listener does blocking work, the
  publishing code blocks too.
- An `async` listener is **not awaited** — `emit` returns immediately and the
  promise floats:

  ```js
  bus.on('go', async () => { await save(); console.log('saved'); });
  bus.emit('go');
  console.log('emit returned');     // this prints BEFORE 'saved'
  ```

  So `emit` tells you nothing about whether the work succeeded. If you need the
  result, use `events.once`, a promise-returning method, or `captureRejections`
  (§6).

- A listener that throws propagates out of `emit()` to the publisher, and later
  listeners don't run.

## 3. The API

```js
emitter.on(name, fn)               // subscribe (alias: addListener)
emitter.prependListener(name, fn)  // subscribe at the FRONT
emitter.once(name, fn)             // auto-removed after one call
emitter.prependOnceListener(name, fn)
emitter.off(name, fn)              // unsubscribe (alias: removeListener)
emitter.removeAllListeners([name])
emitter.emit(name, ...args)        // synchronous publish
emitter.listeners(name)            // array of functions (once-wrappers unwrapped)
emitter.rawListeners(name)         // includes the `once` wrapper functions
emitter.listenerCount(name[, fn])
emitter.eventNames()               // registered names
emitter.setMaxListeners(n)         // raise the leak warning threshold (default 10)
emitter.getMaxListeners()
```

Verified ordering and one-shot behaviour:

```js
e.on('x', () => order.push('first'));
e.prependListener('x', () => order.push('prepended'));
e.once('x', () => order.push('once'));
e.emit('x'); e.emit('x');
// order: prepended, first, once, prepended, first   ← the `once` vanished after 1
// listenerCount('x') → 2
```

### `off` needs the same function reference

```js
emitter.on('data', () => {});         // anonymous
emitter.off('data', () => {});        // ❌ no-op: a different function object

const onData = (d) => handle(d);
emitter.on('data', onData);
emitter.off('data', onData);          // ✅
```

This is the #1 source of listener leaks and the #1 reason to write named
handlers. If you must remove an anonymous listener, use `once` (self-removing) or
`removeAllListeners(name)`.

## 4. The `error` event is special

```js
new EventEmitter().emit('error', new Error('boom'));
// throws → uncaught exception → process crashes if nobody catches it
```

Verified. Emitting `'error'` with **no listener** throws the error. That's
deliberate — silent failure is worse — but it means:

**Every emitter that can fail needs an error listener.**

```js
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('port busy — another instance running?');
    process.exit(1);
  }
  throw err;
});
```

And inside a listener, an uncaught throw becomes an `'error'` event emission on
some emitters, or a plain crash on others — so wrap risky listener bodies:

```js
bus.on('job', (job) => {
  try { handle(job); }
  catch (err) { logger.error({ err, job }, 'job handler failed'); }
});
```

## 5. `events.once` — turn an event into a promise

```js
import { once } from 'node:events';

await once(server, 'listening');
const [code] = await once(child, 'exit');       // resolves with an ARRAY of args
```

Verified: `await once(emitter, 'ready')` after an `emit('ready', 42)` resolved to
`[42]` — **the promise resolves with an array of the emitted arguments**, so
destructure it.

Also verified: it rejects if `'error'` is emitted, and it supports cancellation:

```js
try {
  await once(emitter, 'never', { signal: ac.signal });
} catch (err) {
  err.code;      // 'ABORT_ERR'
}
```

`once` removes its listener on settle — no leak, which is exactly why it beats
hand-rolled `new Promise(resolve => emitter.on(...))`.

## 6. Async listeners and `captureRejections`

By default an async listener's rejection is an **unhandled rejection** (fatal in
Node). `captureRejections` routes it to the `'error'` event instead:

```js
const e = new EventEmitter({ captureRejections: true });
e.on('error', (err) => console.log('captured rejection →', err.message));
e.on('go', async () => { throw new Error('async listener failed'); });
e.emit('go');
```

Verified output: `captured rejection → async listener failed`.

Alternatively, provide a `Symbol.for('nodejs.rejection')` method for finer control,
or just don't put async work in listeners you can't observe.

## 7. `events.on` — an async iterator over events

For consuming a stream of events in a loop, `on()` is cleaner than callbacks and
gives natural backpressure control point:

```js
import { on } from 'node:events';

for await (const [value] of on(emitter, 'tick')) {
  process(value);
  if (done(value)) break;          // breaks cleanly and removes the listener
}
```

Verified: yields `1, 2, 3` in order from three emits.

```js
on(emitter, 'data', { highWaterMark: 1 })   // bounded queue → backpressure
```

`on` handles cleanup on `break`/`throw`, which is why it's the right tool for
"consume every event until X" logic. For a single event, use `once`.

## 8. Leaks, warnings, and how to spot them

```
(node:2206) MaxListenersExceededWarning: Possible EventEmitter memory leak
detected. 11 tick listeners added to [EventEmitter]. MaxListeners is 10.
Use emitter.setMaxListeners() to increase limit
```

Verified wording. This warning is usually **correct**. The classic cause:

```js
// ❌ one listener per request, never removed
app.get('/x', (req) => {
  bus.on('tick', () => doSomething(req));      // grows forever
});
```

Fixes:

```js
// Subscribe once at startup
bus.on('tick', tickHandler);

// Or scope the lifetime and clean up
const handler = () => doSomething(req);
bus.on('tick', handler);
req.on('close', () => bus.off('tick', handler));      // ← essential
```

Raising the limit (`setMaxListeners(50)` or `setMaxListeners(0)` for unlimited) is
appropriate only when you *know* the count is bounded — e.g. one listener per
expected DB pool member. Otherwise you've just silenced the smoke alarm.

`EventEmitter.setMaxListeners(n)` (static) sets the default for **all** emitters
from then on, which is handy in tests and dangerous everywhere else.

## 9. Node's emitters, so you recognise them

```js
import http from 'node:http';

const server = http.createServer();
server instanceof (await import('node:events')).EventEmitter;   // true (verified)
server.eventNames();      // [ 'connection', 'listening' ]      (verified)
```

| Emitter | Events |
|---|---|
| `http.Server` | `request`, `connection`, `listening`, `close`, `error`, `upgrade` |
| `http.IncomingMessage` (`req`) | `data`, `end`, `error`, `aborted`, `close` |
| `http.ServerResponse` (`res`) | `finish`, `close`, `error` |
| streams (Readable) | `data`, `end`, `error`, `close`, `pause`, `resume` |
| streams (Writable) | `drain`, `finish`, `error`, `pipe`, `unpipe` |
| `net.Socket` | `connect`, `data`, `end`, `timeout`, `close`, `error` |
| `child_process` | `exit`, `close`, `error`, `message`, `spawn` |
| `process` | `exit`, `beforeExit`, `uncaughtException`, `unhandledRejection`, `SIGTERM`, `SIGINT`, `warning` |

Because every stream is an emitter, "add an `error` handler" applies to files,
sockets, and child processes too. An unhandled `'error'` on a stream is an
uncaught exception — that's why the missing `.on('error')` is such a common crash.

## 10. When to use events (and when not to)

**Good fits**

- One thing happens, many interested parties → in-process notification.
- Repeated occurrences over time (`data`, `tick`, `message`).
- The emitter doesn't know or care who listens (decoupling).
- Streaming/incremental data.

**Bad fits**

| Situation | Use instead |
|---|---|
| One result, once | a promise / `events.once` |
| The result matters after the fact | a queue with persistence (SQS/Kafka) |
| The work must not be lost on crash | a durable queue, not an emitter |
| Request → response | a function call or promise |
| Ordering/retry guarantees | a real broker |

**An `EventEmitter` is not a message queue.** If the process dies, in-flight
events are gone. Never put payments, emails, or webhooks behind an in-process
emitter and call it reliable.

## 11. Practical patterns

**Typed events** (makes the bus usable in TypeScript, and self-documenting in JS):

```js
/** @typedef {{ 'user:created': [user: User], 'user:deleted': [id: string] }} Events */

class TypedEmitter extends EventEmitter {
  emit(event, ...args) { return super.emit(event, ...args); }
}
```

**Namespacing** to avoid collisions as an app grows:

```js
bus.emit('order:created', order);
bus.emit('order:shipped', order);
bus.emit('user:deleted', id);
```

**Awaiting an event with a timeout**

```js
const ac = new AbortController();
const timer = setTimeout(() => ac.abort(), 5000);
try {
  const [payload] = await once(bus, 'ready', { signal: ac.signal });
} finally {
  clearTimeout(timer);
}
```

**Converting an emitter into a stream** — `stream.Readable.from(events.on(...))` —
and back, `pipeline`.

## 12. Reference

```js
// Instance
on / addListener            prependListener
once                        prependOnceListener
off / removeListener        removeAllListeners
emit(name, ...args)         // SYNCHRONOUS
listeners / rawListeners    listenerCount
eventNames                  setMaxListeners / getMaxListeners

// Module functions
once(emitter, name[, opts])          // → Promise<args[]>, rejects on 'error'
on(emitter, name[, opts])            // → async iterator
getEventListeners(emitter, name)     // stdlib-safe alternative to .listeners()
setMaxListeners(n[, ...emitters])
addAbortListener(signal, listener)

// Options
new EventEmitter({ captureRejections: true })
```
