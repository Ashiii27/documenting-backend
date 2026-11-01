# Route parameters (`req.params`)

A colon in the path marks a **segment that varies**:

```js
app.get('/users/:userId/books/:bookId', (req, res) => {
  res.json({ params: req.params });
});
```

```console
$ curl http://localhost:3471/users/7/books/42
{"params":{"userId":"7","bookId":"42"}}
```

Three facts to internalise immediately:

1. **Values are always strings.** `"7"`, not `7`.
2. **They are URL-decoded** before you see them.
3. **Each param matches exactly one path segment** — no slashes.

> Verified on Express 5.3.0 / Node v22.22.3. The startup errors in §5 are
> verbatim from `app.get(pattern, handler)`.

## 1. Multiple params, and the types are strings

```console
$ curl "http://localhost:3476/users/ada%20lovelace/books/a%2Fb"
{"params":{"userId":"ada lovelace","bookId":"a/b"},"raw":"/users/ada%20lovelace/books/a%2Fb"}
```

- `%20` came back as a space — Express decodes with `decodeURIComponent`.
- `%2F` became `/` **inside the param value**. An encoded slash is legal in a
  segment; a literal one is not (see §2).
- `req.params.bookId === 'a/b'` — the value can contain characters the path
  couldn't.

Because they're strings, every numeric id needs converting, and every conversion
needs a guard:

```js
app.get('/n/:id', (req, res) => {
  if (!/^\d+$/.test(req.params.id)) {
    return res.status(400).json({ error: 'id must be numeric' });
  }
  res.json({ id: Number(req.params.id) });
});
```

```console
$ curl http://localhost:3476/n/42   →  {"id":42,"asNumber":"number"}
$ curl http://localhost:3476/n/abc  →  {"error":"id must be numeric"}
```

`Number('abc')` is `NaN`, and `parseInt('12abc')` is `12` — both are the kind of bug
that reaches the database. Validate the string first, convert second.

**Never interpolate a param into SQL.** `req.params.id` is user input:

```js
await db.query(`SELECT * FROM books WHERE id = ${req.params.bookId}`);   // ❌ injection
await db.query('SELECT * FROM books WHERE id = $1', [req.params.bookId]); // ✅
```

## 2. One segment, exactly

A param does not match across slashes:

```console
$ curl -o /dev/null -w "%{http_code}" http://localhost:3476/multi/1/2/3
404
```

`/multi/:a/:b` matches `/multi/1/2` only. For multi-segment values you need a
wildcard (§5) or a query string.

## 3. Route order decides who wins

Routes are tried **in registration order**, first match wins. A param route will
happily swallow a literal path registered after it:

```js
app.get('/bad/:id', (req, res) => res.json({ matched: 'param', id: req.params.id }));
app.get('/bad/special', (req, res) => res.json({ matched: 'literal' }));
```

```console
$ curl http://localhost:3474/bad/special
{"matched":"param","id":"special"}          ← the literal route is dead code
```

Reverse the order and it behaves as expected:

```console
$ curl http://localhost:3474/good/special   →  {"matched":"literal"}
$ curl http://localhost:3474/good/123       →  {"matched":"param","id":"123"}
```

Rules that follow from this:

- **Static before dynamic**, always: `/users/me`, `/users/search`,
  `/users/import` go above `/users/:id`.
- A shadowed route is silent — no warning, no error. It's why "my `/users/me`
  endpoint returns 404 for id `me`" happens.
- Same rule applies inside a router, and across mounted routers in mount order.

## 4. Optional parameters — v5 syntax only

Express 4's `:id?` is gone. Use braces:

```js
app.get('/optional{/:id}', (req, res) => res.json({ note: 'optional param', params: req.params }));
```

```console
$ curl http://localhost:3471/optional     →  {"note":"optional param","params":{}}
$ curl http://localhost:3471/optional/5   →  {"note":"optional param","params":{"id":"5"}}
```

Braces also work for literal optional text: `/ab{cd}ef` matches `/abcdef` and
`/abef` — that pattern registers fine in v5.

Prefer two explicit routes when the behaviour differs, which is almost always:

```js
app.get('/reports', listAll);
app.get('/reports/:year', listByYear);
```

## 5. Wildcards and the v5 breaking changes

Everything below was tested by calling `app.get(pattern, handler)` inside a
`try/catch`. The v4 patterns don't warn — they **throw at startup**:

