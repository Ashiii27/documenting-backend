# Proper status codes for each operation

Status codes are the machine-readable half of your API. A client should be able to
branch on `res.status` without parsing a message, and a monitoring dashboard should be
able to count 5xx without knowing your body format.

The universal failure mode is `200` with `{"success": false}` — it defeats every proxy,
every retry library, every alerting rule, and every HTTP client's error handling.

## 1. The codes a CRUD API actually uses

Every code in this table was produced by the running API in
[note 06](./06-building-a-complete-crud-api.md):

| Code | When | Verified response |
|---|---|---|
| `200 OK` | read, replace, partial update | resource or `{ data, meta }` |
| `201 Created` | create | `+ Location: /api/v1/tasks/1` |
| `204 No Content` | delete, `OPTIONS` | empty body |
| `304 Not Modified` | conditional `GET` | no body |
| `400 Bad Request` | malformed input: bad id, empty patch, unparsable JSON | `{"error":"id must be a positive integer"}` |
| `404 Not Found` | resource or route doesn't exist | `{"error":"task not found"}` |
| `405 Method Not Allowed` | path exists, method doesn't | `+ Allow: GET, POST, HEAD, OPTIONS` |
| `406 Not Acceptable` | can't produce the requested representation | from `res.format`'s `default` |
| `415 Unsupported Media Type` | body isn't the type you parse | `{"error":"expected content-type: application/json"}` |
| `422 Unprocessable Content` | syntactically fine, semantically invalid | `{"error":"validation failed","details":[…]}` |
| `500 Internal Server Error` | a bug; never expose details | `{"error":"internal server error"}` |

## 2. Success codes

```
POST   → 201 + Location        (200 is acceptable if you don't want to expose Location)
GET    → 200                    (304 when revalidated)
PUT    → 200 + resource         (204 if you send nothing back)
PATCH  → 200 + resource         (204 if you send nothing back)
DELETE → 204                    (200 + body is acceptable; 202 if it's queued)
```

Verified `201` with `Location`:

```console
$ curl -i -X POST -H 'content-type: application/json' -d '{"title":"write docs"}' \
       http://localhost:3498/api/v1/tasks
HTTP/1.1 201 Created
Location: /api/v1/tasks/1
```

`Location` should be a URL the client can `GET` immediately. Relative is legal and
simpler behind a proxy; absolute is friendlier to clients on another host.

Verified `204` with zero bytes:

```console
$ curl -o /dev/null -w '%{http_code} (body %{size_download} bytes)\n' -X DELETE \
       http://localhost:3498/api/v1/tasks/1
204 (body 0 bytes)
```

**`204` must have no body.** `res.status(204).json({...})` is a bug that some clients
tolerate and others error on — always `.end()`.

Verified `304`:

```console
$ curl -o /dev/null -w '%{http_code}' -H 'If-None-Match: W/"78-5LHK…"' \
       http://localhost:3498/api/v1/tasks/1
304
```

`304` is not "empty 200": it tells the client "your cached copy is current". It carries
headers but no body, and it's what makes ETag caching work.

## 3. The 4xx codes, precisely

The distinction clients care about is **"is this my fault, and can I fix it?"**

**`400 Bad Request` — the request is malformed.** Unparsable JSON, a path parameter of
the wrong shape, an empty `PATCH`:

```console
$ curl http://localhost:3498/api/v1/tasks/abc
400 {"error":"id must be a positive integer"}

$ curl -X PATCH -H 'content-type: application/json' -d '{}' http://localhost:3498/api/v1/tasks/2
400 {"error":"invalid request body","details":[{"field":"body","message":"no updatable fields"}]}

$ curl -X POST -H 'content-type: application/json' -d '{"title":' http://localhost:3498/api/v1/tasks
400 {"error":"Unexpected end of JSON input"}      (from body-parser → error handler)
```

**`422 Unprocessable Content` — it parsed, but the values are wrong.** Missing required
fields, wrong types, out-of-range values. This is the code to reach for once you
validate a schema:

