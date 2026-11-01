# `node:http` — A Raw HTTP Server ⭐

Everything above `node:http` — Express, Fastify, Koa, Nest — is this module plus a
router and some conveniences. Knowing the raw API means you can read framework
source, debug "headers already sent", write a tiny service with zero
dependencies, and understand exactly where a proxy or framework has interfered.

Both sides are here: serving requests and making them.

## 1. The smallest server

```js
import http from 'node:http';

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('hello');
});

server.listen(3000, () => console.log('http://localhost:3000'));
```

`createServer(handler)` — the handler runs once **per request**; the server stays
up. `listen` binds and starts the event loop's network polling.

```js
server.listen(3000);                    // all interfaces
server.listen(3000, '127.0.0.1');       // loopback only (safer for local dev)
server.listen(0);                       // random free port (great for tests)
server.address()                        // { address, family, port }
```

Bind to `127.0.0.1` in tests and behind a reverse proxy; `0.0.0.0` when it must be
reachable. Binding to `0.0.0.0` by accident is how internal dev servers end up
exposed.

### Port collisions

```js
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('port 3000 is taken — another instance running?');
    process.exit(1);
  }
  throw err;
});
```

Verified: a second `listen` on an occupied port emits `error` with
`code: 'EADDRINUSE'`. **Unhandled, this crashes the process** — and on a
restart-loop it looks like "the app randomly dies at boot".

## 2. The request object

```js
server = http.createServer((req, res) => {
  req.method        // 'GET' | 'POST' | …
  req.url           // '/users/42?tab=posts'  ← PATH ONLY, no scheme or host!
  req.headers       // lower-cased keys: { host, 'user-agent', accept, … }
  req.httpVersion   // '1.1'
  req.socket.remoteAddress   // peer IP (may be a proxy — see §9)
  req.complete      // has the request fully arrived
});
```

Three facts that cause most raw-`http` bugs:

1. **`req.url` is not a full URL.** No scheme, no host — just path + query. You
   need a base to parse it:
   ```js
   const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
   ```
2. **Header names are lower-cased** (`req.headers['content-type']`, never
   `Content-Type`). Lookups are case-insensitive only because of that normalisation.
3. **Headers can be `string | string[]`.** `set-cookie` and repeated headers arrive
   as an array; treating them as strings produces `"a,b"` where you wanted both.

## 3. The response object

```js
res.statusCode = 201;                             // set the code
res.setHeader('content-type', 'application/json');// add a header
res.writeHead(201, { 'content-type': 'application/json' });  // code + headers at once
res.write('partial');                             // stream part of the body
res.end('{"ok":true}');                           // finish

res.headersSent                                   // true once headers are flushed
res.getHeader('content-type')
res.removeHeader('cache-control')
res.setTimeout(ms, cb)                            // per-response timeout
```

`writeHead` returns `res`, so this works (verified — the 400 came back correctly):

```js
res.writeHead(400).end('bad request');
```

### Content-Length vs chunked

If you set `content-length`, Node sends it and closes the body at that byte count.
If you don't, Node uses **chunked** transfer encoding. Verified raw response:

```
HTTP/1.1 200 OK
content-type: application/json
Date: Sun, 01 Nov 2026 17:09:29 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"method":"GET","ok":true}
```

Setting `content-length` for a known-size body is better: clients can show
progress and proxies can behave predictably.

```js
const body = JSON.stringify(data);
res.writeHead(200, {
  'content-type': 'application/json; charset=utf-8',
  'content-length': Buffer.byteLength(body),      // BYTES, not characters
});
res.end(body);
```

`Buffer.byteLength` vs `body.length` matters for any non-ASCII text — emoji make
the character count smaller than the byte count, and a wrong `content-length`
truncates the response.

### "Cannot set headers after they are sent"

The single most common framework error, and its cause is always the same: a second
`writeHead`/`setHeader` after the body started. Guard it:

```js
if (res.headersSent) return;      // e.g. after a stream failed mid-flight
res.writeHead(500).end('error');
```

### Common headers you'll set by hand

```js
res.setHeader('content-type', 'application/json; charset=utf-8');
res.setHeader('cache-control', 'public, max-age=60');
res.setHeader('etag', `"${hash}"`);
res.setHeader('x-request-id', id);
res.setHeader('content-security-policy', "default-src 'self'");
res.setHeader('strict-transport-security', 'max-age=31536000; includeSubDomains');
```

