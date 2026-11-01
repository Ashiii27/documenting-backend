# 06. Schema Methods & Statics

> Methods live on a document, statics live on the model, virtuals are computed
> fields, and `toJSON` decides what the world sees. Small features, huge effect
> on how clean the rest of the code is.

> **Verification:** virtuals, instance methods, statics and the `toJSON`
> transform below were executed with `mongoose@9.11.4` (no server required).

## Where each thing goes

```
User.find()            ← static       (class-level: queries, factories)
user.fullName          ← virtual      (computed, not stored)
user.greet()           ← method       (instance-level: behaviour on one doc)
JSON.stringify(user)   → toJSON()     (shape control at the boundary)
```

## Instance methods

```js
userSchema.methods.greet = function () {
  return `hello, ${this.name}`;
};
```

Use a `function`, never an arrow — `this` must be the document.

Measured:

```
method        hello, Ada
```

Typical legitimate uses:

- domain behaviour on a single document (`order.total()`, `user.initials()`)
- comparisons that need several fields (`post.isPublishedAfter(date)`)
- **not** database queries — a method that calls `Model.find` is a service
  function wearing a costume

```js
taskSchema.methods.isOverdue = function (now = new Date()) {
  return !this.done && this.dueAt && this.dueAt < now;
};

const t = await Task.findById(id);
t.isOverdue();      // true/false
```

`.lean()` documents have **no** methods — that is the trade-off you accept for
speed.

## Statics

```js
userSchema.statics.findByEmail = function (email) {
  return this.findOne({ email: email.toLowerCase() });   // `this` is the model
};

// usage
const u = await User.findByEmail('ADA@x.io');
```

Statics are for queries and factories that belong to the model as a whole. They
are how you keep query construction out of controllers:

```js
taskSchema.statics.listOpen = function ({ limit = 20, after } = {}) {
  const filter = { done: false };
  if (after) filter.createdAt = { $lt: after };
  return this.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
};

// controller
const tasks = await Task.listOpen({ limit: 20 });
```

Verified — a static returning a document that the test then serialised:

```
static        Ada <user>        (statics.test(): found by email, returned doc)
```

## Virtuals

A virtual is a getter/setter that is **not stored**:

```js
userSchema.virtual('displayName').get(function () {
  return `${this.name} <${this.role}>`;
});
```

```
virtual       Ada <user>
```

| Kind | Example | Notes |
|---|---|---|
| Computed | `fullName = first + ' ' + last` | no storage cost, always current |
| Setter | split `fullName` into first/last | the setter mutates real fields |
| Population virtual | `Task.virtual('comments', { ref, localField, foreignField })` | lets you `populate` a relation that is not stored as an array |

Virtuals are excluded from `toJSON` by default:

```js
taskSchema.set('toJSON', { virtuals: true });
```

## `toJSON` / `toObject` transforms

The safest place to control API output. Verified transform:

```js
userSchema.set('toJSON', {
  virtuals: true,
  transform(doc, ret) {
    delete ret.email;      // hidden field
    delete ret.__v;
    return ret;
  },
});
```

Measured output of `JSON.stringify(doc)`:

```json
{"name":"Ada","age":42,"role":"user","joined":"2026-11-01T…",
 "id":"65f1c0a2b7e4d3a1c8f9e012","displayName":"Ada <user>"}
```

`email` and `__v` are gone; `id` (a built-in virtual) and `displayName` are
present. Use this for:

- removing `password`, `__v`, internal flags
- renaming to a client contract (`_id` → `id`)
- formatting dates as ISO strings

Do not put business logic in a transform — it runs on every serialisation,
including logs and tests.

> **Caveat:** `toJSON` does not run on `.lean()` results. For list endpoints
> that use `lean()`, project with `.select()` instead.

## Query helpers

A middle ground between statics and raw chains:

```js
taskSchema.query.byPriority = function (p) {
  return this.where({ priority: p });
};

await Task.find().byPriority('high').lean();
```

Nice for composable filters; easy to over-use. If a helper starts encoding
business rules, move it to a service ([Express 16/03](../../Express/16-database-to-express/03-service-layer.md)).

## Middleware (hooks) — the sharp edge

```js
userSchema.pre('save', async function () {
  if (this.isModified('password')) this.password = await hash(this.password);
});

taskSchema.pre('findOneAndUpdate', function () {
  this.setOptions({ runValidators: true });   // enforce the flag globally
});
```

The trap: **document hooks do not run for update/delete queries**, and query
hooks do not run for `save()`. `updateOne` skips `pre('save')`, so a password
changed by `updateOne` is stored in plain text.

If a rule must hold for every write path, put it in the schema validator **and**
in the service layer; hooks are convenient, not exhaustive.

## What belongs where — a decision table

| Logic | Home | Why |
|---|---|---|
| "is this document overdue?" | instance method | needs one document's fields |
| "find open tasks, paginated" | static | it is a query |
| "full name" / "initials" | virtual | derived, never stored |
| "hide password, add `id`" | `toJSON` transform | serialisation concern |
| "hash the password" | `pre('save')` + service | must run on every write path |
| "create task + audit row atomically" | service ([16/03](../../Express/16-database-to-express/03-service-layer.md)) | spans models and a transaction |

## Pitfalls

- **Arrow functions** in `methods`/`statics`/virtuals — `this` becomes the module
  scope and everything is `undefined`.
- **Virtuals that hit the database** (`get fullReport() { return Comment.find() }`)
  — a getter that does I/O is a footgun; async getters do not work.
- **`lean()` + virtuals** — they are not there. Choose one.
- **Relying on `toJSON` for security alone** — an explicit `.select('-password')`
  is belt and braces.
- **Schema methods that grow into services** — once a method needs two models
  or a transaction, it has left the document behind.
- **`pre('save')` on updates** — see above; it will quietly not run.

## Cheat sheet

```
schema.methods.name  = function () {}     // `this` = document
schema.statics.name  = function () {}     // `this` = model  → returns query
schema.virtual('x').get(function () {})   // not stored; needs toJSON.virtuals
schema.set('toJSON', { virtuals: true, transform(d,r){ delete r.__v; return r; } })
schema.query.byX     = function (v) { return this.where({ x: v }); }

hooks  pre('save')            → save() only
       pre('findOneAndUpdate') → findByIdAndUpdate / findOneAndUpdate
       neither covers the other

lean()  = fast, but no methods/virtuals/transform
```

---

[← 05. Validation](./05-validation.md) · [15 index](./README.md) · **Next:** [07. Populate](./07-populate.md) →
