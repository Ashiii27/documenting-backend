# HTTP Methods (GET, POST, PUT, PATCH, DELETE)

Express exposes one method per HTTP verb, and the method is part of the route
match. `GET /items` and `POST /items` are **different routes** that happen to share
a path.

```js
app.get('/items',    getItems);
app.post('/items',   createItem);
app.put('/items/:id', replaceItem);
app.patch('/items/:id', updateItem);
app.delete('/items/:id', deleteItem);
```

> Verified on Express 5.3.0 / Node v22.22.3.

## 1. The verbs, and what they promise

| Method | Purpose | Body? | Safe | Idempotent | Typical success |
|---|---|---|---|---|---|
| `GET` | read | no | ✅ | ✅ | `200` |
| `POST` | create / non-idempotent action | yes | ❌ | ❌ | `201` (+ `Location`) |
| `PUT` | **replace** the whole resource | yes | ❌ | ✅ | `200` / `204` |
| `PATCH` | **partially** update | yes | ❌ | usually | `200` |
| `DELETE` | remove | no | ❌ | ✅ | `204` |
| `HEAD` | like GET, no body | — | ✅ | ✅ | `200`, empty |
| `OPTIONS` | what's allowed here | — | ✅ | ✅ | `204` + `Allow` |

**Safe** = no side effects (caches and crawlers may call it freely).
**Idempotent** = calling it twice leaves the same state as calling it once. That's
what makes network retries safe, and it's why "retry the POST" is a bug while
"retry the PUT" is routine.

### PUT vs PATCH — the distinction that actually matters

```
PUT   /users/7   {"name":"Ada","email":"ada@x.io"}    full replacement
                 → omitted fields are cleared/reset

PATCH /users/7   {"email":"ada@new.io"}                partial update
                 → only the listed fields change
```

If your `PUT` handler does `{...existing, ...req.body}`, you've implemented PATCH
and called it PUT. Pick one and be consistent: **PUT replaces, PATCH merges.**

```js
// PATCH: merge
app.patch('/users/:id', async (req, res) => {
  const updated = await db.users.update(req.params.id, req.body);   // partial
  res.json(updated);
});

// PUT: replace
app.put('/users/:id', async (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) return res.status(400).json({ error: 'name and email are required' });
  const replaced = await db.users.replace(req.params.id, { name, email });
  res.json(replaced);
});
```

## 2. Method matching is exact — unmatched verbs are 404

A route registered for `GET` and `POST` does not answer `PUT`. Verified:

```console
GET     /items -> 200
POST    /items -> 201
PUT     /items -> 404
PATCH   /items -> 404
DELETE  /items -> 404
OPTIONS /items -> 404
```

Note the last four: Express does **not** return `405 Method Not Allowed` for a path
it knows about with a verb it doesn't handle. It falls through to your 404
handler — or, with no handler at all, the default:

```console
$ curl -s http://localhost:3474/nope
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Error</title></head>
<body>
<pre>Cannot GET /nope</pre>
</body>
</html>
```

If `405` matters for your API (it does for anything documented as REST), you have
to compute it yourself:

```js
const allowed = { '/items': ['GET', 'POST'], '/items/:id': ['GET', 'PUT', 'PATCH', 'DELETE'] };
```

…or simply accept 404. Most APIs do. The HTTP spec says 404 is a legitimate answer
when you don't want to reveal which methods exist.

## 3. `app.all()` — every verb, one handler

```js
app.all('/any', (req, res) => res.json({ method: req.method }));
```

```console
GET     /any -> {"method":"GET","note":"app.all handles everything"}
POST    /any -> {"method":"POST",...}
PUT     /any -> {"method":"PUT",...}
PATCH   /any -> {"method":"PATCH",...}
DELETE  /any -> {"method":"DELETE",...}
```

Real uses: mounting shared middleware for one path without repeating it —

```js
app.all('/admin/*splat', requireAdmin);      // auth for every /admin route
```

(`*splat` — not `*` — because this is Express 5. See
[02-route-parameters.md](./02-route-parameters.md).)

## 4. HEAD is free, OPTIONS is automatic

Register a `GET` and you get `HEAD` for nothing: same headers, no body. Verified:

```console
$ curl -I http://localhost:3471/items
HTTP/1.1 200 OK
status=200 size=0
```

`OPTIONS` is answered by the router when the path exists — no handler needed:

```console
$ curl -i -X OPTIONS http://localhost:3472/items
HTTP/1.1 200 OK
Allow: GET, HEAD, POST
```

