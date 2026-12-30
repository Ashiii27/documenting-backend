# Async / Await

> One cup is left. Ada and Bob click "buy" at the same moment. Both get a confirmation. And you thought: "JavaScript does only one thing at a time, so that can't happen."

> **Verification:** [`one-after-the-other`](./examples/) was run in Node.js, Python and Go, and [`two-at-once.mjs`](./examples/two-at-once.mjs) in Node.js.

**New to this?** Read sections 1 to 4.

## 1. The two words

```js
async function loadOrder(id) {
  const text = await readFile(`orders/${id}.json`, 'utf8');
  return JSON.parse(text);
}
```

**`await`**: wait here until it's finished, and give me the result. Meanwhile, others can go first.

**`async`**: in this function I want to use `await`. And because of that, it always gives back a promise, even if you `return` a plain value. So whoever calls it needs `await` too:

```js
const order = loadOrder(7);           // a promise
order.name                            // undefined, and no error!
const order = await loadOrder(7);     // ✅
```

Especially mean: `if (isAdmin(user))` with an `async` function and without `await` is **always true**, because a promise is an object. That's a security hole made of five missing letters.

In [modules](../../Foundations/05-nodejs-essentials/05-es-modules.md), you can also use `await` at the top, outside of any function.

## 2. Errors are easy again

`try`/`catch` works as it should:

```js
try {
  const order = await loadOrder(id);
  await sendMail(order);
} catch (error) {
  console.error(error);
}
```

⚠️ One detail. Inside of a `try`, write `return await`:

```js
try { return save(order); } catch { … }           // ❌ the error isn't caught here
try { return await save(order); } catch { … }     // ✅
```

Without `await`, you hand the promise out, and leave the `try` before anything has happened. (Outside of a `try`, it doesn't matter.)

## 3. ⚠️ One after the other, or all at once?

```js
const customer = await loadCustomer(id);     // 300 ms
const orders = await loadOrders(id);         // 200 ms
const weather = await loadWeather();         // 100 ms
```

It reads so nicely that you don't notice: each one waits for the one before. They have nothing to do with each other!

```console
$ node one-after-the-other.mjs
one after the other  600 ms
all at once          300 ms
```

```mermaid
gantt
  dateFormat x
  axisFormat %L ms
  section In a row
  customer 300 :0, 300
  orders 200   :300, 500
  weather 100  :500, 600
  section At once
  customer 300 :0, 300
  orders 200   :0, 200
  weather 100  :0, 100
```

```js
const [customer, orders, weather] = await Promise.all([
  loadCustomer(id), loadOrders(id), loadWeather(),
]);
```

The question to ask yourself: **"Does this line need the result of the line before?"** If not, do it at once. It's often the cheapest way to make an API twice as fast.

The same thing in [Python](./examples/one-after-the-other.py) (`asyncio.gather`) and [Go](./examples/one-after-the-other.go) (goroutines and a `WaitGroup`), with the same times.

## 4. ⚠️ Loops

```js
orders.forEach(async (order) => { await save(order); });      // ❌
console.log('all saved');                                      // no!
```

`forEach` doesn't know about promises. It starts everything, waits for nothing, and [an error ends your server](./02-promises.md).

```js
for (const order of orders) await save(order);                 // ✅ one after the other
await Promise.all(orders.map((order) => save(order)));         // ✅ all at once
```

`filter` has the same problem: `orders.filter(async …)` keeps **everything**, because a promise counts as "yes".

If things arrive bit by bit (lines of a file, pages of an API), there's a loop for that: `for await (const line of file.readLines())`.

## 5. ⚠️ Two at once, with one thread

```js
async function buy(name) {
  const stock = await readStock();
  if (stock < 1) return `${name}: sold out`;
  await writeStock(stock - 1);
  return `${name}: bought it!`;
}
```

```console
$ node two-at-once.mjs
Ada: bought it!
Bob: bought it!
```

There was only one cup. Between `await readStock()` and `await writeStock()`, others get their turn:

```mermaid
sequenceDiagram
  participant A as Ada
  participant S as stock (1)
  participant B as Bob
  A->>S: how many? 1
  B->>S: how many? 1
  A->>S: write 0
  B->>S: write 0
  Note over A,B: both have bought it
```

It's true that Node only runs one piece of code at a time. But **every `await` is a door** through which somebody else can come in. What you've read before the door may be out of date afterwards. This is called a **race condition**.

You can queue them up in your program (the example shows it, and Bob gets "sold out"). But that only helps as long as there's **one** server. The real solution is a single step in the database:

```sql
UPDATE cups SET stock = stock - 1 WHERE id = 1 AND stock > 0
```

If it has changed 0 rows, the cup is sold out. [Topic 22](../../Database/22-databases-in-depth/02-transactions-and-isolation.md) has everything about this.

## 6. Stopping something (For later)

A promise can't be cancelled by itself. You hand over a signal:

```js
const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
```

After 3 seconds, you get a `TimeoutError`. **Never ask another service without a time limit.** One slow partner can otherwise [bring down your whole server](../../Production/25-reliability/01-timeouts.md).

You can pass on the same signal to several steps, and stop them all together, for example when the visitor has closed the page:

```js
const stop = new AbortController();
res.on('close', () => stop.abort());
await buildReport({ signal: stop.signal });
```

`fetch`, `readFile`, `setTimeout` from `node:timers/promises` and many database packages understand it.

## 7. Does `await` cost anything? (For later)

A tiny bit. For a request to the database, you'll never notice. But don't use `await` in a loop with a million rounds that only calculates.

More important: `await` doesn't make slow **calculations** any faster. An `async` function with a long loop [blocks everybody](./04-event-loop.md), exactly like a normal one.

## In your language

| | Wait | Several at once |
|---|---|---|
| Node.js | `await f()` | `Promise.all([f(), g()])` |
| Python | `await f()` | `asyncio.gather(f(), g())`, or better `TaskGroup` |
| Go | just `f()` | `go f()` with `WaitGroup`, or `errgroup` for errors |
| Java 21+ | just `f()` in a virtual thread | an `ExecutorService` |
| C# | `await F()` | `Task.WhenAll(F(), G())` |

In Python there's a trap for people from the JavaScript world: `f()` without `await` doesn't start **at all**. In JavaScript it starts immediately.

## Cheat sheet

```
async function                always gives back a promise
missing await                 if (isAdmin(user)) is always true!
return await                  inside of a try
in a row or at once?          does it need the result from before?
no async in forEach, filter   for … of, or Promise.all with map
every await is a door         what you've read before may be old
{ signal: AbortSignal.timeout(3000) }     for every request to the outside
```

## Practice

```js
async function transfer(from, to, cents) {
  const a = await getBalance(from);
  if (a < cents) throw new Error('not enough money');
  await setBalance(from, a - cents);
  const b = await getBalance(to);
  await setBalance(to, b + cents);
}
```

Name two ways in which money can disappear, or appear from nowhere.

<details>
<summary>Answer</summary>

1. **Two transfers at once.** Both read the balance 100, both write 100 − 80 = 20. 160 were sent, but only 80 taken away.
2. **A crash in the middle**, between the two `setBalance`. Taken from one, and never given to the other.

`Promise.all` or a different order of the lines doesn't help. You need a database transaction, with `UPDATE … SET balance = balance - 80 WHERE balance >= 80`.

</details>

---

[← 02. Promises](./02-promises.md) · [06 index](./README.md) · **Next:** [04. The event loop](./04-event-loop.md) →
