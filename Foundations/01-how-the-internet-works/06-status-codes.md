# HTTP Status Codes

A status code is a **machine-readable contract** about the outcome. Clients,
proxies, caches, load balancers, and monitoring all branch on it — so getting it
right is not cosmetic.

## The classes

| Class | Meaning | Who can act on it |
|-------|---------|-------------------|
| **1xx** | Informational — "still working, keep reading" | Transport-level |
| **2xx** | Success | Nobody needs to |
| **3xx** | Redirection — resource is elsewhere | Client re-requests |
| **4xx** | **Client** error — *you* sent something wrong | Fix the request |
| **5xx** | **Server** error — *we* failed | Retry / page someone |

The `4xx` vs `5xx` distinction is the most operationally important thing on this
page: `4xx` should never page an on-call engineer; `5xx` should never be blamed
on the client. **Misclassifying them pollutes your alerts and your SLOs.**

---

## 1xx — Informational

- **`100 Continue`** — client sent `Expect: 100-continue`; server says "go ahead
  with the body". Lets clients avoid uploading a body the server will reject.
- **`101 Switching Protocols`** — used by the WebSocket upgrade
  (`Upgrade: websocket`). The connection stops being HTTP.
- **`103 Early Hints`** — send `Link: rel=preload` headers before the final
  response so the browser can preload resources during server think time.

1xx are *interim*; the client keeps waiting for the real response. Most app
frameworks don't expose them.

---

## 2xx — Success

### `200 OK`
The general-purpose success with a body. Use for `GET`, `PUT`, `PATCH` returning
the updated resource, and `POST` when you want to return a representation.

### `201 Created`
A new resource was created. **Must include a `Location` header** pointing at the
new resource — that's what makes it meaningfully different from `200`.

```http
HTTP/1.1 201 Created
Location: /users/43
Content-Type: application/json

{"id":43,"name":"Grace"}
```

### `202 Accepted`
The request was valid and *queued*; processing hasn't happened yet. Correct for
async work (email send, video transcode, webhook fan-out). Pair with a status
endpoint (`/jobs/abc`) or a `Location` header. **Don't** return `200` for work you
haven't done.

### `204 No Content`
Success, and deliberately **no body**. Correct for `DELETE`, and for `PUT`/`POST`
when the client needs nothing back. Note: a `204` has no `Content-Length` and
must not have a body — some clients choke if you send one anyway.

### `206 Partial Content`
Returned for a range request (`Range: bytes=0-1023`). Enables resumable downloads
and video seeking. Requires `Content-Range`.

### `207 Multi-Status`
WebDAV; occasionally used for batch operations where individual items succeed or
fail. Mostly shows up in CalDAV/CardDAV.

### `208 Already Reported`, `226 IM Used`
Rare. You may safely ignore these until you meet them.

---

## 3xx — Redirection

Key distinction: **method preservation**. `301`/`302` historically get rewritten
to `GET` by user agents; `307`/`308` guarantee the method and body are preserved.

| Code | Name | Permanent? | Method preserved? | Cacheable |
|------|------|-----------|-------------------|-----------|
| `300` | Multiple Choices | — | — | — |
| `301` | Moved Permanently | ✅ | ❌ (may become GET) | ✅ by default |
| `302` | Found | ❌ | ❌ (may become GET) | ❌ unless `Cache-Control` says so |
| `303` | See Other | — | ✅ always becomes GET | ❌ |
| `304` | Not Modified | — | ✅ (no body) | ✅ |
| `307` | Temporary Redirect | ❌ | ✅ | ❌ |
| `308` | Permanent Redirect | ✅ | ✅ | ✅ |

### Practical guidance

- **`301` vs `302`**: meaning is "permanent" vs "temporary". Permanent ones are
  cached aggressively (and sometimes *forever*) by browsers — so while
  developing, use `302`/`307`. A wrong `301` is genuinely hard to undo; users
  must clear their cache.
- **`303 See Other`**: almost always `POST → 303 → GET`, the classic
  **Post/Redirect/Get** pattern that prevents duplicate submissions on refresh.
- **`307`/`308`**: use these when the method and body must survive — e.g.
  redirecting a `POST` from `http://` to `https://`. A `301` would silently turn
  the upload into a `GET` and lose the body.
- **`304 Not Modified`**: the *conditional GET* result. Client sends
  `If-None-Match`/`If-Modified-Since`; server says "your copy is current, use
  it". Saves bandwidth. Send the same `ETag`/`Cache-Control` headers, no body.
  Note `304` is a *success* for the cache even though it's a `3xx`.
- **HTTPS redirects** from `http://` should be `301` (it is permanent) — but
  consider doing the redirect **at the edge** (LB/CDN) rather than in the app,
  and put the site on the **HSTS preload list** so browsers never make the
  plaintext request at all.

