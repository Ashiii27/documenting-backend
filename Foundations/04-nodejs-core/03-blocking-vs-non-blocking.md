# Blocking vs Non-blocking (Sync vs Async)

> One user asks for a big report. For half a second, **nobody** gets an answer: no login, no home page, not even the health check. How can one person stop a whole server?

> **Verification:** all outputs come from the programs in [`examples/`](./examples/), run with Node.js 26.15, Python 3.14 and Go 1.27. Your times will differ. Look at the
> difference between the lines.

**New to this?** Read sections 1 to 4, and section 8. The rest is **for later**.

## 1. Waiting and working aren't the same

Making tea takes five minutes. But **you** only work for twenty seconds. The rest is waiting for the water, and you can do something else.

Peeling potatoes takes five minutes as well. But there, you're busy the whole time.

Programs have the same two kinds of "slow":

| | Waiting | Working |
|---|---|---|
| Examples | database, network, reading a file | sorting a huge list, making a picture smaller, hashing a password |
| The processor | has nothing to do | is at 100 % |
| In Node | **no problem**, thousands at once | **stops everybody** |

This is the most important table in the whole topic. When something is slow, first ask: is it waiting or working?

## 2. See it happen

[`blocked.mjs`](./examples/blocked.mjs) is a server with two slow addresses. `/wait` waits for 500 ms, as if for a database. `/calculate` calculates for 500 ms. While one person uses them, another asks for `/health`, which does nothing at all:

```console
$ node blocked.mjs
while somebody asks for /wait       /health takes 77 ms
while somebody asks for /calculate  /health takes 538 ms
```

While it waits, the server has time for others. While it calculates, the second person stands in line, although their request needs nothing.

```mermaid
sequenceDiagram
  participant A as Report
  participant N as Your one thread
  participant B as Health check
  A->>N: /calculate
  Note over N: calculating…
  B->>N: /health
  Note over N: still calculating…
  Note over N: still calculating…
  N-->>A: here's your report
  N-->>B: ok (half a second late)
```

Now imagine that the load balancer asks `/health` every few seconds. It gets no answer, decides that your server is dead, and restarts it. In the middle of the report.

## 3. The same in other languages

```console
$ python3 blocked.py
while somebody asks for /wait                   /health takes 2 ms
while somebody asks for /calculate              /health takes 451 ms
while somebody asks for /calculate in a thread  /health takes 8 ms
$ go run blocked.go
while somebody asks for /wait       /health takes 35 ms
while somebody asks for /calculate  /health takes 6 ms
```

Python's `asyncio` has the same weakness. Go doesn't: the system divides the processor between them, and the second person hardly notices.

| Language | A long calculation stops others? | What to do |
|---|---|---|
| Node.js | **yes** | a worker, or another process |
| Python, `asyncio` (FastAPI with `async def`) | **yes** | `await asyncio.to_thread(…)`, or another process |
| Python, FastAPI with a plain `def` | hardly. It gets its own thread | nothing, up to a point |
| Go | no | nothing, until all cores are busy |
| Java, C# | no, each request has its own thread | don't use up all threads |

A trap in FastAPI that many people fall into: writing `async def` and then using a library that blocks, such as `requests` or `time.sleep`. That stops everybody. Either use a library made for `await`, or write a plain `def`.

## 4. How you block by accident

You'd never write a loop that runs for 500 ms on purpose. These do the same, and look harmless:

| Harmless looking | Better |
|---|---|
| **anything ending in `Sync`**: `readFileSync`, `execSync`, `gzipSync` | the version without `Sync`, with `await` |
| `bcrypt.hashSync(password, 12)` | `await bcrypt.hash(password, 12)` |
| `JSON.parse` of 100 MB | don't accept bodies that big. [Streams](../../BeyondREST/27-graphql-and-grpc/) for the rest |
| `.sort()` or `.map()` on 500,000 rows | let the database do it: `ORDER BY … LIMIT 50` |
| a complicated regular expression on a user's text | limit the length first. Some of them can [hang for minutes](../../Security/20-api-security/04-limits-and-abuse.md) |
| `console.log` of a huge object, for every request | log less |

**`Sync` isn't always wrong.** When the program starts, there's nobody to keep waiting. Reading the config with `readFileSync` is fine there. In a small script as well. The question is only: **is somebody else waiting right now?**

**And `await` doesn't help here.** This is the most common misunderstanding:

```js
async function report() {
  return calculate(500);       // still blocks! "async" doesn't move it anywhere
}
await report();
```

`await` means "wait for something that happens elsewhere". A calculation doesn't happen elsewhere. It happens right here.

## 5. How to notice it (For later)

You can measure how late your thread is:

