# CRUD operations mapped to HTTP methods

CRUD is four operations; HTTP has five methods that matter here. The mapping is the
core of a REST API, and the details — what goes in the response, what repeats safely —
are where designs diverge.

| CRUD | Method + path | Success | Body |
|---|---|---|---|
| **C**reate | `POST /tasks` | `201 Created` | the created resource |
| **R**ead (all) | `GET /tasks` | `200 OK` | `{ data, meta }` |
| **R**ead (one) | `GET /tasks/:id` | `200 OK` | the resource |
| **U**pdate (full) | `PUT /tasks/:id` | `200 OK` | the replaced resource |
| **U**pdate (partial) | `PATCH /tasks/:id` | `200 OK` | the updated resource |
| **D**elete | `DELETE /tasks/:id` | `204 No Content` | *(none)* |

Every response below is from the running API in
[note 06](./06-building-a-complete-crud-api.md).

## 1. Create — `POST`

```js
router.post('/tasks', requireJson, (req, res) => {
  const { value, errors } = validateTask(req.body);
  if (errors) throw unprocessable(errors);

  const task = store.create({ title: value.title, done: value.done ?? false });
  res.status(201).location(`/api/v1/tasks/${task.id}`).json(task);
});
```

```console
$ curl -i -X POST -H 'content-type: application/json' -d '{"title":"write docs"}' \
       http://localhost:3498/api/v1/tasks
HTTP/1.1 201 Created
Location: /api/v1/tasks/1
ETag: W/"78-kqTllAGL2zPXQz6NGgfws+itTVM"
{"id":1,"title":"write docs","done":false,"createdAt":"…","updatedAt":"…"}
```

Three things make this a good `POST`:

- **`201`, not `200`** — the status is the machine-readable half of "created".
- **`Location`** points at the new resource, so the client doesn't have to parse the
  body or guess the id.
- **The body is the created resource**, including server-assigned fields (`id`,
  timestamps) the client couldn't know.

The id is assigned on the server. Do not accept a client-supplied id on `POST`; if you
do want client-chosen ids (idempotent upserts), that's `PUT`.

**Not idempotent:** two identical `POST`s create two resources. Verified by seeding
three tasks with three identical-shaped requests → ids `1, 2, 3`. Clients must not
blindly retry a `POST` without an idempotency key.

## 2. Read a collection — `GET`

```js
router.get('/tasks', (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const done = req.query.done === undefined ? undefined : req.query.done === 'true';

  const { total, items } = store.list({ done, limit, offset });
  res.json({ data: items, meta: { total, limit, offset, hasMore: offset + items.length < total } });
});
```

```console
$ curl 'http://localhost:3498/api/v1/tasks?limit=2&offset=0'
ids: [1, 2]  meta: {'total': 3, 'limit': 2, 'offset': 0, 'hasMore': True}
```

Rules:

- **Never paginate implicitly without telling the client.** Return `total`/`hasMore`.
- **Cap `limit`.** Verified: `min(max(limit, 1), 100)`.
- **`GET` has no side effects.** No counters, no "mark as read", no cleanup. Caches,
  crawlers, link previewers, and browsers' prefetch all send `GET`.

## 3. Read one — `GET /tasks/:id`

```console
$ curl -i http://localhost:3498/api/v1/tasks/1
HTTP/1.1 200 OK
ETag: W/"78-5LHK7vMnh8FoHHZk7JGSdXKG18o"
{ "id": 1, "title": "write docs", ... }

$ curl -o /dev/null -w '%{http_code}' -H 'If-None-Match: W/"78-5LHK7vMnh8FoHHZk7JGSdXKG18o"' \
       http://localhost:3498/api/v1/tasks/1
304
```

Express adds the `ETag` automatically for `res.json`, and honours `If-None-Match` —
verified `304 Not Modified`. That's conditional GET for free: clients revalidate cheaply,
and a `304` carries no body.

Missing resource → `404`, never an empty `200`:

