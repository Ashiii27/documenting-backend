# 01. Timeouts

> A service that's down tells you at once. A service that's **slow** takes you down with it.

> **Verification:** output from [`examples/degrade.mjs`](./examples/degrade.mjs) on Node 26.

## The page that broke the login

A shop page shows reviews from another service. One day that service accepts connections and never answers. Twenty people open the page. Then
somebody tries to log in, which has nothing to do with reviews:

```
careless
  page, all well         ["Great tea!"]              30 ms
  login, reviews broken  "NO ANSWER"               2001 ms
  page, reviews broken   "NO ANSWER"               2000 ms
```

(It says 2000 ms only because the script stopped waiting. It would have been forever.)

The shop could do ten things at once. Ten visitors were waiting for reviews, so all ten places were taken. **One unimportant service stopped
everything.** In a real server, those places are database connections, threads, memory or open sockets.

If the review service had been completely off, each call would have failed in a millisecond, and nobody would have noticed much.

## How fast it fills up

There's a simple formula for this, called **Little's law**:

```
busy places = requests per second × seconds each one takes

50 per second × 0.05 s  =    2.5      a normal day
50 per second × 30 s    = 1,500       the other service is slow
```

Same traffic, 600 times more places needed. No server is ready for that.

## Nobody sets one for you

| Client | Waits by default |
|---|---|
| Node.js `fetch` | up to 5 minutes for the answer to begin |
| axios | forever |
| Python `requests` | **forever** |
| Python `httpx` | 5 seconds |
| Go `http.Get` | **forever** |
| Java `HttpClient` | **forever** |
| C# `HttpClient` | 100 seconds |

So set one every time:

```js
await fetch(url, { signal: AbortSignal.timeout(2000) });
```

```python
requests.get(url, timeout=(1, 2))      # 1 s to connect, 2 s between pieces of the answer
```

```go
ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
defer cancel()
req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
```

```java
HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(2))
```

```csharp
using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(2));
await http.GetAsync(url, cts.Token);
```

(These lines show each library's option and weren't run here, apart from the first.)

Read what yours really measures. In `requests`, the second number is the time **between** pieces, so a server that sends one byte a second can keep
you there all day.

## Everything that waits needs a limit

HTTP calls are only one of them:

- connecting to the database, and **waiting for a free connection in the pool**
- each query (`statement_timeout` in PostgreSQL)
- waiting for a lock (`lock_timeout`)
- Redis, email, DNS, and storage
- requests coming **in**, so that slow clients can't hold a place forever

## Choosing the number

Look at how long the call really takes, and find p99, the time that 99 of 100 stay under. If p99 is 300 ms, a limit of about 1 second is
sensible. "30 seconds, to be safe" isn't safe at all.

Then check that the numbers fit together. **The outside must wait longer than the inside:**

```
browser 10 s  >  your API 5 s  >  other service 2 s  >  its database 1 s
```

If it's the other way round, the browser gives up and the user tries again, while your server is still working on an answer nobody will read.

### Pass on what's left

Three calls, each with 2 seconds, can take 6. A better way is one **deadline** for the entire request, handed to each call. If 1.4 seconds are gone,
the next one gets what remains. Go's `context` does this naturally, and gRPC even sends the deadline to the other service.

And when the user has left, stop working. Go cancels `r.Context()` for you. In Node, listen for `close` on the response.

## A timeout isn't a "no"

It means **you don't know**. The other side may have done the work, and the answer was late. For reading, it doesn't matter. For a payment, it
matters very much. That's [note 03](./03-idempotency.md).

## Pitfalls

- **Stopping waiting, but not stopping.** `Promise.race` with a timer gives you control back while the request goes on in the background, still using
  its place. Use a signal that really cancels it.
- **Testing only "down".** Test **slow** as well. Tools such as Toxiproxy can add delay.
- **The same number everywhere.** A report may need 30 seconds, and a login shouldn't.

## Cheat sheet

```
slow is worse than down
every wait has a limit: connect, answer, pool, query, lock, incoming
the number      a bit above p99, not "30 to be safe"
outer > inner   the browser waits longer than the API, and the API longer than its services
timed out       = "I don't know", not "it failed"
```

---

[25 index](./README.md) · **Next:** [02. Retries](./02-retries.md) →
