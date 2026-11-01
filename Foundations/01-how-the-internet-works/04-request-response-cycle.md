# Request & Response Cycle

Every HTTP interaction is one request → one response. That simplicity hides the
interesting parts: when the connection opens and closes, how the body ends, how
concurrency works, and where time goes.

## 1. The cycle, in detail

```
Client                                             Server
  │                                                  │
  │ 1. establish connection (TCP, +TLS)              │
  │◀────────────────────────────────────────────────▶│
  │                                                  │
  │ 2. send request bytes                            │
  │ ──── GET /users/42 HTTP/1.1 … ──────────────────▶│
  │                                                  │ 3. parse + route
  │                                                  │ 4. run handler (DB, etc.)
  │                                                  │ 5. build response
  │ 6. ◀──── HTTP/1.1 200 OK … body ─────────────────│
  │                                                  │
  │ 7. connection kept alive? (reuse) or closed?     │
  │                                                  │
```

### Where "the request" actually ends the connection — and where the server starts responding

The **response can start before the handler finishes**. As soon as headers are
flushed, the client has the status code and can act:

- **`103 Early Hints`** — server says "here are `Link: rel=preload` hints"
  before the final response, letting the browser start fetching CSS/JS sooner.
- **Streaming** — with `Transfer-Encoding: chunked`, the server can send a partial
  response and keep working (SSE, SSR streaming, large exports).

This is also why TTFB (time to first byte) ≠ total time.

## 2. Connection lifecycle

### HTTP/1.0 — one request per connection
Handshake, one request, close. Simple, and brutally expensive: on a 100 ms RTT
link each request pays ~200 ms before the first useful byte.

### HTTP/1.1 — persistent connections
`Connection: keep-alive` (default in 1.1) keeps the socket open so the next
request skips TCP+TLS. Requests on one connection are **serial** — the response
to request N must finish before request N+1's response can be sent. Strict serial
response ordering is **head-of-line blocking**.

Workarounds and the traps they create:

- **Browser connection pooling**: browsers open up to ~6 connections per origin.
- **Domain sharding**: fake extra origins to bypass that cap. Harmful under
  HTTP/2.
- **Pipelining**: send requests without waiting. Broken in practice by proxies
  and never widely deployed — dead, don't build on it.

### Server-side keep-alive tuning (the classic outage)

If the server's idle timeout is *shorter* than the client's/proxy's, the server
closes a connection the client still thinks is alive → the next request fails
with a `502`/connection reset, and it only shows up **under load with reuse**.
Rules of thumb:

```
load balancer idle timeout  <  app server keep-alive timeout  <  upstream
```

In Nginx: `keepalive_timeout` (server) and `keepalive` + `keepalive_timeout`
(upstream). Mismatches here are a top-3 causes of sporadic prod `502`s.

### HTTP/2 and HTTP/3 — multiplexing
Multiple requests and responses interleave as independent **streams** over one
connection. No application-level HoL blocking; HTTP/3 removes the TCP-level one
too. Consequences:

- No need for sharding or sprite-sheet hacks.
- One connection per origin is the correct design.
- Request *count* stops mattering much; request *bytes* and server CPU still do.

## 3. Framing: how does the receiver know the body ended?

This is the single most important wire-level rule, because getting it wrong
hangs connections or desynchronises them (smuggling attacks).

| Mechanism | Meaning |
|-----------|---------|
| `Content-Length: N` | Exactly N bytes follow |
| `Transfer-Encoding: chunked` | Body arrives as length-prefixed chunks, terminated by `0\r\n\r\n` |
| Connection close | Body ends when socket closes (HTTP/1.0 style) |
| Neither (e.g. `204`, `304`) | No body at all |

- You may **not** send both `Content-Length` and `Transfer-Encoding`. Conflicting
  or duplicated `Content-Length` headers, when front-end and back-end disagree,
  is the basis of **HTTP request smuggling** — a serious attack class. Reject
  ambiguous requests at the edge.
- HTTP/2+ replaces chunked encoding with `DATA` frames and an `END_STREAM` flag.

## 4. Concurrency on the server

How the server handles many in-flight requests:

| Model | Example | Scales by | Risk |
|-------|---------|-----------|------|
| Process/thread per request | Apache prefork, Rails | Adding processes | Memory; context-switch cost; ~10³ ceiling |
| Event loop + async I/O | Node, Nginx, Python asyncio | Non-blocking I/O | One CPU-bound bit of code stalls everything |
| Goroutines / green threads | Go, Elixir | Cheap concurrency | Still bounded by real resources |
| Hybrid | Gunicorn+uvicorn workers | Workers × async | Tuning complexity |

