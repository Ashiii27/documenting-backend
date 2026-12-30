# Routing

> A letter arrives: "DELETE, order 42". Who's responsible? Routing is the reception desk of your backend.

> **Verification:** everything here was run with Express 5.3 and Node.js 26.15. The comparison of languages also with Go 1.27, FastAPI and ASP.NET 10.

## Notes

| # | Note | The thing courses forget |
|---|---|---|
| 1 | [Methods: GET, POST and friends](./01-http-methods.md) | which requests may be repeated without damage |
| 2 | [Parts of the address](./02-route-parameters.md) | `/users/me` never answers |
| 3 | [After the question mark](./03-query-strings.md) | `?tag=a` is a text, and `?tag=a&tag=b` is a list |
| 4 | [The body](./04-request-body.md) | why it's `undefined`, and who may set `isAdmin` |
| 5 | [Several methods, one address](./05-route-chaining.md) | 404 or 405? |
| 6 | [Splitting it into files](./06-express-router.md) | a server that says "listening" and isn't |

**New to this?** Read them in order, and skip what's marked **(For later)**.

## The first server

```console
$ npm init -y && npm pkg set type=module && npm install express
```

```js
import express from 'express';

const app = express();

app.get('/hello/:name', (req, res) => {
  res.json({ message: `Hello ${req.params.name}` });
});

app.listen(3000, (err) => {
  if (err) throw err;
  console.log('http://localhost:3000/hello/ada');
});
```

`app.get('/hello/:name', …)` means: "If somebody comes with **GET** and an address **like this**, run that function." That's a route. An API is a list of them.

## Four places where a client can put something

```mermaid
flowchart LR
  r["PATCH /tasks/7?notify=yes<br/>Authorization: …<br/>{ done: true }"]
  r --> p["/tasks/<b>7</b>"] --> p2["req.params<br/>which one?"]
  r --> q["?<b>notify=yes</b>"] --> q2["req.query<br/>in what way?"]
  r --> h["<b>headers</b>"] --> h2["req.get('…')<br/>who are you? which format?"]
  r --> b["<b>body</b>"] --> b2["req.body<br/>the data itself"]
```

All four come from outside. **All four can contain anything**, no matter what your website sends. Whoever wants to can use `curl`.

## Try it

[`examples/tasks.mjs`](./examples/tasks.mjs) is a small to-do API with everything from this topic:

```console
$ cd Express/10-routing/examples && npm install && npm start
$ curl -i http://localhost:3000/tasks
$ curl -i -X POST -H 'content-type: application/json' -d '{"title":"wash cup","isAdmin":true}' http://localhost:3000/tasks
```

What happens to `isAdmin`? Then send broken JSON, `title` as a number, `PUT`, and an id that doesn't exist. Try to get a 500 out of it. If you manage to do that, you've found a mistake of mine.

---

[← 09. Tools for every day](../../Foundations/09-essential-dev-tools/) · [Express](../README.md) · **Next:** [01. Methods](./01-http-methods.md) →
