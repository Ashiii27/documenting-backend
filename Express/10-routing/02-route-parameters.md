# Route parameters (`req.params`)

> You add `/users/me`, so that people can see their own profile. It answers: "There's no user with the id *me*."

**New to this?** Read sections 1 to 3.

## 1. Placeholders

```js
app.get('/users/:userId/books/:bookId', (req, res) => {
  res.json(req.params);
});
```

```console
$ curl http://localhost:3000/users/7/books/42
{"userId":"7","bookId":"42"}
```

Look closely: `"7"`, in quotation marks. **It's always a text.** And it can be any text:

| Somebody sends | `req.params.id` |
|---|---|
| `/tasks/7` | `"7"` |
| `/tasks/abc` | `"abc"` |
| `/tasks/ada%20l` | `"ada l"`: decoded already |
| `/tasks/a%2Fb` | `"a/b"`: a slash may be in it! |
| `/tasks/7/8` | no match: one placeholder, one part |
| `/tasks/%zz` | 400 from Express. Your function isn't even called |

The one with the slash matters if you make a file path out of it: `..%2F..%2F.env`. [How to prevent this](../../Foundations/07-builtin-node-modules/01-path.md).

## 2. Check, then convert

```js
if (!/^[1-9]\d{0,8}$/.test(req.params.id)) {
  return res.status(400).json({ error: 'the id must be a number' });
}
const id = Number(req.params.id);
```

Why not just `Number(…)`?

| | `Number(x)` | `parseInt(x)` |
|---|---|---|
| `"abc"` | `NaN` | `NaN` |
| `"12abc"` | `NaN` | **12** |
| `"1e3"` | **1000** | 1 |
| `""` | **0** | `NaN` |

If `NaN` gets into your database query, you get a 500, or an empty result with no hint. A 400 right at the door is kinder to everyone.

If many routes use the same `:id`, write it once:

```js
router.param('id', (req, res, next, raw) => {
  if (!/^[1-9]\d{0,8}$/.test(raw)) return res.status(400).json({ error: 'the id must be a number' });
  req.task = tasks.get(Number(raw));
  if (!req.task) return res.status(404).json({ error: 'no such task' });
  next();
});
```

It runs before every route with `:id` in it. After that, `req.task` is always there.

⚠️ That the id is **valid** doesn't mean that this person may see it. `/orders/42` from Bob, though order 42 is Ada's: that's one of the most common security holes in APIs. [Topic 19](../../Security/19-authentication-and-authorization/) is about it.

## 3. The first one wins

```js
app.get('/users/:id', one);
app.get('/users/me', me);      // is never reached
```

Express goes through the list from top to bottom and takes the first that fits. And `me` fits `:id`. No warning, no error.

```mermaid
flowchart LR
  r["GET /users/me"] --> a{{"/users/:id<br/>fits?"}}
  a -->|"yes, id = me"| x["one()<br/>no such user"]
  a -.-|"never gets here"| b["/users/me"]
  class x bad
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

**So: fixed addresses first, placeholders after them.** Other languages see this differently. I registered the same two routes, in the same wrong order:

| | `GET /users/me` |
|---|---|
| Express | the user with id "me" |
| FastAPI | the user with id "me" |
| Go | **you** |
| ASP.NET | **you** |

Go and ASP.NET (and Spring) take the more **precise** address, no matter where it is. Go even refuses to start if two routes are equally precise and contradict each other. Try it: [`order.mjs`](./examples/order.mjs), [`order.py`](./examples/order.py), [`order.go`](./examples/order.go).

## 4. Everything below it, and optional parts (For later)

```js
app.get('/files/*path', (req, res) => res.json(req.params));   // GET /files/a/b%2Fc → {"path":["a","b/c"]}
app.get('/reports{/:year}', report);                           // with and without a year
```

`path` is a **list**, not a text. In Express 4, both were written differently, and [the old way doesn't start any more](../README.md).

For optional parts, two routes are usually clearer. "All reports" and "one year" are two different answers anyway.

## 5. Address or question mark?

| | |
|---|---|
| `/users/7` | **which** thing: into the address |
| `/users?role=admin&page=2` | **how** to show them: after the question mark |

A little test: if you leave it out, does the question still make sense? "All users, no matter which role": yes. So it's a filter, and [belongs after the question mark](./03-query-strings.md).

And put no secrets into either. Addresses end up in logs, in the browser's history, and at other websites.

## Practice

Which of these four can answer `GET /tasks/count`?

```js
app.get('/tasks', a);
app.get('/tasks/:id', b);
app.get('/tasks/count', c);
app.get('/tasks/*rest', d);
```

<details>
<summary>Answer</summary>

`b`, `c` and `d` would all fit. `b` comes first, so it gets it, with the id `"count"`. Move `c` above `b`.

`a` doesn't fit: an address must match as a whole.

</details>

## Cheat sheet

```
req.params.id                always a text, already decoded
/^[1-9]\d{0,8}$/.test(id)    check, then Number()
router.param('id', …)        once for all routes with :id
fixed before placeholder     /users/me above /users/:id
/files/*path                 everything below, as a list
/reports{/:year}             optional
```

---

[← 01. Methods](./01-http-methods.md) · [10 index](./README.md) · **Next:** [03. After the question mark](./03-query-strings.md) →
