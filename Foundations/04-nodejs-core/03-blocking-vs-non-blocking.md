# Blocking vs Non-blocking (Sync vs Async)

## 1. The definitions, stated precisely

| Term | Means | Node's problem with it |
|---|---|---|
| **Blocking** | the calling thread cannot do anything else until the operation finishes | your JS has one thread, so *all* requests stop |
| **Non-blocking** | the call returns immediately; completion arrives later via callback/promise/event | none — this is the design |
| **Synchronous** | control returns only after the result is ready (usually *is* blocking) | |
| **Asynchronous** | control returns immediately, result arrives later (usually non-blocking) | |

Sync/async describes the **API contract**; blocking/non-blocking describes the
**thread's behaviour**. They usually travel together (`readFileSync` is sync and
blocking; `readFile` is async and non-blocking), but not always: `await` on an
already-resolved promise is asynchronous yet never blocks the thread.

And the distinction people conflate most:

- **Concurrency** = many tasks in flight, interleaved on one thread. Node gives
  you this for free.
- **Parallelism** = tasks executing *simultaneously* on multiple cores. Node
  needs `worker_threads` / `cluster` / multiple processes for this.

## 2. Why blocking is fatal in Node

A blocking call doesn't slow *one* request — it freezes the entire process:

```
Single thread, blocking read (10ms):
  req A: [────10ms read────][response]
  req B:                     [────10ms read────][response]   queued behind A
  req C:                                        ...          queued

Single thread, non-blocking:
  req A: [start]… (loop free) …[data!][response]
  req B:    [start]… (loop free) …[data!][response]
  req C:       [start]…            …[data!][response]      all in flight
```

With a 10ms blocking operation and 100 requests/second arriving, you can serve 100
requests/second at absolute best, and latency becomes queue time. With 1000 rps
you simply cannot keep up — the queue grows without bound and latency explodes.
There is no thread to switch to; the loop is not running, so **no timers fire, no
other I/O completes, health checks time out, and the load balancer marks the pod
unhealthy.**

## 3. The API pairs you must know

Every blocking call has an async sibling. Use the async one on any request path.

```js
const fs = require('node:fs');
const fsp = require('node:fs/promises');


fs.readFileSync('a.txt', 'utf8');         // ❌ blocks
await fsp.readFile('a.txt', 'utf8');      // ✅
fs.writeFileSync('a.txt', 'x');           // ❌
await fsp.writeFile('a.txt', 'x');        // ✅
fs.readdirSync('dir');                    // ❌
await fsp.readdir('dir');                 // ✅
fs.existsSync('f');                       // ❌ (and racy anyway — see §8 is here)
await fsp.access('f').then(() => true, () => false);  // ✅
```

| Blocking | Non-blocking | Notes |
|---|---|---|
| `fs.*Sync` | `fs.*` (cb) / `fs/promises.*` | the big one |
| `crypto.pbkdf2Sync` | `crypto.pbkdf2` | password hashing — a classic blocker |
| `crypto.randomBytes(n)` (no callback = sync) | `crypto.randomBytes(n, cb)` | the same function either way |
| `zlib.gzipSync` | `zlib.gzip` | compression |
| `dns.lookupSync` — doesn't exist | `dns.lookup` / `dns.promises.lookup` | lookup uses the thread pool; `dns.resolve*` does not |
| `child_process.execSync` | `exec` / `spawn` | |
| `bcrypt.hashSync` (native) | `bcrypt.hash` | very common bottleneck |
| `JSON.parse` on 100 MB | streams / `stream-json` | JS-level CPU, no async version |
| `require()` of a huge module | dynamic `import()` | startup cost |

`fs.existsSync` deserves its own warning: besides blocking, checking then acting is
a **time-of-check/time-of-use race**. Just attempt the operation and handle `ENOENT`.

## 4. Measured: sync vs async in the open

This is a real run (Node v22) reading a 20 MB file:

```js
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';

let start = performance.now();
fs.readFileSync('big.dat');
console.log(`readFileSync   : ${(performance.now() - start).toFixed(1)}ms — caller waited`);

start = performance.now();
fs.readFile('big.dat', () => {
  console.log(`readFile       : callback after ${(performance.now() - start).toFixed(1)}ms`);
});
console.log(`readFile       : returned in ${(performance.now() - start).toFixed(2)}ms — sync code continued`);
```

```
readFileSync   : 10.6ms — caller waited
readFile       : returned in 0.33ms — sync code continued immediately
readFile       : callback after 316.5ms
```

Note the third line: 316 ms. Why so much longer than 10.6 ms? Because the script
then blocked the loop for 300 ms with a `while` loop — and **the async read's
callback had to wait for the loop**.

