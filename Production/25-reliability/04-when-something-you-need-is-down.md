# 04. When Something You Need Is Down

> If the reviews don't load, people can still buy tea. So sell them tea.

> **Verification:** output from [`examples/degrade.mjs`](./examples/degrade.mjs) on Node 26.

## The careful shop

[Note 01](./01-timeouts.md) showed a shop where a stuck review service stopped people logging in. Here's the same failure with four protections:

```
careful
  page, all well         ["Great tea!"]               5 ms
  login, reviews broken  "logged in"                  0 ms
  page, reviews broken   "page without reviews"     152 ms
  page, once more        "page without reviews"       0 ms
  calls to the broken service: 5
careful, after it recovers
  page                   ["Great tea!"]               3 ms
```

Login never noticed. The page works, without its reviews. The second visitor didn't have to wait at all. And when the service came back, so did the reviews, with
nobody doing anything.

## The four protections

### 1. A time limit

200 ms for reviews. That's [note 01](./01-timeouts.md).

### 2. A separate limit for each dependency

Reviews may use at most 5 places. Even if all five are stuck, the other places are free for logins. Ships are built like this, with walls inside so that one
hole doesn't sink them. The pattern is named after those walls: **bulkhead**.

In practice: a separate connection pool, a separate thread pool, a separate group of workers, or a counter like the `Limit` class in the example.

### 3. A circuit breaker

After 3 failures in a row, stop asking. It works like the fuse box at home:

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Closed
  Closed --> Open: 3 failures in a row
  Open --> HalfOpen: after half a second
  HalfOpen --> Closed: it worked
  HalfOpen --> Open: it failed
  state "HALF-OPEN<br/>one call may try" as HalfOpen
  state "CLOSED<br/>calls go through" as Closed
  state "OPEN<br/>fail at once" as Open
```

It helps both sides. Your users don't wait for something that won't come, and the broken service gets some peace to recover.

### 4. Something else to show

```js
} catch {
  return 'page without reviews';
}
```

| Missing | Show |
|---|---|
| Reviews, recommendations | nothing. Leave the space out |
| Prices, a profile | the last known value from the cache, perhaps with its time |
| Search | a simple database search, or the categories |
| Sending email | "we'll send it soon", and a job in the queue |
| Payments | an honest message. Never guess |

This is **graceful degradation**. Agree on it with the product team **beforehand**, because at 3 in the morning you'll be guessing.

## The order matters

The first version of that example had all four protections, and still got this:

```
  page, reviews broken   "page without reviews"     956 ms
  calls to the broken service: 21
```

The breaker was **outside** the queue. All 20 visitors asked the breaker at the same moment, when nothing had failed yet, so it let all of them in. Then they stood
in line for the 5 places, five at a time, 200 ms each.

Putting the breaker **inside** the queue means each one asks it when their turn comes. The first five fail, it opens, and the other fifteen leave at once. That
took it from 21 calls to 5, and from 956 ms to 152.

**Protections interact.** You only find that out by breaking something and measuring.

## Too many visitors

Sometimes nothing is broken, and there are simply too many people. If you accept everything, everybody gets a slow answer, and most give up before it comes. You did
all the work for nobody.

It's better to refuse some of them quickly, with a `503` and `Retry-After`, and serve the rest well. This is **load shedding**. A good nightclub has someone at
the door.

- **Keep queues short.** A long queue only means that people wait longer before failing.
- **Drop the unimportant things first:** reports and previews before payments.
- **Refuse early**, before doing any work.

## Do you really need it right now?

The best protection is not to need the other service at all:

- Keep a **copy** of what you need, updated by events.
- **Do it later**, through [a queue](../24-background-jobs-and-queues/01-why-do-it-later.md).
- Make sure your app **starts** when something optional is missing. After a big outage, services that wait for each other to start first can keep everybody down.

## Libraries

| Language | Look at |
|---|---|
| Node.js | `opossum`, `cockatiel` |
| Python | `pybreaker`, `tenacity` |
| Go | `sony/gobreaker` |
| Java | Resilience4j |
| C# | Polly, or `Microsoft.Extensions.Http.Resilience` |

A service mesh or an API gateway can do it as well, without changing code. But only your code knows what to show in its place.

## Pitfalls

- **Counting a 404 as a failure.** The service is fine. That thing just doesn't exist.
- **One breaker for everything.** One bad route then closes the good ones.
- **Fallbacks nobody has ever tested.** They're often broken, and you find out on the worst day.
- **Hiding it too well.** If reviews have been gone for a week and nobody was told, the fallback worked and your alerts didn't.
- **A fallback that needs more**, such as sending all the cache's traffic to the database.

## Cheat sheet

```
time limit      don't wait forever
bulkhead        each dependency has its own places
breaker         stop asking → wait → ask once → go on
fallback        less, but something; agreed beforehand
order           queue( breaker( timeout( call )))
overload        refuse some quickly, so that the others are served well
```

---

[← 03. Idempotency](./03-idempotency.md) · [25 index](./README.md) · **Next:** [05. How reliable is enough?](./05-how-reliable-is-enough.md) →
