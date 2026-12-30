# Asynchronous JavaScript (Deep Dive)

> A backend spends most of its life waiting: for the database, for a file, for another service. This topic is about waiting without standing still.

> **Verification:** all programs in [`examples/`](./examples/) were run with Node.js 26.15, and some also with Python 3.14 and Go 1.27. Outputs in the notes come from there.

## Notes

| # | Note | The thing courses forget |
|---|---|---|
| 1 | [Callbacks](./01-callbacks-and-callback-hell.md) | why `try`/`catch` doesn't help you there |
| 2 | [Promises](./02-promises.md) | one forgotten error ends the whole server |
| 3 | [Async / await](./03-async-await.md) | two customers buy the last cup, with only one thread |
| 4 | [The event loop](./04-event-loop.md) | "asynchronous" code that still blocks everything |
| 5 | [Timers](./05-timers-and-nexttick.md) | a timer for 30 days that fires after 1 millisecond |

**New to this?** Read 1 quickly, then 2 and 3 slowly. You'll use 3 every single day. The other two are short, and answer the question "why did *this* happen first?".

## The idea in one picture

You order a coffee. A bad café: the person at the counter takes your order, makes your coffee, and only then looks at the next customer. A good café: they take your order, give you a number, and take the next order.

```mermaid
sequenceDiagram
  participant A as Ada
  participant N as Node
  participant D as database
  A->>N: my orders, please
  N->>D: find them
  participant B as Bob
  B->>N: the teas, please
  N-->>B: here
  D-->>N: found
  N-->>A: here
```

Ada's request isn't finished, but Bob already has his answer. The number that you get at the café is called a **promise**.

## The same code, three times

```js
// 1. callback (until about 2015)
readFile('order.json', 'utf8', (error, text) => { … });

// 2. promise
readFile('order.json', 'utf8').then((text) => { … }).catch((error) => { … });

// 3. async/await. Use this one
const text = await readFile('order.json', 'utf8');
```

You write the third, and you have to be able to read all of them.

## In other languages

| | How does it wait? |
|---|---|
| **Node.js** | one thread. `await` lets others go first |
| **Python** | with `asyncio`: the same as in Node. Without it (Flask, Django): one thread per request |
| **Go** | thousands of light *goroutines*. You write normal code, and Go changes between them by itself |
| **Java** | threads. Since Java 21 there are light ones, called *virtual threads* |
| **C#** | `async`/`await`. JavaScript has the words from there. But several threads |

In Go and Java, you don't have to mark what waits. In return, two pieces of code can really run **at the same moment**, which brings [problems of its own](../../Languages/18-one-api-five-languages/).

---

[← 05. Node.js essentials](../../Foundations/05-nodejs-essentials/) · [JavaScript](../README.md) · **Next:** [01. Callbacks](./01-callbacks-and-callback-hell.md) →
