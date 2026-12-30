# Router-level middleware

> A new route for the admin area, quickly added at the top of the file. It works. For everyone.

## 1. Everything below the line

```js
const admin = Router();

admin.get('/export', exportAll);       // ❌ public!
admin.use(requireLogin, requireRole('admin'));
admin.get('/stats', stats);            // ✅ protected
```

`use` only applies to what comes **after** it. `/admin/export` was added above it, and gives all data to anyone. No error, no warning, and nobody notices, because it does work.

```mermaid
flowchart TB
  r["GET /admin/export"] --> a["admin.get('/export')"] --> x["all data, without login"]
  r2["GET /admin/stats"] --> a2["not /export,<br/>carry on"] --> g{{"requireLogin"}} --> s["stats"]
  class x bad
  class s good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

Two ways to make this impossible:

**The protection goes to where the router is mounted.** Then the order inside doesn't matter:

```js
app.use('/admin', requireLogin, requireRole('admin'), adminRouter);
```

**A test that goes through all routes** and expects 401 without login. If a new one isn't on the list of public routes, it fails. [Topic 21](../../Testing/21-testing/) shows how.

The best idea behind both: **closed by default, open as an exception.** Not the other way round.

## 2. Loading what several routes need

```js
tasks.param('id', async (req, res, next, id) => {
  req.task = await db.tasks.find({ id, owner: req.user.id });
  if (!req.task) return res.status(404).json({ error: 'no such task' });
  next();
});
```

It runs for each route with `:id`, once per request. Look at `owner: req.user.id`: this way, nobody gets to see somebody else's task, in **any** of these routes. Whoever forgets it in one out of six has one of the most common security holes there is. ([More](../../Security/19-authentication-and-authorization/).)

Why 404, and not 403? "Forbidden" would tell them that this task exists.

## 3. Different rules for different parts

```js
app.use('/webhooks', express.raw({ type: 'application/json' }), webhooks);   // unchanged bytes
app.use('/public', limit(1000), publicApi);
app.use('/api', requireLogin, express.json(), api);
```

Each area has its own path through the airport. Here, `requireLogin` is **before** `express.json()`: whoever isn't logged in doesn't get to send me a body that I then have to read.

⚠️ If a router answers everything below its address with a 404 (`r.use((req, res) => res.status(404)…)`), nothing with the same beginning gets a chance after it. Keep the 404 at the very end of the app, and only once.

## Cheat sheet

```
router.use(f)                         only for what's below it
app.use('/admin', guard, router)      for all of it, no matter the order
router.param('id', load)              with the owner in the query
closed by default                     and a test that tries every route
login before express.json()           strangers don't get their body read
```

---

[← 03. For the whole app](./03-application-level-middleware.md) · [11 index](./README.md) · **Next:** [05. Included in Express](./05-built-in-middleware.md) →
