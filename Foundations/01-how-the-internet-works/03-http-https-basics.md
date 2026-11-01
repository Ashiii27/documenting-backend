# HTTP / HTTPS Basics

HTTP is a **text-based, request/response, stateless** application protocol. The
"stateless" part is the important one: between two requests, the server is
obliged to remember nothing. Every illusion of a "logged-in session" is built on
top with cookies, tokens, or a server-side store.

## 1. Message anatomy

### Request

```
GET /users/42?tab=posts HTTP/1.1        ← request line: METHOD SP TARGET SP VERSION
Host: api.example.com                   ← headers (case-insensitive names)
Accept: application/json
Accept-Encoding: gzip, br
Authorization: Bearer eyJhbGciOi…
Content-Type: application/json
Content-Length: 27
                                        ← blank line: end of headers
{"tab":"posts","x":1}                   ← optional body
```

### Response

```
HTTP/1.1 200 OK                         ← status line: VERSION SP CODE SP REASON
Content-Type: application/json
Content-Length: 84
Cache-Control: private, max-age=60
ETag: "a1b2c3"
                                        ← blank line
{"id":42,"name":"Ada","tab":"posts"}     ← optional body
```

Rules worth memorising:

- Line endings are **CRLF** (`\r\n`), which is why header-injection attacks care
  about `\r\n` in user input.
- Header names are case-insensitive; values generally are not (except where the
  spec says so, e.g. `Content-Type` parameters, method names, which are
  case-sensitive).
- `Host` is mandatory in HTTP/1.1 — it's what makes virtual hosting possible
  (one IP, many domains).
- A request with no body needs no `Content-Length`. A `GET` **can** technically
  have a body, but don't — proxies and servers disagree about it.

## 2. Methods (verbs)

| Method | Safe | Idempotent | Has body | Typical use |
|--------|------|-----------|----------|-------------|
| `GET` | ✅ | ✅ | no | Read a resource; cacheable |
| `HEAD` | ✅ | ✅ | no | Headers only — existence, size, freshness checks |
| `POST` | ❌ | ❌ | yes | Create, or any non-idempotent action |
| `PUT` | ❌ | ✅ | yes | Full replace at a known URI |
| `PATCH` | ❌ | ❌* | yes | Partial update |
| `DELETE` | ❌ | ✅ | rarely | Remove |
| `OPTIONS` | ✅ | ✅ | no | Capabilities; CORS preflight |

- **Safe** = read-only, no intended state change. Crawlers and prefetchers may
  fire safe requests freely.
- **Idempotent** = N identical calls have the same effect as one. This is what
  makes automatic retries safe: retrying `PUT`/`DELETE` is fine; retrying `POST`
  can create duplicates.
- `PATCH` is *not* idempotent in general (e.g. "increment counter", or JSON Patch
  `add` to an array). It can be idempotent depending on the patch semantics — say
  "not guaranteed" in an interview.

**Don't** invent verbs, and don't tunnel actions through `GET`
(`/deleteUser?id=3`) — prefetchers, crawlers, and browser history will happily
trigger it.

## 3. Headers you must know

### Request
- `Host` — target authority (required in 1.1).
- `Authorization` — credentials: `Bearer <jwt>`, `Basic base64(user:pass)`.
- `Accept` / `Accept-Encoding` / `Accept-Language` — **content negotiation**.
- `Content-Type` — media type of the *body you're sending*.
- `Cookie` — opaque blob the browser replays automatically.
- `If-None-Match` / `If-Modified-Since` — conditional GET for caching.
- `Origin` / `Referer` — where the request came from (CSRF defence / analytics).
- `User-Agent`, `X-Forwarded-For`, `X-Request-Id` — tracing and forwarding.

### Response
- `Content-Type: application/json; charset=utf-8` — how to interpret the body.
  Get this wrong and clients parse garbage.
- `Content-Length` vs `Transfer-Encoding: chunked` — how to find the end of the
  body.
- `Cache-Control` — the real caching contract: `max-age`, `no-store`,
  `no-cache`, `private`, `public`, `s-maxage`, `stale-while-revalidate`.
- `ETag` / `Last-Modified` — validators for conditional requests.
- `Set-Cookie` — with `HttpOnly`, `Secure`, `SameSite` attributes.
- `Location` — for `201` and `3xx`.
- `Vary` — which headers change the representation (critical for caching
  correctness, e.g. `Vary: Accept-Encoding, Authorization`).
- Security headers: `Strict-Transport-Security`, `Content-Security-Policy`,
  `X-Content-Type-Options: nosniff`, `X-Frame-Options`/`frame-ancestors`.
- `Access-Control-Allow-Origin` etc. — CORS is **response** headers only; the
  browser enforces it, servers just describe what they permit.

### Custom headers
`X-` prefixed headers used to be the convention for non-standard ones. RFC 6648
deprecated that advice, but the ecosystem is full of them (`X-Request-Id`,
`X-RateLimit-Remaining`). Avoid `X-Forwarded-*` confusion by using the
`Forwarded` header where possible — in practice everyone uses `X-Forwarded-For`.

## 4. HTTP versions

| Version | Transport | Key trait | Gotcha |
|---------|-----------|-----------|--------|
| **1.0** | TCP | New connection per request | Huge handshake cost |
| **1.1** | TCP | `keep-alive`, `Host`, chunked encoding | **Head-of-line blocking** at the HTTP layer |
| **2** | TCP | Binary framing, multiplexing, HPACK header compression, server push (dead) | Still HoL blocking at **TCP** level |
| **3** | QUIC (UDP) | Per-stream loss recovery, 0/1-RTT handshake, encrypted by default | UDP sometimes blocked by networks |