### Redirect traps

- **Chains** (`A → B → C → D`): each hop is an extra RTT. Collapse them.
- **Loops**: usually a proxy passing the wrong scheme/host, or a rule that
  matches its own target → `ERR_TOO_MANY_REDIRECTS`.
- **Trailing-slash redirects** from frameworks: cheap, but make sure you don't
  redirect `/api/users/` → `/api/users` → `/api/users/` because one layer strips
  and another adds.
- **Redirect to an attacker-supplied URL** = open redirect. Only redirect to an
  allowlisted set of internal paths, never to a URL from the query string.

---

## 4xx — Client errors

The request was wrong in some way that retrying *the same request* won't fix.

| Code | Name | Use when |
|------|------|----------|
| `400` | Bad Request | Malformed syntax, bad JSON, missing required param |
| `401` | Unauthorized | **Not authenticated** — no/invalid credentials. Must include `WWW-Authenticate` |
| `403` | Forbidden | Authenticated, but **not allowed**. Or plausibly: we refuse to say |
| `404` | Not Found | No such resource — or we won't admit it exists |
| `405` | Method Not Allowed | Right URL, wrong verb. Must include `Allow` header |
| `406` | Not Acceptable | Can't produce anything matching `Accept` |
| `408` | Request Timeout | Server timed out waiting for the client's request |
| `409` | Conflict | State conflict: duplicate email, version mismatch, concurrent edit |
| `410` | Gone | Permanently removed; clients should drop it (unlike `404`) |
| `411` | Length Required | `Content-Length` missing where required |
| `412` | Precondition Failed | `If-Match` / `If-Unmodified-Since` failed (optimistic locking) |
| `413` | Payload Too Large | Body exceeds limit (renamed from "Request Entity Too Large") |
| `414` | URI Too Long | Query string/path too long (often a redirect loop!) |
| `415` | Unsupported Media Type | Wrong `Content-Type` for this endpoint |
| `416` | Range Not Satisfiable | Requested byte range invalid |
| `417` | Expectation Failed | `Expect:` header unsatisfiable |
| `418` | I'm a teapot | RFC 2324 joke — only in easter eggs |
| `422` | Unprocessable Content | Syntactically valid, semantically invalid (common in REST/JSON APIs) |
| `425` | Too Early | Replay risk on TLS 0-RTT |
| `426` | Upgrade Required | Client must switch protocol (e.g. to TLS) |
| `428` | Precondition Required | Server requires conditional requests |
| `429` | Too Many Requests | **Rate limited** — include `Retry-After` |
| `431` | Request Header Fields Too Large | Cookie/header bloat (very common: giant cookies) |
| `451` | Unavailable For Legal Reasons | Censorship/legal takedown |

### The ones people confuse

**`401` vs `403`** — the classic. `401` = "I don't know who you are"
(unauthenticated). `403` = "I know who you are; you can't do this"
(unauthorised). A common real-world nuance: many APIs return **`404` instead of
`403`** for other users' resources so you don't leak existence (enumeration).

**`400` vs `422`** — heavily convention-dependent. Rails/Django/Stripe-ish APIs
use `422` for validation failures (shape is right, values are wrong) and `400`
for unparseable requests. Whichever you pick, be **consistent** and document it.
Many modern APIs just use `400` for both; that's acceptable if deliberate.

**`404` vs `410`** — `410` says "gone forever, stop asking", which is useful for
SEO and client caching. Rarely worth the effort.

**`405` vs `404`** — if the path exists but the method doesn't, `405` plus
`Allow: GET, POST` is friendlier than `404`.

