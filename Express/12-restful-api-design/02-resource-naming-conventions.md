# Resource naming conventions

The URL is the API's public vocabulary. Once clients hard-code it, renaming is a
breaking change — so the naming rules are worth getting right on day one.

## 1. Nouns, plural, lowercase, hyphenated

```
✅ /tasks                 ❌ /task              (singular)
✅ /tasks                 ❌ /getTasks          (verb)
✅ /tasks                 ❌ /task_list         (separator + singular)
✅ /line-items            ❌ /lineItems         (camelCase in a URL)
✅ /line-items            ❌ /line_items        (underscores: hostile to some tooling)
✅ /api/v1/tasks          ❌ /API/V1/Tasks      (capitalisation is noise)
```

**Plural** because the URL identifies a *collection*, and `/tasks/7` is then an
obvious member of it:

```
/tasks          collection
/tasks/7        member
/tasks/7/comments   sub-collection of a member
```

Naming the collection `/task` produces `/task/7`, which reads like a type annotation,
and forces a decision on every future route.

**Hyphens** rather than underscores: some clients and CDNs treat `_` as a word
character, and auto-linkers truncate URLs at underscores. Hyphens are also what search
engines and RFC 3986 examples use.

**Lowercase** because URLs are case-sensitive past the host — `/Tasks` and `/tasks` are
different resources to a browser. Express is case-insensitive by **default** (verified
in [Routing](../10-routing/06-express-router.md) §6), which hides the problem until
you put a strict proxy in front.

## 2. Identifiers go in the path, not the query

```
✅ GET /tasks/7
❌ GET /tasks?id=7
❌ GET /tasks/id/7
```

`/tasks/7` is a resource; `/tasks?id=7` is a search whose result happens to be one
item. Consequences of getting this wrong:

- **Caching** keys on the whole URL; query strings are frequently ignored by default
  cache configurations, so `/tasks?id=7` and `/tasks?id=8` can collide.
- **`HEAD`/`ETag`/conditional GET** work per-URL — you lose precise invalidation.
- **Linkability** — `/tasks/7` is a stable identifier you can put in an email.

Query strings are for *modifying* a collection request:

```
/tasks?done=true&sort=-createdAt&limit=20&offset=0
```

## 3. Nesting: two levels, then stop

```
✅ /users/7/tasks           a user's tasks
✅ /tasks/7/comments        a task's comments
⚠️ /users/7/tasks/9/comments   already hard to read
❌ /orgs/3/projects/12/issues/45/comments/2/replies
```

Deep nesting encodes a query as a path. Once you're four levels down, the parent ids
are always known by the client anyway — and every route has to re-validate them.

The standard escape hatch: **the child is also a top-level resource.**

```
GET /comments/2                     same object, flat URL
GET /comments?taskId=7              the collection filtered
GET /tasks/7/comments               convenient scoped view
```

Keep the nested route only when the parent is genuinely required to resolve the child
(comments that only exist inside a task, with no global id space).

## 4. Plural collection, singular member

```
GET  /tasks          → array
GET  /tasks/7        → object
POST /tasks          → create in the collection
DELETE /tasks/7      → remove the member
```

Never mix: `/tasks` returning an object with an `items` key is fine (that's an
envelope), but `/task/7` for the member breaks the pattern.

The envelope question comes up here:

```json
// bare array
[ { "id": 1 }, { "id": 2 } ]

// envelope — what this topic's API returns
{ "data": [ { "id": 1 }, { "id": 2 } ], "meta": { "total": 2, "limit": 20, "offset": 0 } }
```

Envelopes win as soon as you need pagination metadata, because a bare JSON array has
nowhere to put it. Our implementation returns `{ data, meta }`
([note 06](./06-building-a-complete-crud-api.md)).

## 5. Actions that aren't CRUD

Some operations don't map to create/read/update/delete. Three options, in order of
preference:

**(a) Model the state as a field and PATCH it** — best when the action is really a
state change:

```js
PATCH /api/v1/tasks/7
{ "done": true }
```

**(b) Model the action as a sub-resource you create** — the "controller" pattern. It
stays REST-shaped because you're POSTing a noun:

```js
POST /api/v1/tasks/7/completion      // creates a completion event
POST /api/v1/tasks/7/assignments     // { "userId": 3 }
POST /api/v1/users/7/password-resets // { "email": "…" }
```

**(c) Verb in the path** — pragmatic, common, and honest about being RPC:

```js
POST /api/v1/tasks/7/complete
POST /api/v1/reports/2026-10/generate
```

Choose (a) by default, (b) for anything with history or side effects worth recording,
(c) when the action is genuinely an operation and (a)/(b) would be contortion. What you
should **not** do is hide an action behind `GET`:

