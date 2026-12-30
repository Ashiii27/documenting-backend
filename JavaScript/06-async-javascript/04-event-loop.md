# The Event Loop

> You've made everything `async`. And still, the whole server stands still for two seconds whenever someone downloads a report.

> **Verification:** the outputs come from [`order.mjs`](./examples/order.mjs) and Node.js 26.15.

[Topic 04](../../Foundations/04-nodejs-core/) explains why Node works with one thread. Here it's about your code: what runs first, and what blocks.

## 1. One worker and two lists

Imagine someone at a desk. They do **one** thing at a time, and always finish it before they take the next. New tasks arrive on two lists:

```mermaid
flowchart LR
  w["runs one task<br/>to the end"] --> m{{"anything on the<br/>urgent list?"}}
  m -->|"yes: do ALL of it"| m2["after an await,<br/>then"] --> m
  m -->|"no"| n["take ONE from the<br/>normal list: timers,<br/>requests, files"] --> w
```

- The **urgent** list (microtasks): everything that goes on after an `await` or in a `then`.
- The **normal** list (macrotasks): new requests, files that have arrived, timers.

After each task, the urgent list is emptied **completely**. Only then comes the next normal task.

## 2. Who's first?

Try to guess before you look:

```js
setTimeout(() => console.log('5. setTimeout'), 0);
Promise.resolve().then(() => console.log('3. then'));
queueMicrotask(() => console.log('4. queueMicrotask'));

async function make() {
  console.log('1. until the first await, everything runs at once');
  await null;
  console.log('   after the await');
}
make();
console.log('2. the rest of the file');
```

```console
$ node order.mjs
1. until the first await, everything runs at once
2. the rest of the file
3. then
4. queueMicrotask
   after the await
5. setTimeout
```

Two things to remember:

- An `async` function starts **immediately**. It runs like a normal one until the first `await`.
- `setTimeout(…, 0)` doesn't mean "now", but "when everything else is finished".

This is a favourite question in interviews. In everyday work it matters less. **Don't write code that only works if this order is right.** If B needs A, then write `await a()` before `b()`.

## 3. ⚠️ `async` doesn't mean "in the background"

```js
app.get('/report', async (req, res) => {
  const rows = await loadRows();          // others can go first ✅
  const report = calculate(rows);         // 2 seconds of calculating ❌ nobody can
  res.json(report);
});
```

The word `async` doesn't change anything about `calculate`. The worker at the desk calculates for two seconds, and the phone rings. All visitors wait, even those who only wanted `/health`.

`await` only helps when you're waiting for **somebody else**: the database, the disk, the network. Not for your own work.

What are typical culprits? Large JSON texts, sorting or [comparing large lists](../03-javascript-fundamentals/04-array-methods.md), PDFs, pictures, and regular expressions that go wild. How to find them and what to do about them (worker threads, a queue, or cutting it into pieces) is in [topic 04](../../Foundations/04-nodejs-core/03-blocking-vs-non-blocking.md).

## 4. ⚠️ Being polite at the wrong place (For later)

One idea: cut a long calculation into pieces, and let others go first in between. But how? I tried it with a timer that should fire after 10 milliseconds, while a loop keeps calling itself for half a second:

| Between two pieces | The timer comes after |
|---|---|
| `queueMicrotask(again)` or `await null` | 3,526,796 rounds. It had to wait for the **end** |
| `setImmediate(again)` | 875 rounds, so nearly on time |

The first one goes onto the urgent list, and that's always emptied completely. Nobody else gets a turn. So if you want to let others go first:

```js
import { setImmediate as breathe } from 'node:timers/promises';

for (const [i, row] of rows.entries()) {
  handle(row);
  if (i % 1000 === 0) await breathe();
}
```

## 5. How do I notice that it's blocked? (For later)

Measure how late a timer is. Node has something for it:

```js
import { monitorEventLoopDelay } from 'node:perf_hooks';
const delay = monitorEventLoopDelay();
delay.enable();
setInterval(() => {
  console.log('99 % of the time, less than', Math.round(delay.percentile(99) / 1e6), 'ms late');
  delay.reset();
}, 10_000).unref();
```

A few milliseconds are fine. If it's hundreds, somebody's blocking. This number belongs in your [monitoring](../../Operations/29-observability/), next to memory and errors.

## In other languages

| | What if one request calculates for 2 seconds? |
|---|---|
| Node.js | everybody waits |
| Python with `asyncio` | everybody waits |
| Python with threads (Flask, Django) | the others go on, but more slowly |
| Go, Java, C# | the others go on, as long as there are free cores |

So this problem is the price for Node's simple model. In exchange, you hardly ever have to think about two threads that touch the same variable.

## Cheat sheet

```
one task to the end → ALL urgent ones → one normal task → …
urgent                  after await, then, queueMicrotask
normal                  requests, files, timers, setImmediate
async function          runs at once until the first await
async ≠ in the background     calculating blocks everybody
let others go first     await setImmediate(), not await null
```

---

[← 03. Async / await](./03-async-await.md) · [06 index](./README.md) · **Next:** [05. Timers](./05-timers-and-nexttick.md) →