**`429` is a 4xx** but it's *your* choice to refuse; it's not a client bug. And
it must include `Retry-After` to be useful:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 30
RateLimit-Limit: 100
RateLimit-Remaining: 0
RateLimit-Reset: 30
```

**`413` and `431`** are frequently produced by the **proxy**, not your app — so
your app's error handler never sees them and your "pretty error page" never
renders. Configure limits in both places.

---

## 5xx — Server errors

The server failed, or a dependency did. Retrying may help.

| Code | Name | Meaning |
|------|------|---------|
| `500` | Internal Server Error | Unhandled exception. The catch-all — **avoid using it deliberately** |
| `501` | Not Implemented | Method/protocol unsupported by *this server* |
| `502` | Bad Gateway | Proxy got an **invalid response** from upstream (crash, reset, garbage) |
| `503` | Service Unavailable | Overloaded / in maintenance. Include `Retry-After` |
| `504` | Gateway Timeout | Proxy's upstream didn't respond in time |
| `505` | HTTP Version Not Supported | |
| `507` | Insufficient Storage | WebDAV |
| `508` | Loop Detected | WebDAV |

### `500` vs `502` vs `503` vs `504` — who reports what

This distinction tells you *where* in the chain the failure is:

```
Client → [edge/CDN] → [load balancer] → [app server] → [DB/queue]
```

- **`502 Bad Gateway`** — emitted by the *proxy* when the upstream connection
  failed or returned something unparseable. The app is down, crashed mid-response,
  or the protocol was wrong (HTTP sent to a TLS port). The app's own logs may show
  **nothing**, which is the tell.
- **`503`** — emitted by the component that is deliberately shedding load:
  maintenance mode, circuit breaker open, no healthy upstreams, queue full.
  Semantically "try again later", so `Retry-After` is appropriate.
- **`504`** — proxy waited too long on upstream. Means: upstream *slow*, not
  *dead*. Look at DB latency and p99, not crashes.
- **`500`** — the app itself threw. Look at app logs/traces.

### `500` is a failure, not a validation strategy

Returning `500` for bad input is a signal bug: it will (a) trigger alerts,
(b) be retried by clients, (c) be invisible to the user as "you did something
wrong". Validation problems are `4xx`.

### Retry semantics

- Retryable: network errors, `502`, `503`, `504`, `429` (after `Retry-After`).
- Not retryable: `400`, `401`, `403`, `404`, `409`*, `422` — retrying identical
  input gives the identical result, and hammering auth endpoints gets you banned.
- `408` is retryable in principle but often indicates the client is too slow.
- **Retries amplify load.** Exponential backoff + jitter + a retry budget +
  circuit breakers. And only for idempotent requests (or with an idempotency key).

---

## Non-standard codes you'll meet in the wild

- **`420`** — "Enhance Your Calm" (early Twitter), also Cloudflare's "rate
  limited". Not in any RFC.
- **`444`** — Nginx: close the connection with no response. Not HTTP.
- **`499`** — Nginx: **the client closed the request** before the server
  responded. Appears constantly in logs and means *the user gave up or navigated
  away*, not a server error. Frequently mistaken for a bug.
- **`520`–`527`** — Cloudflare: unknown error, web server down, connection timed
  out, origin TLS errors, etc. Read Cloudflare's docs; they're specific.
- **`599`** — sometimes used by proxies for "network connect timeout".

---

## Choosing a code: decision flow

```
Did the request succeed?
├─ Yes, did I create a resource?        → 201 (+ Location)
│        did I only queue work?          → 202
│        is there nothing to return?     → 204
│        otherwise                       → 200
└─ No
   ├─ Is it the client's fault?
   │   ├─ Can't parse / missing params  → 400
   │   ├─ Not authenticated             → 401
   │   ├─ Authenticated but not allowed → 403
   │   ├─ No such resource              → 404
   │   ├─ Right path, wrong method      → 405 (+ Allow)
   │   ├─ Conflicts with current state  → 409
   │   ├─ Semantically invalid values   → 422
   │   ├─ Too many requests             → 429 (+ Retry-After)
   │   └─ Wrong content type / too big  → 415 / 413
   └─ Is it our fault?
       ├─ We threw / logic bug          → 500
       ├─ We're overloaded / draining   → 503 (+ Retry-After)
       └─ (502/504 come from the proxy, not you)
```

## Status codes and caching/behaviour side effects

Some codes have built-in caching behaviour you must not fight:

| Code | Cacheable by default? |
|------|----------------------|
| `200`, `203`, `204`, `206`, `300`, `301`, `308`, `404`, `405`, `410`, `414` | Yes (heuristic / per spec) |
| `302`, `307` | No (unless explicit headers) |
| `304` | Revalidates the stored response |
| `500`, `502`, `503`, `504` | No |

Also: **`4xx`/`5xx` responses are still cacheable only if they include explicit
freshness info** — but many CDNs cache `404`s and you should know whether yours
does before you "fix" a missing page.

## Testing and observing them

```bash
# Just the code
curl -s -o /dev/null -w '%{http_code}\n' https://example.com/does-not-exist

# Code + key headers
curl -s -o /dev/null -D - https://example.com/ | head -5

# Assert in a test / CI script
test "$(curl -s -o /dev/null -w '%{http_code}' https://example.com/health)" = "200" || exit 1

# Conditional request → expect 304
curl -sI -H 'If-None-Match: "abc"' https://example.com/

# Rate limit → expect 429 with Retry-After
for i in $(seq 1 200); do curl -s -o /dev/null -w '%{http_code} ' https://api.example.com/ping; done; echo
```

In production: **alert on 5xx rate, not on 4xx**. A dashboard where `404`s page
someone is a dashboard nobody trusts.