**Never interpolate unvalidated input into a header value** — `\r\n` in a header
value is request/response splitting (Node rejects invalid characters, but don't
rely on that for values you echo back).

## 4. Reading the body

The body is a **stream**; there is no `req.body`. You must read and decode it.

```js
async function readBody(req, limit = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const err = new Error('payload too large');
      err.statusCode = 413;
      err.code = 'LIMIT';
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}
```

Then:

```js
const raw = await readBody(req);
let data;
try {
  data = raw ? JSON.parse(raw) : {};
} catch (err) {
  res.writeHead(400, { 'content-type': 'application/json' });
  return res.end('{"error":"invalid json"}');
}
```

Rules that are not optional:

- **Always cap the size.** Without a limit, one `POST` of 10 GB exhausts memory —
  a trivial denial of service. Verify against `content-length` *and* count bytes
  as they arrive (the header can lie or be absent).
- **Only parse JSON if the content type says so.** Otherwise you're parsing
  whatever anyone sends.
- **`JSON.parse` failures are client errors (400), not 500s.**
- Streaming bodies (file uploads) should go straight to disk or another stream,
  never into a buffer.

## 5. Verified: a complete small server

```js
import http from 'node:http';

const MAX_BODY = 100 * 1024;
const routes = new Map();

routes.set('GET /health', (req, res) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ ok: true, uptime: process.uptime() }));
});

routes.set('POST /echo', async (req, res) => {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) {
      res.writeHead(413, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'payload too large' }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); }
  catch { return res.writeHead(400).end('{"error":"invalid json"}'); }

  res.writeHead(201, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ received: body }));
});

const server = http.createServer((req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  const handler = routes.get(`${req.method} ${pathname}`);
  if (!handler) {
    res.writeHead(404, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ error: 'not found' }));
  }
  Promise.resolve(handler(req, res)).catch((err) => {
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'internal' }));
  });
});

server.listen(3460, '127.0.0.1');
```

Observed with `curl`:

```
GET  /health        → 200 {"ok":true,"uptime":0.81}
POST /echo {"a":1}  → 201 {"received":{"a":1}}
POST /echo not json → 400
POST /echo 200 KB   → 413
GET  /nope          → 404
```

Note the pieces a framework would give you: the `Map` router, the error-to-status
mapping, the body parser with a limit, and the `Promise.resolve(...).catch` that
keeps an async handler's rejection from becoming an unhandled rejection.

## 6. Timeouts — the defaults, and why they matter

Verified on a fresh server:

```
server.requestTimeout  : 300000   (5 minutes)
server.headersTimeout  :  60000   (60 seconds)
server.keepAliveTimeout:   5000   (5 seconds)
```

They exist to stop slow clients holding connections (slowloris). Tune them for
your traffic:

```js
server.requestTimeout = 30_000;       // whole request must arrive within 30s
server.headersTimeout = 10_000;       // headers within 10s
server.keepAliveTimeout = 65_000;     // keep-alive idle timeout
server.headersTimeout = Math.max(server.headersTimeout, 1000);
```

**`keepAliveTimeout` is where the classic `502`s come from.** If your Node server's
keep-alive timeout is *shorter* than the load balancer's idle timeout, the LB
reuses a connection Node has just closed → sporadic 502/ECONNRESET for real users,
invisible in tests. Rule: `lb idle timeout < node keepAliveTimeout` (e.g. ALB 60 s,
Node 65–75 s).

Also worth setting:

```js
server.maxRequestsPerSocket = 1000;   // recycle long-lived connections
server.timeout = 0;                   // socket inactivity (0 = disabled; use the above)
```

## 7. Graceful shutdown

```js
process.on('SIGTERM', () => {
  server.close((err) => {                 // stop accepting NEW connections
    if (err) { console.error(err); process.exit(1); }
    process.exit(0);                       // only after in-flight requests finish
  });
  server.closeIdleConnections();           // drop idle keep-alive sockets now
  setTimeout(() => {
    server.closeAllConnections();          // force the stragglers
    process.exit(1);
  }, 10_000).unref();
});
```

- `close()` alone waits for keep-alive connections to go idle — which can be the
  full `keepAliveTimeout`, and your orchestrator may `SIGKILL` you first.
- `closeIdleConnections()` (Node 18.2+) immediately closes connections with no
  in-flight request. This is what makes shutdown fast.
- `closeAllConnections()` is the hammer for a hard deadline.
- Verified: `server.close()` fires its callback cleanly once connections are done.

