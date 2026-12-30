# Express

Notes on Express — the framework layer on top of
[`node:http`](../Foundations/07-builtin-node-modules/03-http.md). Everything here
assumes you've seen the raw HTTP server first; Express is a thin, opinionated
layer over exactly that.

These live outside [Foundations/](../Foundations/) because that folder is
deliberately framework-free — its own README says so. Express topics get their own
numbered folders here, the same way the language topics live under
[JavaScript/](../JavaScript/).

## Index

| # | Topic | Notes |
|---|-------|-------|
| 10 | Routing | [10-routing/](./10-routing/) |
| 11 | Middleware | [11-middleware/](./11-middleware/) |
| 12 | RESTful API Design | [12-restful-api-design/](./12-restful-api-design/) |
| 13 | Calling and Debugging Your API | [13-calling-and-debugging-your-api/](./13-calling-and-debugging-your-api/) |
| 16 | Connecting Database to Express | [16-database-to-express/](./16-database-to-express/) |

## Version note

npm installs **Express 5.x** by default now (5.3.0 when these notes were written).
The router was rewritten between 4 and 5, and three changes break nearly every
tutorial still online:

| | Express 4 | Express 5 |
|---|---|---|
| Wildcards | `'*'`, `'/files/*'` | `'/*splat'`, `'/files/*splat'` (named) |
| Optional params | `'/:id?'` | `'{/:id}'` |
| Inline regex | `'/:id(\\d+)'` | not supported — validate in the handler |
| `req.body` with no parser | `{}` | `undefined` |
| `req.query` default parser | `extended` (`qs`, nested) | `simple` (flat keys) |
| Async errors | must be caught | forwarded to error middleware automatically |

The first three **throw at startup** with messages like
`Missing parameter name at index 1: *`. See
[10-routing/README.md](./10-routing/README.md) for the full table.

## Why Express at all

```js
// node:http — routing is manual
const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/users') { /* ... */ }
  else if (req.method === 'POST' && req.url.startsWith('/users/')) {
    const id = req.url.split('/')[2];                    // and the query string…
  }
});
```

```js
// express — the same thing, plus the 20 edge cases you'd get wrong
app.get('/users', listUsers);
app.post('/users/:id', updateUser);
```

What you're actually buying:

- path matching with parameters (`req.params`)
- parsed query strings and bodies
- a middleware chain (auth → validation → handler → error handler)
- `res.json()`, `res.status()`, `res.sendFile()`, `res.redirect()`
- routers, so a big app can be split into files

What you're **not** buying: an ORM, validation, auth, config, or a test runner.
Express is deliberately small — that's the point, and it's why the ecosystem is
middleware-shaped.

## Prerequisites

- [HTTP and status codes](../Foundations/01-how-the-internet-works/) — methods,
  status codes, headers, request/response cycle.
- [The `http` module](../Foundations/07-builtin-node-modules/03-http.md) — what
  Express wraps; worth writing one server by hand first.
- [async JavaScript](../JavaScript/06-async-javascript/) — handlers are async, and
  Express 5 finally handles rejected promises for you.
- [npm](../npm/) and [essential dev tools](../Foundations/09-essential-dev-tools/) —
  `npm i express`, `npm run dev`, lint/format while you iterate.
