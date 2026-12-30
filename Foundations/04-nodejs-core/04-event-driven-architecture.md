# Event-Driven Architecture

> An order comes in. The stock has to change, an email has to go out, and the statistics want to know as well. Should the order code know about all of them?

> **Verification:** all outputs come from [`events.mjs`](./examples/events.mjs) and [`order.cjs`](./examples/order.cjs), run with Node.js 26.15.

**New to this?** Read sections 1 to 3. The rest is **for later**.

## 1. Don't call us, we'll call you

You could phone the post office every ten minutes: "Is my parcel there yet?" Or you leave your number, and they call you. The second is an **event**: you say **what** you're interested in, and **what should happen** then.

```js
server.on('request', (req, res) => { … });      // when a request comes in, do this
process.on('SIGTERM', shutDown);                // when we're asked to stop, do this
```

Nearly everything in Node works this way under the surface: servers, files, connections.

## 2. Your own events

```js
import { EventEmitter } from 'node:events';

const shop = new EventEmitter();

shop.on('order', (order) => console.log(`stock: one less of ${order.item}`));
shop.on('order', async (order) => { await wait(50); console.log(`email sent for ${order.item}`); });

shop.emit('order', { item: 'tea' });
```

```mermaid
flowchart LR
  o["order code<br/>emit('order')"] --> s["stock"]
  o --> m["email"]
  o --> t["statistics"]
```

The order code doesn't know who's listening. Tomorrow you can add a fourth one without touching it. That's the good side.

## 3. Three things that surprise people

### `emit` doesn't happen "later"

It sounds like throwing a letter into a letterbox. In fact, it's a normal function call. Every listener runs **immediately**, one after another, and only then does your code go on:

```console
before emit
  stock: one less of tea
after emit
  email sent for tea
```

So a slow listener makes the order slow. And look at the email: its listener is `async`, and **nobody waited for it**. `emit` can't tell you whether it worked.

### One broken listener stops the rest

```console
a listener that fails:
  emit threw "no paper in the printer", and stock and email never ran
```

A printer without paper, and the stock is wrong. If a listener isn't important, it should catch its own errors.

### `error` is special

An event called `error` that nobody listens to is **thrown**, and usually ends your program:

```console
"error" is special:
  nobody listens to "error", so it's thrown: disk full
```

That's a good thing, since it can't be overlooked. But it means: everything that can fail needs an `.on('error', …)`. The one you'll meet first is this:

```js
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') console.error('Port 3000 is already in use. Is it still running somewhere?');
  process.exit(1);
});
```

## 4. If it must not get lost, don't use this

An `EventEmitter` lives in the memory of one process. If the server restarts between "order saved" and "email sent", the email is gone, and nobody will ever know.

| | EventEmitter | A queue (Redis, RabbitMQ, SQS) |
|---|---|---|
| Survives a restart | no | yes |
| Reaches other servers | no | yes |
| Tries again after an error | no | yes |
| Good for | things within one program: progress, a cache to clear | emails, payments, everything that must happen |

It's the same idea on a larger scale. See [topic 24](../../Production/24-background-jobs-and-queues/) and [topic 31](../../SystemDesign/31-architecture/).

## 5. What runs first? (For later)

The heart of Node is a loop that goes round and round: "Is something ready? Then run its function." It's called the **event loop**. A favourite question in interviews: in which order does this print?

```js
setTimeout(() => console.log('setTimeout 0'), 0);
setImmediate(() => console.log('setImmediate'));
Promise.resolve().then(() => console.log('promise'));
process.nextTick(() => console.log('nextTick'));
console.log('normal code');
```

```console
$ node order.cjs
1  normal code
2  still normal code
3  nextTick
4  promise
5 or 6  setTimeout 0
5 or 6  setImmediate
```

```mermaid
flowchart LR
  a["your code,<br/>to the very end"] --> b["nextTick"] --> c["promises<br/>(everything after await)"] --> d["the loop:<br/>timers, network, files"]
  d -->|"after each function"| b
```

