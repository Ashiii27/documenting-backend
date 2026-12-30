# What Happens When You Type a URL

> The single most-asked "fundamentals" interview question, because the answer
> touches DNS, TCP, TLS, HTTP, the OS, and the browser — all at once.

Take `https://api.example.com:443/users/42?tab=posts#top`

Here is the whole trip. The numbers match the steps below.

```mermaid
sequenceDiagram
  participant B as Browser
  participant D as DNS
  participant S as Server
  Note over B: 0. split the URL into parts<br/>1. already in the cache?
  B->>D: 2. where is api.example.com?
  D-->>B: 203.0.113.10
  B->>S: 3. TCP: can we talk?
  S-->>B: yes
  B->>S: 4. TLS: prove who you are
  S-->>B: certificate, then everything is encrypted
  B->>S: 5. GET /users/42?tab=posts
  Note over S: 6. proxy, app, database
  S-->>B: 7. 200 OK and the data
  Note over B: 8. read it and draw the page
```

## Step 0 — Parse the URL

A URL is a structured string, not a location on a disk.

| Part | Value | Meaning |
|------|-------|---------|
| Scheme | `https` | Which protocol to speak; also implies default port 443 |
| Host | `api.example.com` | Name that must be resolved to an IP |
| Port | `443` | Explicit here, but often omitted and defaulted by scheme |
| Path | `/users/42` | The resource identifier, interpreted by the *server* |
| Query | `?tab=posts` | Parameters, interpreted by the *application* |
| Fragment | `#top` | **Never sent to the server** — handled entirely by the client |

That last row is a classic gotcha: anything after `#` is client-side only. A
fragment declared at the end of a path is processed by the browser/router, so
server logs will never contain it.

Also note: the path is *not* a file path. `/users/42` has no obligation to map to
a file; the server decides entirely what it means.

## Step 1 — Is it in the browser cache / HSTS cache?

Before any network I/O, the browser checks:

- **HTTP cache** — a previously stored response that is still fresh (see
  `Cache-Control`, `ETag`, `Expires`). If fresh, we might be done, zero network.
- **Service Worker** — a JS proxy that can answer the request itself.
- **HSTS cache** — if the site previously sent
  `Strict-Transport-Security`, the browser *refuses* to try `http://` and
  rewrites to `https://` internally. This defends against SSL-stripping attacks.

## Step 2 — DNS resolution: name → IP

`api.example.com` is meaningless to a router; routers only forward packets to IP
addresses. So the resolver finds an `A` (IPv4 `203.0.113.10`) or `AAAA` (IPv6)
record. See [IP/DNS notes](./05-ip-addresses-ports-dns.md) for the full hierarchy
and record types. Layered caching means this step is usually **sub-millisecond**
(local cache) and only occasionally goes to the network.

If this step fails you get `ERR_NAME_NOT_RESOLVED` / `NXDOMAIN` — the connection
is never even attempted.

## Step 3 — TCP handshake (transport)

Now we open a socket to `203.0.113.10:443`. TCP's three-way handshake:

```
Client                              Server
  │ ──── SYN (seq=x) ───────────────▶ │   "I want to talk, my ISN is x"
  │ ◀─── SYN+ACK (seq=y, ack=x+1) ─── │   "OK, my ISN is y, ack your x"
  │ ──── ACK (ack=y+1) ─────────────▶ │   "Acknowledged"
  │                                    │   connection ESTABLISHED
```

Both sides now have acknowledged sequence numbers, which is what enables
retransmission, ordering, and flow control.

**Cost:** one round trip (RTT) *before* a single useful byte. On a 150 ms
connection that's 150 ms of pure latency. This is why connection reuse
(keep-alive), CDNs (smaller RTT), and QUIC/HTTP3 (handshake folded into the
transport handshake) exist.

**What can break here:** nothing listening on the port → `RST` →
`ERR_CONNECTION_REFUSED` instantly. Silently dropped packets (firewall) → no
reply → timeout → `ERR_CONNECTION_TIMED_OUT`. These two errors mean *very*
different things and point at very different teams.

Also relevant: if the server is behind a NAT/load balancer, your TCP connection
terminates at the LB, not the app server.

### DNS + TCP optimisation: Happy Eyeballs

A host may have both `A` and `AAAA` records. The browser races IPv4 and IPv6
connections (slight head start for IPv6) and uses whichever answers first,
avoiding being stuck on a broken IPv6 path.

## Step 4 — TLS handshake (security)

Only for `https`. The goal: authenticate the server, agree on keys, and get an
encrypted channel before any HTTP bytes are sent.

TLS 1.3 in one round trip:

```
Client                                    Server
  │ ─ ClientHello ───────────────────────────▶ │  (supported ciphers, key share, SNI=api.example.com)
  │ ◀─ ServerHello, {Certificate}, {Finished}─ │  (chosen cipher, key share, cert chain)
  │  ↳ verify cert vs trusted CAs, hostname,   │
  │    validity, revocation                    │
  │ ─ {Finished} ────────────────────────────▶ │
  │ ◀════ encrypted application data ════════▶ │
```

Key points:

