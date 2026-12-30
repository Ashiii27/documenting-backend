# Middleware

> Every request should be logged. Every one needs a login check. Every error should become a clean answer. Do you write that into 60 functions? And who thinks of it in the 61st?

> **Verification:** everything was run with Express 5.3, helmet 9, cors 2.8, morgan 1.12 and Node.js 26.15.

## Notes

| # | Note | The thing courses forget |
|---|---|---|
| 1 | [What is middleware?](./01-what-is-middleware.md) | `return` isn't decoration |
| 2 | [`next()`](./02-next-function.md) | code after it runs too early |
| 3 | [For the whole app](./03-application-level-middleware.md) | whose IP address is `req.ip`? |
| 4 | [For a part of it](./04-router-level-middleware.md) | the route that's public by accident |
| 5 | [Included in Express](./05-built-in-middleware.md) | how to publish your source code with one line |
| 6 | [From others: cors, helmet, morgan](./06-third-party-middleware.md) | CORS doesn't protect your server |
| 7 | [Errors](./07-error-handling-middleware.md) | one error that ends everything |
| 8 | [The order](./08-execution-order.md) | the whole stack, and why it's like that |

**New to this?** 1, 2, 7 and 8 are the core.

## The idea

Think of an airport. Before you get to your plane, you pass through several stations. Each one does **one** thing. Each one can let you through, or send you away. And the plane doesn't have to check any passports.

```mermaid
flowchart LR
  r["request"] --> a["number<br/>and log"] --> b{{"logged in?"}}
  b -->|"yes"| c["read<br/>the body"] --> h["your<br/>function"] --> o["answer"]
  b -->|"no"| x["401"]
  h -.->|"error"| e["error<br/>handler"]
  class h good
  class x,e bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

A station is a function with three parameters:

```js
app.use((req, res, next) => {
  console.log(req.method, req.originalUrl);
  next();                         // let through
});
```

That's all there is to it. `express.json()`, routers, the 404 at the end: they're all functions in a long list, and Express goes through it from top to bottom.

## Try it

[`examples/stack.mjs`](./examples/stack.mjs) is a complete stack for a real API, in 90 lines:

```console
$ cd Express/11-middleware/examples && npm install && npm start
$ curl -i http://localhost:3000/account                                         # 401
$ curl -i -H 'authorization: Bearer token-bob' http://localhost:3000/account    # 200
$ curl -i http://localhost:3000/payment                                         # what does the visitor see, and what's in the log?
```

## In your language

Every framework has it, only the name is different:

| | Name | What it looks like |
|---|---|---|
| Express | middleware | `(req, res, next) => { …; next(); }` |
| Go | middleware | `func(next http.Handler) http.Handler` |
| FastAPI | middleware, dependencies | `@app.middleware("http")`, `Depends(login)` |
| Spring | filter, interceptor | `doFilterInternal(req, res, chain)` |
| ASP.NET | middleware | `app.Use(async (ctx, next) => { …; await next(); })` |

There's one important difference: in all of the others, you can do something **before and after** in the same function. In Express you can't. [Note 2](./02-next-function.md) shows why.

---

[← 10. Routing](../10-routing/) · [Express](../README.md) · **Next:** [01. What is middleware?](./01-what-is-middleware.md) →