```console
$ curl -X POST -H 'content-type: application/json' -d '{}' http://localhost:3498/api/v1/tasks
422 {"error":"validation failed","details":[{"field":"title","message":"required, must be a non-empty string"}]}

$ curl -X POST -H 'content-type: application/json' -d '{"title":42}' http://localhost:3498/api/v1/tasks
422 {"error":"validation failed","details":[{"field":"title","message":"required, must be a non-empty string"}]}
```

**`400` vs `422`** is the debate of the decade. Two defensible policies:

- **One-code policy:** everything invalid is `400`. Simplest; clients branch on the
  error body anyway.
- **Two-code policy (used here):** `400` = I couldn't read your request; `422` = I read
  it and rejected the values. This lets a client show "fix these fields" for
  `422.details` and treat `400` as a programming bug on their side.

Pick one, document it in the API reference, and be consistent. Don't use `422` for
malformed JSON — that's a parse failure, not a semantic one.

**`404 Not Found`** — the resource (or the route) doesn't exist:

```console
$ curl http://localhost:3498/api/v1/tasks/999      → 404 {"error":"task not found"}
$ curl http://localhost:3498/api/v1/nope           → 404 {"error":"not found","method":"GET","path":"/api/v1/nope"}
```

Note the two different 404s: a *route* miss and a *resource* miss. Both are 404; the
body tells you which.

**`405 Method Not Allowed`** — the path exists, the method doesn't. Must include
`Allow`:

```console
$ curl -i -X PUT -H 'content-type: application/json' -d '{}' http://localhost:3498/api/v1/tasks
HTTP/1.1 405 Method Not Allowed
Allow: GET, POST, HEAD, OPTIONS
```

**`415 Unsupported Media Type`** — you sent XML to a JSON API. This must be checked
*before* validation, because there's nothing to validate:

```console
$ curl -X POST -H 'content-type: text/plain' -d 'hi' http://localhost:3498/api/v1/tasks
415 {"error":"expected content-type: application/json"}
```

**`406 Not Acceptable`** — the mirror image, decided by the request's `Accept` header.
Verified with `res.format`:

```console
Accept: application/json -> 200 application/json
Accept: text/html        -> 200 text/html
Accept: image/png        -> 406 {"error":"not acceptable"}
```

## 4. The rest of the 4xx family, and when they apply

| Code | Use it for |
|---|---|
| `401 Unauthorized` | missing/invalid credentials — "who are you?" (yes, the name is wrong) |
| `403 Forbidden` | authenticated, not allowed — "I know who you are, no" |
| `409 Conflict` | state conflict: duplicate unique key, version mismatch, already-finalised record |
| `412 Precondition Failed` | `If-Match` didn't match — optimistic locking |
| `413 Content Too Large` | body over `limit` (verified in [Middleware §5](../11-middleware/05-built-in-middleware.md)) |
| `428 Precondition Required` | you require `If-Match` and the client didn't send it |
| `429 Too Many Requests` | rate limited; include `Retry-After` |

**401 vs 403**: if the client could succeed by logging in, it's `401`. If logging in
wouldn't help (wrong tenant, insufficient role), it's `403`.

**409 Conflict** is the one CRUD apps need and often skip:

```js
router.post('/users', async (req, res, next) => {
  try {
    const user = await db.users.create(req.body);
    res.status(201).location(`/api/v1/users/${user.id}`).json(user);
  } catch (err) {
    if (err.code === 'UNIQUE_VIOLATION') {
      return res.status(409).json({ error: 'email already registered', field: 'email' });
    }
    next(err);
  }
});
```

**412 + `If-Match`** is optimistic concurrency: the client sends the `ETag` it last saw,
and the server rejects the write if the resource moved underneath it.

```js
router.put('/tasks/:id', (req, res) => {
  const task = store.find(req.taskId);
  if (!task) throw notFound('task');
  if (req.get('if-match') && req.get('if-match') !== etagOf(task)) {
    return res.status(412).json({ error: 'resource changed, refetch and retry' });
  }
  // …apply the update
});
```

## 5. 5xx: the server's fault, and silent to the client