```console
$ curl -o /dev/null -w '%{http_code}\n' http://localhost:3498/api/v1/tasks/999
404
```

Non-numeric id → `400` from the id guard, before any store lookup:

```console
$ curl http://localhost:3498/api/v1/tasks/abc
{"error":"id must be a positive integer"}
```

## 4. Replace — `PUT`

`PUT` means **"make the resource look exactly like this"**. Fields you omit are reset,
not preserved.

```js
router.put('/tasks/:id', requireJson, (req, res) => {
  const { value, errors } = validateTask(req.body);      // full validation
  if (errors) throw unprocessable(errors);
  const task = store.replace(req.taskId, { title: value.title, done: value.done ?? false });
  if (!task) throw notFound('task');
  res.json(task);
});
```

Verified — the task had `done: true`, then a `PUT` without `done` reset it:

```console
$ curl -X PUT -H 'content-type: application/json' -d '{"title":"only title"}' \
       http://localhost:3498/api/v1/tasks/2
{"id":2,"title":"only title","done":false,...}      ← done reset from true to false
```

That is PUT working correctly. If it surprises you, you wanted PATCH.

`PUT` is **idempotent**: sending the same body twice leaves the same state (the
`updatedAt` timestamp moves, which is a side effect of your implementation, not of the
method). It's safe to retry.

## 5. Partial update — `PATCH`

`PATCH` sends only the fields that change:

```js
router.patch('/tasks/:id', requireJson, (req, res) => {
  const { value, errors } = validateTask(req.body, { partial: true });
  if (errors) throw unprocessable(errors);
  if (Object.keys(value).length === 0) throw badRequest([{ field: 'body', message: 'no updatable fields' }]);

  const task = store.patch(req.taskId, value);
  if (!task) throw notFound('task');
  res.json(task);
});
```

Verified — the same task now keeps its `title` while flipping `done`:

```console
$ curl -X PATCH -H 'content-type: application/json' -d '{"done":true}' \
       http://localhost:3498/api/v1/tasks/2
{"id":2,"title":"only title","done":true,...}       ← title preserved
```

Two guardrails worth keeping:

- **Reject an empty patch** (`{}` → `400`), otherwise a typo'd field silently does
  nothing: `{"titel":"x"}` would be a no-op success.
- **Reject unknown fields**, or at least log them (the demo warns). Silently ignoring
  `{"isAdmin":true}` is how mass-assignment bugs stay invisible.

JSON Merge Patch (RFC 7386) is the common `PATCH` body format: keys are merged, and
`null` deletes. It's what `Object.assign(task, body)` approximates — with the caveat
that `PUT`-style semantics and `PATCH`-style semantics must not be mixed in one route.

## 6. Delete — `DELETE`

```js
router.delete('/tasks/:id', (req, res) => {
  if (!store.remove(req.taskId)) throw notFound('task');
  res.status(204).end();
});
```

```console
$ curl -o /dev/null -w '%{http_code} (body %{size_download} bytes)\n' -X DELETE http://localhost:3498/api/v1/tasks/1
204 (body 0 bytes)

$ curl -X DELETE http://localhost:3498/api/v1/tasks/1
404 {"error":"task not found"}

$ curl -o /dev/null -w '%{http_code}\n' http://localhost:3498/api/v1/tasks/1
404
```

Note the idempotency nuance: the **effect** is idempotent (the resource ends up gone
either way), but the **status code differs** on the second call — `404`. Both are
defensible:

- `404` tells the client "it wasn't there" (what the demo does; useful for debugging).
- `204` on every call is friendlier to retrying clients.

Pick one, document it, and don't return a body with `204`.

## 7. `HEAD` and `OPTIONS` come with it

`HEAD` is answered by the `GET` handler with the body stripped:

```console
$ curl -I http://localhost:3498/api/v1/tasks
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
(no body)
```

`OPTIONS` needs an explicit reply once you add a catch-all 404 — the router's
automatic one never runs (this is a real, verified trap; see
[Routing §4](../10-routing/01-http-methods.md)). The demo's `allow()` handles both:

