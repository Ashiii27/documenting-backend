# Middleware

A **middleware** is a function that receives the request before (or instead of)
your route, does something, and passes control on:

```js
function middleware(req, res, next) {
  console.log(req.method, req.url);
  next();                       // ← hand off to the next function in the stack
}
```

Everything in Express is middleware. Routes are middleware. Routers are middleware.
The JSON body parser is middleware. Even the 404 handler is middleware. Once this
clicks, Express stops being a pile of magic and becomes **an ordered array of
functions**.

> Verified on Express **5.3.0**, cors **2.8.6**, morgan **1.12.1**, helmet
> **8.3.0**, Node **v22.22.3**. Every transcript below came from running these
> servers and calling them with `curl`.

## The stack

```
  request
     │
     ▼
 ┌─────────────────────────────────────────────────────────┐
 │ 1  express.json()          parse the body               │
 │ 2  morgan('dev')           log the request               │
 │ 3  helmet()                security headers              │
 │ 4  cors()                  CORS headers                  │
 │ 5  myAuth                → req.user, or 401 + stop       │
 │ 6  app.use('/api', apiRouter)                            │
 │        └─ router.use(rateLimit)                          │
 │        └─ router.get('/users/:id', handler)              │
 │ 7  app.use(notFound)       404 for anything unmatched    │
 │ 8  app.use((err,req,res,next) => …)   errors from 1–7    │
 └─────────────────────────────────────────────────────────┘
     │
     ▼
  response
```

Two rules govern the whole diagram:

1. **Order = registration order.** Nothing "just happens"; a function runs because
   it was registered before the one that follows it.
2. **A function either ends the response or calls `next()`.** Do neither and the
   request hangs forever.

## The nine notes

| # | Note | Answers |
|---|------|---------|
| 01 | [What is middleware?](./01-what-is-middleware.md) | the signature, the categories, what it's for |
| 02 | [`next()`](./02-next-function.md) | `next()`, `next('route')`, `next('router')`, `next(err)` |
| 03 | [Application-level](./03-application-level-middleware.md) | `app.use`, path prefixes, route handlers |
| 04 | [Router-level](./04-router-level-middleware.md) | `router.use`, `router.param`, scoping |
| 05 | [Built-in middleware](./05-built-in-middleware.md) | `express.json`, `urlencoded`, `static` |
| 06 | [Third-party](./06-third-party-middleware.md) | `cors`, `morgan`, `helmet` |
| 07 | [Error-handling](./07-error-handling-middleware.md) | the 4-argument signature, `err.status`, `headersSent` |
| 08 | [Execution order](./08-execution-order.md) | why your body is `undefined`, why the 404 wins |

## The same app, in the order you'd build it

```js
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');

const app = express();

// 1. infrastructure — no dependencies on anything below
app.use(helmet());                       // security headers
app.use(morgan('dev'));                  // logging
app.use(cors());                         // CORS
app.use(express.json());                 // req.body

// 2. request enrichment
app.use(requestId);                      // req.id for logs
app.use(requireAuth);                    // req.user

// 3. routes
app.use('/api', apiRouter);

// 4. nothing matched → 404 (still middleware, still ordered)
app.use((req, res) => res.status(404).json({ error: 'not found' }));

// 5. errors — MUST be last, and MUST have four arguments
app.use((err, req, res, next) => {
  req.log?.error(err);
  res.status(err.status || 500).json({ error: err.message });
});

app.listen(3000);
```

Every line there is a middleware. Reading top to bottom **is** reading the request
pipeline.

## Three things that go wrong in every project

```
1.  app.use(express.json())  placed AFTER the routes
    → req.body is undefined in every handler     (note 08)

2.  next() never called in one middleware
    → the request hangs; curl times out with exit 28  (note 02)

3.  The error handler placed before the routes
    → errors fall through to Express's default HTML page  (note 07)
```

All three are verified failures, quoted with their real output in the notes.

## Where this fits

- [Express → Routing](../10-routing/) — routing is the part of the stack that
  matches a path; middleware is everything else.
- [`node:http` request handling](../../Foundations/07-builtin-node-modules/03-http.md)
  — what a middleware chain is replacing.
- [Asynchronous JavaScript](../../JavaScript/06-async-javascript/) — handlers and
  middleware are async, and Express 5 finally catches rejected promises.
