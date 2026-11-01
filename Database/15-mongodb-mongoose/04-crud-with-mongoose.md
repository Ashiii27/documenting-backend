# 04. CRUD with Mongoose

> Create, find, update, delete — plus the four API details you must not
> improvise: `new: true`, `runValidators`, `select`, and `.lean()`.

> **Verification:** the calls below require a live MongoDB server, which the
> build sandbox did not have. Query *building* is verified (that part is client
> side); the returned documents and error codes are documented behaviour, not
> captured transcripts. Reproduce them against your own instance.

## Create

```js
import { Task } from '../models/task.model.mjs';

// 1. new + save  → runs full validation, returns the document
const task = new Task({ title: 'write docs', priority: 'high' });
await task.save();
console.log(task._id, task.createdAt);      // _id and timestamps exist now

// 2. static create  → the same thing in one call
const other = await Task.create({ title: 'review' });

// 3. many at once  → one round trip
const many = await Task.insertMany([{ title: 'a' }, { title: 'b' }]);
```

| Call | Runs validators | Runs defaults | Notes |
|---|---|---|---|
| `new Task(...).save()` | yes | yes | you get the instance back, useful for `task.id` |
| `Task.create(doc)` | yes | yes | accepts an array too |
| `Task.insertMany([...])` | yes (with `ordered: true`, partially) | yes | fastest for bulk; **skips middlewares** unless configured |

`insertMany` is deliberately dumber than `save` — it does not run `pre('save')`
hooks in older versions and errors mid-batch leave earlier documents written
unless you pass `{ ordered: false }` and handle it.

## Read

```js
// by id — the most common call
const task = await Task.findById(req.params.id);

// filter + projection + sort + pagination
const tasks = await Task
  .find({ done: false })
  .select('title done createdAt')     // projection: only these fields
  .sort({ createdAt: -1 })
  .skip(20)
  .limit(10);

// one document
const one = await Task.findOne({ title: 'write docs' });

// counts
const total = await Task.countDocuments({ done: false });

// existence only — cheaper than fetching a document
const exists = await Task.exists({ title: 'write docs' });   // { _id } | null
```

The chained methods return a **Query**, not a promise. Two consequences:

```js
const q = Task.find({ done: false });      // nothing has happened yet
await q;                                   // now it executes
```

```js
// conditionally build a query without a query builder
const query = Task.find();
if (req.query.done) query.where('done').equals(req.query.done === 'true');
if (req.query.q) query.where('title').regex(new RegExp(req.query.q, 'i'));
const rows = await query.limit(20);
```

### `.lean()` — the single biggest read optimisation

```js
const tasks = await Task.find({ done: false }).lean();
// plain objects: no getters, no virtuals, no .save(), ~2-3× less work
```

Use it for every list endpoint that only serialises to JSON. Do not use it when
you need virtuals, instance methods, or to mutate and save.

### Query operators

```js
await Task.find({ done: { $ne: true } });                 // not true
await Task.find({ priority: { $in: ['high', 'normal'] } });
await Task.find({ createdAt: { $gte: since } });          // dates compare fine
await Task.find({ $or: [{ done: true }, { priority: 'high' }] });
await Task.find({ title: /docs/i });                       // regex
await Task.find({ 'author.name': 'Ada' });                 // nested path
```

## Update

```js
// findByIdAndUpdate — the workhorse
const updated = await Task.findByIdAndUpdate(
  id,
  { $set: { done: true } },            // update document
  { new: true, runValidators: true },  // ← both matter
);
```

Three flags decide whether this behaves:

| Option | Default | What happens without it |
|---|---|---|
| `new: true` | `false` | you get the **pre-update** document back |
| `runValidators: true` | `false` | `enum`, `min`, `maxlength` are **not enforced** |
| `context: 'query'` | — | custom validators relying on `this` misbehave |

```js
// findOneAndUpdate with a filter that is not an id
const t = await Task.findOneAndUpdate({ title: 'old' }, { $set: { title: 'new' } }, { new: true });

// updateOne — no document returned, just a result summary
const r = await Task.updateOne({ _id: id }, { $set: { done: true } });
// { acknowledged: true, matchedCount: 1, modifiedCount: 1 }

// updateMany / bulk
await Task.updateMany({ done: true }, { $set: { archived: true } });
```

**Use update operators, not replacement objects.** `{ done: true }` in an
update is treated as `$set` by `findByIdAndUpdate`, but a raw replacement
document would wipe fields you did not mention. Be explicit:

```js
{ $set:   { done: true } }
{ $unset: { archived: '' } }
{ $inc:   { views: 1 } }
{ $push:  { tags: 'new' } }
{ $pull:  { tags: 'old' } }
{ $addToSet: { tags: 'unique' } }
```

