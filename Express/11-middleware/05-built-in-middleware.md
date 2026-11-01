# Built-in middleware

Express ships with five middleware factories. They're re-exports of `body-parser` and
`serve-static`, so **you don't install anything extra** — despite what many tutorials
still say.

```js
express.json()          // application/json → req.body
express.urlencoded()    // form posts    → req.body
express.static()        // serve files from a directory
express.raw()           // any type       → Buffer (webhooks)
express.text()          // text/plain     → string
```

> Verified on Express 5.3.0 / Node v22.22.3, including the exact error payloads.

## 1. `express.json()`

```js
app.use(express.json());
```

```console
$ curl -X POST -H 'content-type: application/json' -d '{"a":1}' http://localhost:3486/late
{"body":{"a":1}}
```

### Options that matter

```js
app.use(express.json({
  limit: '1mb',                                        // default 100kb — verified
  strict: true,                                        // only objects/arrays at top level
  type: ['application/json', 'application/vnd.api+json'],
  verify: (req, res, buf) => { req.rawBody = buf; },   // raw bytes for signature checks
}));
```

| Option | Default | Notes |
|---|---|---|
| `limit` | `100kb` | verified: 150 KB → 413, 90 KB → 200 |
| `strict` | `true` | `false` also accepts `"string"`, `42`, `null` as the whole body |
| `type` | `application/json` | media types to parse; add vendor types here |
| `inflate` | `true` | `false` rejects compressed bodies |
| `verify` | — | `(req, res, buf)` before parsing — the only way to keep raw bytes |

### What it rejects, and how

Bad JSON never reaches your handler; the parser throws and Express's error path takes
over:

```console
$ curl -i -X POST -H 'content-type: application/json' -d '{"a":' http://localhost:3481/echo
HTTP/1.1 400 Bad Request
Content-Type: text/html; charset=utf-8

<pre>SyntaxError: Unexpected end of JSON input
```

```console
$ curl -X POST -H 'content-type: application/json' --data-binary @150kb.json …
413  <pre>PayloadTooLargeError: request entity too large
```

The thrown error carries machine-readable fields:

```
{ statusCode: 400, type: 'entity.parse.failed', body: '{"a":' }
{ status: 413, type: 'entity.too.large', limit: 102400, expected: 153608 }
```

Which is why one small error handler (note 07) turns ugly HTML into sane JSON:

```js
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'malformed JSON' });
  if (err.type === 'entity.too.large')    return res.status(413).json({ error: 'body too large' });
  next(err);
});
```

### Three ways to get `undefined`

Verified — all three leave `req.body` undefined in Express 5:

| Request | `req.body` |
|---|---|
| no parser mounted | `undefined` |
| parser mounted, no/other `Content-Type` | `undefined` |
| parser mounted, JSON content type, **empty** body | `undefined` |

Express 4 gave `{}` in these cases, which is why old code does `req.body.foo` and
crashes with "Cannot read properties of undefined".

## 2. `express.urlencoded()`

For HTML form submissions (`application/x-www-form-urlencoded`):

```js
app.use(express.urlencoded({ extended: false }));
```

```console
$ curl -X POST -H 'content-type: application/x-www-form-urlencoded' -d 'a=1&b=2' http://localhost:3473/tasks
{"verb":"POST","body":{"a":"1","b":"2"}}
```

Everything is a **string** — forms have no types. And `extended` decides what
bracketed names do:

```console
flat   (extended: false)  a[b]=1&c=2  →  {"a[b]":"1","c":"2"}
nested (extended: true )  a[b]=1&c=2  →  {"a":{"b":"1"},"c":"2"}
```

- `false` → Node's `querystring`: flat, no nesting, no prototype-pollution surface.
  **Default to this.**
- `true` → `qs`: nested objects, for `user[address][city]` style forms.

Same default and same advice as the `req.query` parser
([Routing → Query strings](../10-routing/03-query-strings.md)).

## 3. `express.static()` — serving files

```js
app.use(express.static('public'));
```

`GET /style.css` → `public/style.css`, with content type, `ETag`, `Last-Modified`, and
conditional-request support. Verified headers with `maxAge: '1h'`:

```console
$ curl -I http://localhost:3483/style.css
HTTP/1.1 200 OK
Cache-Control: public, max-age=3600, immutable
Last-Modified: Sun, 01 Nov 2026 17:39:26 GMT
ETag: W/"f-1a19831db07"
Content-Type: text/css; charset=utf-8
```

And the `304` path, which is what makes caching actually work:

```console
$ curl -H 'If-None-Match: W/"f-1a19831db07"' -o /dev/null -w "%{http_code}" http://localhost:3483/style.css
304
```

### Mount under a prefix for assets

```js
app.use('/static', express.static('public'));       // /static/style.css
```

This keeps paths namespaced and lets you give assets a different cache policy from
your HTML:

```js
app.use('/assets', express.static('public/assets', { maxAge: '1y', immutable: true }));
```

Hashed filenames (`app.3f9c1a.js`) plus `immutable` is the standard production setup —
the browser won't even revalidate.

