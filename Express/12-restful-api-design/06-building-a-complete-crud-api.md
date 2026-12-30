# Building a complete CRUD API

> You now know all the parts. Here they are together: about 200 lines, with tests that notice it if something breaks.

> **Verification:** the code is in [`examples/`](./examples/). `npm test` passes. I planted five faults one after the other, and the tests caught each of them.

## 1. Who does what?

```mermaid
flowchart LR
  r["request"] --> t["tasks.mjs<br/>routes"]
  t --> i["input.mjs<br/>checks"]
  t --> s["store.mjs<br/>keeps the data"]
  i -.->|"throws"| e["errors.mjs<br/>one shape"]
  t -.->|"throws"| e
```

| File | Knows about HTTP? | Job |
|---|---|---|
| [`server.mjs`](./examples/server.mjs) | | starts it |
| [`src/app.mjs`](./examples/src/app.mjs) | yes | puts everything together, versions 1 and 2 |
| [`src/tasks.mjs`](./examples/src/tasks.mjs) | yes | routes. Translates, and nothing more |
| [`src/input.mjs`](./examples/src/input.mjs) | a little | what may come in? |
| [`src/store.mjs`](./examples/src/store.mjs) | **no** | keeps tasks. A database could be here |
| [`src/errors.mjs`](./examples/src/errors.mjs) | yes | one shape for all errors |

The most important "no" is the one at `store.mjs`. No `req`, no `res`, no status codes. That's why you can replace it with a database in [topic 16](../16-database-to-express/) without touching the routes.

## 2. The input

```js
const RULES = {
  title: (v) => (typeof v === 'string' && v.trim() !== '' && v.length <= 200 ? null : 'must be a text of 1 to 200 characters'),
  done: (v) => (typeof v === 'boolean' ? null : 'must be true or false'),
};
```

Every name that isn't in this list is refused: `isAdmin` → 422 "is not known". So a typing mistake (`titel`) is noticed, and [nobody sneaks anything in](../10-routing/04-request-body.md). All problems are collected and reported together.

In a real project, I'd use `zod` for this. Here it's by hand, so that you see that there's no magic in it.

## 3. The routes

```js
router.param('id', (req, res, next, raw) => {
  req.task = store.find(number('id', raw, 1));
  if (!req.task) throw new ApiError(404, 'no_such_task', `there is no task ${raw}`);
  next();
});

router.route('/:id')
  .get((req, res) => send(res, req.task))
  .patch(unchanged, (req, res) => send(res, store.update(req.task.id, readTask(req, { partial: true }))))
  .delete(unchanged, (req, res) => { store.remove(req.task.id); res.status(204).end(); })
  .all(only('GET, HEAD, PUT, PATCH, DELETE'));
```

Look at how short they are. "Does it exist?" is in one place, "has somebody changed it?" (`unchanged`) in one place, and all errors are simply thrown. What's left can be read out loud.

## 4. Tests that turn pages

The tests start the app with port `0` ("any free one") and send real requests. The most interesting one deletes a task **while** pages are being turned:

```js
while (address) {
  const { body } = await call('GET', address);
  seen.push(...body.items.map((t) => t.id));
  if (seen.length === 3) await call('DELETE', `/v1/tasks/${made[0]}`);
  address = body.next;
}
assert.deepEqual(seen, made);
```

With `offset`, this one would fail.

### Do the tests notice anything?

Green tests only prove something if they can also be red. So I broke the code on purpose:

| Fault | Noticed by |
|---|---|
| `If-Match` is ignored | "two people change the same task" |
| `after` with `>=` instead of `>` | "turning pages" |
| 500 instead of 404 | "every mistake gets its own status" |
| unknown fields are accepted | "every mistake gets its own status" |
| `PUT` keeps old values | "create, read, change, delete" |

Do that with your own tests now and then. [Topic 21](../../Testing/21-testing/) is about it.

## 5. What's missing for the real world?

| | |
|---|---|
| Everything's gone after a restart | [database](../../Database/), then [topic 16](../16-database-to-express/) |
| Everybody sees everything | [login](../../Security/19-authentication-and-authorization/) |
| No limit on requests | [topic 20](../../Security/20-api-security/04-limits-and-abuse.md) |
| No log | [topic 11](../11-middleware/03-application-level-middleware.md), [29](../../Operations/29-observability/) |
| Nobody knows how it works | a description in **OpenAPI**. From this, documentation, clients and checks can be generated. FastAPI and ASP.NET write it by themselves |

## 6. Your turn

Add these, each with a test **first**:

1. `dueOn`: a date such as `2027-01-05`, or `null`. What happens with `2027-02-30`?
2. `GET /v1/tasks?q=tea` searches in the title.
3. `POST /v1/tasks/7/comments` and `GET /v1/tasks/7/comments`. What happens to the comments if the task is deleted?

<details>
<summary>Hints</summary>

1. `new Date('2027-02-30')` doesn't give an error, but March 2. So convert it and compare: `new Date(v).toISOString().slice(0, 10) === v`. And with an invalid date like `2027-13-01`, `toISOString()` throws, so check for that first.
2. Also with a maximum length, and `q` can be a list (`?q=a&q=b`).
3. `router.use('/:id/comments', …)` with `mergeParams`. For the deletion: delete them as well, or refuse with a 409. Both are defensible, silently leaving them behind isn't.

</details>

And if you'd like to see the same kind of API in Python, Go, Java and C#: [topic 18](../../Languages/18-one-api-five-languages/).

---

[← 05. Versions](./05-api-versioning.md) · [12 index](./README.md) · **Next topic:** [13. Calling and debugging your API](../13-calling-and-debugging-your-api/) →
