# Client vs Server Model

## The core idea

The distinction is **architectural, not physical**. A *client* is the party that
**initiates** a request; a *server* is the party that **listens** for requests
and **responds**. Any process can be both — a proxy is a server to its client and
a client to its upstream.

```
┌──────────────┐     "please give me X"      ┌──────────────┐
│    Client    │ ──────────────────────────▶ │    Server    │
│ (initiates)  │ ◀────────────────────────── │  (listens)   │
└──────────────┘     "here is X / an error"  └──────────────┘
```

Consequences that matter:

- **Servers need a known address.** They bind to a fixed IP + port so clients can
  find them. Clients usually get an ephemeral port from the OS.
- **Clients can be behind NAT/firewalls** because outbound connections create
  state that lets replies back in; servers can't be, without port forwarding.
- **Servers must be always-on and concurrent**; clients are short-lived and
  single-user.
- **Trust is asymmetric.** The client cannot trust input from the network; the
  server must validate everything (a client is untrusted by definition).

## Server-side concerns the model implies

| Concern | Why the model forces it |
|---------|------------------------|
| Concurrency | Many clients at once → threads, async I/O, or processes |
| Statelessness | Any server should be able to answer any request → scale horizontally |
| Sessions | If stateless, state lives in a token/cookie or shared store |
| Backpressure | Clients can be slower than the server (slow-loris, streaming) |
| Rate limiting | One client must not consume all capacity |
| Idempotency | Clients retry — so retrying `POST` must be safe or keyed |

### Stateless vs stateful servers

**Stateless**: the server keeps no memory of you between requests. Everything
needed is in the request (e.g. a JWT). Trivially horizontally scalable; you can
add servers behind a load balancer with no coordination. Cost: bigger requests,
harder to revoke.

**Stateful**: the server remembers (in-memory session map, sticky DB connection).
Easy to reason about, hard to scale — you need sticky sessions or a shared store,
and a server restart loses state.

The pragmatic real-world pattern: **stateless app servers + a shared stateful
store** (Redis/Postgres). That gives you horizontal scale and persistence.

## Variations on the model

### 1. Peer-to-peer (P2P)
No fixed server role; peers are both client and server. BitTorrent, blockchains.
Pros: no central cost or bottleneck. Cons: discovery, NAT traversal, no
authority to appeal to.

### 2. Thin vs thick client
- **Thin client**: server renders everything (classic PHP/SSR, or a terminal).
  Easy to secure and update, more server CPU per user, more latency per
  interaction.
- **Thick client**: logic shipped to the client (SPA, mobile app). Better
  interactivity and less server load, but you now have two codebase versions, an
  API you must version, and you can't trust the client at all.

### 3. Layered servers (the real world)

```
Client
  ↓
CDN edge          (a server to the client, a client to origin)
  ↓
Load balancer     (terminates TLS, spreads load)
  ↓
Reverse proxy     (Nginx: routing, compression, caching)
  ↓
App server        (your code)
  ↓
Database / cache / queue   (servers; your app is their client)
  ↓
Third-party API            (a server to you; you are its client)
```

**Every arrow is a client→server relationship.** "The server is slow" is
meaningless until you bisect which arrow is slow.

### 4. Forward proxy vs reverse proxy
- **Forward proxy** sits in front of *clients*, on their behalf (corporate
  egress, VPN, scraping). The *server* may not know the real client.
- **Reverse proxy** sits in front of *servers*, on their behalf (Nginx,
  Cloudflare). The *client* may not know the real server.

## Protocols that bend the model

- **WebSockets**: starts as HTTP (client initiates), then upgrades to a
  **bidirectional** channel where either side can send at any time. The
  client/server asymmetry of "who speaks first" disappears, but the roles stay.
- **Server-Sent Events (SSE)**: server pushes a one-way stream to the client over
  a long-lived HTTP response. Great for live feeds, logging tails.
- **Long polling**: client asks; server holds the request open until there's
  news. A hack, still everywhere.
- **Webhooks**: round-trip inversion — your server becomes a *client* and calls
  someone else's server. This means your app needs an inbound HTTP endpoint, and
  you must verify signatures (there is no other trust anchor).
- **gRPC / message queues**: same model, different framing. With a queue the
  "server" is a broker and the reply may come minutes later or never (async).

## Design implications for backend work

1. **Never trust the client.** Validate types, ranges, and *authorisation* on the
   server. Hiding a button is UX, not security.
2. **Assume retries.** Networks and clients retry; make non-idempotent endpoints
   idempotent with a key.
3. **Set timeouts on every outbound call.** The client→server asymmetry means a
   hanging dependency hangs you; without timeouts one slow service exhausts your
   connection pool.
4. **Fail closed on auth, fail open on non-critical enrichment.** A recommendation
   service being down shouldn't break login.
5. **Version your API** once clients you can't redeploy exist (mobile apps are
   forever).
6. **Serve the client's real constraints**: mobile clients care about payload
   size and request count far more than servers do.

## Mental checks

- *Who initiates?* If you can't answer, you can't reason about firewalls.
- *Where is the state?* Determines whether you can scale by adding servers.
- *How many hops?* Each hop is latency + a failure mode + a place headers get
  rewritten (`X-Forwarded-For`, `Host`, `X-Forwarded-Proto`).
