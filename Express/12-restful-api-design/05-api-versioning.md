# API versioning (`/api/v1/...`)

A version number is a promise: **"this contract will keep working until I say
otherwise."** It exists so you can make a breaking change without breaking every
client at once.

The hard part isn't the URL scheme. It's deciding what counts as breaking, and having a
deprecation process instead of a surprise.

> Verified on Express 5.3.0 / Node v22.22.3: two versions mounted side by side sharing
> one data store, with deprecation headers.

## 1. What counts as breaking

| Change | Breaking? |
|---|---|
| Add a new endpoint | no |
| Add a new optional field to a response | no |
| Add a new optional request field | no |
| Add a new enum value to a response field | ⚠️ often — clients switch exhaustively |
| Rename a field | **yes** |
| Remove a field | **yes** |
| Change a field's type (`"7"` → `7`) | **yes** |
| Make an optional request field required | **yes** |
| Change validation rules to reject previously-accepted values | **yes** |
| Change a status code for the same situation | **yes** |
| Change pagination defaults | ⚠️ usually |
| Change auth requirements | **yes** |

Anything in the "no" column ships **without** a version bump. That's the discipline
that keeps you off `v17`: most changes are additive, and additive changes just happen.

## 2. The four strategies

| Strategy | Example | Pros | Cons |
|---|---|---|---|
| **URI path** | `GET /api/v1/tasks` | obvious, cache-friendly, trivially routable, easy to test with curl | the URL "isn't the resource" purists complain; every link carries the version |
| **Query param** | `GET /api/tasks?version=2` | one URL space | easily dropped by clients; caches must vary on the query; ugly in logs |
| **Custom header / media type** | `Accept: application/vnd.acme.v2+json` | clean URLs; matches HTTP content negotiation | invisible in a browser; hard to test; proxies may rewrite `Accept` |
| **Hostname** | `api-v2.acme.com` | total isolation, easy to retire | infrastructure, certificates, DNS, CORS per host |

**Use the URI path.** Every practical argument favours it: it's visible in logs, it
shows up in stack traces, `curl` works without special headers, and Express can route
it with a single `app.use('/api/v1', …)`.

```js
app.use('/api/v1', v1Router);
app.use('/api/v2', v2Router);
```

## 3. Mounting two versions over one implementation

The mistake is duplicating the business logic per version. Do this instead: **one
store/service, thin per-version serialisers.**

```js
// src/app.js
const v1 = express.Router();
v1.use(require('./routes/tasks').router);
v1.use(notFoundHandler);

app.use('/api/v1', v1);

const v2Router = express.Router();
v2Router.use('/', require('./routes/v2').router);
v2Router.use(notFoundHandler);
app.use('/api/v2', v2Router);
```

```js
// src/routes/v2.js — same store, different contract
const toV2 = (task) => ({
  id: task.id,
  name: task.title,                       // renamed field
  completed: task.done,
  links: { self: `/api/v2/tasks/${task.id}` },
});

router.get('/tasks', (req, res) => {
  const { total, items } = store.list({ limit: 100, offset: 0 });
  res.json({ items: items.map(toV2), total });    // different envelope
});
```

Verified — the same task through both versions:

```console
$ curl http://localhost:3498/api/v1/tasks
{ "data": [ { "id": 1, "title": "shared data", "done": true,
              "createdAt": "…", "updatedAt": "…" } ],
  "meta": { "total": 1, "limit": 20, "offset": 0, "hasMore": false } }

$ curl http://localhost:3498/api/v2/tasks
{ "items": [ { "id": 1, "name": "shared data", "completed": true,
               "links": { "self": "/api/v2/tasks/1" } } ],
  "total": 1 }
```

One `Map`, two shapes. `title → name`, `done → completed`, `data/meta → items/total`,
plus a `links` object. That's what a version is for: **the shape, not the data.**

Unknown and unversioned paths fall through to a JSON 404, which is the behaviour you
want for a typo'd client:

```console
$ curl http://localhost:3498/api/v3/tasks   → 404 {"error":"not found","method":"GET","path":"/api/v3/tasks"}
$ curl http://localhost:3498/tasks          → 404 {"error":"not found","path":"/tasks"}
```

## 4. Deprecating v1 without breaking it

The header set that does the job — verified on every v1 response:

```js
app.use('/api/v1', (req, res, next) => {
  res.set('Deprecation', 'true');                              // RFC 9745 / draft
  res.set('Sunset', 'Wed, 01 Jul 2026 00:00:00 GMT');          // RFC 8594
  res.set('Link', '</api/v2>; rel="successor-version"');
  next();
}, v1);
```