```js
const allow = (...methods) => {
  const advertised = [...methods, 'HEAD', 'OPTIONS'];
  return (req, res, next) => {
    if (req.method === 'OPTIONS') return res.set('Allow', advertised.join(', ')).status(204).end();
    if (methods.includes(req.method) || req.method === 'HEAD') return next();
    res.set('Allow', advertised.join(', ')).status(405).json({ error: 'method not allowed', allow: advertised });
  };
};
```

```console
$ curl -i -X OPTIONS http://localhost:3498/api/v1/tasks
HTTP/1.1 204 No Content
Allow: GET, POST, HEAD, OPTIONS

$ curl -i -X PUT -H 'content-type: application/json' -d '{}' http://localhost:3498/api/v1/tasks
HTTP/1.1 405 Method Not Allowed
Allow: GET, POST, HEAD, OPTIONS
{"error":"method not allowed","allow":["GET","POST","HEAD","OPTIONS"]}
```

The first version of this middleware I wrote returned `405` for `OPTIONS` and `HEAD`
too, because it only allowed the declared methods. That's the kind of detail a
`curl -X OPTIONS` one-liner catches immediately.

## 8. Safety and idempotency

| Method | Safe | Idempotent | Why |
|---|---|---|---|
| `GET` | ✅ | ✅ | no state change |
| `HEAD` | ✅ | ✅ | `GET` without the body |
| `OPTIONS` | ✅ | ✅ | capability query |
| `PUT` | ❌ | ✅ | same body → same state |
| `DELETE` | ❌ | ✅ | ends up gone either way |
| `POST` | ❌ | ❌ | each call may create a new thing |
| `PATCH` | ❌ | usually | depends on the patch (`+1` isn't) |

Why it matters operationally: retries. A network timeout on `PUT`/`DELETE` can be
retried blindly; a timed-out `POST` must use an idempotency key
(`Idempotency-Key: <uuid>` stored with the result) or you get duplicates.

## 9. Bulk operations

Sooner or later a client asks for "delete 500 tasks". Options, in order of preference:

```js
// 1. the client sends 500 requests (parallelised) — no new API surface
DELETE /api/v1/tasks/1 … /500

// 2. a documented bulk endpoint with explicit semantics
POST /api/v1/tasks/bulk-delete      { "ids": [1, 2, 3] }   → 200 { "deleted": 3, "missing": [] }
DELETE /api/v1/tasks?done=true                              → ⚠️ dangerous, needs auth + limits

// 3. an async job, when it's slow
POST /api/v1/task-purges            → 202 Accepted + Location: /api/v1/task-purges/9
GET  /api/v1/task-purges/9          → { "status": "running", "processed": 120 }
```

The `202 Accepted` variant is the right answer for anything that takes more than a
second or two: the request returns immediately, and progress is itself a resource.

## 10. Method hygiene

- **Never** put a side effect behind `GET` or `HEAD`.
- **Never** send a body with `GET` (clients and proxies may drop it) or `DELETE`
  (unevenly supported).
- **Return the created/updated resource** from `POST`/`PUT`/`PATCH` so clients don't
  need a follow-up `GET`.
- **`204` means no body** — `res.status(204).end()`, not `.json(...)`.
- **Don't invent methods.** If you need `POST /tasks/7/undelete`, model it as a state
  change or a sub-resource (note 02, §5).

## 11. Cheat sheet

```
POST   /tasks        201 + Location + body (create)         not idempotent
GET    /tasks        200 + { data, meta }                   safe, cacheable
GET    /tasks/:id    200 / 304 / 404                        safe, cacheable
PUT    /tasks/:id    200 (full replace, omitted = reset)    idempotent
PATCH  /tasks/:id    200 (partial, empty patch = 400)       usually idempotent
DELETE /tasks/:id    204 (no body) / 404                    idempotent in effect
HEAD   /tasks        same headers as GET, no body           free
OPTIONS /tasks       204 + Allow                            explicit once you 404
```
