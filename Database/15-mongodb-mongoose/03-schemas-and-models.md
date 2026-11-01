# 03. Schemas & Models

> A schema is the shape contract. A model is the class you actually use. Get
> this file right and most of your validation bugs never exist.

> **Verification:** everything in this note ran against `mongoose@9.11.4`
> without a MongoDB server — schema definition, casting, defaults, validation
> and `toJSON` are pure client-side behaviour.

## Schema → Model

```js
// src/models/task.model.mjs
import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema({
  title:    { type: String, required: [true, 'title is required'], trim: true, maxlength: 120 },
  done:     { type: Boolean, default: false },
  priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal' },
}, { timestamps: true, versionKey: false });

export const Task = mongoose.model('Task', taskSchema);
```

| Concept | What it is |
|---|---|
| **Schema** | a description of fields, types, defaults, validators |
| **Model** | a compiled constructor — `Task` — with query statics (`Task.find`) |
| **Document** | an instance returned by the model — `new Task({...})` |
| **Collection** | where documents land; auto-pluralised: `Task` → `tasks` |

Check the mapping quickly:

```js
Task.modelName;      // 'Task'
Task.collection.name // 'tasks'
```

## Schema types

| Schema type | JS result | Notes |
|---|---|---|
| `String` | `string` | `trim`, `lowercase`, `uppercase`, `match` |
| `Number` | `number` | `min`, `max`; no int/float distinction |
| `Boolean` | `boolean` | cast from `"true"`, `"false"`, `1`, `0` |
| `Date` | `Date` | `min`/`max` dates, `default: Date.now` |
| `ObjectId` | `ObjectId` | `ref` for populate |
| `Buffer` | `Buffer` | binary (small blobs; use GridFS/S3 for files) |
| `Mixed` | anything | `mongoose.Schema.Types.Mixed` — **unvalidated**, avoid |
| `Array` / `[String]` | `Array` | `default: []` recommended |
| `Map` | `Map` | dynamic keys |
| `Decimal128` | `Decimal128` | money |
| `UUID` | `UUID` | driver support |

## Casting — the feature that surprises people

Mongoose **casts** inputs to the declared type before validating. Run this with
no database:

```js
const u = new User({ name: '  Ada  ', email: '  ADA@X.IO ', age: '42' });
await u.validate();
console.log(u.name, u.email, u.age, u.role);
// "Ada" "ada@x.io" 42 "user"
```

- `"  Ada  "` → trimmed by `trim: true`
- `"  ADA@X.IO "` → `"ada@x.io"` by `lowercase: true` + `trim: true`
- `"42"` → `42` (a number) because the path is `Number`
- `role` was absent → default `"user"`

Casting cuts both ways:

- it makes HTTP input (always strings) painless
- it can **silently change data** — `"42abc"` on a Number path becomes a
  `CastError`, but `true` on a String path becomes `"true"`
- disabling it is per-path: `{ type: Number, cast: false }`

## Validation, at a glance

From the same schema, invalid input produces a `ValidationError` whose
`errors` object is keyed by path:

```js
try {
  await new User({}).validate();
} catch (err) {
  console.log(err.name);                       // ValidationError
  for (const [path, e] of Object.entries(err.errors)) console.log(path, '→', e.message);
}
```

Measured:

```
name: Path `name` is required.
email: email is required
```

Full matrix in [05. Validation](./05-validation.md).

> Mongoose 9: `validateSync()` is deprecated. Use `await doc.validate()`.

## Important schema options

```js
new mongoose.Schema({ /* fields */ }, {
  timestamps: true,        // adds createdAt / updatedAt, maintained by Mongoose
  versionKey: false,       // drops the __v field
  collection: 'tasks',     // override the auto-pluralised name
  strict: true,            // drop fields not in the schema (default)
  strictQuery: true,       // drop unknown paths in filters
  minimize: false,         // keep empty objects
  toJSON: { virtuals: true },
});
```

| Option | Default | Why you would change it |
|---|---|---|
| `timestamps` | `false` | almost always turn on; saves manual `Date.now()` |
| `versionKey` | `__v` present | `false` for cleaner API output |
| `strict` | `true` | `false` lets arbitrary fields in — usually a mistake |
| `toJSON.virtuals` | `false` | include computed fields like `fullName` |
| `_id` | `true` | `false` on subdocuments that do not need ids |

## Nested objects vs subdocuments vs references

```js
// 1. Nested object — plain data, no schema of its own
address: { city: String, zip: String }

// 2. Subdocument — its own schema, gets _id and its own validation
comments: [commentSchema]

// 3. Reference — an id pointing at another collection
author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
```

```
EMBED (1 or 2)                          REFERENCE (3)
post ──► comments[]                     post ──► author: ObjectId ──► User
one read gets everything                two reads (or populate)
bounded, owned by the parent            shared, large, independently updated
```

Rule of thumb: **embed what you always read together and what cannot grow
without bound; reference everything else.** Details and trade-offs in
[07. Populate](./07-populate.md).

## Model compilation — the "already compiled" error

```js
// OverwriteModelError: Cannot overwrite `Task` model once compiled.
```

Happens when a model file is imported twice with different module paths, or on
hot reload. The guard:

```js
export const Task = mongoose.models.Task ?? mongoose.model('Task', taskSchema);
```

## Writing less boilerplate

```js
const baseOptions = { timestamps: true, versionKey: false, toJSON: { virtuals: true } };

const taskSchema = new mongoose.Schema({
  title:    { type: String, required: [true, 'title is required'], trim: true },
  done:     { type: Boolean, default: false },
  priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal' },
  owner:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, baseOptions);
```

Notes on real schemas:

- `required: true` on a Boolean means "must be present", so `done` defaults to
  `false` rather than being required.
- `enum` on a String gives you `"root is not a valid role"` — verified message.
- `maxlength` on a String is a validator; it does **not** truncate.
- Arrays: `tags: { type: [String], default: [] }` — without `default` you get
  `undefined` and `.push()` throws.

## Pitfalls

- **`unique: true` is an index, not a validator.** It surfaces as a
  duplicate-key error (code `11000`) at write time, not in `err.errors`.
- **Forgetting `default: []`** on arrays, then calling `doc.tags.push(...)`.
- **`Mixed`** — no casting, no validation, and `.save()` will not detect changes
  to nested keys; call `doc.markModified('field')`.
- **Naming a field `type`** — `{ type: { type: String } }` works, but any field
  called `type` needs that nested form; this trips everyone once.
- **Storing derived data without a plan to update it** (e.g. `postCount`).
- **Deeply nested documents** — MongoDB indexes on nested paths work, but query
  ergonomics and updates get painful. Two levels is usually the limit.

## Cheat sheet

```
new mongoose.Schema({ field: { type, required, default, trim, lowercase,
                               enum, min, max, minlength, maxlength,
                               match, validate, ref } }, opts)
mongoose.model('Task', taskSchema)          → collection 'tasks'

opts   timestamps · versionKey · collection · strict · toJSON.virtuals

casting   "42" → 42 · "  ADA@X.IO " → "ada@x.io" · absent → default
guards    mongoose.models.Task ?? mongoose.model('Task', schema)

embed     bounded, always read together, owned by parent
reference shared, unbounded, independently updated  → { ref: 'User' }
```

---

[← 02. Connecting with Mongoose](./02-connecting-with-mongoose.md) · [15 index](./README.md) · **Next:** [04. CRUD with Mongoose](./04-crud-with-mongoose.md) →