```console
$ curl -i http://localhost:3498/api/v1/tasks
HTTP/1.1 200 OK
Deprecation: true
Sunset: Wed, 01 Jul 2026 00:00:00 GMT
Link: </api/v2>; rel="successor-version"
```

A client that reads headers learns three things without a changelog: *this is
deprecated, here's when it dies, here's where to go.* Machines can automate the
migration; humans get a date.

The rest of the process is organisational, but cheap to build:

- **Announce** with a date, in the changelog and the docs.
- **Instrument** — count requests per version. Verified cheap way: log
  `req.baseUrl` in your access middleware, and watch the v1 count go to zero.
- **Warn in-band** with the headers above, plus a `Warning: 299 - "API v1 is
  deprecated, see /api/v2"` if you want to be loud.
- **Keep both live** for at least one public release cycle — longer than you think for
  mobile clients that update slowly.
- **Then remove**, and return `410 Gone` for a while before `404`, so the error message
  can say "v1 was retired, use v2" instead of looking like a typo.

## 5. Defaults, redirects, and "latest"

Avoid `/api/latest`. It means the same URL returns different things over time — the
opposite of what a stable API is, and a cache poisoning risk.

If you must support an unversioned entry point, make it an explicit redirect you
control:

```js
app.use('/api', (req, res) => {
  res.redirect(307, `/api/v1${req.originalUrl.slice(4)}`);   // 307 preserves the method
}, );
```

…or mount v1 at both `/api` and `/api/v1` (aliasing), and decide that `/api` follows
v1 forever. Both are fine; what's not fine is `/api` silently following the newest
version.

## 6. What not to do

- **Don't version per field.** `{"title": "x", "title_v2": "y"}` is a maintenance
  graveyard.
- **Don't maintain v1 by branching inside handlers.**

  ```js
  // ❌ every handler grows an if (version === 1)
  if (req.baseUrl === '/api/v1') return res.json({ title: task.title });
  res.json({ name: task.title });
  ```

  Per-version routers + serialisers keep the branching at the edge, where you can see
  it.
- **Don't bump the version for additive changes.** A new field doesn't need v3.
- **Don't ship `/api/v2` before v1 has users.** A version with no clients is debt you
  maintain for free.

## 7. When to bump

```
Breaking change needed?
├─ Can you make it additive instead?
│   ├─ yes → add an optional field / a new endpoint, no new version
│   └─ no → keep the old shape on /api/v1, ship the new one on /api/v2
└─ Both must coexist → mount both, deprecate v1 with Sunset, delete when the
   request count for v1 reaches zero
```

A healthy API can stay on v1 for years. If you're on v9, look at the changelog and
you'll usually find renamed fields that could have been added alongside the old ones.

## 8. Testing two versions side by side

```bash
# same data, two contracts
curl -s localhost:3000/api/v1/tasks | jq '.data[0] | keys'
curl -s localhost:3000/api/v2/tasks | jq '.items[0] | keys'

# deprecation headers are present on v1 only
curl -sI localhost:3000/api/v1/tasks | grep -iE 'deprecation|sunset|link'
curl -sI localhost:3000/api/v2/tasks | grep -icE 'deprecation|sunset'   # 0
```

A contract test per version (`node --test` + `fetch`, or `supertest`) is what stops v2
work from accidentally changing v1: freeze the response shape as a snapshot, and let
the test fail when a field moves.

## 9. Pitfalls

- **Versioning the framework, not the contract.** The version describes the API's
  shape, not an internal release.
- **`/api/v1/` vs `/api/v1`** — pick one; Express treats them the same by default, but a
  strict proxy won't.
- **Deprecating without telemetry** — you can't tell when it's safe to delete.
- **Removing v1 while mobile clients are still on it.** Sunset dates measured in
  months, not weeks.
- **Different auth between versions** — clients upgrading get a surprise 401; document
  it, and keep both auth paths working during the overlap.
- **Two code paths that diverge silently** — share the store/service, differ only in
  the serialiser.
- **`/api/latest`** — don't.

## 10. Cheat sheet

```js
// mount
app.use('/api/v1', v1Router);
app.use('/api/v2', v2Router);

// deprecate
res.set('Deprecation', 'true');
res.set('Sunset', 'Wed, 01 Jul 2026 00:00:00 GMT');
res.set('Link', '</api/v2>; rel="successor-version"');

// retire
res.status(410).json({ error: 'API v1 was retired on 2026-07-01, use /api/v2' });
```

```
strategy:    URI path (/api/v1) — visible, routable, cache-friendly
breaking:    rename/remove field, type change, new required field, new rejection,
             status-code change, auth change
not breaking: new endpoint, new optional field, new header
process:     announce → headers → count requests → 410 → 404
```