> ⚠️ `findByIdAndUpdate` with an **empty** update object returns the document
> unchanged and reports success. Guard against `{}` in your validation layer —
> this is exactly the bug that showed up in the Express app in
> [topic 16](../../Express/16-database-to-express/04-data-validation-zod-joi.md),
> where a partial schema with defaults silently reset fields.

### Update vs save

`doc.save()` writes the whole document with Mongoose's own diffing and runs
`pre('save')` hooks. `Model.updateOne`/`findOneAndUpdate` bypass those hooks
(only `pre('findOneAndUpdate')`-style hooks run). If a hook matters — password
hashing, audit trails — use `save()`, or move the logic into the service layer.

## Delete

```js
const deleted = await Task.findByIdAndDelete(id);      // document | null
const gone    = await Task.findOneAndDelete({ title: 'x' });
const result  = await Task.deleteOne({ _id: id });     // { deletedCount }
await Task.deleteMany({ done: true, archived: true });
```

`findByIdAndDelete` returning `null` is your signal for a 404:

```js
const task = await Task.findByIdAndDelete(req.params.id);
if (!task) return res.status(404).json({ error: 'task not found' });
res.status(204).end();
```

## Error handling

```js
try {
  await Task.create(req.body);
} catch (err) {
  if (err.name === 'ValidationError') {
    // err.errors = { title: { message, path, kind, value }, ... }
    return res.status(422).json({ error: 'validation failed', fields: err.errors });
  }
  if (err.name === 'CastError') {
    // bad ObjectId in a URL param, or "abc" on a Number path
    return res.status(400).json({ error: `invalid value for ${err.path}` });
  }
  if (err.code === 11000) {
    // unique index violation: err.keyValue = { email: 'a@x.io' }
    return res.status(409).json({ error: 'duplicate', field: Object.keys(err.keyValue)[0] });
  }
  throw err;                                  // → 500 handler
}
```

That mapping — `ValidationError`→422, `CastError`→400, `11000`→409 — is the
same classification the SQL service layer does with Postgres codes
(`23505`→409). See [Express 16/03](../../Express/16-database-to-express/03-service-layer.md).

## A complete controller

```js
export const TaskController = {
  async list(req, res) {
    const tasks = await Task.find({}).sort({ createdAt: -1 }).limit(50).lean();
    res.json({ data: tasks });
  },
  async get(req, res) {
    const task = await Task.findById(req.params.id).lean();
    if (!task) return res.status(404).json({ error: 'task not found' });
    res.json(task);
  },
  async create(req, res) {
    const task = await Task.create(req.body);
    res.status(201).location(`/api/v1/tasks/${task.id}`).json(task);
  },
  async update(req, res) {
    const task = await Task.findByIdAndUpdate(req.params.id, req.body,
      { new: true, runValidators: true });
    if (!task) return res.status(404).json({ error: 'task not found' });
    res.json(task);
  },
  async destroy(req, res) {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) return res.status(404).json({ error: 'task not found' });
    res.status(204).end();
  },
};
```

## Pitfalls

- **Forgetting `new: true`** → your PATCH returns stale data, and clients cache
  the wrong thing.
- **Forgetting `runValidators: true`** → `enum` violations sail into the
  database through the update path only. Create is enforced; update is not.
- **`findById(undefined)`** → Mongoose casts to `_id: null`, silently returns
  `null`. Validate params.
- **Returning documents directly** → leaks `__v` and any secret fields. Use
  `.select()` or a `toJSON` transform ([06](./06-methods-and-statics.md)).
- **`skip()` deep pagination** — `skip(100000)` scans; use range pagination
  (`createdAt < lastSeen`) for deep pages.
- **Unindexed regex from user input** — `new RegExp(req.query.q)` is ReDoS-able
  and unindexed unless anchored.

## Cheat sheet

```
create   new Task({}).save() · Task.create(d) · Task.insertMany([d])
read     findById · findOne · find().select().sort().skip().limit() · lean()
update   findByIdAndUpdate(id, { $set:{...} }, { new:true, runValidators:true })
         updateOne → { matchedCount, modifiedCount }
delete   findByIdAndDelete · findOneAndDelete · deleteOne · deleteMany

errors   ValidationError → 422
         CastError       → 400
         code 11000      → 409

rules    lean() on read-only lists
         never update with {} — it "succeeds" and changes nothing
         update operators over replacement documents
```

---

[← 03. Schemas & Models](./03-schemas-and-models.md) · [15 index](./README.md) · **Next:** [05. Validation](./05-validation.md) →
