# Third-party middleware (cors, morgan, helmet)

Three packages that go in almost every production Express app. They're ordinary
middleware — same signature, same ordering rules — but they encode domain knowledge
you don't want to rewrite.

```bash
npm install cors morgan helmet
```

> Verified on cors **2.8.6**, morgan **1.12.1**, helmet **8.3.0**, Express 5.3.0.
> Header values quoted below are the real ones.

## 1. `cors` — who's allowed to call this API from a browser

CORS is a **browser** rule: the server sends headers, the browser decides whether to
let JavaScript read the response. `curl` ignores CORS entirely, which is why "it
works in Postman".

```js
const cors = require('cors');
app.use(cors());                       // Access-Control-Allow-Origin: *
```

```console
$ curl -i -H 'Origin: https://evil.example' http://localhost:3484/data
HTTP/1.1 200 OK
Access-Control-Allow-Origin: *
```

### What `cors()` does without arguments

| Header | Value |
|---|---|
| `Access-Control-Allow-Origin` | `*` |
| Preflight response | `204` (verified) |
| `Access-Control-Allow-Methods` | `GET,HEAD,PUT,PATCH,POST,DELETE` |
| `Access-Control-Allow-Headers` | echoed from `Access-Control-Request-Headers` |
| `Vary` | `Access-Control-Request-Headers` |

The preflight is handled for you:

```console
$ curl -i -X OPTIONS -H 'Origin: https://x.example' \
       -H 'Access-Control-Request-Method: POST' \
       -H 'Access-Control-Request-Headers: content-type' http://localhost:3484/data
HTTP/1.1 204 No Content
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE
Vary: Access-Control-Request-Headers
Access-Control-Allow-Headers: content-type
```

Note this bypasses the auto-generated `OPTIONS` response from the router — and, more
importantly, **it fires before your catch-all 404**, which is the usual reason a
preflight suddenly starts failing
([Routing → HTTP methods](../10-routing/01-http-methods.md) §4).

### Restricting origins

```js
const corsOptions = {
  origin: ['https://app.example.com', 'https://admin.example.com'],
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,               // needed for cookies / Authorization on cross-site
  maxAge: 600,                     // cache the preflight for 10 minutes
  exposedHeaders: ['x-total-count'],
};

app.use(cors(corsOptions));
```

Verified behaviour of an **array** origin — the header is only sent for allowed
callers:

```console
allowed origin    → Access-Control-Allow-Origin: https://good.example   (1 header)
disallowed origin → (no Access-Control-Allow-Origin header at all)      (0 headers)
```

**Careful with a plain string.** `origin: 'https://app.example.com'` always sends that
value, whatever `Origin` the request came with — verified with a hostile origin:

```console
$ curl -i -H 'Origin: https://evil.example' http://localhost:3484/restricted
Access-Control-Allow-Origin: https://app.example.com
Access-Control-Allow-Credentials: true
```

That's still safe (the browser compares the header to its own origin and blocks the
mismatch), but it's confusing when you test with `curl` and see a header you think
shouldn't be there. Use an **array** or a **function** when you want the server to
stay silent for unknown origins.

`origin: true` reflects whatever the caller sent — verified:

```console
$ curl -i -H 'Origin: https://whatever.example' http://localhost:3485/reflect
Access-Control-Allow-Origin: https://whatever.example
Access-Control-Allow-Credentials: true
```

That's effectively `*` with credentials support. Fine for a public API that uses
cookies to identify but not to authorise; dangerous if you correlate cookies with
permissions.

### `credentials: true` and the wildcard

The spec forbids `Access-Control-Allow-Origin: *` together with credentials. So:

```js
app.use(cors({ origin: 'https://app.example.com', credentials: true }));
```

…not `origin: '*'`. If you need many origins with credentials, use a function:

```js
const allowlist = new Set(['https://app.example.com', 'https://admin.example.com']);

app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin || allowlist.has(origin)) return callback(null, true);
    callback(null, false);            // no CORS headers for this origin
  },
}));
```

`!origin` matters: same-origin requests and server-to-server calls send no `Origin`
header and shouldn't be rejected.

### Per-route CORS

```js
app.get('/public', cors(), handler);                                  // open
app.get('/private', cors({ origin: 'https://app.example.com', credentials: true }), handler);
```

Route-level `cors()` **overrides** the global one for that route — verified: a global
`cors()` plus a route-level `cors({origin: …, credentials: true})` produced the
route-level headers. Don't mount both unless you mean it; duplicated CORS headers are
a classic bug.

### The preflight-only mount

```js
app.options('/*splat', cors());       // Express 5 wildcard syntax
```

Useful when preflights must succeed for routes that only accept `GET`/`POST`, and when
your own catch-all 404 would otherwise swallow them.

## 2. `morgan` — request logging

```js
const morgan = require('morgan');
app.use(morgan('dev'));
```

```console
GET /data 200 2.410 ms - 11
OPTIONS /data 204 0.435 ms - 0
GET /restricted 200 0.646 ms - 15
```

`dev` is coloured and terse: method, path, status, time, size.

For production, `combined` is the Common Log Format most log processors understand:

```console
::ffff:127.0.0.1 - - [01/Nov/2026:17:41:37 +0000] "GET /data HTTP/1.1" 200 8 "-" "curl/7.88.1"
```

Predefined formats: `combined`, `common`, `dev`, `short`, `tiny`, and `:method :url`
style custom strings.

```js
app.use(morgan(':method :url :status :res[content-length] - :response-time ms'));
```

### Custom tokens