Whatever the model, the request still occupies a **slot** (worker/thread/stream).
If the handler does something slow (an unindexed query, a slow dependency), slots
fill and requests queue — which the client experiences as rising latency then
timeouts. Backpressure, queue limits, and timeouts are how you survive it.

## 5. Timeouts: the four you must set

1. **Connect timeout** — how long to wait for a TCP handshake. Small (1–5 s).
2. **TLS handshake timeout** — included in most connect timeouts.
3. **Read/idle timeout** — how long the server waits for the next byte from the
   client (defends against slow-loris) and how long the client waits for bytes.
4. **Overall/deadline timeout** — total budget for the whole request, propagated
   downward so a slow dependency can't outlive the caller's interest.

The golden rule: **each downstream timeout must be shorter than the caller's
remaining budget.** If your endpoint has 2 s and you call three services in
parallel, each gets < 2 s. Without this, retries multiply load exactly when the
system is already struggling (retry storms), and timeouts cascade into
thread-pool exhaustion.

Cancellation matters too: when the client disconnects, the server should stop
working (Go: `r.Context().Done()`; Node: `req.on('aborted')`). Otherwise you keep
computing for nobody.

## 6. Idempotency, retries, and the "exactly once" myth

Because a client can't distinguish "the request never arrived" from "the response
was lost", retries are unavoidable. Options:

- Retry only **idempotent** operations (`GET`, `PUT`, `DELETE`) or ones carrying
  an **idempotency key**.
- `POST /payments` with `Idempotency-Key: 8f2c…` → server stores the key with the
  first result and replays it on retry. This is how Stripe-style APIs make
  "exactly once" achievable at the application level.
- Use exponential backoff with **jitter**; retry only on transient classes
  (network errors, `5xx` for idempotent calls), never on `4xx`.

## 7. Redirects are part of the cycle

A `3xx` response ends the cycle and starts a new one — same URL pipeline, new
request. That means redirects cost an extra RTT each, they can drop request
bodies, and a chain of 5 redirects is a real performance bug.

```
Client → GET /old ──── 301 Location: /new ────▶ Client → GET /new ──── 200
```

`301`/`302` may be cached indefinitely by browsers (301 especially, badly) — a
misconfigured permanent redirect is hard to undo. Prefer `302`/`307` while
testing.

## 8. Observability of the cycle

Instrument every request with:

- **A request ID** generated at the edge, propagated via `X-Request-Id` /
  `traceparent` and logged everywhere. Without this, correlating a client error
  to server logs is guesswork.
- **Timing breakdown**: DNS / connect / TLS / TTFB / download on the client;
  queue / handler / DB / render on the server.
- **Outcome**: status code, latency histogram (not just average — p50/p95/p99),
  and bytes.
- **`Server-Timing`** header, which browsers show in DevTools:
  `Server-Timing: db;dur=53, app;dur=87`.

## 9. Worked example: diagnosing a slow endpoint

```
$ curl -w '\nDNS:%{time_namelookup} TCP:%{time_connect} TLS:%{time_appconnect} TTFB:%{time_starttransfer} Total:%{time_total}\n' \
    -o /dev/null -s https://api.example.com/reports
DNS:0.003 TCP:0.021 TLS:0.048 TTFB:2.310 Total:2.360
```

Read it as: fast DNS, fast connect, fast TLS, **2.3 s to first byte**. The network
is healthy; the server thought for 2.3 s. So: was it queueing (thread pool
saturated) or the handler (slow query)? Check server-side timing next. If instead
`TTFB` were small but `Total` huge, you'd be looking at response body size /
bandwidth. This one line bisects the problem in seconds — learn to read it.

## 10. Checklist

- [ ] Know where the body ends (`Content-Length` vs chunked vs no body)
- [ ] Keep-alive timeouts ordered correctly across proxy and app
- [ ] Every outbound call has connect + read + total timeouts
- [ ] Retries bounded, jittered, idempotent-only
- [ ] Request IDs propagated and logged at both ends
- [ ] Client cancellation stops server work
- [ ] Redirects audited for chains and wrong status codes
- [ ] Latency monitored as percentiles, not averages
