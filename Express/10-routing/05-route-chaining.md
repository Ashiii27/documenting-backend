# Route chaining (`app.route`)

> A colleague writes `PUT` instead of `PATCH`. Your API says "404 Not Found". They spend an hour looking for a typing mistake in the address. There isn't one.

## 1. Write the address only once

```js
app.get('/tasks/:id', show);
app.patch('/tasks/:id', change);
app.delete('/tasks/:id', remove);
```

Three times the same text, three chances to mistype it. This does the same:

```js
app.route('/tasks/:id')
  .get(show)
  .patch(change)
  .delete(remove);
```

And you see at one glance what's possible with a task.

## 2. Something that comes before all of them

`.all()` runs for every method. First in the chain, it's good for what they all need:

```js
app.route('/tasks/:id')
  .all(loadTask)          // finds it, or answers 404
  .get(show)
  .patch(change)
  .delete(remove);
```

The order counts: `.all()` after `.get()` isn't reached by a `GET`. And if `loadTask` forgets to call `next()`, the request [hangs forever](../11-middleware/02-next-function.md).

## 3. Last in the chain: an honest 405

Express answers 404 for a method that you haven't written. "Doesn't exist" isn't true, though. The address exists! The right answer is **405**, with a list of what would work:

```js
app.route('/tasks')
  .get(list)
  .post(create)
  .all((req, res) => res.status(405).set('Allow', 'GET, HEAD, POST').json({ error: 'method not allowed' }));
```

```console
$ curl -i -X PUT http://localhost:3000/tasks
HTTP/1.1 405 Method Not Allowed
Allow: GET, HEAD, POST
```

The colleague from the beginning now sees at once what's wrong.

```mermaid
flowchart LR
  r["PUT /tasks"] --> q{{"address known?"}}
  q -->|"no"| a["404"]
  q -->|"yes"| m{{"method known?"}}
  m -->|"no"| b["405 + Allow"]
  m -->|"yes"| c["your function"]
  class c good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

Go, FastAPI and ASP.NET do that by themselves. (With this `.all`, `OPTIONS` gets a 405 as well. If websites at other addresses use your API, the `cors` package answers before that.)

## 4. When not to chain

If each method has other steps before it, single lines are easier to read:

```js
app.get('/profile', cache(60), showProfile);
app.post('/profile', requireLogin, changeProfile);
```

⚠️ This is also where the most dangerous mistake happens: `requireLogin` is in two lines, and forgotten in the third. For protection, it's better to write it **once for all of them**: with `.all()`, or on the [whole router](./06-express-router.md).

## Cheat sheet

```
app.route('/x').get(a).post(b)
.all(first)          at the beginning: for every method
.all(→ 405)          at the end: everything that's left over
Allow: GET, HEAD     belongs to a 405
```

---

[← 04. The body](./04-request-body.md) · [10 index](./README.md) · **Next:** [06. Splitting it into files](./06-express-router.md) →