`500` is the fallback. The rules:

- **Never** return `err.message` or a stack for a 5xx. Verified in
  [Middleware §5](../11-middleware/07-error-handling-middleware.md): in production
  Express's default page is just `Internal Server Error`.
- **Log** the stack with a request id; **return** the id so support can find it.
- **`502`/`503`/`504`** are usually your infrastructure's job (proxy can't reach the
  app, app saturated, upstream timeout). `503` + `Retry-After` is the correct "I'm
  overloaded / restarting" answer.

```js
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error({ id: req.id, err });
  res.status(status).json({
    error: status >= 500 ? 'internal server error' : err.message,
    ...(err.details ? { details: err.details } : {}),
    requestId: req.id,
  });
});
```

That one handler is why the API's failures look like:

```json
{ "error": "validation failed", "details": [{ "field": "title", "message": "…" }] }
{ "error": "internal server error", "requestId": "9f1c…" }
```

Same shape, different seriousness — clients branch on the status, humans read the body.

## 6. Design the error body once

```json
{
  "error": "validation failed",
  "details": [
    { "field": "title", "message": "required, must be a non-empty string" },
    { "field": "done", "message": "must be a boolean" }
  ]
}
```

Rules that pay off:

- **One shape for every error** — clients write one parser.
- **`details` is an array of field-level problems**, not a nested mystery.
- **Machine-readable `code`** when clients must branch (e.g. `"code": "email_taken"`);
  messages are for humans and may be reworded or translated.
- **Never localise the status code.** `422` is universal; the message isn't.
- **Include `requestId`** on 5xx so a user's screenshot maps to a log line.

## 7. Mapping table for the CRUD lifecycle

```
                    ┌──────────── 200 ──────────── GET, PUT, PATCH, HEAD
request ──▶ route ──┤
                    ├──────────── 201 + Location ─ POST (created)
                    ├──────────── 204 ──────────── DELETE, OPTIONS
                    ├──────────── 304 ──────────── conditional GET
                    │
                    ├── client error ── 400 malformed · 401 unknown caller
                    │                   403 not allowed · 404 missing
                    │                   405 wrong method · 406 bad Accept
                    │                   409 conflict · 415 bad content-type
                    │                   422 invalid values · 429 too many
                    │
                    └── server error ── 500 bug · 503 overloaded
```

## 8. Pitfalls

- **`200 {"success": false}`** — invisible to monitoring, and breaks every HTTP
  client's error path.
- **`200` for creation** — clients can't tell "created" from "already existed".
- **`400` for everything** — no way to distinguish a client bug from a validation
  failure.
- **`404` for "not allowed"** — sometimes deliberate (don't reveal existence), but be
  consistent, and document it.
- **`500` for validation** — an unhandled `throw` from a validator surfaces as a server
  error; validate before throwing.
- **`204` with a body** — some clients hang or error.
- **Leaking messages in 5xx** — `"connect ECONNREFUSED 10.0.0.5:5432"` in a response is
  a gift to an attacker.
- **Missing `Allow` on 405** — the header is the whole point of the code.
- **`304` with a body** — clients discard it and caches get confused.
- **Not documenting codes** — if the docs list only `200` and `500`, clients will treat
  every 4xx as a crash.

## 9. Cheat sheet

```js
res.json(item)                                  // 200
res.status(201).location(`/api/v1/tasks/${id}`).json(task)
res.status(204).end()                           // DELETE / OPTIONS
res.status(400).json({ error: 'malformed', details })
res.status(404).json({ error: 'task not found' })
res.set('Allow', 'GET, POST, HEAD, OPTIONS').status(405).json({ error: 'method not allowed' })
res.status(409).json({ error: 'email already registered' })
res.status(415).json({ error: 'expected application/json' })
res.status(422).json({ error: 'validation failed', details })
res.status(500).json({ error: 'internal server error', requestId: req.id })
```

```
2xx created/ok/no-content/not-modified
4xx the client can fix it (except 401/403, which need credentials/permission)
5xx the server broke — log it, never describe it
```
