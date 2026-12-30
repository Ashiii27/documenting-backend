# Node.js Core

> JavaScript was made for web pages. Node.js takes it out of the browser and puts it on a computer, where it can read files, talk to databases and answer requests.

> **Verification:** everything here was run with Node.js 26.15. The comparisons with Python 3.14 and Go 1.27 were run as well. The programs are in [`examples/`](./examples/).

## One waiter, many tables

Imagine a restaurant with a single waiter. The waiter takes your order, brings it to the kitchen, and **doesn't stand there waiting** for your soup, but goes to the next table. When the kitchen rings the bell, your soup is
picked up and brought to you.

One waiter like that can look after forty tables. That's Node.js: **one thread, that never waits.**

```mermaid
sequenceDiagram
  participant A as Table 1
  participant W as Waiter (your code)
  participant K as Kitchen (disk, database, network)
  participant B as Table 2
  A->>W: soup, please
  W->>K: one soup
  B->>W: the bill, please
  W-->>B: here you are
  K-->>W: ding! soup is ready
  W-->>A: your soup
```

But if table 1 asks the waiter to work out a tax return right there, all the others wait, even those who only want the bill. That's the one big weakness of Node, and most of this topic is about it.

## Notes

| # | Note | Answers |
|---|---|---|
| 1 | [The runtime and V8](./01-javascript-runtime-v8.md) | What is Node made of? Where does the memory go? |
| 2 | [Node and the browser](./02-node-vs-browser-js.md) | Same language. What's different? |
| 3 | [Blocking and non-blocking](./03-blocking-vs-non-blocking.md) | Why can one request stop everybody else? |
| 4 | [Events](./04-event-driven-architecture.md) | What runs when? How do parts of a program tell each other things? |

**New to this?** Read them in this order, and skip the parts marked "for later". **Is your server slow?** Go straight to [note 3](./03-blocking-vs-non-blocking.md).

**Working in another language?** Note 3 is still for you. Python's `asyncio` has the same weakness, Go and Java don't, and it's good to know why.

## Three questions for a slow Node server

1. **Is something keeping the waiter busy?** Then everything is slow, even the simplest request.
2. **Is the kitchen full?** Files, password hashing and compression share four helpers.
3. **Is one processor core at 100 %?** One Node process uses one core. Start more of them.

## Which version?

```console
$ node --version
v26.15.1
```

Use an **LTS** version ("long-term support") for anything real. It gets repairs for about two and a half years.

Many courses teach "even numbers are LTS, odd numbers aren't". That was true up to version 26. From 27 on, there's [one new version each year](https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule), in April, and every one becomes LTS in October.

Write the version into your project, so that your colleagues and your server use the same one: a file called `.nvmrc` with `26` in it, and in your `package.json`:

```json
"engines": { "node": ">=26" }
```

---

[← 02. Terminal basics](../02-terminal-command-line-basics/) · [Foundations](../README.md) · **Next:** [01. The runtime and V8](./01-javascript-runtime-v8.md) →