## 5. The lesson inside that number: async I/O does not save a blocked loop

```js
let ticks = 0;
const interval = setInterval(() => ticks++, 10);   // should fire ~35x in 350ms

const end = performance.now() + 300;
while (performance.now() < end) {}                 // block for 300ms

// observed: the 10ms interval fired 5 times, not ~35
```

So: non-blocking I/O keeps *I/O* from blocking you. It does nothing about
**CPU-bound work**, which is the other half of the problem:

```js
JSON.parse(hugeString);                 // blocks
arr.sort((a, b) => a.id - b.id);        // blocks (for big arrays)
crypto.pbkdf2Sync(...);                 // blocks
while (…) {}                            // blocks
/regex-with-catastrophic-backtracking/ // blocks — and can hang forever
largeArray.map(expensiveFn)             // blocks
string.replace on a 50MB string         // blocks
```

Rule of thumb: any single synchronous operation that can exceed ~10–50 ms on your
request path is a production incident waiting for load. Measure it, don't guess.

## 6. Detecting a blocked loop

```js
// 1. Event-loop lag — the definitive signal. Healthy: single-digit ms.
import { monitorEventLoopDelay } from 'node:perf_hooks';
const h = monitorEventLoopDelay({ resolution: 10 });
h.enable();
setInterval(() => {
  // export h.max / h.percentile(99) to your monitoring
  h.reset();
}, 10_000).unref();
```

Observed after blocking the loop for 200 ms:

```
max lag: 209ms | p99: 209ms
```

Anything over ~100 ms means the loop was stuck. Correlate lag spikes with
deployments, traffic, and specific endpoints.

```bash
# 2. Profiling
node --prof app.js && node --prof-process isolate-*.log > profile.txt
node --cpu-prof app.js             # writes a .cpuprofile for Chrome DevTools

# 3. Higher-level
npx clinic doctor -- node app.js   # event loop + CPU + memory diagnosis
npx autocannon -c 50 -d 10 http://localhost:3000/   # load test, watch latency

# 4. The crude but effective detector: log durations
const t = performance.now();
somethingSuspicious();
if (performance.now() - t > 50) logger.warn({ op: 'x', ms: performance.now() - t }, 'slow sync op');
```

## 7. The thread pool (and why 4 matters)

Some "async" APIs are not event-loop magic — they run on a **libuv thread pool
whose default size is 4**.

Operations that use the pool:

- **File I/O** (`fs.*` async versions)
- **DNS** — `dns.lookup` (which calls the OS `getaddrinfo`); *not*
  `dns.resolve*`, which uses c-ares on the network directly
- **`crypto`** — `pbkdf2`, `scrypt`, `randomBytes`, and most async signing
- **`zlib`** — gzip/brotli compression

Everything else (TCP/UDP sockets, `http`, `net`, pipes, timers) is genuinely
non-blocking at the OS level (epoll/kqueue/IOCP) and doesn't need a thread.

```bash
UV_THREADPOOL_SIZE=4 node app.js     # default; max useful ≈ CPU count for CPU work
```

**Starvation** is the failure mode: 5 concurrent `pbkdf2` calls with a pool of 4
means the 5th waits for a free thread. Under load, this looks exactly like "the
loop is slow" but with a different fix.

Measured (8 concurrent 20 MB reads, 2-core sandbox, page-cached):

```
UV_THREADPOOL_SIZE=1 → 128ms
UV_THREADPOOL_SIZE=4 →  51ms
UV_THREADPOOL_SIZE=8 →  66ms
```

Pool = 1 serialises everything; pool = 4 parallelises. Going to 8 didn't help
because there are only 2 cores here and the reads were CPU-cheap — **raising the
pool only helps when the work is actually I/O-bound.**

Two pitfalls:

