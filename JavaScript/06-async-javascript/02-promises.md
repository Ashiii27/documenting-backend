# Promises (`.then`, `.catch`, `.finally`)

> One request for a picture fails. A small thing. But nobody was waiting for this error, and so the whole server ends, with all 800 visitors on it.

> **Verification:** the outputs come from [`forgotten.mjs`](./examples/forgotten.mjs) and Node.js 26.15.

**New to this?** Read sections 1 to 4.

## 1. The number from the café

You order, and get a number. It isn't a coffee. But it will **become** one, or somebody tells you that the machine is broken.

```mermaid
flowchart LR
  p["pending<br/>(waiting)"] -->|"resolve"| f["fulfilled<br/>with a value"]
  p -->|"reject"| r["rejected<br/>with an error"]
  class f good
  class r bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

It changes **once**, and then never again. You can ask later, or several times, and always get the same answer.

```js
const promise = readFile('order.json', 'utf8');
console.log(promise);              // Promise { <pending> }
```

If you see `Promise { <pending> }` in your output, or `[object Promise]`, or `{}` in a response: an `await` is missing.

## 2. `then` and `catch`

```js
readFile('order.json', 'utf8')
  .then((text) => JSON.parse(text))
  .then((order) => loadCustomer(order.customerId))     // may give back a promise again
  .then((customer) => console.log(customer.name))
  .catch((error) => console.error(error))              // for all steps above
  .finally(() => console.log('finished'));
```

Each `then` passes its result on to the next. ⚠️ But only if you **return** it:

```js
.then((x) => { loadCustomer(x); })        // ❌ braces without return
.then((customer) => …)                    // undefined, and nobody waits
```

Today you'd write this chain with [`await`](./03-async-await.md). But `await` is nothing else underneath.

## 3. Several at once

```js
const [customer, orders, weather] = await Promise.all([
  loadCustomer(id),
  loadOrders(id),
  loadWeather(),
]);
```

There are four of them, and the names are easy to mix up:

| | Waits for | If one fails |
|---|---|---|
| **`Promise.all`** | all | fails **at once** |
| **`Promise.allSettled`** | all | goes on. You look at each result yourself |
| `Promise.any` | the first **success** | goes on, until all have failed |
| `Promise.race` | the first, good or bad | |

Which one? "I need all of them": `all`. "Show what you've got": `allSettled`. A dashboard with ten boxes shouldn't be empty because the weather is missing:

```js
const results = await Promise.allSettled(boxes.map(load));
for (const result of results) {
  if (result.status === 'fulfilled') show(result.value);
  else showError(result.reason);
}
```

⚠️ **The others go on.** If `Promise.all` fails, or `race` has a winner, the rest isn't cancelled. They continue to work, and use your database. If five orders are saved with `Promise.all` and the third fails, the other four may be saved. If they belong together, you need a [transaction](../../Database/22-databases-in-depth/02-transactions-and-isolation.md).

## 4. ⚠️ An error that nobody waits for

I ran five small programs. In each of them, a function fails after 10 milliseconds:

```console
$ node forgotten.mjs
try without await              (nothing)              THE PROCESS ENDED with 1
try with await                 caught, still alive
forEach with async             (nothing)              THE PROCESS ENDED with 1
started first, awaited later   (nothing)              THE PROCESS ENDED with 1
the same with Promise.all      caught, still alive
```

"The process ended" means: **your server is gone, for everybody.** Node does this on purpose. An error that nobody has seen is dangerous.

The first is a simple mistake, a missing `await`. The fourth is worth a second look, because it looks completely right:

```js
try {
  const a = loadCustomer(id);        // start both, to save time
  const b = loadOrders(id);
  return [await a, await b];
} catch (error) { … }                // ❌ catches nothing, if b fails first
```

```mermaid
sequenceDiagram
  participant C as your code
  participant A as a (50 ms)
  participant B as b (10 ms)
  C->>A: start
  C->>B: start
  Note over C: await a
  B--xC: error! But nobody is waiting for b yet
  Note over C: the server ends
```

`Promise.all([a, b])` waits for both from the beginning, so nothing can slip through. **If you start several things, put them into `Promise.all` at once.**

ESLint can find missing `await`s for you. [This rule](../../Foundations/09-essential-dev-tools/03-eslint.md) is worth the effort.

### "But I really don't want to wait"

A visitor registers, and you want to send a mail without letting them wait. Then at least catch the error:

```js
sendMail(user).catch((error) => log.error('mail failed', error));
```

And think about it: if the server restarts at that moment, the mail is lost forever. If it's important, it belongs in a [queue](../../Production/24-background-jobs-and-queues/).

## 5. Not too many at once (For later)

```js
await Promise.all(pictures.map(resize));      // 10,000 pictures. All at the same time!
```

`Promise.all` has no limit. Memory runs full, the other service blocks you, or your database has no connections left. You can write a limit in twenty lines ([`at-most.mjs`](./examples/at-most.mjs)), or take the package `p-limit`:

```console
$ node at-most.mjs
Promise.all: 40 at the same time
atMost(5):   5 at the same time, 40 results, in the right order: picture-7.jpg
with an error: picture 3 is broken (8 of 40 were started)
```

How many are good? For your own database, not more than your [pool](../../Database/22-databases-in-depth/04-connection-pools.md) has. For other people's APIs, look at their documentation. If you don't know, begin with 5.

## 6. Making one yourself (For later)

You need it seldom. Mostly when something old [works with callbacks](./01-callbacks-and-callback-hell.md):

```js
const { promise, resolve, reject } = Promise.withResolvers();    // Node 22+
socket.once('connect', resolve);
socket.once('error', reject);
await promise;
```

A nice trick: save the **promise** in a cache, and not the result. If 100 visitors want the same thing at the same time, it's only loaded once. (But remove it if it fails, or the error stays there forever.) More about this in [topic 23](../../Production/23-caching/).

## Cheat sheet

```
Promise { <pending> }         an await is missing
.then(x => { f(x) })          the return is missing
all                           I need all of them
allSettled                    show what works
any / race                    first success / first of all
the others go on              nothing is cancelled
start several → Promise.all   never "start a, start b, await a, await b"
not awaited?                  then .catch(…)
10,000 at once?               set a limit
```

## Practice

A page needs a customer (required) and recommendations (nice to have, but slow and often broken). How do you load both at the same time, so that a broken recommendation doesn't destroy the page?

<details>
<summary>Answer</summary>

Give the optional one its own `catch`, right at the start:

```js
const [customer, tips] = await Promise.all([
  loadCustomer(id),
  loadTips(id, { signal: AbortSignal.timeout(300) }).catch(() => []),
]);
```

Now `tips` can't fail any more. With a [time limit](../../Production/25-reliability/01-timeouts.md) it can't be slow either.

</details>

---

[← 01. Callbacks](./01-callbacks-and-callback-hell.md) · [06 index](./README.md) · **Next:** [03. Async / await](./03-async-await.md) →
