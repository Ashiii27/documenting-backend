# Node.js Core

> Folder named `04-nodejs-core` to fit the `Foundations/<NN>-<topic>/` convention;
> it covers outline topic 4, *"What is Node.js?"*.

Node is **not a language and not a framework**. It's a JavaScript **runtime**: the
V8 engine plus the platform services a program needs to actually do something —
file I/O, networking, timers, processes — with an event loop in the middle.

## Contents

1. [JavaScript runtime (V8 engine)](./01-javascript-runtime-v8.md) — what Node
   actually is, what V8 does, and where libuv fits.
2. [Node vs Browser JS](./02-node-vs-browser-js.md) — the same language, two
   completely different platforms.
3. [Blocking vs Non-blocking](./03-blocking-vs-non-blocking.md) — sync vs async,
   the thread pool, and what actually stalls a server.
4. [Event-driven architecture](./04-event-driven-architecture.md) — the event
   loop phases, `EventEmitter`, streams, and how to use events without leaking.

## The one-sentence model

```
Node = V8 (executes JS) + libuv (async I/O, thread pool, event loop)
     + C++ bindings + Node's standard library (fs, http, net, …)
```

Everything confusing about Node follows from one design decision: **your
JavaScript runs on a single thread, and it must never wait.** Waiting is moved
off-thread (to libuv) or off-process (to the OS or another worker), and the
results come back as **events** that the loop dispatches to your callbacks.

```
   your JS (1 thread)                    libuv (thread pool + OS)
   ─────────────────                     ────────────────────────
   fs.readFile(path, cb) ──request──▶    worker thread does the read
   …keeps running…                       …takes 10ms…
   ◀────────────── event: data ready ──  queues the callback
   callback(error, data) runs
```

## Why this shape exists

Node was built in 2009 to solve the **C10K problem**: 10,000 concurrent
connections. A thread-per-request server (Apache prefork, classic Java) needs
~1 MB of stack per connection, so 10k connections is gigabytes of RAM and heavy
context switching. Node instead keeps **one** thread and a small state machine
per connection — memory per connection drops to kilobytes, and idle connections
cost nothing.

The trade: **CPU-heavy work is hostile.** Blocking is the cardinal sin, whatever
form it takes (sync I/O, a huge regex, a `while` loop, `JSON.parse` of 200 MB).

## The three questions to ask about any Node problem

1. **Is the event loop blocked?** If yes, *everything* is slow — including health
   checks, other requests, and timers. Fix: async APIs, chunking, workers.
2. **Is the thread pool saturated?** File, DNS, `crypto`, and `zlib` work share
   4 threads by default. Fix: `UV_THREADPOOL_SIZE`, fewer/cheaper operations, or
   caching.
3. **Is one CPU core the ceiling?** Node uses one core per process. Fix:
   `cluster`, `worker_threads`, or run multiple containers behind a load
   balancer.

Every performance note in this topic is a variation on one of those three.

## Reading order

If you're new: 01 → 02 → 03 → 04. If you're debugging a slow service: jump to
[03](./03-blocking-vs-non-blocking.md) §6 and [04](./04-event-driven-architecture.md)
§2. If you're coming from the browser: start with
[02](./02-node-vs-browser-js.md).

## Version reality check

```bash
node --version                # v22.x is current LTS-line at time of writing
node -p process.versions.v8   # bundled V8 version
node -p process.release.lts   # 'Jod'/'Iron'/… or undefined for non-LTS
```

- **Even-numbered majors are LTS** (18, 20, 22…), supported ~30 months. Odd
  majors are short-lived previews. Production runs **LTS**.
- `process.versions.modules` is the ABI version — native addons must be rebuilt
  when it changes, which is why `npm rebuild` exists.
- Examples here were run on **Node v22.22.3**, and the observed output is quoted
  verbatim where it matters.
