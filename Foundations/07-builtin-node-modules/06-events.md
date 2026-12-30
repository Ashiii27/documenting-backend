# `node:events`: The EventEmitter Pattern

> The ideas behind events are in [topic 04](../04-nodejs-core/04-event-driven-architecture.md). This is the page to look things up, with the parts that you need in real projects.

> **Verification:** run with Node.js 26.15. The numbers in the comments are what came out.

**For later**, unless you've just read topic 04 and want more.

## 1. The most important methods

```js
import { EventEmitter, once, on } from 'node:events';

const shop = new EventEmitter();
```

| | |
|---|---|
| `shop.on('order', fn)` | every time |
| `shop.once('order', fn)` | only the first time |
| `shop.off('order', fn)` | stop. Needs the same `fn` |
| `shop.emit('order', data)` | call all of them, **now**. `true` if somebody was listening |
| `shop.listenerCount('order')` | how many? Useful for finding leaks |

Three rules from topic 04, because they matter so much: `emit` doesn't wait for `async` listeners. An `error` that nobody listens to is thrown. And what's in here is gone after a restart.

## 2. Waiting for one event, but not forever

```js
const [port] = await once(worker, 'message', { signal: AbortSignal.timeout(5000) });
```

`once` turns an event into a promise. Three details:

- The result is a **list**, because `emit` can pass several values. Hence the `[port]`.
- If an `error` event comes first, it throws. That's what you want.
- **Without the time limit, you might wait forever**, for an event that has already happened.

## 3. `async` listeners that fail

This ends your program:

```js
shop.on('order', async () => { throw new Error('mail server is down'); });
shop.emit('order');
```

Nobody is waiting for that promise, so nobody catches its error. There are two solutions. Catch it inside:

```js
shop.on('order', async (order) => {
  try { await sendMail(order); } catch (error) { log.error(error); }
});
```

Or let the emitter send all of them to `error`:

```js
const shop = new EventEmitter({ captureRejections: true });
shop.on('error', (error) => log.error(error));
```

## 4. A loop over events

```js
for await (const [price] of on(prices, 'change', { signal })) {
  await save(price);                // the next one waits until this is finished
}
```

Practical if things have to be done **one after the other**. The events that arrive in the meantime are kept in memory. If they come faster than you can save them, that list grows and grows.

## 5. Things in Node that send events

You use these all the time without noticing:

| Object | Events worth knowing |
|---|---|
| server | `request`, `listening`, **`error`** (port already in use) |
| `res`, the answer | `finish` (all sent), **`close`** (the visitor is gone, finished or not) |
| files and streams | `data`, `end`, **`error`** |
| `process` | `SIGTERM`, `uncaughtException` |
| child programs | `exit`, **`error`** (couldn't be started) |

A stream without an `error` listener is one of the most common reasons why a Node server dies. `pipeline` [takes care of it](./02-fs.md).

If you see `req.on('aborted')` in older code: it's deprecated. Today it's `res.on('close', …)` together with `res.writableFinished`.

## 6. Names

With twenty events, a mistake like `emit('order-created')` and `on('orderCreated')` is easy to make, and there's **no error message**. The event simply disappears. So write the names down in one place:

```js
export const Events = Object.freeze({
  OrderCreated: 'order.created',
  OrderPaid: 'order.paid',
});
```

Name them in the **past**: "order created", and not "create order". An event says what has happened. It doesn't give orders.

## Cheat sheet

```
on / once / off / emit
await once(x, 'ready', { signal: AbortSignal.timeout(5000) })     result is a list
{ captureRejections: true }          failed async listeners go to 'error'
for await (… of on(x, 'change'))     one after the other
names                                in one place, in the past tense
```

---

[← 05. `os`](./05-os.md) · [07 index](./README.md) · **Next topic:** [08. npm](../../npm/) →
