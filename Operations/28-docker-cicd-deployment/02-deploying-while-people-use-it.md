# 02. Deploying While People Are Using It

> "What happens to running requests when you deploy?" If you've never checked, the answer is probably "they fail".

> **Verification:** output from [`examples/deploy.mjs`](./examples/deploy.mjs) on Node 26. The numbers of requests differ from run to run. "None" in the last line was the same in
> both runs.

## Three ways to replace version 1

Twenty visitors keep clicking, while the server behind a small load balancer is replaced:

```
stop the old one, then start the new         60 ok   failed: 29 × 502, 83 × 503
start the new one first                     102 ok   failed: 13 × 502
start the new one first, and stop politely  166 ok   failed: none
```

**Stop, then start.** For a moment there's no server at all. This is what `git pull && restart` does.

**Start the new one first.** Much better: somebody is always there. But the old one was still busy with 13 requests when it was switched off, and those people got an error. Perhaps one of them was paying.

**And stop politely.** Nobody notices anything.

## How to stop politely

Your platform sends a signal called `SIGTERM`: "please finish". If you do nothing with it, the program ends at once. The order of what you do matters:

```js
stopping = true;                    // 1. /ready now says no
await sleep(DRAIN_MS);              // 2. give the load balancer time to notice
server.close(() => process.exit(0)) // 3. take nothing new, finish what's running, leave
setTimeout(() => process.exit(1), 10_000).unref();   // 4. but don't wait forever
```

**Step 2 is the one that's nearly always missing.** The load balancer only asks "are you ready?" every so often. If you close the door the moment you get the signal, it keeps sending people to a closed door for a few seconds. So say "not ready" **while still working**, wait a little longer than it takes to notice, and then
close.

**In step 3**, finish the running requests, then close the database pool and send the last logs. In that order. If you close the pool first, the running requests fail.

**Step 4** must be shorter than the platform's own limit: Docker waits 10 seconds, and Kubernetes 30. After that comes `SIGKILL`, and nobody can catch that one.

```mermaid
sequenceDiagram
  participant P as Platform
  participant L as Load balancer
  participant O as Old version
  participant N as New version
  P->>N: start
  L->>N: ready?
  N-->>L: yes
  P->>O: SIGTERM: please finish
  L->>O: ready?
  O-->>L: no
  Note over O: still answers<br/>for a few seconds
  L->>N: all new requests
  Note over O: finishes what's running,<br/>then leaves
```

| Language | How |
|---|---|
| Node.js | `process.on('SIGTERM', …)` and `server.close()` |
| Python | uvicorn (`--timeout-graceful-shutdown`) and gunicorn (`--graceful-timeout`) do it |
| Go | `signal.NotifyContext` and `server.Shutdown(ctx)` |
| Java | Spring Boot waits for running requests. Check `spring.lifecycle.timeout-per-shutdown-phase` |
| C# | ASP.NET Core does it. `HostOptions.ShutdownTimeout` |

Most of them don't do step 2 for you.

### The connections that stay open

Clients keep a connection open and use it again. `server.close()` accepts no new ones, but a visitor may send the next request over an old one at the very moment it closes. Answering with `Connection: close` while you're stopping asks them to open a new one next time.

WebSockets and long downloads never finish by themselves. Close them yourself and let the clients reconnect, each after a random wait.

### Workers too

Background workers get the same signal. Take no new jobs, finish the current one, and leave. See [topic 24](../../Production/24-background-jobs-and-queues/05-choosing-and-running-one.md).

## Two versions at once

For a few seconds or minutes, both versions are running, **with the same database**. That has consequences:

- Version 1 must cope with what version 2 writes, and the other way round.
- A browser may load the page from one, and its script from the other. Keep the old files available for a while.
- Jobs written by one are done by the other.
- A cached object from one is read by the other. Put a version in the key.

So a change that both sides must know about needs **two deploys**. [Note 04](./04-releasing-safely.md) shows how that works with the database.

## Test it

The example has a test that starts a request, sends `SIGTERM` while it's running, and checks that the answer still arrives:

```js
const running = fetch(base);                 // takes 300 ms
await sleep(100);
child.kill('SIGTERM');
assert.equal(await (await running).text(), 'hello from test\n');
```

And once, on your real platform: send steady traffic with a load tool, deploy in the middle, and count the errors. It's a five-minute check, and many teams get a surprise.

## Cheat sheet

```
new first, then old
SIGTERM → "not ready" → wait → close → finish → pool, logs → exit
wait          longer than the load balancer needs to notice
limit         shorter than the platform's (Docker 10 s, Kubernetes 30 s)
two versions  run at the same time: data, jobs and cache must suit both
prove it      deploy under load and count the errors
```

---

[← 01. Containers](./01-containers.md) · [28 index](./README.md) · **Next:** [03. Continuous integration](./03-ci.md) →
