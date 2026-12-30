# Execution order (the middleware stack)

> You've written everything correctly. Every line. Only in the wrong order.

## 1. From top to bottom

There's only one rule: **what's registered first runs first.** No priorities, no magic. If somebody answers, it's over. If nobody does, it reaches the end.

```js
app.use(a);
app.get('/tasks', b, c);
app.use(d);
```

| Request | What runs |
|---|---|
| `GET /tasks` | a, b, c. If `c` answers, `d` never runs |
| `GET /other` | a, d |
| an error in `b` | the error handler, and nothing in between |

## 2. A good order, and the reasons

```js
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(requestId);                          // 1
app.use(accessLog);                          // 2
app.use(helmet());                           // 3
app.use(cors({ origin: ALLOWED }));          // 4
app.get('/health', (req, res) => res.send('ok'));   // 5
app.use(limit);                              // 6
app.use('/webhooks', webhooks);              // 7
app.use('/api', requireLogin, express.json({ limit: '100kb' }), api);   // 8
app.use((req, res) => res.status(404).json({ error: 'not found' }));    // 9
app.use(errorHandler);                       // 10
```

| | Why there? |
|---|---|
| 1 number | everything after it wants to log it |
| 2 log | should also see the requests that are refused later |
| 3, 4 headers | error answers need them as well. Otherwise the browser shows a CORS error, and hides the real one |
| 5 health | is asked every few seconds. Without login, without a limit |
| 6 limit | as early as possible: refusing should be cheap |
| 7 webhooks | need the unchanged bytes, before `express.json()` |
| 8 login **before** the body | strangers can't make me read and take apart their data |
| 9 404 | if really nobody was responsible |
| 10 errors | catches everything that's above it |

```mermaid
flowchart LR
  a["1, 2<br/>number, log"] --> b["3, 4<br/>headers"] --> c{{"6 too many?"}} -->|"no"| d{{"8 logged in?"}} -->|"yes"| e["body"] --> f["route"]
  c -->|"yes"| c1["429"]
  d -->|"no"| d1["401"]
  class f good
  class c1,d1 bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

The principle: **cheap things first, expensive things late, and as many as possible sent away before that.** A runnable version: [`stack.mjs`](./examples/stack.mjs).

## 3. If something's wrong

| You see | Look for |
|---|---|
| `req.body` is `undefined` | `express.json()` is below the route |
| everything is a 404 | the 404 function is above the routes |
| errors as a web page | your error handler is too high up, or has three parameters |
| a route is public | it's above the login check |
| CORS error only when something fails | `cors()` is too far down |
| "headers already sent" | a `return` is missing |
| the visitor waits forever | somebody has forgotten `next()` |

If you can't find it, make it visible. Put this between the suspects, with another letter each time:

```js
app.use((req, res, next) => { console.log('A', req.method, req.originalUrl); next(); });
```

Where the letters stop, that's where it is.

## Practice

What does `POST /api/tasks` with broken JSON get here?

```js
app.use(errorHandler);
app.use(express.json());
app.post('/api/tasks', create);
```

<details>
<summary>Answer</summary>

A 400, but as an HTML page from Express, not from your handler. `express.json()` finds the mistake and jumps to the next error handler **below** it. There isn't one. Yours is above.

</details>

## Cheat sheet

```
number → log → headers → cors → health → limit → webhooks
→ login → body → routes → 404 → errors
cheap first
the error handler only catches what's above it
print letters in between, if you can't find it
```

---

[← 07. Errors](./07-error-handling-middleware.md) · [11 index](./README.md) · **Next topic:** [12. Designing an API](../12-restful-api-design/) →