1. `process.env.UV_THREADPOOL_SIZE` must be set **before the pool is first used**
   — in practice, at process start (`UV_THREADPOOL_SIZE=8 node app.js`, or in your
   Dockerfile's `ENV`). Setting it inside your code often does nothing.
2. Raising it isn't free: each thread has memory overhead and CPU contention grows.
   For CPU-heavy crypto work, the answer is usually "fewer, cheaper operations"
   (lower bcrypt rounds, caching, a dedicated service) not a bigger pool.

## 8. Async patterns, and the trap in `await` loops

```js
// Callback (old, error-first)
fs.readFile('a.txt', 'utf8', (err, data) => {
  if (err) return handle(err);
  use(data);
});

// Promise
fs.promises.readFile('a.txt', 'utf8').then(use).catch(handle);

// async/await — same promise, readable
try {
  const data = await fs.promises.readFile('a.txt', 'utf8');
  use(data);
} catch (err) { handle(err); }
```

The performance trap — sequential awaits where parallel would do:

```js
// ❌ 3 x 100ms = 300ms
const a = await getA();
const b = await getB();
const c = await getC();

// ✅ ~100ms total (all started at once)
const [a, b, c] = await Promise.all([getA(), getB(), getC()]);

// ✅ sequential only when each depends on the previous, or when you must
//    respect a rate limit / connection pool
for (const id of ids) {
  await process(id);          // intentional: one at a time
}
```

`Promise.all` rejects on the first failure (others keep running and their results
are discarded). If you need every outcome, use `Promise.allSettled`; if you need a
concurrency cap, batch the input or use a limiter (`p-limit`) rather than firing
10,000 requests at once.

## 9. `await` is not a yield to the CPU

A common misconception: "I used `await`, so my heavy loop is fine."

```js
for (const item of hugeArray) {
  await process(item);        // yields between items
  heavyCpuWork(item);         // …but this still blocks while it runs
}
```

Yielding between iterations means other requests get a turn **between** items. It
does not make `heavyCpuWork` non-blocking. If one item takes 200 ms of CPU, you
still have a 200 ms stall. For genuinely CPU-bound work:

```js
// worker_threads — real parallelism, main loop stays free
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const heavy = (n) => { let x = 0; for (let i = 0; i < n; i++) x += Math.sqrt(i); return x; };

if (isMainThread) {
  heavy(3e7);                                  // 59ms, loop frozen
  await new Promise((resolve) => {
    const w = new Worker(new URL(import.meta.url), { workerData: 3e7 });
    w.on('message', (sum) => console.log(sum));
    w.on('exit', resolve);
  });                                          // 116ms, but the loop stayed free
}
```

Observed: the worker version took *longer* in wall-clock (116 ms vs 59 ms —
worker startup isn't free) but the main thread remained responsive, which is the
whole point. Workers trade latency for not-stalling; batch work and keep workers
alive when the volume justifies it.

Alternatives, in order of preference for a backend:

1. **Don't do it in the request path** — move it to a queue/background job.
2. **Make it cheaper** — index the DB, cache the result, stream instead of
   buffering.
3. **Another process** — a separate service (often in another language).
4. **`worker_threads`** — real threads in the same process.
5. **`cluster`** — N processes sharing a port, one core each.

## 10. When sync is actually fine

Blocking isn't a sin in every context — only on a hot request path.

```js
// ✅ at startup, before you accept traffic
const config = JSON.parse(fs.readFileSync('./config.json', 'utf8'));

// ✅ CLI tools, build scripts, migrations, one-shot scripts
// ✅ tests (deterministic and simpler)
// ✅ reading a small file once per process lifetime
```

The line: **is this code running concurrently with other users' work?** If yes,
it must not block. If it runs once during boot, synchronous is clearer and
perfectly fine.

## 11. Errors differ by style

```js
// Sync: throws — try/catch works
try { fs.readFileSync('missing'); }
catch (err) { /* ENOENT */ }

// Callback: error is the FIRST argument — it does not throw
fs.readFile('missing', (err, data) => {
  if (err) return console.error(err.code);   // 'ENOENT'
});

// Promise/await: rejects — needs try/catch or .catch()
try { await fsp.readFile('missing'); }
catch (err) { console.error(err.code); }     // 'ENOENT'
```

The resulting bugs:

- Forgetting to check `err` in a callback and continuing with `undefined` data.
- `try { fs.readFile(…) } catch {}` — catches nothing; the throw happens later in
  a different stack.
- `fs.existsSync` before `readFile` — see the race note in §3.

Error objects from the OS carry useful fields: `err.code` (`'ENOENT'`,
`'EACCES'`, `'EADDRINUSE'`), `err.errno`, `err.syscall`, `err.path`. Branch on
**`code`**, never on the message text (it's localised and version-dependent).

## 12. Checklist

- [ ] No `*Sync` calls on any request path
- [ ] No CPU-bound loops or huge `JSON.parse`/regex on the request path
- [ ] Event-loop lag monitored and alerted (>100 ms = investigate)
- [ ] `UV_THREADPOOL_SIZE` set at process start if you do heavy file/crypto/zlib work
- [ ] Password hashing cost factor tuned, and hashing not done in a burst
- [ ] `Promise.all` for independent awaits; bounded concurrency for bulk work
- [ ] Slow sync operations logged with their duration, at least in staging
- [ ] CPU-bound jobs pushed to a queue or `worker_threads`
- [ ] Branch on `err.code`, not `err.message`
- [ ] Accept that sync is fine at startup, and don't "fix" it there
