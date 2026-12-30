# CRUD operations mapped to HTTP methods

> Ada and Bob open the same task. Ada corrects the title and saves. Bob sets the date and saves. Ada's title is gone. Nobody gets an error message.

**New to this?** Read sections 1 to 3.

## 1. Four letters

**C**reate, **R**ead, **U**pdate, **D**elete. Most of what a backend does is one of these four.

| | Request | Answer |
|---|---|---|
| Create | `POST /tasks` | `201`, the thing, `Location: /tasks/7` |
| Read | `GET /tasks`, `GET /tasks/7` | `200` |
| Update | `PATCH /tasks/7`, `PUT /tasks/7` | `200`, the thing |
| Delete | `DELETE /tasks/7` | `204`, empty |

Always send back the **finished thing** after creating and changing. The client doesn't know the id yet, nor the date, nor that you've cut off the spaces around the title.

```console
$ curl -i -X POST -H 'content-type: application/json' -d '{"title":"buy tea"}' http://localhost:3000/v1/tasks
HTTP/1.1 201 Created
Location: /v1/tasks/1
ETag: "1"

{"id":1,"title":"buy tea","done":false,"createdAt":"2026-12-30T17:21:35.329Z"}
```

## 2. Changing

| Before: `{"title": "buy tea", "done": true}` | After |
|---|---|
| `PATCH` `{"title": "buy milk"}` | `{"title": "buy milk", "done": true}` |
| `PUT` `{"title": "buy milk"}` | `{"title": "buy milk", "done": false}`: what's missing goes back to the beginning |

With `PATCH`, there's a question that you have to decide: what does `null` mean?

| Sent | Meaning |
|---|---|
| `{}` | don't touch the date |
| `{"dueOn": null}` | delete the date |
| `{"dueOn": "2027-01-05"}` | set the date |

"Not there" and "`null`" are two different things. (There's a standard for it: JSON Merge Patch, RFC 7396.) In JavaScript, that's easy to tell apart. In Go, Java and C#, both easily become the same, and then a `PATCH` with only a title deletes the date. In these languages, look for "optional" or "pointer" together with "PATCH".

## 3. Deleting

- **Twice?** The first time `204`, the second time `404`. Both are fine: it's gone.
- **Really delete?** Often you only mark it: `deletedAt`. Then you can get it back. The price: every query has to think of `WHERE deleted_at IS NULL`. One day, one forgets it. And if a person demands the deletion of their data, a mark isn't enough.
- **What hangs on it?** What happens to the comments of a deleted task? Decide that on purpose. [The database can help](../../Database/15b-postgresql-prisma/02-tables-relationships-joins.md).

## 4. Two people, one task

Back to Ada and Bob. It's called a **lost update**, and it happens in nearly every app. The solution: whoever changes something says which version they've seen.

```mermaid
sequenceDiagram
  participant A as Ada
  participant S as API
  participant B as Bob
  A->>S: GET /tasks/1
  S-->>A: ETag: "1"
  B->>S: GET /tasks/1
  S-->>B: ETag: "1"
  A->>S: PATCH, If-Match: "1"
  S-->>A: 200, ETag: "2"
  B->>S: PATCH, If-Match: "1"
  S-->>B: 412, it's "2" by now
  Note over B: loads it again,<br/>sees Ada's title
```

The task has a number that grows with each change. It goes out as `ETag` and comes back as `If-Match`:

```js
const seen = req.get('if-match');
if (seen && seen !== `"${task.version}"`) throw new ApiError(412, 'changed_meanwhile', '…');
```

```
412 {"status":412,"code":"changed_meanwhile","detail":"somebody else has changed this task. Load it again"}
```

⚠️ With a real database, checking first and then saving isn't enough: between the two, somebody else may come. Both belong into **one** command:

```sql
UPDATE tasks SET title = $1, version = version + 1
WHERE id = $2 AND version = $3;      -- 0 rows changed? Then → 412
```

[More about this](../../Database/22-databases-in-depth/02-transactions-and-isolation.md).

(Express also sends an `ETag` by itself, `W/"4e-…"`. It's for saving data: with `If-None-Match`, you get a `304` without content if nothing has changed. The `W/` means "weak": it isn't meant for `If-Match`.)

## 5. Creating twice

The client sends `POST /orders`. The connection breaks before the answer comes. Did it work? If they send it again, there may be two orders. For anything with money, accept an [`Idempotency-Key`](../../Production/25-reliability/03-idempotency.md): the same key gives the same answer, and only one order.

## 6. Many at once (For later)

"Mark these 200 as done." 200 single requests are slow. So:

```
POST /tasks/batch   {"ids": [1, 2, 3], "done": true}
```

Decide and write down: if number 2 fails, does it apply to **all or none**, or to each on its own? "All or none" is easier for everyone. And set a maximum.

If it takes longer than a few seconds, answer with `202 Accepted` and an address where one can ask how far it is: [topic 24](../../Production/24-background-jobs-and-queues/).

## Practice

An app shows a product with stock 5. Two people click on "+1" at the same time. The app sends `PATCH /products/9 {"stock": 6}`. What's in there afterwards, and what would be better?

<details>
<summary>Answer</summary>

6 instead of 7. Both have seen 5 and calculated 6.

`If-Match` would tell the second person, but that's annoying here: there's no real conflict. Better: send the **change**, not the result. `POST /products/9/movements {"amount": 1}`, and in the database `stock = stock + 1`. And you get the history of all movements for free.

</details>

## Cheat sheet

```
POST → 201 + Location + the thing
PATCH: missing = don't touch, null = delete
PUT: missing = back to the default
DELETE → 204, the second time 404
If-Match + version → 412           nobody overwrites anybody
UPDATE … WHERE version = $3        check and write in one step
amounts: send the change (+1), not the result (6)
```

---

[← 02. Naming things](./02-resource-naming-conventions.md) · [12 index](./README.md) · **Next:** [04. Status codes](./04-proper-status-codes.md) →
