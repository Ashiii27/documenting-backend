# What is middleware?

> A login check that answers "401, please log in". And then deletes the order anyway.

## 1. Three parameters

```js
function requireLogin(req, res, next) {
  const user = findUser(req.get('authorization'));
  if (!user) return res.status(401).json({ error: 'please log in' });
  req.user = user;
  next();
}
```

- `req`: the request. **All functions get the same object.** So you can put something into it for the ones that come later: `req.user`.
- `res`: the answer, also the same for all.
- `next`: "I'm done, carry on".

## 2. Exactly one of two things

```mermaid
flowchart LR
  m["your middleware"] --> q{{"all right?"}}
  q -->|"yes"| n["next()"]
  q -->|"no"| r["send an answer<br/>and return"]
  q -.->|"neither"| h["the visitor<br/>waits forever"]
  q -.->|"both"| d["the work is done<br/>though it was forbidden"]
  class n,r good
  class h,d bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

**Neither:** no error, nothing in the log. The visitor looks at a spinning wheel until something runs out of time.

**Both:** this is the dangerous one, and it's a single missing word:

```js
if (!user) res.status(401).json({ error: 'please log in' });    // ❌ return is missing
next();                                                         // carries on!
```

The visitor sees the 401. Meanwhile, the order is being deleted. In your log you find `Cannot set headers after they are sent to the client`, and many people think that's just an ugly warning. It means: **something continued to run that should have been finished.**

`return` doesn't stop Express. It stops **your function**, so that it doesn't get to `next()`.

## 3. Where it applies

```js
app.use(log);                                  // everywhere
app.use('/admin', requireLogin);               // everything below /admin
app.get('/profile', requireLogin, show);       // only here
```

## 4. Middleware with settings

You need the check for several roles? Then write a function that **makes** a middleware:

```js
const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) return res.status(403).json({ error: 'you may not do that' });
  next();
};

app.get('/admin/stats', requireLogin, requireRole('admin'), stats);
```

The two arrows look strange at first. Read them like this: "`requireRole('admin')` gives me a guard for admins." That's why it's also `express.json()`, with brackets.

⚠️ Without the brackets (`requireRole`), Express calls the outer function. It gives back a function and nothing else happens: the visitor waits forever.

## 5. Not into global variables

```js
let currentUser;                                        // ❌
app.use((req, res, next) => { currentUser = find(req); next(); });
```

Between two `await`, your server works on other requests. So `currentUser` is suddenly somebody else, and Ada sees Bob's orders. In your tests everything's fine, because you're alone there. **What belongs to a request goes into `req`** (or `res.locals`).

If you need the user or the request number deep down in a function without passing it through everywhere, there's `AsyncLocalStorage`. [Topic 29](../../Operations/29-observability/) uses it for the log.

## 6. What belongs there, and what doesn't

| Good | Not so good |
|---|---|
| log, request number | "calculate the discount" |
| login, roles | loading data that only one route needs |
| limits, headers | anything that surprises somebody who reads the route |
| reading the body | |

If you look at a route and can't see where a value comes from, there's too much in the middleware. The rules of your business [belong elsewhere](../16-database-to-express/03-service-layer.md).

## Cheat sheet

```
(req, res, next) => { … }
next()                        OR  return res.status(…).json(…)
"headers already sent"        a return is missing
app.use(f) / app.use('/x', f) / app.get('/x', f, handler)
const f = (option) => (req, res, next) => …      call it with brackets
req.user, never a global variable
```

---

[← 11 index](./README.md) · **Next:** [02. `next()`](./02-next-function.md) →