| Pattern | Result | Message |
|---|---|---|
| `*` | ❌ throws | `Missing parameter name at index 1: *` |
| `/files/*` | ❌ throws | `Missing parameter name at index 8: /files/*` |
| `/files/*splat` | ✅ | `req.params.splat` |
| `/opt/:id?` | ❌ throws | `Unexpected ? at index 8: /opt/:id?` |
| `/opt{/:id}` | ✅ | optional |
| `/num/:id(\\d+)` | ❌ throws | `Unexpected ( at index 8: /num/:id(\d+)` |
| `/ab{cd}ef` | ✅ | literal, optional text |

Wildcards must now be **named**, and the captured value is an **array**:

```js
app.get('/files/*splat', (req, res) => res.json({ params: req.params }));
```

```console
$ curl http://localhost:3471/files/a/b/c
{"note":"wildcard","params":{"splat":["a","b","c"]}}
```

For a catch-all 404 or proxy route:

```js
app.use('/proxy/*path', proxyHandler);     // req.params.path is an array of segments
app.use((req, res) => res.status(404).json({ error: 'not found' }));   // no path needed
```

### Inline regex is gone — validate in the handler

v4 allowed `'/users/:id(\\d+)'`. v5 throws. The replacement is boring and better:

```js
app.get('/users/:id', (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return next();    // fall through to other routes
  res.json({ id: Number(req.params.id) });
});
```

`next()` (not `next('route')`) lets later handlers try; the request ends as a 404 if
nothing else matches. `router.param()` is the tidier version when the rule applies
to several routes:

```js
router.param('id', (req, res, next, raw) => {
  if (!/^\d+$/.test(raw)) return res.status(400).json({ error: 'bad id' });
  req.resourceId = Number(raw);
  next();
});
```

## 6. Arrays of paths, and params inside routers

The same handler for several paths:

```js
app.get(['/first', '/second'], (req, res) => res.json({ matched: req.path }));
```

```console
$ curl http://localhost:3476/second →  {"matched":"/second"}
```

Inside a mounted router, params from the **mount path** are not visible by default.
Mounting `/users/:userId/posts` on a router means the posts router sees `{}` unless
it opts in with `mergeParams` — verified in
[06-express-router.md](./06-express-router.md) §4.

## 7. Where each kind of input belongs

| Input | Example | Route |
|---|---|---|
| identifies a resource | `/users/7` | **param** |
| filters/sorts/paginates a list | `/users?role=admin&page=2` | **query** |
| request payload | `{ "name": "Ada" }` | **body** |
| tenant/locale | `/api/v1/en/users` | param or fixed prefix |

The heuristic: **params select, query modifies.** `/users/7?expand=posts` reads as
"resource 7, with an option". `/users?id=7` throws away the resource-ness of the
URL and breaks caching (query strings are usually ignored by caches and CDNs —
they're the same URL to a proxy only if it's configured to vary on them).

## 8. Pitfalls

- **Treating params as numbers.** They're strings; `id + 1` gives `"71"`.
- **No validation.** `Number('abc')` → `NaN` → `WHERE id = NaN` → confusing 500s.
- **Registering `/users/:id` above `/users/me`.** Silent shadowing.
- **Copy-pasting a v4 tutorial.** `:id?`, `*`, `*` suffixes, and inline regex all
  throw at boot in Express 5.
- **Expecting `*` to be a string.** `req.params.splat` is an array.
- **Using params for filters.** `/users/role/admin` as a "route" instead of
  `?role=admin` — unwieldy for combinations, and unrepresentable for "no filter".
- **Decoded values used as paths.** `%2F` inside a param means a value can contain
  `/`; don't blindly use params in filesystem paths (`../../etc/passwd`).
- **Forgetting `mergeParams`** when a nested router needs a parent param.

## 9. Cheat sheet

```js
app.get('/users/:id', h)                 // one segment, always a string
app.get('/a/:a/b/:b', h)                 // req.params = { a, b }
app.get('/opt{/:id}', h)                 // v5 optional
app.get('/files/*splat', h)              // v5 wildcard → array
app.get(['/a', '/b'], h)                 // several paths, one handler
router.param('id', validate)             // shared param guard
express.Router({ mergeParams: true })    // see parent params

// v4 → v5
'*'          → '/*splat'      (or app.use(handler) with no path)
'/f/*'       → '/f/*splat'
'/o/:id?'    → '/o{/:id}'
'/n/:id(\\d+)' → validate inside the handler
```

```
order:   static routes ABOVE dynamic routes
types:   String(req.params.x); validate before Number()
```