`Allow: GET, HEAD, POST` is generated from the registered routes (note `HEAD` is
listed because it's implied by `GET`). This is used by CORS preflight requests —
which is why **CORS breaks the moment you add a catch-all**:

```js
app.use((req, res) => res.status(404).json({ error: 'not found' }));   // ← runs first for OPTIONS
```

Verified: with that 404 middleware at the end, `OPTIONS /items` returns **404**, not
the `Allow` header. If you need preflight to work, either let a CORS middleware
handle `OPTIONS` before the catch-all, or add:

```js
app.options('/*splat', cors());       // respond to every preflight explicitly
```

## 5. Status codes: pick them deliberately

| Situation | Code |
|---|---|
| GET found | `200` |
| POST created | `201` + `Location: /items/42` |
| PATCH/PUT updated, returning the row | `200` |
| PATCH/PUT/DELETE done, nothing to return | `204` (no body) |
| Validation failed / malformed input | `400` (or `422`) |
| Not authenticated | `401` |
| Authenticated, not allowed | `403` |
| Unknown resource id | `404` |
| Wrong method on a known path | `405` (optional, see above) |
| Payload too large | `413` |
| Unexpected server fault | `500` |

```js
app.post('/items', async (req, res) => {
  const item = await db.items.create(req.body);
  res.status(201).location(`/items/${item.id}`).json(item);
});

app.delete('/items/:id', async (req, res) => {
  const removed = await db.items.delete(req.params.id);
  if (!removed) return res.status(404).json({ error: 'not found' });
  res.status(204).end();                  // no body allowed with 204
});
```

`res.status(204).json({...})` sends a body that clients may discard — always `.end()`
on 204.

## 6. What browsers can actually send

HTML `<form>` supports only **GET** and **POST**. No `<form method="put">`. So
browser-facing apps in a REST API need one of:

- a hidden `_method` field plus
  [`method-override`](https://expressjs.com/en/resources/middleware/method-override.html):

  ```js
  app.use(require('method-override')('_method'));
  // <input type="hidden" name="_method" value="DELETE">  → now routes as DELETE
  ```

- or `fetch()` from JavaScript, which can send anything:

  ```js
  await fetch('/items/7', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
  ```

Pure JSON APIs (mobile apps, other services) don't have this problem — only
server-rendered forms do.

## 7. Anatomy of a full CRUD resource

```js
const router = require('express').Router();

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/', wrap(async (req, res) => {
  res.json(await db.items.list(req.query));
}));

router.get('/:id', wrap(async (req, res) => {
  const item = await db.items.find(req.params.id);
  if (!item) return res.status(404).json({ error: 'not found' });
  res.json(item);
}));

router.post('/', wrap(async (req, res) => {
  const item = await db.items.create(req.body);
  res.status(201).location(`/items/${item.id}`).json(item);
}));

router.put('/:id', wrap(async (req, res) => {
  const item = await db.items.replace(req.params.id, req.body);
  if (!item) return res.status(404).json({ error: 'not found' });
  res.json(item);
}));

router.patch('/:id', wrap(async (req, res) => {
  const item = await db.items.update(req.params.id, req.body);
  if (!item) return res.status(404).json({ error: 'not found' });
  res.json(item);
}));

router.delete('/:id', wrap(async (req, res) => {
  const ok = await db.items.delete(req.params.id);
  if (!ok) return res.status(404).json({ error: 'not found' });
  res.status(204).end();
}));

module.exports = router;
```

That's five routes, one path family, and it belongs in its own file — see
[06-express-router.md](./06-express-router.md).

## 8. Pitfalls

- **Using POST for everything.** It works, and it costs you caching, retries, and
  any chance of a predictable API.
- **`PUT` implemented as a merge.** Then PATCH is redundant and clients can't clear
  a field.
- **`DELETE` returning a body with `204`.** Some HTTP clients truncate or error on
  this. Use `200` with a body, or `204` with none.
- **Expecting `405`.** You get `404` unless you implement it.
- **CORS preflight dying after adding a catch-all 404** — the catch-all shadows the
  automatic `OPTIONS` handler.
- **`app.all('*', ...)`** — throws in Express 5; use `app.all('/*splat', ...)`.
- **Assuming `req.method` is one of five.** `HEAD`, `OPTIONS`, and custom verbs
  exist; don't write `if (method === 'POST') else (GET)` logic on it.

## 9. Cheat sheet

```js
app.get(path, handler)        // read
app.post(path, handler)       // create
app.put(path, handler)        // replace
app.patch(path, handler)      // partial update
app.delete(path, handler)     // remove
app.all(path, handler)        // any verb (middleware, auth)

app.options('/*splat', cors())   // explicit preflight
app.use(cors())                  // usually the right answer instead

res.status(201).location('/items/1').json(item)
res.status(204).end()
```

```
Invariant verbs:  GET, HEAD, OPTIONS (safe)
Idempotent:       GET, HEAD, PUT, DELETE, OPTIONS
State-changing:   POST, PUT, PATCH, DELETE
```
