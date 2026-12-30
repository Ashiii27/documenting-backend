# 02. Retries

> Trying again fixes small problems and makes big ones worse. The skill is in telling them apart.

> **Verification:** output from [`examples/retries.mjs`](./examples/retries.mjs) on Node 26.

## Why bother?

Many failures last a moment: a dropped connection, a server restarting, a short lock. If one call in a hundred fails by chance, two tries bring that
down to one in ten thousand. That's a lot for a few lines of code.

## When it goes wrong: 3 × 3 × 3

The database is down. The orders service tries 3 times, which seems sensible. The gateway also tries 3 times, and so does the mobile app:

```
one tap, 3 layers with 3 tries each: 27 calls to a database that is already down
```

Just as it tries to stand up, it gets 27 times the traffic. This is a **retry storm**, and it's how a two-minute problem becomes a two-hour one.

```mermaid
flowchart LR
  app["mobile app<br/>one tap, 3 tries"] -->|"3 calls"| g["gateway<br/>3 tries for each"]
  g -->|"9 calls"| o["orders service<br/>3 tries for each"]
  o -->|"27 calls"| d[("database<br/>already down")]
  class d bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

**Retry in one place only.** Usually that's the one closest to the problem. The others should pass the error on.

## When it goes wrong: everyone at once

A thousand clients lose their connection at the same moment. Each waits, and tries again:

```
1,000 clients, 5 retries each. The most that arrive within 10 ms:
  every 100 ms                1000
  100, 200, 400… ms           1000
  random, up to 100, 200, 400… 157
```

**Waiting longer each time** (exponential backoff) is what most tutorials teach. Look at the second line: it didn't help with the crowd at all. They
all still come back together, only later.

**Adding randomness** (jitter) is what spreads them out:

```js
const backoff = (attempt, base = 100, max = 10_000) =>
  Math.random() * Math.min(max, base * 2 ** attempt);
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./images/retries-dark.svg">
  <img src="./images/retries-light.svg" alt="Three charts of 1,000 clients trying again. Every 100 ms: five spikes of 1,000 calls. Waiting longer each time: still five spikes of 1,000, further apart. With randomness: at most 157 at once, spread over three seconds.">
</picture>

Each spike is a thousand calls hitting a server that has only just come back. (The third panel uses the same random numbers as the example.)

The same trick helps wherever many machines do something at the same time: expiring cache keys, scheduled jobs, reconnecting WebSockets.

## What's worth retrying

| Retry | Don't |
|---|---|
| connection refused or reset | 400, 422: it's wrong, and it'll be wrong again |
| timeout, **if it's safe to repeat** | 401, 403: you still won't be allowed |
| 502, 503, 504 | 404 |
| 429, after waiting as long as `Retry-After` says | 409, unless you read the new state first |
| deadlock or serialization failure in the database (repeat the **whole** transaction) | 500: it depends. It may have finished half of it |

And the big question for anything that **changes** something: *if the first try did work, what does a second one do?* `GET`, `PUT` and `DELETE` are meant to
be repeatable. `POST` isn't, unless you use [an idempotency key](./03-idempotency.md).

## Set a limit on all of it

- **Few tries:** 2 or 3 for a waiting user. A background job can go on for hours.
- **A total time.** Never keep trying after the user has given up.
- **A retry budget.** Allow retries to be, say, at most 10% of your calls. On a normal day you never notice it. In an outage, it stops 27 × from
  happening.
- **A circuit breaker**, for when it's clearly down. See [note 04](./04-when-something-you-need-is-down.md).

## A complete small version

```js
async function withRetry(work, { tries = 3, signal } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (err) {
      if (attempt === tries - 1 || !err.retryable || signal?.aborted) throw err;
      await sleep(err.retryAfterMs ?? backoff(attempt));
    }
  }
}
```

(A pattern to follow. It wasn't run.) In real projects, use what's there:

| Language | Library |
|---|---|
| Node.js | `p-retry`, or the built-in options in `got` and the AWS SDK |
| Python | `tenacity` |
| Go | `cenkalti/backoff` |
| Java | Resilience4j, or Spring's own `@Retryable` |
| C# | Polly |

**Check what your tools already do.** AWS SDKs, gRPC, service meshes and many HTTP clients retry without telling you. Add yours on top, and you're back at
3 × 3.

## Pitfalls

- **Retrying silently.** Count them. A rising number is an early warning.
- **Retrying inside a transaction**, which holds its locks the whole time.
- **A "Try again" button** that people press ten times. Disable it while it's working.

## Cheat sheet

```
in one layer only         3 × 3 × 3 = 27
wait longer each time     and make it random: the randomness does the work
only temporary errors     never 400, 401, 403, 404, 422
only repeatable actions   or with an idempotency key
limit                     2–3 tries, a total time, a budget
```

---

[← 01. Timeouts](./01-timeouts.md) · [25 index](./README.md) · **Next:** [03. Idempotency](./03-idempotency.md) →
