# JavaScript Runtime (V8 Engine)

> `console.log` isn't part of JavaScript. Neither are `setTimeout` or `fetch`. So who provides them?

> **Verification:** all numbers were measured with Node.js 26.15 on Linux.

**New to this?** Read sections 1, 2 and 4. The rest is **for later**.

## 1. An engine isn't a car

The JavaScript language only knows things like variables, functions and arrays. It has no idea what a file is. An **engine** understands the language. To get anywhere, you need the rest of the car as well, and that's called the **runtime**.

```mermaid
flowchart TD
  code["your code"] --> lib["Node's own library<br/>fs, http, crypto, path"]
  code --> v8["V8<br/>understands JavaScript,<br/>looks after memory"]
  lib --> uv["libuv<br/>waits for files, network and timers"]
  uv --> os["operating system"]
```

- **V8** is the engine. It comes from Google and is also in Chrome. It runs your code and tidies up the memory.
- **libuv** does the waiting. It tells the system "let me know when this file is ready", and then calls you.
- **Node's library** puts both together, so that you can simply write `await readFile('a.txt')`.

Other runtimes with the same language are **Deno** and **Bun** (which has a different engine, from Safari). Your code mostly runs on all three.

Other languages have the same two parts. For Java, it's the JVM and its class library. For C#, it's .NET. Python has its interpreter and the standard library. Go puts its runtime into every finished program, which is why you can copy a Go program to another computer and just start it.

## 2. One thread for your code

A **thread** is something that can carry out one step after another. Your JavaScript has exactly **one**. So two of your functions never run at the same moment, and you don't need locks around your variables, as you would in Java.

People often shorten this to "Node is single-threaded". That's not quite right, and interviewers like to ask about it. The **process** has several threads. Some tidy up memory, and four help with slow jobs (files, password hashing, compression). But **your code** runs on one.

A better sentence: *"Node runs my JavaScript on one thread. While something is loading, it does other work. If I need several calculations at the same time, I need workers or more processes."*

## 3. How V8 makes it fast (For later)

V8 begins quickly and gets faster as it goes:

```mermaid
flowchart LR
  s["your text"] --> p["read it"] --> b["simple form,<br/>starts at once"] --> o["used often?<br/>turn it into fast machine code"]
  o -.->|"a guess was wrong"| b
```

It watches your code while it runs. If a function always gets objects with the same fields, V8 makes a very quick version just for those. If a different object turns up, it has to go back to the slow one.

What you can take from this:

- **Create your objects in the same shape.** Always the same fields in the same order. Use `null` for something that's missing instead of leaving it out.
- **The first requests after a start are slower.** Don't measure those.
- Don't rewrite working code because of this. A missing index in your database costs a thousand times more.

## 4. Memory: what the numbers say

V8 throws away what nobody uses any more. That's the **garbage collector**. You never have to do it yourself, but you can stop it from working, by holding on to things.

```js
console.log(process.memoryUsage());
```

Here's what it says after I created a `Buffer` of 300 MB:

| Field | Value | Meaning |
|---|---|---|
| **`rss`** | 345 MB | everything the process uses. **This is what your server or container counts** |
| `heapUsed` | 4 MB | your objects, arrays and texts |
| `heapTotal` | 5 MB | what V8 has reserved for them |
| `external` | 302 MB | bytes outside of that: files, images, uploads |

Look at `heapUsed`. If you only watch that one, the program seems to need 4 MB. The other 300 are invisible. This matters if you handle images or uploads.

**The heap has a limit.** On my computer it's 2,144 MB. Go beyond it, and the program doesn't get slower, it dies:

```
FATAL ERROR: ... JavaScript heap out of memory
```

You can raise it with `node --max-old-space-size=4096 app.js`. First ask why it needs so much, though.

### Where leaks come from

"Leak" means that memory grows and never shrinks. In Node it's nearly always one of these:

| Leak | Example |
|---|---|
| A cache that's never emptied | `const cache = {}`, and every user goes in there |
| Listeners that are never removed | `.on(…)` in every request, see [note 4](./04-event-driven-architecture.md) |
| A list at the top of a file | `const log = []; log.push(…)` |
| Timers that are never stopped | `setInterval` for each visitor |

They have one thing in common: something that lives **as long as the program** keeps hold of something that should only live **as long as one request**.

## 5. How many processors do I have? (For later)

```js
import os from 'node:os';
os.cpus().length;                // what the computer has
os.availableParallelism();       // what you may use
```

In a container that's limited to two processors, on my computer with eight:

```
cpus 8   availableParallelism 2
```

A lot of old code uses the first one and starts eight workers for two places. Take `availableParallelism()`.

## 6. Packages that aren't JavaScript (For later)

`sharp` (images), `bcrypt` (passwords) and some others contain finished C++ or Rust code, made for one system and one version of Node. That leads to two errors that look frightening and are easy to solve:

| Message | Reason | Solution |
|---|---|---|
| `was compiled against a different Node.js version` | you've updated Node | `npm rebuild` |
| `invalid ELF header`, or "wrong architecture" | `node_modules` was copied from a Mac into a Linux container | install **inside** the container, and put `node_modules` in `.dockerignore` |

## Things people get wrong

| Mistake | Better |
|---|---|
| "Node is a framework", "Node is a language" | it's a runtime. Express is a framework, and JavaScript is the language |
| Copying from a tutorial without `node:` in front | `import fs from 'node:fs'`. Then it's clear that it's built in, and no package can take its place |
| Watching only `heapUsed` | watch `rss` |
| One process on a computer with eight cores | several processes, or several containers |

## Cheat sheet

```
Node = V8 (runs your code) + libuv (waits) + library (fs, http, …)
your code       one thread              the process    several
rss             what the server counts  external       buffers, not in the heap
leak            something long-lived holds something short-lived
cores           os.availableParallelism(), not os.cpus().length
```

## Practice

Your container may use 512 MB. It gets killed again and again (exit code 137), but your chart of `heapUsed` never goes above 80 MB. Where do you look?

<details>
<summary>Answer</summary>

At `rss` and `external`. Something works with bytes outside the heap: uploads held in memory, images, large downloads. Exit code 137 says that the **system** ended the program because the whole process was too big. If it were the heap, you'd have seen "JavaScript heap out of memory".

</details>

---

[← 04 index](./README.md) · **Next:** [02. Node and the browser](./02-node-vs-browser-js.md) →