## 8. The client side

```js
import http from 'node:http';

const req = http.request(
  { host: '127.0.0.1', port: 3460, path: '/', method: 'GET', headers: { 'x-test': '1' } },
  (res) => {
    let body = '';
    res.setEncoding('utf8');
    res.on('data', (c) => (body += c));
    res.on('end', () => console.log(res.statusCode, body, res.httpVersion));
  }
);

req.on('error', (err) => console.error('request failed', err.code));
req.write('body if any');
req.end();
```

Verified: `200 pong | httpVersion: 1.1`.

`http.get(url, cb)` is `http.request` with the method set and `end()` called for
you.

### Agents and connection reuse

```js
import { Agent } from 'node:http';

const agent = new Agent({ keepAlive: true, maxSockets: 50, maxFreeSockets: 10 });
http.request({ host, port, path, agent }, cb);

http.globalAgent.keepAlive;    // TRUE in Node 19+ (was false before)
http.globalAgent.maxSockets;   // Infinity by default
```

That changed in Node 19: the **global agent enables keep-alive by default** now.
It means fewer TCP/TLS handshakes — but it also means sockets stay open, and a
service that used to exit immediately may now hang on shutdown until idle sockets
time out. Explicit agents still matter for controlling `maxSockets` per upstream.

### `https`

```js
import https from 'node:https';
https.request({ hostname: 'example.com', path: '/', method: 'GET' }, cb);
```

Same API, plus TLS options (`ca`, `cert`, `key`, `rejectUnauthorized`,
`servername` for SNI). For most client work today, prefer `fetch` (built on
undici, with connection pooling and `AbortSignal` support) and keep `http`/`https`
for servers or when you need raw socket control.

## 9. Security checklist for a raw server

| Risk | Mitigation |
|---|---|
| Unbounded body → OOM | cap bytes while streaming; reject early on `content-length` |
| Slowloris | keep `headersTimeout`/`requestTimeout` low |
| Header injection | never echo input into headers; strip `\r\n` |
| Request smuggling | don't trust both `content-length` and `transfer-encoding`; put a strict proxy in front (Nginx, HAProxy) |
| Spoofed client IP | only trust `x-forwarded-for` from known proxies |
| Host header attacks | validate `host` against an allowlist if you generate URLs from it |
| Memory leak on big responses | stream large payloads instead of buffering |
| Crash on malformed input | `try/catch` around parsing; catch handler rejections |
| Missing TLS | terminate TLS at a proxy, or use `https.createServer` with real certs |

Two practical notes:

```js
// Don't log or trust raw headers wholesale — they're attacker-controlled
// and can be huge or misleading.
const ua = String(req.headers['user-agent'] ?? '').slice(0, 200);
```

And for HTTP/2: `http2.createSecureServer()` gives you multiplexing, but the API
differs substantially (streams, not req/res). In practice you terminate HTTP/2 at
the proxy/CDN and keep the app on HTTP/1.1.

## 10. Raw `http` vs a framework

**Write it raw when:** you need one or two endpoints, a webhook receiver, a health
probe, an internal sidecar proxy, or zero dependencies. Also when you're learning —
this module is the whole substrate.

**Use a framework when:** you need routing with parameters, middleware, validation,
error mapping, and content negotiation. Reimplementing those is how you ship a bug.

Rough size check for the server in §5: ~40 lines with a router, body parsing, a
size limit, error mapping, and 404s. Express would be ~10 lines and better tested.
Choose deliberately, not out of fear of either.

## 11. Reference

```js
// Server
const server = http.createServer(handler)      // handler(req, res) per request
server.listen(port[, host][, cb])              // 'listening' event
server.address()                               // { address, family, port }
server.close([cb])                             // stop accepting new conns
server.closeIdleConnections()                  // Node 18.2+
server.closeAllConnections()
server.on('error')                             // EADDRINUSE etc.
server.requestTimeout / headersTimeout / keepAliveTimeout / maxRequestsPerSocket

// Request
req.method  req.url  req.headers  req.httpVersion  req.socket.remoteAddress
for await (const chunk of req) { }              // body

// Response
res.statusCode = 200
res.setHeader(name, value) / res.writeHead(code, headers)
res.write(chunk) / res.end([body])
res.headersSent
res.setHeader('content-length', Buffer.byteLength(body))

// Client
http.request(options[, cb])  http.get(url[, cb])
new http.Agent({ keepAlive, maxSockets })
https.request / https.get
```