- **SNI** (`api.example.com`) is sent in plaintext so one IP can host many TLS
  sites and the server knows which cert to present. (ECH is the emerging fix.)
- **Certificate verification** checks three things: chain of trust up to a root
  CA you trust, the hostname matches (CN or SAN), and the dates are valid.
  Failure → the scary interstitial / `ERR_CERT_*`.
- **Asymmetric** crypto (RSA/ECDSA) is used only to establish keys; bulk data
  uses fast **symmetric** crypto (AES-GCM or ChaCha20-Poly1305).
- TLS 1.3 has **0-RTT resumption** for repeat visitors — data can be sent with
  the first flight, at the cost of replay risk (so only for idempotent requests).

With HTTP/3, TLS is baked into QUIC and the transport + crypto handshakes happen
together — often **1 RTT total**, or 0 on resumption.

## Step 5 — The HTTP request

Now, and only now, does the application-level request go out:

```http
GET /users/42?tab=posts HTTP/1.1
Host: api.example.com
User-Agent: Mozilla/5.0 (…)
Accept: application/json
Accept-Encoding: gzip, br
Cookie: session=abc123
```

Note what is *not* there: no `#top`, and the `Host` header duplicates information
from the URL because HTTP/1.1 needed it to route to the right virtual host.

## Step 6 — Server-side journey

Once bytes reach the server, roughly:

```
Load balancer / reverse proxy   → TLS often terminates here
        ↓
App server (Node/Django/Rails…) → routing table matches GET /users/42
        ↓
Middleware                      → logging, rate limit, auth (validate session/JWT)
        ↓
Handler / controller            → business logic
        ↓
Datastore / cache / services    → SELECT * FROM users WHERE id=42, or Redis GET
        ↓
Serialise                       → JSON, pick status code, headers
```

Each arrow is a place latency hides. A request that feels slow is usually
step-6 latency (a missing index, an N+1 query, a cold cache), not step 3.

## Step 7 — The response

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: private, max-age=60
ETag: "a1b2c3"
Content-Length: 84

{"id":42,"name":"Ada","tab":"posts"}
```

## Step 8 — Client processes it

Content sniffing by `Content-Type`, decoding (`gzip`/`br`), caching per the
headers, then rendering. If it's HTML, the browser parses it and discovers
subresources (CSS, JS, images) — **each of which repeats steps 2–7**, which is why
one page load is dozens of requests. Then JS may fire further `fetch`/XHR calls,
again repeating the cycle.

Finally the TCP connection is either kept alive for reuse or closed
(`Connection: close`).

## The whole thing as a timeline

```
parse → cache? → DNS ──┐
                       ├─ TCP handshake ──┐
                       │                  ├─ TLS handshake ──┐
                       │                  │                  ├─ HTTP req → server
                       │                  │                  │     ↓ (think)
                       │                  │                  └─ HTTP resp ←
   ◀────────────── you can only optimise each RTT ──────────────▶
```

## Practical: prove it to yourself

```bash
# 1. Resolve the name
dig api.example.com +short

# 2. Watch the TCP/TLS handshake timings in detail
curl -v -o /dev/null -s -w '\nDNS:%{time_namelookup} TCP:%{time_connect} TLS:%{time_appconnect} TTFB:%{time_starttransfer} Total:%{time_total}\n' \
  https://api.example.com/users/42

# 3. Inspect the certificate chain
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null

# 4. See raw request/response, no interpretation
printf 'GET / HTTP/1.1\r\nHost: example.com\r\nConnection: close\r\n\r\n' | nc example.com 80

# 5. See everything on the wire (needs root)
sudo tcpdump -i any -n 'tcp port 443'
```

Reading `DNS:` vs `TCP:` vs `TLS:` vs `TTFB:` from that `curl -w` line is the
fastest triage in existence: it tells you whether to page the DNS team, the
network team, or the application team.

## Common failure modes mapped to steps

| Symptom | Step | Likely cause |
|---------|------|--------------|
| `ERR_NAME_NOT_RESOLVED` | 2 | Typo, missing record, DNS outage |
| `ERR_CONNECTION_REFUSED` | 3 | Nothing listening / wrong port / app down |
| `ERR_CONNECTION_TIMED_OUT` | 3 | Firewall dropping packets silently |
| `ERR_CERT_*` | 4 | Expired cert, wrong hostname, incomplete chain |
| `ERR_SSL_PROTOCOL_ERROR` | 4 | Speaking HTTP to a TLS port |
| `301`/`308` redirect loop | 5/7 | Redirect config, proxy header mismatch |
| `502` / `504` | 6 | Upstream app crashed / too slow |
| Fast load, stale data | 1 | Aggressive caching |

## Interview checklist

Mention all of these and you'll sound like you know the stack:

1. URL parsing, fragment never sent
2. Cache + service worker check first
3. DNS hierarchy with caching
4. TCP 3-way handshake (and that it costs an RTT)
5. TLS handshake, cert validation, SNI
6. HTTP request/response, headers
7. Server-side middleware → handler → DB
8. Rendering and subresource requests
9. Keep-alive / connection reuse
10. Concrete failure modes per step