- **1.1 head-of-line blocking** is why websites used to domain-shard: browsers cap
  ~6 connections per origin, so you spread assets over `static1.`, `static2.`.
  HTTP/2 multiplexing made that anti-pattern actively harmful (it kills
  connection reuse).
- **HTTP/2** needs TLS in practice (ALPN negotiates `h2`); the spec allows
  cleartext `h2c` but browsers won't.
- **HTTP/3** over QUIC: because streams are independent, one lost packet only
  stalls its own stream, not the whole connection.

Nothing about your *application* should change across these versions — that's
the point of layering. But operational characteristics do: keep-alive timeouts,
proxy support, and connection-count assumptions.

## 5. HTTPS = HTTP + TLS

HTTPS is not a different protocol. It's HTTP carried inside a TLS channel.

```
HTTP message  →  TLS record encryption  →  TCP  →  IP
```

What TLS gives you (the three properties, be precise):

1. **Confidentiality** — the bytes are unreadable to anyone on the path
   (your ISP, café Wi-Fi, the intermediate routers).
2. **Integrity** — tampering is detected; the connection breaks instead of
   silently serving modified content.
3. **Authenticity** — the server proved control of a private key for a
   certificate matching the hostname, vouched for by a CA. This is what stops
   someone transparently proxying `bank.com`.

What HTTPS does **not** give you: protection from a compromised server, from
malicious JS on the page, or from the server logging your data. It protects the
*wire*, not the endpoints.

### Certificate specifics
- **Chain**: leaf (your domain) ← intermediate ← root (in the client's trust
  store). Servers must send the intermediate — a missing intermediate is the
  classic "works in curl, fails in browsers/Android" bug.
- **Validation**: hostname (SAN), validity dates, chain trust, and revocation via
  CRL/OCSP (or the newer, shorter-lived-cert + industry logs approach).
- **Let's Encrypt** made short-lived, free, auto-renewed certs the norm;
  **ACME** `http-01`/`dns-01` challenges are how renewal is automated.
- **TLS termination** usually happens at the load balancer/CDN, meaning the hop
  from LB to app server is plaintext unless you re-encrypt (mTLS or just TLS
  again). Know where your plaintext lives.
- **mTLS** (mutual TLS) additionally requires the *client* to present a cert —
  used for service-to-service auth.

### Cost of HTTPS
TLS 1.3 is ~1 RTT (0 on resumption). Session resumption, OCSP stapling, and
`ssl_session_cache` keep it cheap. The historical "HTTPS is too slow" belief is
obsolete; modern hardware does AES in instructions.

## 6. Statelessness and how sessions are faked

HTTP has no concept of "you". Mechanisms to attach identity:

| Approach | Where state lives | Trade-off |
|----------|-------------------|-----------|
| Cookie + server session | Server (memory/Redis) | Revocable, fast; needs shared store |
| Signed cookie | Client (tamper-evident) | Stateless; size limits, hard to revoke |
| JWT in `Authorization` | Client (self-contained) | Stateless, cross-domain; revocation and size issues |
| Basic auth | Every request | Simple; credentials on every hop (needs TLS) |
| API key | Every request | Simple; leaks are long-lived |

Cookie attributes you should always set on a session cookie:

```
Set-Cookie: session=abc123; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600
```

- `HttpOnly` — invisible to JS, blunts XSS token theft.
- `Secure` — never sent over plaintext HTTP.
- `SameSite=Lax|Strict` — the main CSRF defence for modern browsers.

## 7. Proving it locally

```bash
# Full verbose exchange, including TLS details
curl -v https://example.com/

# Force HTTP/1.1 vs HTTP/2 vs HTTP/3 and compare
curl --http1.1 -sI https://example.com/
curl --http2   -sI https://example.com/
curl --http3   -sI https://example.com/    # needs curl built with HTTP/3

# Response headers only (HEAD), and the status code alone
curl -sI https://example.com/
curl -s -o /dev/null -w '%{http_code}\n' https://example.com/

# Conditional request: see 304 in action
ETAG=$(curl -sI https://example.com/ | awk -F'"' '/^etag/{print $2}')
curl -sI -H "If-None-Match: \"$ETAG\"" https://example.com/

# Inspect TLS cert + chain
openssl s_client -connect example.com:443 -servername example.com -showcerts </dev/null
```

## 8. Facts people get wrong

- `GET` requests are **not** encrypted just because you use HTTPS — they're
  encrypted *in transit*, but land in logs, proxies, and browser history.
  Never put secrets in a query string.
- `404` isn't an error for your server's health; it's a valid response.
- `200 OK` with `{"error": "..."}` inside is an abuse of the protocol — clients,
  proxies, retries, and monitoring all key off status codes.
- `Content-Type` is a *label*, not a guarantee; a client that trusts it is a
  client that can be poisoned (`X-Content-Type-Options: nosniff` helps).
- Redirects destroy `POST` bodies (`301`/`302` become `GET`) — use `307`/`308` to
  preserve method and body.
- `Connection: keep-alive` is the default in 1.1; explicitly setting it usually
  signals confusion, not optimisation.
- Anything after `#` in the URL never leaves the browser.
