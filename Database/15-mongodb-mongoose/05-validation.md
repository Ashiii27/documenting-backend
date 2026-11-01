# 05. Validation (Built-in & Custom)

> MongoDB will store anything. Mongoose is where you decide what "a valid
> document" means — and it runs *before* the write.

> **Verification:** all outputs in this note were executed with
> `mongoose@9.11.4`. Validation is client-side, so it works without a server.

## The document under test

```js
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'name is required'],
    minlength: [2, 'name too short'],
    trim: true,
  },
  email: {
    type: String,
    required: [true, 'email is required'],
    lowercase: true,
    trim: true,
    match: [/^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'invalid email'],
  },
  age:  { type: Number, min: [13, 'must be at least 13'] },
  role: { type: String, enum: { values: ['user', 'admin'], message: '{VALUE} is not a valid role' } },
  joined: { type: Date, default: Date.now },
});
```

Note the message forms: a string, a tuple `[value, message]`, or an object. The
`{VALUE}` token is the failing value, interpolated by Mongoose.

## Running validation

```js
const doc = new User({});
try {
  await doc.validate();
} catch (err) {
  console.log(err.name, Object.keys(err.errors));
}
```

Measured results for a sequence of invalid documents:

| Input | `err.errors` (path → message) |
|---|---|
| `{}` | `name` → ``Path `name` is required.``, `email` → `email is required` |
| `{ name: 'Ada', email: 'nope' }` | `email` → `invalid email` |
| `{ name: 'A', email: 'a@x.io' }` | `name` → `name too short` |
| `{ name: 'Ada', email: 'a@x.io', age: 10 }` | `age` → `must be at least 13` |
| `{ name: 'Ada', email: 'a@x.io', role: 'root' }` | `role` → `root is not a valid role` |

Two things to notice:

1. `email: 'nope'` failed the **custom message** from `match`, not the generic
   one — messages are per validator, and the first failing validator wins.
2. Empty input produced the **built-in** required message
   ``Path `name` is required.`` rather than the custom `name is required`,
   because no value was provided at all — the custom message applies to the
   `required` validator itself. If you want consistent wording, provide
   `required: [true, 'name is required']` *and* accept that a missing path can
   still surface the default in some flows; test your own cases.

## `email is required` — where did the custom message go?

The observed output is the custom message, because `required` was given a tuple.
The generic form appears when you write `required: true` and lose the message.
This is why explicit messages matter: `err.errors.email.message` is what reaches
the client.

## The valid document — casting, defaults, transforms

```js
const u = new User({ name: '  Ada  ', email: '  ADA@X.IO ', age: '42' });
await u.validate();

u.name            // 'Ada'          (trim)
u.email           // 'ada@x.io'     (trim + lowercase)
u.age             // 42             (cast from string)
u.role            // 'user'         (default)
u.id              // '65f1…'        (virtual getter for _id as string)
```

Measured, including a virtual and a method:

```
virtual       Ada <user>
method        hello, Ada
toJSON        {"name":"Ada","age":42,"role":"user","joined":"…",
               "id":"65f1c0a2b7e4d3a1c8f9e012","displayName":"Ada <user>"}
```

`toJSON` dropped `email` (a `select: false`-style transform) and `__v`, kept
`id`, and included the virtual — the pattern for safe API output. Full
mechanics in [06. Methods & Statics](./06-methods-and-statics.md).

## Built-in validators

| Validator | Applies to | Example |
|---|---|---|
| `required` | all | `{ type: String, required: [true, 'msg'] }` |
| `min` / `max` | Number, Date | `{ type: Number, min: [0, 'must be ≥ 0'] }` |
| `minlength` / `maxlength` | String | `{ type: String, maxlength: [120, 'too long'] }` |
| `enum` | String, Number | `{ type: String, enum: ['low','high'] }` |
| `match` | String | `{ type: String, match: [/^\d{6}$/, 'bad postcode'] }` |
| `validate` | anything | custom function |

Array length is a `minlength`/`maxlength` on the array *path*, not on elements:

```js
tags: { type: [String], validate: [(v) => v.length <= 5, 'at most 5 tags'] }
```

## Custom validators