```js
morgan.token('id', (req) => req.id);              // set by your request-id middleware
morgan.token('user', (req) => req.user?.id ?? '-');

app.use(morgan(':id :user :method :url :status :response-time ms'));
```

Order matters: the request-id middleware must be mounted **before** morgan, or the
token is `undefined` on every line.

### Skipping noise

```js
app.use(morgan('dev', {
  skip: (req, res) => req.path === '/health' || res.statusCode < 400,
}));
```

Two practical notes:

- Morgan logs on `res.on('finish')` internally, so it captures the **final** status
  and size — including responses produced by error handlers mounted after it.
- It writes to stdout by default. In containers, that's what you want (the runtime
  collects it); for files use `morgan(format, { stream: fs.createWriteStream(…) })`.

## 3. `helmet` — security headers

```js
const helmet = require('helmet');
app.use(helmet());
```

One line, eleven headers. Verified output:

```
Content-Security-Policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;
  form-action 'self';frame-ancestors 'self';img-src 'self' data:;object-src 'none';
  script-src 'self';script-src-attr 'none';style-src 'self' https: 'unsafe-inline';
  upgrade-insecure-requests
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Origin-Agent-Cluster: ?1
Referrer-Policy: no-referrer
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
X-DNS-Prefetch-Control: off
X-Download-Options: noopen
X-Frame-Options: SAMEORIGIN
X-Permitted-Cross-Domain-Policies: none
X-XSS-Protection: 0
```

What each one buys you:

| Header | Blocks |
|---|---|
| `Content-Security-Policy` | injected scripts; XSS impact |
| `Strict-Transport-Security` | protocol downgrade to http (after first visit) |
| `X-Frame-Options` (and CSP `frame-ancestors`) | clickjacking |
| `X-Content-Type-Options: nosniff` | MIME-sniffing a `.png` as a script |
| `Referrer-Policy` | leaking URLs to third parties |
| `Cross-Origin-*-Policy` | cross-origin data leaks (Spectre-era isolation) |
| `X-XSS-Protection: 0` | the *broken* legacy filter — off deliberately |

### When the defaults break something

CSP is the usual casualty: a page loading a CDN script or inline `<script>` will
break. Configure it rather than deleting it:

```js
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'script-src': ["'self'", 'https://cdn.example.com'],
    },
  },
}));
```

Or disable one component (verified: CSP header disappears, the other 6+ remain):

```js
app.use(helmet({ contentSecurityPolicy: false }));
```

`Strict-Transport-Security` on a local http server is harmless (browsers ignore it
over plain http), but it's sticky: once a browser sees HSTS for a domain, it refuses
http for `max-age`. Don't ship it to a domain you still serve over http.

## 4. Other middleware you'll meet

| Package | Purpose | Note |
|---|---|---|
| `compression` | gzip/deflate responses | mount early; skip for `text/event-stream` |
| `express-rate-limit` | per-IP/per-key limits | needs `trust proxy` behind a proxy |
| `cookie-parser` | parse `Cookie` header into `req.cookies` | Express doesn't do it natively |
| `express-session` | server-side sessions | needs a store in production |
| `multer` | `multipart/form-data` uploads | the only body type Express doesn't parse |
| `express-validator` | validation middleware | pairs nicely with route params |
| `hpp` | HTTP parameter pollution | dedupes repeated query params |
| `serve-favicon` | `/favicon.ico` | avoids a 404 per page load |

The install-and-mount ritual is identical for all of them, which is the point of the
middleware model.

## 5. Ordering these three

```js
app.use(helmet());          // headers must exist even on error responses
app.use(morgan('combined')); // log everything, including failures
app.use(cors(opts));         // needed on preflights, before routes
```

- **helmet first** so its headers are present on 404s and 500s too.
- **morgan early** so it sees the final status of every request.
- **cors before routes and before any catch-all 404** so preflights never fall into
  your 404 handler.

## 6. Pitfalls

- **Testing CORS with `curl`** — no browser, no enforcement. Use the browser's network
  tab (requests blocked by CORS appear with no response body).
- **`origin: '*'` + `credentials: true`** — spec-invalid; browsers reject the
  response. Use an explicit origin.
- **A catch-all 404 above `cors()`** — preflights get 404 and the real request never
  happens.
- **Two `cors()` mounts** producing duplicate `Access-Control-Allow-Origin` headers —
  some proxies and browsers treat duplicates as invalid.
- **Forgetting `Vary: Origin`** when the allowed origin depends on the request →
  caches serve the wrong CORS headers. `cors()` sets the other `Vary`; if you write
  your own origin function, add it.
- **morgan before the request-id middleware** → `:id` is `undefined`.
- **Logging in production with `dev` format** → coloured, unparseable lines.
- **Disabling all of helmet** because CSP broke a page → you lose HSTS, nosniff, and
  the rest. Disable the one directive.

## 7. Cheat sheet

```js
app.use(helmet());                                     // 11 headers
app.use(helmet({ contentSecurityPolicy: false }));     // drop CSP only
app.use(morgan('dev'));                                // coloured, for dev
app.use(morgan('combined'));                           // CLF, for prod
app.use(morgan('tiny', { skip: (req) => req.path === '/health' }));
morgan.token('id', (req) => req.id);

app.use(cors());                                       // ACAO: *
app.use(cors({ origin: ['https://a.example'], credentials: true }));
app.options('/*splat', cors());                        // express 5 preflight catch-all
```

```
cors → browser-enforced, before routes and before the 404
helmet → first, so error responses carry the headers too
morgan → after request-id, before routes
```