```js
import { monitorEventLoopDelay } from 'node:perf_hooks';

const delay = monitorEventLoopDelay({ resolution: 10 });
delay.enable();
setInterval(() => {
  console.log(`longest delay: ${(delay.max / 1e6).toFixed(0)} ms`);   // it counts in nanoseconds
  delay.reset();
}, 10_000).unref();
```

I blocked the thread for 200 ms, and it said `215 ms`. A healthy server stays below 20 or so. Above 100, something is blocking.

To find out **what**, start your app with `node --cpu-prof app.js`, use it for a while and stop it. You'll get a file that you can open in Chrome's developer tools, under *Performance*. The widest bar is the culprit.

## 6. When you really have to calculate (For later)

In this order:

1. **Don't.** Can the database do it? Can you store the result and use it again?
2. **Not now.** Put it in a queue, answer `202`, and let another program do it. That's the usual way for reports, videos and PDFs: [topic 24](../../Production/24-background-jobs-and-queues/).
3. **Not on this thread.** A **worker** is a second thread with its own memory:

```console
$ node worker.mjs
main thread   25997 primes in 711 ms   others had to wait up to 715 ms
in a worker   25997 primes in 739 ms   others had to wait up to 29 ms
```

The worker isn't faster. It's even slower, because it has to start first. But nobody else notices. That's the point.

Starting one takes time, so don't create a new one for each request. The package `piscina` keeps a few ready.

## 7. The four helpers (For later)

Some work can't be done by simply waiting for the system. For those, Node has four extra threads. They look after **files, `dns.lookup`, password hashing and other heavy `crypto`, and compression**. (Network and databases don't need them.)

What happens with eight passwords at once?

```console
$ node pool.mjs
helpers: 4 (normal)   finished after 1093, 1396, 1414, 1569, 1956, 2219, 2307, 2355 ms
$ UV_THREADPOOL_SIZE=1 node pool.mjs
helpers: 1   finished after 698, 1231, 1842, 2294, 2696, 3067, 3457, 3856 ms
```

With four helpers, the first four finish at about the same time, and then the next four. With one helper, they go one after the other.

This explains a strange kind of slowness: twenty people log in at the same moment, and suddenly **reading a file** is slow. They're all waiting for the same four helpers.

You can have more: `UV_THREADPOOL_SIZE=8 node app.js`. Set it when you start, not in the code. But for calculations, more helpers than processor cores don't help.

## 8. The opposite mistake: waiting one after the other

If waiting costs nothing, do it at the same time:

```js
// 300 ms: each one waits for the one before
const user   = await getUser();
const orders = await getOrders();
const news   = await getNews();

// 100 ms: all three at once
const [user, orders, news] = await Promise.all([getUser(), getOrders(), getNews()]);
```

Only do this if they don't need each other's results. And not with 10,000 at once, or you'll knock over the other side. More in [topic 06](../../JavaScript/06-async-javascript/).

## In the real world

- **Netflix, PayPal and LinkedIn** use Node for servers that ask many other services and put the answers together. That's nearly all waiting, so it's ideal.
- Making videos smaller or training models is nearly all working. There, people use Go, C++, or Python with libraries written in C, and Node only takes the order.
- Many teams mix them: Node for the API, a queue in between, and something else for the heavy work.

## Things people get wrong

| Mistake | Better |
|---|---|
| "It's `async`, so it can't block" | only waiting is free. Calculating isn't |
| `existsSync(f)` and then reading it | just read it, and handle `ENOENT`. It could disappear in between |
| Testing alone, and finding everything quick | test with 50 at once: `npx autocannon -c 50 http://localhost:3000` |
| `await` in a loop, when the steps are independent | `Promise.all` |

## Cheat sheet

```
waiting (database, network, file)      free, thousands at once
working (loops, hashing, parsing)      stops everybody
...Sync                                only at the start, or in small scripts
await                                  doesn't move work anywhere
too much work?                         database → store it → queue → worker
four helpers                           files, dns.lookup, hashing, compression
independent waits                      Promise.all
```

## Practice

`GET /export` loads 200,000 rows from the database (2 s) and turns them into a CSV text (1.5 s). For how long are other users blocked? What would you change?

<details>
<summary>Answer</summary>

For about 1.5 seconds. The 2 seconds are waiting, and others can use that time. (Turning 200,000 rows into objects costs a bit as well, though.)

Better: read them in portions of 1,000 and send each one right away. Then it's many tiny blocks, and it needs hardly any memory. Or make the file in a background job, and send a link when it's ready.

</details>

---

[← 02. Node and the browser](./02-node-vs-browser-js.md) · [04 index](./README.md) · **Next:** [04. Events](./04-event-driven-architecture.md) →
