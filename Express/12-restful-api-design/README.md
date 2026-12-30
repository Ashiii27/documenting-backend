# RESTful API Design

> An API is a promise. As soon as somebody has built on it, you can't change it any more just because you've had a better idea.

> **Verification:** all answers shown here come from the [example API](./examples/), with Express 5.3 and Node.js 26.15. Its tests pass, and they notice it if I plant faults.

## Notes

| # | Note | The thing courses forget |
|---|---|---|
| 1 | [What is REST?](./01-what-is-rest.md) | the one part that really matters |
| 2 | [Naming things](./02-resource-naming-conventions.md) | what do you do with "cancel the order"? |
| 3 | [Create, read, update, delete](./03-crud-mapped-to-http-methods.md) | two people, one record, one lost change |
| 4 | [Status codes](./04-proper-status-codes.md) | `200 {"success": false}` |
| 5 | [Versions](./05-api-versioning.md) | a new field can also break something |
| 6 | [A complete API](./06-building-a-complete-crud-api.md) | all of it together, with tests |

**New to this?** 1 to 4, then try 6. Read 5 when somebody else uses your API.

## On one page

```mermaid
flowchart LR
  a["GET /v1/tasks/7"] --> b["<b>method</b><br/>what should happen?"]
  a --> c["<b>address</b><br/>which thing?"]
  d["200 OK<br/>ETag: 3<br/>{ title: … }"] --> e["<b>status</b><br/>how did it go?"]
  d --> f["<b>headers</b><br/>things about the answer"]
  d --> g["<b>body</b><br/>the thing itself"]
```

| | |
|---|---|
| `GET /v1/tasks` | the list, in pages |
| `POST /v1/tasks` | a new one → `201` and `Location` |
| `GET /v1/tasks/7` | one of them |
| `PATCH /v1/tasks/7` | change a part |
| `DELETE /v1/tasks/7` | away with it → `204` |

If somebody knows this table, they can guess three quarters of your API without documentation. **That's the whole point of REST: no surprises.**

## Try it

```console
$ cd Express/12-restful-api-design/examples && npm ci && npm start
$ npm test
```

This is only one way to build an API. For live data, there are [WebSockets and SSE](../../BeyondREST/26-realtime-webhooks-uploads/). For services among themselves, there's [gRPC, and for apps with many kinds of screens, GraphQL](../../BeyondREST/27-graphql-and-grpc/).

---

[← 11. Middleware](../11-middleware/) · [Express](../README.md) · **Next:** [01. What is REST?](./01-what-is-rest.md) →