### Options

| Option | Default | Effect |
|---|---|---|
| `maxAge` | `0` | cache lifetime; `'1h'`, `'7d'`, or ms. Sets `Cache-Control` |
| `immutable` | `false` | adds `immutable` to `Cache-Control` |
| `etag` | `true` | weak ETag from size + mtime (verified format `W/"f-1a19…"`) |
| `lastModified` | `true` | `Last-Modified` header |
| `index` | `'index.html'` | file served for directory requests; `false` disables |
| `dotfiles` | `'ignore'` | `'allow'`, `'deny'` (403), `'ignore'` (404) |
| `redirect` | `true` | `/sub` → `301` → `/sub/` (verified) |
| `fallthrough` | `true` | on miss, `next()` instead of responding |
| `setHeaders` | — | `(res, path, stat) => {}` hook to add headers |
| `extensions` | `false` | `/about` also tries `about.html` |

Verified behaviours:

```console
$ curl -o /dev/null -w "%{http_code}" http://localhost:3483/.secret
404                                  ← dotfiles: 'ignore'

$ curl -o /dev/null -w "%{http_code} -> %{redirect_url}" http://localhost:3490/sub
301 -> http://localhost:3490/sub/    ← directory redirect

$ curl -I http://localhost:3490/sub/file.txt | grep -i x-from-static
x-from-static: yes                   ← setHeaders ran
```

### Traversal is blocked

```console
$ curl --path-as-is "http://localhost:3490/../package.json"
404
$ curl "http://localhost:3490/%2e%2e/package.json"
404
```

`express.static` refuses to serve outside its root, in both raw and encoded form. Don't
"protect" it yourself with string checks — that's how people reintroduce the bug.

### `fallthrough: false` — 404 instead of `next()`

```js
app.use('/strict', express.static('public', { fallthrough: false }));
```

```console
$ curl http://localhost:3490/strict/nope
{"via":"error handler","status":404,
 "message":"ENOENT: no such file or directory, stat '/tmp/mw/public/nope'"}
```

Useful when a mount *is* a file tree and a miss should be a hard 404. Two cautions:

- It reaches your **error handler**, so make sure that handler maps `err.status` and
  doesn't leak the message — the default message contains an absolute filesystem path.
- With `fallthrough: false`, later routes for the same prefix never run.

## 4. Order relative to routes

Static is just middleware, so **whoever is registered first wins**:

```js
app.get('/style.css', (req, res) => res.type('text/plain').send('route wins'));
app.use(express.static('public'));
```

```console
$ curl http://localhost:3490/style.css
route wins
```

Reverse the two lines and the file is served instead. This is also how people
unknowingly expose files: a static mount at `/` placed above the API routes will serve
`package.json`-ish paths if the directory layout is wrong. Mount static at a
**prefix**, and mount it after the routes you care about.

## 5. `express.raw()` and `express.text()`

```js
app.use(express.text());                                        // text/plain → string
app.post('/hook', express.raw({ type: 'application/json' }), …); // → Buffer
```

```console
$ curl -X POST -H 'content-type: text/plain' -d 'raw text here' http://localhost:3477/text
{"body":"raw text here","typeof":"string"}
```

`express.raw` is the webhook middleware: Stripe/GitHub/Slack sign the raw bytes, so
you need the `Buffer` untouched. Because `express.json()` consumes the stream, a
global JSON parser mounted before a webhook route **breaks the signature** — mount
`express.raw` on that specific route, before any global parser, or mount the global
parser with a `type` that excludes it.

## 6. Pitfalls

- **`express.json()` after the routes** → `req.body` undefined (note 08).
- **Expecting `{}`** — Express 5 gives `undefined` when nothing matched.
- **Default 100kb limit** on an upload endpoint → 413. Raise it *there*, not globally.
- **Both parsers, `extended: true`** — nesting enables prototype-pollution tricks.
- **`express.static('public')` at root** → `/index.html` and anything else in that
  folder becomes public. Mount under a prefix.
- **Static before route handlers** → your route can be shadowed by a file.
- **`fallthrough: false` + a permissive error handler** → absolute paths in responses.
- **`maxAge: '1h'` on HTML** → users see stale pages; cache static assets, not
  documents.
- **Double parsing** (global + router-level `express.json()`) — the second sees an
  empty stream.

## 7. Cheat sheet

```js
app.use(express.json());                                   // 100kb
app.use(express.json({ limit: '1mb', type: ['application/json','application/vnd.api+json'] }));
app.use(express.urlencoded({ extended: false }));
app.use(express.static('public'));
app.use('/assets', express.static('public/assets', { maxAge: '1y', immutable: true }));
app.use('/files', express.static('files', { fallthrough: false }));
app.use(express.text());
app.post('/webhook', express.raw({ type: 'application/json' }), handler);
```

```
json errors:  err.type === 'entity.parse.failed'  → 400
              err.type === 'entity.too.large'     → 413
static:       ETag + Last-Modified + 304 for free; traversal blocked
```
