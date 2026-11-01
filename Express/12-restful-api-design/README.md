# RESTful API Design

REST is not a library, a header, or a folder structure. It's a set of constraints that
make an HTTP API predictable: URLs that name **things**, methods that say **what
happens to them**, and status codes that say **how it went**.

```js
GET    /api/v1/tasks        → 200  { data: [...], meta: {...} }
POST   /api/v1/tasks        → 201  Location: /api/v1/tasks/7
GET    /api/v1/tasks/7      → 200  { id: 7, ... }
PUT    /api/v1/tasks/7      → 200  (full replacement)
PATCH  /api/v1/tasks/7      → 200  (partial update)
DELETE /api/v1/tasks/7      → 204  (no body)
GET    /api/v1/tasks/999    → 404  { error: "task not found" }
PUT    /api/v1/tasks        → 405  Allow: GET, POST, HEAD, OPTIONS
```

Every line above was captured from a working API built for
[note 06](./06-building-a-complete-crud-api.md), running on Express 5.3.0 / Node
v22.22.3.

| # | Note | Covers |
|---|------|--------|
| 01 | [What is REST?](./01-what-is-rest.md) | the constraints, REST vs RPC, what "stateless" really costs |
| 02 | [Resource naming](./02-resource-naming-conventions.md) | nouns, plurals, nesting, query vs path |
| 03 | [CRUD → HTTP methods](./03-crud-mapped-to-http-methods.md) | POST/GET/PUT/PATCH/DELETE, idempotency, 405 |
| 04 | [Status codes](./04-proper-status-codes.md) | which code for which outcome, error bodies |
| 05 | [API versioning](./05-api-versioning.md) | `/api/v1`, alternatives, deprecation |
| 06 | [Complete CRUD API](./06-building-a-complete-crud-api.md) | the whole thing, file by file |

## The one-page model

```
URL        names a resource            /tasks, /tasks/7, /tasks/7/comments
method     names the operation         GET, POST, PUT, PATCH, DELETE
status     reports the outcome         2xx ok · 3xx cached · 4xx your fault · 5xx ours
body       carries the representation  JSON in, JSON out
headers    carry the metadata          Location, ETag, Allow, Deprecation
```

A URL should be readable as a **noun phrase**. If you need a verb in it, the design
is probably wrong — with a few well-known exceptions covered in note 02.

## The rules that matter most

1. **Plural nouns in paths.** `/tasks`, not `/task`, `/getTasks`, or `/task_list`.
2. **The method is the verb.** `DELETE /tasks/7`, never `GET /tasks/7/delete`.
3. **Status codes carry meaning.** `201` + `Location` on create, `204` on delete,
   `404` for a missing resource, `422` for an invalid body. Never `200 {ok:false}`.
4. **Statelessness.** Every request carries its own credentials; nothing about the
   caller lives in server memory between requests.
5. **Filtering, sorting, and pagination live in the query string**, not in new paths.
6. **Errors are a documented shape**, not a stack trace — `{ error, details }`
   consistently, with 5xx details logged and not returned.
7. **Version the URL when you must break compatibility**, and only then:
   `/api/v1/...` → `/api/v2/...`.

## What these notes assume

You've read [Routing](../10-routing/) and [Middleware](../11-middleware/) — this topic
is the *design* layer on top of them: what to build, not how the router matches it.

- [Routing](../10-routing/) — `req.params`, `req.query`, `req.body`, routers
- [Middleware](../11-middleware/) — error handlers, 404s, ordering
- [How the Internet Works](../../Foundations/01-how-the-internet-works/) — the verbs and
  status codes at the HTTP level

## A design smell test

Before shipping an endpoint, check:

- Can I tell what it does from `METHOD /path` alone?
- Does the success code distinguish *created* from *updated* from *deleted*?
- Does every failure have the right 4xx, or does everything return 400?
- If the client retries it blindly, is that safe (GET/PUT/DELETE) or duplicated
  (POST)?
- Will adding a field next month break an existing client? (If yes, it's a versioning
  problem, not a design problem — see note 05.)