```js
GET /api/v1/tasks/7/delete        // ❌ a crawler, a prefetcher or a cache will fire it
```

## 6. Sorting, filtering, pagination

Everything that narrows a collection stays in the query string:

```
GET /tasks?done=true                      filter
GET /tasks?q=docs                         search
GET /tasks?sort=-createdAt                sort (leading minus = descending)
GET /tasks?limit=20&offset=40             pagination (offset-based)
GET /tasks?cursor=eyJpZCI6NDB9&limit=20   pagination (cursor-based, for big data)
GET /tasks?fields=id,title                sparse fieldsets
```

Verified against the demo API:

```console
$ curl 'http://localhost:3498/api/v1/tasks?limit=2&offset=0'
ids: [1, 2]  meta: {'total': 3, 'limit': 2, 'offset': 0, 'hasMore': True}

$ curl 'http://localhost:3498/api/v1/tasks?done=true'
done=true -> [(2, 'ship api')]  {'total': 1, 'limit': 20, 'offset': 0, 'hasMore': False}

$ curl 'http://localhost:3498/api/v1/tasks?q=rev'
q=rev -> [(3, 'review pr')]
```

Conventions worth adopting:

| Parameter | Meaning |
|---|---|
| `limit`, `offset` | or `page`, `pageSize` — pick one, document it |
| `sort=-createdAt,title` | leading `-` = descending; comma-separated for multi-key |
| `q` | free-text search |
| `fields=id,title` | sparse fieldsets |
| `cursor` | opaque token for cursor pagination |

**Always cap `limit`.** Verified in the demo: `Math.min(Math.max(Number(limit) || 20, 1), 100)`.
An uncapped `?limit=1000000` is a denial-of-service with a friendly name.

## 7. Consistency beats cleverness

Pick these once and apply them everywhere:

| Decision | Recommendation |
|---|---|
| separator in paths | kebab-case: `/line-items` |
| JSON field casing | `camelCase` (JS clients) or `snake_case` (Go/Python) — one, project-wide |
| query params | `camelCase`: `?pageSize=20` |
| plural | always plural, including nested |
| trailing slash | none: `/tasks` (Express treats `/tasks/` the same unless `strict` is on) |
| version placement | differentiator: `/api/v1/tasks` (note 05) |
| id type in path | `/tasks/7` — string params, converted and validated server-side |

Mixing them is what makes an API feel hostile:

```
/api/v1/getUserTasks?UserID=7        ← verb, camel+capital, query-id
/api/v1/tasks?user_id=7              ← better
/api/v1/users/7/tasks                ← best, if the parent matters
```

## 8. The URL map for the demo API

```
GET    /api/v1/tasks             list (filter, search, paginate)
POST   /api/v1/tasks             create
GET    /api/v1/tasks/:id         read one
PUT    /api/v1/tasks/:id         replace
PATCH  /api/v1/tasks/:id         update
DELETE /api/v1/tasks/:id         remove

GET    /api/v2/tasks             v2 list (renamed fields, links)
GET    /api/v2/tasks/:id         v2 read one
```

Nothing here is surprising — which is the goal. A reader who knows REST can guess
every route correctly before opening the docs.

## 9. Anti-patterns, and what to do instead

| Anti-pattern | Problem | Better |
|---|---|---|
| `/getTasks`, `/createTask` | verbs in URLs; ignores HTTP | `GET /tasks`, `POST /tasks` |
| `/tasks/7/delete` with GET | unsafe GET; caches and crawlers fire it | `DELETE /tasks/7` |
| `/task` (singular) | member lookup becomes `/task/7` | `/tasks` |
| `/tasks?id=7` | conflates resource with search; breaks caching | `/tasks/7` |
| `/tasks.json` | format in the path; one format only | `Accept: application/json` |
| `/tasks/all` | collides with an id namespace | `/tasks` |
| `POST /tasks/bulkDelete` | escape hatch for a bad client | per-item `DELETE`, or a documented bulk endpoint |
| six-level nesting | every route re-validates the chain | 2 levels + flat child resource |
| `/API/V1/GetAllTasks` | case-sensitive, verb-shaped | `/api/v1/tasks` |

## 10. Checklist

- [ ] plural nouns, kebab-case, lowercase, no extensions
- [ ] ids in the path; filters/sort/pagination in the query
- [ ] nesting ≤ 2 levels, with a flat route for the child
- [ ] actions modelled as state (`PATCH`), sub-resources (`POST`), or an explicit verb
      — never as `GET`
- [ ] the same conventions for casing across paths, params, and JSON
- [ ] `limit` capped server-side, `sort` allowlisted