What to remember:

1. **Code that's running is never interrupted.** Timers have to wait until it's finished. `setTimeout(f, 100)` means "not before 100 ms". It can be much later.
2. **Promises come before timers.** After each function from the loop, Node first finishes everything that's waiting behind an `await`.
3. **`setTimeout 0` and `setImmediate`** at the top of a file can come in either order. Inside a file's callback, `setImmediate` is always first.

Many articles add a fine rule: "`nextTick` always comes before promises". It isn't always true. I put `await null` on the first line of the same program, as an ES module, and got:

```console
normal code
promise
nextTick
```

The order changes with the kind of file and the version. **So never write code that depends on it.** If B must come after A, say so: `await a(); b();`.

## 6. Listeners that pile up (For later)

This leak is so common that Node warns about it:

```console
MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 tick listeners added
```

It nearly always means that `.on(…)` is inside something that runs again and again:

```js
app.get('/live', (req, res) => {
  const send = (price) => res.write(`data: ${price}\n\n`);
  prices.on('change', send);                       // one more for each visitor
  res.on('close', () => prices.off('change', send));   // ✅ and this takes it away again
});
```

Without the last line, all visitors stay in the list forever, including those who left long ago. To remove one, you need **the same function**, so give it a name. `off('change', () => …)` removes nothing, since that's a new function. And don't make the warning disappear with `setMaxListeners(0)`.

## 7. Waiting for one event

If something happens only **once**, a promise fits better than an event:

```js
import { once } from 'node:events';

server.listen(3000);
await once(server, 'listening');      // also throws if "error" comes first
```

| It happens | Use |
|---|---|
| once, with a result | a promise, `await` |
| again and again | an event |
| again and again, with a lot of data | a stream, [topic 27](../../BeyondREST/27-graphql-and-grpc/) |

Events aren't remembered, by the way. If you start listening after it has happened, you wait forever.

## 8. In your language

| Language | For the same idea |
|---|---|
| Node.js | `EventEmitter` |
| Python | `blinker`, or Django's signals. For "wait until": `asyncio.Event` |
| Go | channels: `for order := range orders { … }` |
| Java (Spring) | `ApplicationEventPublisher` and `@EventListener`. Also runs immediately, unless you add `@Async` |
| C# | the keyword `event`. Also runs immediately |

(From each language's documentation. Not run here.)

## Things people get wrong

| Mistake | Better |
|---|---|
| Thinking that `emit` runs things in the background | it's a function call |
| Sending payments and emails through an `EventEmitter` | a queue |
| Events for everything | you can't see any more what happens after an order. If A always needs B, simply call B |
| `prices.pipe(res)` without handling errors | `pipeline` from `node:stream/promises`, which also cleans up |

The third one is about good taste. Events are wonderful when the sender shouldn't care. If it does care, a plain function call is easier to read, to test and to debug.

## Cheat sheet

```
on(name, fn)        every time             once(name, fn)     only the first time
off(name, fn)       needs the same function
emit(name, data)    calls all of them now, in order, and doesn't wait for async ones
'error'             nobody listening = thrown
must not get lost   a queue, not an EventEmitter
order               normal code → nextTick / promises → timers, network, files
```

## Practice

A colleague writes: `shop.emit('order', order); res.status(201).json(order);` and a listener saves the order to the database with `await`. What can go wrong?

<details>
<summary>Answer</summary>

The customer sees "201 Created" before the order is saved. If saving fails, they've been told something untrue, and the error doesn't reach your route. It becomes an unhandled rejection, and that ends the whole server.

Saving is the **main thing**, so call it directly: `await saveOrder(order)`. Events are for what may happen afterwards.

</details>

---

[← 03. Blocking and non-blocking](./03-blocking-vs-non-blocking.md) · [04 index](./README.md) · **Next topic:** [05. Node.js essentials](../05-nodejs-essentials/) →
