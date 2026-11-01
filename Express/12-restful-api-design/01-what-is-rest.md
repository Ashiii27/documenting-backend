# What is REST?

REST = **RE**presentational **S**tate **T**ransfer. Roy Fielding described it in his
2000 dissertation as an *architectural style* — a set of constraints, not a
specification. There is no RFC to comply with and no official test suite; there is a
description of a system that scales well, and a long argument about how literally to
follow it.

The practical version, which is what this topic teaches:

> **Model your domain as resources. Address them with URLs. Manipulate them with the
> standard HTTP methods. Report outcomes with standard status codes. Keep the server
> stateless.**

```js
GET    /api/v1/tasks        // the collection
GET    /api/v1/tasks/7      // one member
POST   /api/v1/tasks        // create a member
DELETE /api/v1/tasks/7      // remove a member
```

That's it. Everything else in this topic is detail about doing it consistently.

> Verified on Express 5.3.0 / Node v22.22.3 against the API built in
> [note 06](./06-building-a-complete-crud-api.md).

## 1. The six constraints

Fielding's constraints, and what each one means for a Node service:

| Constraint | Meaning in practice |
|---|---|
| **Client–server** | The API doesn't render UI; the client doesn't hold your data model. |
| **Stateless** | Every request carries everything needed to handle it: token, params, body. No server-side session state between calls. |
| **Cacheable** | Responses declare whether they may be cached (`Cache-Control`, `ETag`), and clients/proxies honour it. |
| **Uniform interface** | Resources have identifiers (URLs), are manipulated through representations (JSON), messages are self-descriptive (headers + status), and (ideally) links drive discovery. |
| **Layered system** | The client can't tell whether it's talking to your app, a proxy, or a CDN. |
| **Code on demand** *(optional)* | Servers may send executable code (JS). Almost never relevant to an API. |

**Stateless is the one that changes your architecture.** It means:

```js
// ❌ stateful: works on one server, breaks behind a load balancer or on restart
const sessions = new Map();
app.post('/login', (req, res) => { sessions.set(cookie, user); });

// ✅ stateless: the token carries the identity; any instance can verify it
app.use((req, res, next) => {
  req.user = verifyJwt(req.get('authorization'));   // no lookup needed
  next();
});
```

Cost of statelessness: bigger tokens and more signature verification.
Benefit: any instance can serve any request, so you can run ten of them behind a load
balancer with no affinity, restart freely, and scale horizontally. Every serverless
platform requires it.

In-memory app state (like the `Map` in our demo store) is **not** the same thing as
session state — it's application data. It is, however, a reminder that this demo
wouldn't survive a restart or two replicas; that's a storage problem, not a REST one.

## 2. Resources and representations

A **resource** is a thing: a task, a user, a comment. A **representation** is a
serialisation of its current state: JSON, HTML, CSV.

The same resource can have several representations, chosen by the client:

```js
app.get('/thing', (req, res) => {
  res.format({
    'application/json': () => res.json({ ok: true }),
    'text/html': () => res.send('<p>ok</p>'),
    default: () => res.status(406).json({ error: 'not acceptable' }),
  });
});
```

Verified against `Accept` headers:

```console
Accept: application/json -> 200 application/json; charset=utf-8  {"ok":true}
Accept: text/html        -> 200 text/html; charset=utf-8         <p>ok</p>
Accept: image/png        -> 406 {"error":"not acceptable"}
(no Accept header)       -> 200 application/json                 (first key wins)
```

`406 Not Acceptable` is the correct answer when you can't produce anything the client
asked for. In practice most APIs are JSON-only and skip the negotiation — but the
status still matters if you ever add CSV export or an HTML view.

## 3. REST vs RPC — the honest comparison

| | REST | RPC (gRPC, SOAP, JSON-RPC) |
|---|---|---|
| Addresses | resources (`/tasks/7`) | operations (`POST /tasks.delete`) |
| Verbs | HTTP methods, fixed set | defined by the API |
| Caching | built into HTTP semantics | usually custom |
| Discoverability | URLs + links | schema/IDL |
| Best at | public APIs, CRUD, caching, proxies | internal service calls, high-throughput, complex operations |

The practical difference shows up in naming:

```js
// RPC-shaped (works, but you rebuild HTTP badly)
POST /api/getTasks
POST /api/createTask
POST /api/deleteTaskById

// REST-shaped
GET    /api/v1/tasks
POST   /api/v1/tasks
DELETE /api/v1/tasks/7
```

The REST version gets caching, `HEAD`, `OPTIONS`, conditional requests, and status
codes for free — because every proxy in the world already understands them.

## 4. The Richardson Maturity Model

A useful way to describe how "RESTful" an API is:

| Level | Name | What it looks like |
|---|---|---|
| 0 | The swamp of POX | One endpoint, one verb: `POST /api {"action":"getTasks"}` |
| 1 | Resources | Distinct URIs per thing: `POST /tasks/7` |
| 2 | HTTP verbs | Methods + status codes: `DELETE /tasks/7 → 204` |
| 3 | Hypermedia (HATEOAS) | Responses include links that drive the next call |

**Most APIs that call themselves REST are level 2** — and that's fine. Level 2 is
where the practical benefits are: caching works, status codes are meaningful, and
tooling understands it.

Level 3 (HATEOAS — clients follow `links` rather than building URLs) is rare in public
APIs because clients hard-code URLs anyway. A light version costs little:

```json
{
  "id": 7,
  "title": "write docs",
  "links": { "self": "/api/v1/tasks/7", "comments": "/api/v1/tasks/7/comments" }
}
```

Our v2 router returns exactly that shape for `self`. It's a hint, not a contract.

## 5. What REST is not

- **"JSON over HTTP" is not REST.** If every request is `POST /api` with an `action`
  field, you have an RPC endpoint with a JSON content type.
- **REST is not a database mapping.** Resources can be views, joins, or computed
  values. `/reports/monthly` is a perfectly good resource.
- **REST doesn't require HATEOAS, JSON, or versioned URLs.** Those are conventions
  layered on top.
- **REST doesn't forbid non-CRUD operations.** It asks you to model them *as
  resources* where you reasonably can (note 02, §6).

## 6. The parts you should actually honour

A pragmatic checklist for a JSON API — this is what the rest of the topic builds:

- [ ] URLs are plural nouns, hierarchical, lowercase, hyphenated
- [ ] Methods carry the verb; no `?action=` parameters
- [ ] `POST` → `201` + `Location`; `DELETE` → `204`; misses → `404`
- [ ] Invalid input → `4xx` with a documented error body
- [ ] `GET` is safe and cacheable (`ETag`, `Cache-Control`)
- [ ] No client identity held in server memory between requests
- [ ] Filtering/sorting/pagination as query parameters
- [ ] A single, consistent error envelope
- [ ] Versioned prefix (`/api/v1`) so a breaking change has somewhere to go
- [ ] `HEAD` and `OPTIONS` behave (they come free unless you break them)

Notes 02–06 take these one at a time.