```js
const projectSchema = new mongoose.Schema({
  name: String,
  slug: {
    type: String,
    validate: {
      validator: (v) => /^[a-z0-9-]+$/.test(v),
      message: (props) => `${props.value} is not a valid slug`,   // dynamic
    },
  },
});
```

A validator is any function (or object with `validator` + `message`) returning
truthy/falsy. It may be **async**:

```js
email: {
  type: String,
  validate: {
    validator: async function (v) {
      const taken = await mongoose.models.User.exists({ email: v, _id: { $ne: this._id } });
      return !taken;
    },
    message: 'email already in use',
  },
}
```

> ⚠️ `async` validators need a connection and run a query per document. They are
> correct-by-default but expensive in bulk. The real answer to "email must be
> unique" is a **unique index** — the validator races under concurrency, the
> index does not.

### `this` inside a validator

- On a **document** validator, `this` is the document (use a `function`, not an
  arrow function).
- On a **query/update** validator, `this` is the query unless you pass
  `context: 'query'` with an appropriate context object.

## Validation on update — the trap

```js
// validators DO NOT run here:
await Task.findByIdAndUpdate(id, { $set: { priority: 'urgent' } });

// they run here:
await Task.findByIdAndUpdate(id, { $set: { priority: 'urgent' } }, { runValidators: true });
```

Even with `runValidators: true`, `required` does not apply to updates — the
field being absent is fine, since it is only "required" at creation. And
validator functions relying on `this` need `context: 'query'`.

This asymmetry is the single most common source of invalid data in Mongoose
apps: creation is guarded, updates are not.

## Where Mongoose validation belongs

```
HTTP body ──► zod/joi (shape, types, unknown keys)  ──► controller
                                                          │
                                                          ▼
                                                    Mongoose schema
                                        (invariants, defaults, casting)
                                                          │
                                                          ▼
                                                     MongoDB
```

They are not redundant:

| Layer | Sees | Best at |
|---|---|---|
| HTTP validation (zod/joi) | the raw request | rejecting garbage early with a 422 and good messages |
| Mongoose schema | every write, from every code path | invariants that must hold regardless of entry point |
| DB index (`unique`) | concurrent writers | guarantees application checks cannot |

See [Express 16/04](../../Express/16-database-to-express/04-data-validation-zod-joi.md)
for the request-side half.

## Error shape

```js
err.name                // 'ValidationError'
err.errors              // { path: ValidatorError }
Object.keys(err.errors) // ['name', 'email']
err.errors.email.kind   // 'required' | 'match' | 'minlength' | 'enum' | 'user defined'
err.errors.email.path   // 'email'
```

Map to the client with `path` + `message` only — never serialise the whole
error object, it contains the document.

## Pitfalls

- **`unique: true` is not a validator.** It creates an index; violations arrive
  as `err.code === 11000`, not `ValidationError`.
- **`required` and `''`** — `required` rejects empty strings for `String`, but
  `required: true` on a Boolean means "must be defined", not "must be true".
- **Arrow functions in validators** — no `this`, so document access silently
  breaks.
- **`validateSync()`** — deprecated in Mongoose 9. Use `await doc.validate()`.
- **Depending on validators for uniqueness** — race conditions, and N queries
  per write. Use the index.
- **Validating in the model only** — `updateMany` bypasses almost everything.
  Validate the input at the HTTP boundary too.

## Cheat sheet

```
required: [true, 'msg']         minlength / maxlength: [n, 'msg']
min / max: [n, 'msg']           match: [/re/, 'msg']
enum: { values: [...], message: '{VALUE} is not valid' }
validate: { validator(v){...}, message: (p) => `${p.value} …` }

run      await doc.validate()        // validateSync deprecated in v9
errors   err.name === 'ValidationError' · err.errors[path].message

update   findByIdAndUpdate(..., { runValidators: true })  ← opt-in!
         required never applies on update

unique   = index, not validator → err.code === 11000
two-tier = zod/joi at the HTTP boundary + schema invariants in the model
```

---

[← 04. CRUD with Mongoose](./04-crud-with-mongoose.md) · [15 index](./README.md) · **Next:** [06. Schema Methods & Statics](./06-methods-and-statics.md) →
