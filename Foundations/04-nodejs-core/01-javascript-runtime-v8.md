# JavaScript Runtime (V8 Engine)

## 1. What "runtime" means

A language is a specification. A **runtime** is the program that executes it and
provides the surrounding services. `console.log` is not part of JavaScript the
language — it's part of a runtime's host API.

Node's anatomy:

```
┌───────────────────────────────────────────────────────────┐
│  YOUR JAVASCRIPT                                          │
├───────────────────────────────────────────────────────────┤
│  Node standard library (JS + C++)                         │
│  node:fs  node:http  node:net  node:crypto  node:stream…  │
├───────────────────────────────────────────────────────────┤
│  V8  (parses and executes JS)   │  libuv (event loop,     │
│  · parser → AST                 │   thread pool, async    │
│  · Ignition (interpreter)       │   I/O; epoll/kqueue/    │
│  · TurboFan/Maglev (JIT)        │   IOCP underneath)      │
│  · garbage collector            │                         │
├───────────────────────────────────────────────────────────┤
│  Operating system  (syscalls, sockets, filesystems)       │
└───────────────────────────────────────────────────────────┘
```

- **V8** knows nothing about files, sockets, or timers. It executes JS and manages
  memory.
- **libuv** provides the event loop and async I/O, and is the only part that
  talks to the OS about I/O. It's a separate library, also used by other projects.
- **Node's standard library** glues them: `fs.readFile` validates arguments,
  hands the syscall to libuv, and turns the completion event into a JS callback.

## 2. V8's job

### Parse and compile

JS is compiled, not interpreted line by line. V8:

1. **Parses** source into an AST.
2. **Lazily parses** function bodies it doesn't need yet (a real startup
   optimisation for big bundles).
3. **Compiles to bytecode** and runs it in the **Ignition** interpreter.
4. **Collects type feedback**, and for "hot" functions hands them to a JIT
   compiler (**TurboFan**, and **Maglev** in newer versions) to produce optimised
   machine code.
5. **Deoptimises** when assumptions break — this is why monomorphic code (one
   shape of object) is fast and polymorphic code is slower.

Practical fallout: startup time is dominated by parse/compile. That's why
`node -e ''` still costs tens of milliseconds, why serverless cold starts hurt,
and why tools like `esbuild`/`swc` and V8 **code caching** exist.

### Memory and the garbage collector

V8 garbage-collects with a generational collector:

- **Young generation (scavenger)** — short-lived objects, a fast copy collector.
  Most allocations die here, which is the point: allocate freely, short-lived
  garbage is cheap.
- **Old generation (mark-sweep/mark-compact)** — long-lived objects. Bigger
  pauses, some incremental/concurrent, but a large heap still costs time.

```js
process.memoryUsage();
// { rss: 45_000_000, heapTotal: 6_000_000, heapUsed: 4_100_000, external: 1_000_000 }
```

| Field | Meaning |
|---|---|
| `rss` | resident set size — all memory the process holds (heap + code + stacks + Buffers) |
| `heapTotal` / `heapUsed` | V8 heap committed / live JS objects |
| `external` | memory for off-heap JS objects (Buffers, some native) |
| `arrayBuffers` | ArrayBuffer/Buffer bytes specifically |

Consequences you'll meet in production:

- **The heap is capped.** Default old-space limit is roughly 2–4 GB depending on
  the platform/build (`--max-old-space-size`). Exceeding it is
  `JavaScript heap out of memory` — a crash, not a slowdown.
- **`rss` includes Buffers.** A service handling images can have a small JS heap
  and gigabytes of `external` memory. Limiting `--max-old-space-size` alone won't
  protect a container; set the container limit and watch RSS.
- **Memory leaks in Node are usually references you didn't drop**: listeners
  never removed, caches without eviction, closures capturing large objects, or
  growing module-level arrays. V8 can't collect what's still reachable.

### Single-threaded execution, but not a single-threaded process

Node runs your JS on **one thread per process** (the "main thread"). The process
is not single-threaded:

```bash
node -e 'setTimeout(()=>{}, 5000)' &
ps -o nlwp,cmd -p $!     # NLWP = number of light-weight processes (threads)
# typically 6-11 threads: main, 4 libuv pool, V8 GC/compiler threads, …
```

- **libuv thread pool** (default 4) — file I/O, DNS (`getaddrinfo`), `crypto`,
  `zlib`.
- **V8 internal threads** — GC, background compilation.
- **`worker_threads`** — real JS threads you can spawn, each with its own V8
  isolate and heap and its own event loop.
- **`child_process` / `cluster`** — separate OS processes (separate memory).

So the accurate sentence is: *"Node runs your JavaScript on a single thread per
process; concurrency comes from the event loop, and parallelism requires workers
or processes."* Saying "Node is single-threaded" as if that's the whole story is
the most common interview stumble.

## 3. Check it yourself

```bash
node --version
node -p process.versions.v8          # V8 version bundled
node -p process.versions.uv          # libuv version
node -p process.versions.modules     # ABI ("NODE_MODULE_VERSION")

node -p "require('node:os').availableParallelism()"   # usable CPUs (cgroup-aware)
node -p "require('node:os').totalmem() / 1024**3"     # RAM in GB
```

`availableParallelism()` respects container CPU limits (unlike `cpus().length`,
which reports host cores) — use it when sizing worker pools.

## 4. What Node adds on top of V8

| Category | APIs |
|---|---|
| Filesystem | `node:fs`, `node:fs/promises`, `node:path`, `node:os` |
| Network | `node:http`, `node:https`, `node:net`, `node:dgram`, `node:http2`, `node:tls` |
| Processes | `node:child_process`, `node:cluster`, `node:worker_threads` |
| Data | `node:stream`, `node:buffer`, `node:zlib`, `node:string_decoder` |
| Crypto | `node:crypto`, `node:webcrypto` |
| Tooling | `node:test`, `node:assert`, `node:util`, `node:perf_hooks` |
| Platform | `process`, `Buffer`, `URL`, `fetch`, `AbortController`, `structuredClone` |

The `node:` prefix (e.g. `import fs from 'node:fs'`) is the modern, unambiguous
form: it can never be shadowed by an npm package and makes it obvious the module
is built in. Use it.

## 5. Native addons

Node can load compiled C/C++ extensions (`.node` files) via **N-API**, which is
ABI-stable across Node versions — the reason `sharp`, `bcrypt`, and `better-sqlite3`
can ship prebuilt binaries.

The failure mode: installing with the wrong Node version and getting
`Error: The module was compiled against a different Node.js version using
NODE_MODULE_VERSION 127`. Fixes: `npm rebuild`, match versions in `.nvmrc`, or
use prebuilt binaries. Build base images with the same Node major you deploy on.

## 6. Summary

- Node = V8 + libuv + standard library + C++ bindings.
- V8 executes JS: parse → bytecode → JIT for hot code; garbage collects with a
  generational collector and a capped heap.
- Your code runs on one thread; concurrency is the event loop's job; parallelism
  needs `worker_threads`/`cluster`/multiple processes.
- `rss` ≠ heap. Watch both. Buffer memory is `external`.
- Use LTS. Match native addon builds to the runtime's ABI.
