# 01. MVC Pattern

> Model, View, Controller. In a JSON API the "View" is your serialiser, and that
> is the only part of MVC people get wrong.

## The three pieces

```
        ┌─────────────────────────────────────────────┐
  HTTP  │                  CONTROLLER                 │
 ──────►│  read request → call model → shape response │
        └──────────────┬──────────────────────────────┘
                       │ uses
        ┌──────────────▼──────────────┐      ┌────────────────────┐
        │            MODEL            │─────►│        VIEW        │
        │ data + rules + persistence  │      │ what the client    │
        │ (schema, queries, SQL)      │      │ sees: JSON / HTML  │
        └──────────────┬──────────────┘      └────────────────────┘
                       ▼
                   database
```

| Piece | Job | Must **not** know about |
|---|---|---|
| **Model** | data shape, invariants, persistence | `req`, `res`, status codes |
| **View** | presentation: JSON shape, templates | how the data was fetched |
| **Controller** | translate HTTP ⇄ model | SQL, ORM internals |

The rule that makes all of this work: **dependencies point one way.** The model
never imports the controller; the controller never writes SQL.

## The View, in a JSON API

Classic MVC (Rails, Django, Spring) renders HTML. An Express JSON API still has
a view — it is just a function or a `toJSON` transform:

```js
// views/task.view.mjs
export const taskView = (task) => ({
  id: task.id,
  title: task.title,
  done: task.done,
  priority: task.priority,
  createdAt: task.created_at,
});

// controller
res.json(taskView(task));
```

Why this is not busywork:

- the database column `created_at` never leaks into your public contract
- `password_hash` cannot accidentally be serialised
- adding a field is a deliberate change to one function
- the same view can serve two endpoints consistently

If you use Mongoose, `schema.set('toJSON', …)` is the same idea expressed in the
model — see [Database 15/06](../../Database/15-mongodb-mongoose/06-methods-and-statics.md).

## A request, step by step

```
POST /api/v1/tasks  {"title":"write docs"}
  │
  ├─ express.json()            parse body
  ├─ validate(schema)          body malformed? → 422, stop
  ├─ route → controller        TaskController.create
  │     │
  │     ├─ service.create()    business rule: title unique
  │     │     ├─ model.insert()   INSERT … RETURNING
  │     │     └─ model.addEvent() INSERT (same transaction)
  │     │
  │     └─ res.status(201).location(...).json(taskView(task))
  │
  └─ error middleware          anything thrown during the above → status + JSON
```

Every arrow is a function call, and every layer is replaceable on its own. That
is the whole benefit: you can test the service without Express, and the
controller without a database.

## What MVC buys you (concretely)

| Problem without layers | With MVC |
|---|---|
| SQL is written in 40 handlers — changing a column name touches 40 files | one model function |
| Business rules duplicated between `POST` and `PATCH` | one service method |
| Tests need a live server and a database | service tests need only the model |
| Swapping Postgres for Mongo is a rewrite | swap the models directory |
| Every handler emits a different JSON shape | views are shared |

## The failure modes

**Fat controller** — the most common. All the logic lives in the route handler
and the "model" is a thin wrapper:

```js
router.post('/tasks', async (req, res) => {
  if (!req.body.title) return res.status(422).json({ ... });     // validation
  const exists = await pool.query('SELECT 1 FROM tasks WHERE title=$1', [req.body.title]);
  if (exists.rowCount) return res.status(409).json({ ... });     // rule
  const { rows } = await pool.query('INSERT INTO tasks … RETURNING *', …);  // persistence
  res.status(201).json(rows[0]);                                  // view
});
```

Every concern is present and every one is in the wrong place. This is fine for a
prototype and fatal at twenty endpoints.

**Anemic model** — the opposite: models are dumb bags of columns and *all* the
rules sit in controllers. That is not MVC either; it is MVC with the M missing.

**Model returning `res`** — `Task.findAndRespond(res)` couples persistence to
HTTP. Nobody can reuse it.

**Circular imports** — model imports controller imports model. If you see this,
a layer boundary is missing (usually the service).

## MVC vs the alternatives

| Style | Shape | Good for |
|---|---|---|
| **MVC** | controller + model + view | classic web apps, JSON APIs, most Express projects |
| **Layered / clean** | controller → service → repository → entity | larger domains, multi-database, heavy testing |
| **Hexagonal** | ports & adapters, domain at the centre | apps whose storage may change (rare in practice) |
| **Route-centric** | everything in the handler | prototypes, one-file scripts |

This topic teaches MVC with a service layer bolted on (note 03) — which is the
pragmatic 90% solution: MVC's familiarity, clean architecture's testability,
without the ceremony.

## When MVC is overkill

- fewer than ~5 endpoints, no shared logic
- a webhook receiver that just appends to a queue
- an internal admin tool with generated CRUD

Structural cost is real. The moment you copy-paste a validation rule into a
second handler, you have already outgrown the single file.

## Pitfalls

- **Putting status codes in the model.** Persistence should not decide that "not
  found" is 404; the controller does.
- **Returning ORM objects straight to `res.json`** — leaks `__v`, `password`.
- **Controllers that "know" the SQL schema** — renaming a column then breaks
  them.
- **Skipping the view for one field** — that is how `created_at` and then
  `internal_notes` end up public.
- **One giant `utils/` folder** as a dumping ground for what should be services.
- **Testing layers separately but never together** — a couple of integration
  tests are worth more than a hundred unit tests with mocked everything.

## Cheat sheet

```
Model       data shape + invariants + persistence      no req/res
View        what the client sees (JSON shape)          no fetching
Controller  HTTP in → service/model → HTTP out         no SQL
Service     rules, transactions, cross-model work      no req/res

Rule: dependencies point one way, downward.
      routes → controllers → services → models → db

Smell test: can you unit-test the business rule without starting Express?
            can you change a column name without touching a controller?
```

---

[← 16. Connecting Database to Express](./README.md) · **Next:** [02. Separating Routes → Controllers → Models](./02-routes-controllers-models.md) →
