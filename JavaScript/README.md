# JavaScript

Language-level JavaScript, independent of the runtime. Everything here runs in a
browser or in Node — nothing depends on `fs`, the DOM, or any framework.

## Contents

| # | Topic | Covers |
|---|-------|--------|
| 03 | [JavaScript Fundamentals](./03-javascript-fundamentals/) | variables & types, functions & `this`, objects & arrays, array methods, template literals, ES6+ (spread/rest/modules), error handling, JSON |
| 06 | [Asynchronous JavaScript](./06-async-javascript/) | callbacks, promises, async/await, the event loop, timers & `nextTick` |

> **On the numbering:** numbers match the master curriculum outline (topic 3 and
> topic 6), so they stay stable as topics are added and cross-links never drift.
> That's why this folder starts at 03 — topics 1, 2, 4 and 5 live in
> [Foundations](../Foundations/) because they're about the platform and the
> machine rather than the language. Say the word if you'd prefer 01/02
> sequential numbering instead.

## Why JavaScript gets its own folder

`Foundations/` is about **the environment**: the network, the shell, the Node
runtime. This folder is about **the language**: semantics that are identical
whether the code runs in a browser, a worker, or a server process.

That split matters when you're debugging, because it tells you where to look:

| Symptom | Likely home |
|---|---|
| `undefined is not a function`, `this` is wrong, coercion surprise | language — here |
| `ECONNREFUSED`, `EACCES`, event-loop lag, module not found | environment — `Foundations/` |
| `TypeError: x is not iterable` from a promise chain | language, async — [topic 06](./06-async-javascript/) |

## How the two topics connect

The fundamentals topic deliberately stops at **synchronous** JavaScript. Topic 06
picks up exactly where the promises-shaped hole in topic 3 was left:

```
03-fundamentals                      06-async
─────────────────                    ─────────
types, coercion                      callbacks
functions, closures  ────────────▶   promises
objects, arrays                      async/await
error handling       ────────────▶   error handling across async boundaries
JSON                                 the event loop that runs it all
```

Two fundamentals notes are prerequisites worth reading twice:

- [Functions](./03-javascript-fundamentals/02-functions.md) — closures
  and callbacks are the substrate of everything async.
- [Error handling](./03-javascript-fundamentals/07-error-handling.md) — the async
  section on `try/catch` not catching rejections only makes sense afterwards.

## Reading order

1. [Fundamentals](./03-javascript-fundamentals/) — in file order.
2. [Async deep dive](./06-async-javascript/) — in file order; the event loop note
   is the one to reread once you've written real `await` code.

For the runtime side of the same story (libuv, thread pool, `EventEmitter`,
streams), continue to
[Node.js core](../Foundations/04-nodejs-core/) and
[Node.js essentials](../Foundations/05-nodejs-essentials/).
