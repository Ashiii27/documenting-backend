# `setTimeout`, `setInterval`, `process.nextTick`

> "In 30 days, delete the account." The timer is set, the test looks good. The account is gone after one millisecond.

> **Verification:** everything was measured with Node.js 26.15.

## 1. Waiting

```js
import { setTimeout as wait } from 'node:timers/promises';

await wait(1000);           // one second. Others can go first
```

This is the nicest way, and you don't have to build it yourself. The classic with a function still exists, of course:

```js
const timer = setTimeout(() => console.log('now'), 1000);
clearTimeout(timer);        // changed my mind
```

## 2. ⚠️ The time is only a minimum

I asked for 10 milliseconds, while something else was blocking for 200:

```
wanted 10, got 201
```

A timer says "not **before**". If the worker at the desk is busy, it comes later. For measuring, don't count timers. Take the difference of two times, and use the right clock:

```js
const start = performance.now();        // ✅ only goes forward
const start = Date.now();               // ❌ for measuring: the clock can be set back
```

## 3. ⚠️ Long times

```js
setTimeout(deleteAccount, 30 * 24 * 60 * 60 * 1000);      // 30 days
```

```
TimeoutOverflowWarning: 2592000000 does not fit into a 32-bit signed integer.
Timeout duration was set to 1.
```

The longest possible time is about **24.8 days**. Everything above that becomes 1 millisecond, and only a warning tells you.

But even 3 days would be wrong here. **A timer lives in memory.** With the next deployment, it's gone, and the account stays forever. For anything that takes longer than a few minutes, write the date into the database, and look regularly:

```sql
SELECT id FROM accounts WHERE delete_after < now()
```

Or use a [queue with delays](../../Production/24-background-jobs-and-queues/).

## 4. ⚠️ `setInterval` doesn't wait

"Every 30 milliseconds, fetch something." But fetching takes 90:

```js
setInterval(async () => { await fetchNews(); }, 30);
```

In my test, **three** of them ran at the same time. If the other service gets slower, there are more and more, and they make it even slower. Better:

```js
while (!stopped) {
  await fetchNews().catch((error) => console.error(error));
  await wait(30_000);                    // the break begins AFTER it has finished
}
```

```mermaid
gantt
  dateFormat x
  axisFormat %L
  section setInterval
  first  :a1, 0, 90
  second :a2, 30, 120
  third  :a3, 60, 150
  section with wait
  first  :b1, 0, 90
  second :b2, 120, 210
```

Don't forget the `catch`. Without it, one single error [ends the whole program](./02-promises.md).

And if you have three servers, all three do it. "Send the weekly mail" would then arrive three times. [Topic 24](../../Production/24-background-jobs-and-queues/) solves this.

## 5. "The program doesn't end"

A script has done its work, but the terminal doesn't come back. Then something is still open: a timer, a server, a database connection. For a timer that isn't important, there's `unref`:

```js
setInterval(cleanCache, 60_000).unref();      // don't stay alive just for this
```

With `setTimeout(…, 3000).unref()` and nothing else, my program ended after 0.03 seconds, and not after 3.

If you don't know what's holding it: `process.getActiveResourcesInfo()` lists it.

## 6. Trying again, with breaks

A very common use for `wait` in a backend. Each break is longer than the one before, with a bit of chance in it, so that a thousand clients don't all come back in the same second:

```js
for (let attempt = 1; ; attempt++) {
  try {
    return await ask();
  } catch (error) {
    if (attempt === 4) throw error;
    await wait(200 * 2 ** attempt * Math.random());
  }
}
```

[Topic 25](../../Production/25-reliability/) explains when this is a good idea, and when it makes everything worse.

## 7. The three special ones (For later)

| | When? | Use it for |
|---|---|---|
| `setImmediate(fn)` | in the next round, after others had a turn | cutting up long work |
| `queueMicrotask(fn)` | right after the current task | hardly ever |
| `process.nextTick(fn)` | the same, even before promises | only inside of libraries |

`nextTick` is a misleading name. It doesn't mean "in the next round", but "still in this one, before everybody else". Node's own documentation recommends `queueMicrotask` instead.

(In ES modules, the order of `nextTick` and promises can be [different than you expect](../../Foundations/04-nodejs-core/04-event-driven-architecture.md). One more reason not to rely on it.)

## In your language

| | Wait | Regularly |
|---|---|---|
| Node.js | `await wait(1000)` | loop with `wait` |
| Python | `await asyncio.sleep(1)`. ⚠️ `time.sleep(1)` in `async` code blocks everybody | loop with `sleep` |
| Go | `time.Sleep(time.Second)` | `time.NewTicker` (skips a beat if you're slow) |
| Java | `Thread.sleep` | `scheduleWithFixedDelay` (the break after the work) or `…AtFixedRate` |
| C# | `await Task.Delay(1000)` | `PeriodicTimer` |

## Cheat sheet

```
await wait(ms)                 from node:timers/promises
the time is a minimum          never exact
more than 24.8 days            fires after 1 ms!
long times                     a date in the database, not a timer
setInterval + async            overlaps. A loop with wait instead
.unref()                       don't stay alive because of this
performance.now()              for measuring
```

## Practice

An app deletes old sessions: `setInterval(async () => { await db.query('DELETE FROM sessions WHERE …') }, 1000)`. Which three things can go wrong as the app grows?

<details>
<summary>Answer</summary>

1. The `DELETE` takes longer than a second one day. Then several run at the same time, and [lock](../../Database/22-databases-in-depth/03-locks-and-deadlocks.md) each other.
2. The database isn't reachable for a moment. The error isn't caught, and the server ends.
3. With five servers, all five do it. For deleting that's only a waste. For sending mails it would be embarrassing.

(And in tests, the program doesn't end, because `.unref()` is missing.)

</details>

---

[← 04. The event loop](./04-event-loop.md) · [06 index](./README.md) · **Next topic:** [07. Built-in Node modules](../../Foundations/07-builtin-node-modules/) →
