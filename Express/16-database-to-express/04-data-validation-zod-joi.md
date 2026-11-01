# 04. Data Validation with Joi or Zod

> Validate once, at the boundary, into a known-good object. Then never trust
> the raw request again.

> **Verification:** Zod 4.6.7 and Joi 18.3.1 outputs below are from real runs,
> and the middleware ran inside the Express 5.3.0 app in this topic.

## Where validation belongs

```
HTTP request
   │
   ├─ body / query / params          ← untrusted, all strings for query
   │
   ▼
validate(schema)                      ← ONE place: shape, types, unknown keys
   │
   ▼
controller → service → model          ← trusted, already-shaped data
   │
   ▼
database constraints                  ← last line of defence, under concurrency
```

Three layers, three jobs:

| Layer | Answers |
|---|---|
| zod / joi at the boundary | "is this request well-formed?" → **422** |
| schema / service rules | "is this request legal?" → **409**, **403** |
| database constraints | "is this state possible under concurrent writers?" |

Skipping the first layer means every later layer needs defensive checks.

## Zod: the schemas

```js
// src/schemas/task.schema.mjs
import { z } from 'zod';

const title = z.string().trim().min(1, 'title is required').max(120);
const priority = z.enum(['low', 'normal', 'high']);

// Defaults belong to create only. `.partial()` does NOT strip `.default()`,
// so a partial schema built from this one would silently reset omitted fields.
export const createTaskSchema = z.object({
  title,
  done: z.boolean().default(false),
  priority: priority.default('normal'),
}).strict();

export const updateTaskSchema = z.object({
  title: title.optional(),
  done: z.boolean().optional(),
  priority: priority.optional(),
}).strict().refine((v) => Object.keys(v).length > 0, {
  message: 'at least one field is required',
});

export const listTaskQuerySchema = z.object({
  limit:  z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  done:   z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  sort:   z.enum(['id', 'title', 'created_at']).default('id'),
  order:  z.enum(['asc', 'desc']).default('asc'),
});
```

Three decisions in there, each of which fixes a real bug:

**1. `.strict()`** — unknown keys are rejected instead of silently dropped.
A client sending `{ tittle: "typo" }` gets an error instead of a mysterious 422
from the database about a missing column.

**2. Separate create/update schemas** — `createTaskSchema.partial()` looks
tempting:

```js
// ✗ the trap
export const updateTaskSchema = createTaskSchema.partial();
```

`partial()` makes fields optional but **keeps their defaults**. So
`PATCH {"done": true}` parses to `{ done: true, priority: 'normal' }` and
silently resets `priority`. This exact bug appeared in this app: a task created
with `priority: 'high'` came back as `'normal'` after a one-field PATCH. The
fix is the explicit update schema above, where defaults do not exist.

**3. `.coerce` on query strings** — query values are always strings.
`?limit=50` arrives as `"50"`; `z.coerce.number()` turns it into `50` so the
model can pass it to Postgres as a number.

## The middleware

```js
// src/middleware/validate.mjs
import { validationFailed } from '../errors.mjs';

export const validate = (schemas) => (req, res, next) => {
  req.validated = {};
  for (const [source, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      return next(validationFailed(result.error.issues.map((i) => ({
        source,
        field: i.path.join('.') || '(root)',
        message: i.message,
      }))));
    }
    req.validated[source] = result.data;
  }
  next();
};
```

### ⚠️ Express 5: you cannot assign to `req.query`

The first version of this middleware wrote the parsed result back:

```js
req[source] = result.data;    // ✗ throws for query in Express 5
```

```
TypeError: Cannot set property query of #<IncomingMessage> which has only a getter
```

In Express 5, `req.query` (and `req.params`) are **getter-only properties** —
parsed lazily from the URL. Assigning throws, and because the throw happened
inside a promise, it surfaced as a `500 internal server error` with only a log
line to explain it.

Three ways out:

| Approach | Consequence |
|---|---|
| store elsewhere (`req.validated.query`) | ✅ explicit, no global mutation — **used here** |
| `Object.defineProperty(req, 'query', { value: parsed })` | works, but shadows framework behaviour |
| validate and use the returned value in the handler | no mutation at all; most explicit |

`req.body` is still writable, which is why `req.body = parsed` appears in older
tutorials. Do not mix conventions; put everything in one place.

## What the errors look like

Zod 4 uses `issues` (not `errors`), each with `code`, `path`, `message`.

Measured, for `{ title: '', done: 'yes', priority: 'urgent', extra: 1 }`:

```
title: title is required
done: expected boolean, received string
priority: Invalid option: expected one of "low"|"normal"|"high"
(root): Unrecognized key: "extra"
```

The `"(root)"` path is how `.strict()` reports unknown keys; `i.path.join('.')`
gives `''`, hence the `|| '(root)'` in the middleware.

HTTP response from the running app:

```json
{
  "error": "validation failed",
  "details": [
    { "source": "body", "field": "title", "message": "title is required" },
    { "source": "body", "field": "priority", "message": "Invalid option: expected one of \"low\"|\"normal\"|\"high\"" },
    { "source": "body", "field": "(root)", "message": "Unrecognized key: \"extra\"" }
  ]
}
```

With `422 Unprocessable Content` — the request was syntactically fine (that would
be 400) but semantically invalid.

### Query coercion, measured

```
in : { limit: '50', done: 'true', sort: 'title' }
out: { limit: 50, offset: 0, done: true, sort: 'title' }
```

Note `offset: 0` appeared from the default and `done` became an actual boolean —
the model then receives numbers and booleans, not strings.

Failure mode, measured:

```
limit: Too big: expected number to be <=100
```

```bash
curl 'localhost:3500/api/v1/tasks?limit=1000'
# 422 {"error":"validation failed","details":[{"source":"query","field":"limit",…}]}
```

Without the upper bound, `?limit=1000000` is a cheap denial of service against
your database.

## Joi, for comparison

The same rules in Joi 18:

```js
import Joi from 'joi';

export const createTaskSchema = Joi.object({
  title: Joi.string().trim().min(1).max(120).required(),
  done: Joi.boolean().default(false),
  priority: Joi.string().valid('low', 'normal', 'high').default('normal'),
}).unknown(false);

// usage — note abortEarly:false or you only see the first error
const { error, value } = createTaskSchema.validate(req.body, {
  abortEarly: false,
  stripUnknown: false,
});
if (error) {
  const details = error.details.map((d) => ({ field: d.path.join('.'), message: d.message, type: d.type }));
}
```

Measured output for the same bad input:

```
"title" is not allowed to be empty        (type: string.empty)
"done" must be a boolean                  (type: boolean.base)
"priority" must be one of [low, normal, high]   (type: any.only)
"extra" is not allowed                    (type: object.unknown)
```

## Zod vs Joi

| | Zod 4 | Joi 18 |
|---|---|---|
| Typing | infers TS types from the schema (`z.infer`) | needs `@types` / manual types |
| Result | `{ success, data | error }` (`safeParse`) | `{ error, value }` |
| Errors | `issues[]` with `path` (array) | `details[]` with `path` (array) and `type` (stable code) |
| Coercion | explicit `.coerce.*` | implicit (`convert: true` default) |
| Unknown keys | `.strict()` rejects / default strips | `.unknown(false)` rejects / `stripUnknown` |
| Defaults | `.default()` | `.default()` |
| Ecosystem | React forms, tRPC, OpenAPI, Next | Express-era codebases, older backends |
| Error codes | `code` strings (`too_small`, `invalid_type`) | `type` strings (`string.empty`, `boolean.base`) |

Both are fine. Zod if you have any TypeScript in the project; Joi if you are
joining a codebase that already uses it. Do not run both.

## Validating params too

```js
const idSchema = z.object({ id: z.coerce.number().int().positive() });

router.get('/tasks/:id', validate({ params: idSchema }), TaskController.show);
```

Without this, `/tasks/abc` reaches `Number('abc')` → `NaN` → a Postgres error →
a 500. With it, the client gets a 400/422 that says what is wrong. In the
reference app, `Number(req.params.id)` is still used directly — a deliberate
simplification, and the first thing to fix when copying it.

## Three validation rules that save debugging time

1. **Validate everything that enters.** body, query, params, and any field you
   read from `req` (headers included, if you act on them).
2. **Parse, don't check.** Use the schema's *output*, never the original `req.body`.
   That is what gives you coercion, trimming, and casting for free.
3. **Keep messages user-facing.** `"title is required"` beats
   `"String must contain at least 1 character(s)"`.

## Pitfalls

- **`.partial()` keeping defaults** — the bug that started this note. Write the
  update schema by hand.
- **Assigning `req.query` in Express 5** — getter-only, throws a 500.
- **`abortEarly: true` (Joi default)** — you see one error at a time; clients fix
  them one round trip each.
- **No upper bound on `limit`** — a free DoS.
- **`stripUnknown` / non-strict schemas** — typos vanish silently:
  `{ tittle: 'x' }` becomes `{}` and the database says "title is null".
- **Validating, then using `req.body` anyway** — you validated one object and
  used another.
- **Trusting validation for uniqueness** — that needs the database
  ([03](./03-service-layer.md)).
- **Leaking the raw zod issue object** to clients — it can include input values.

## Cheat sheet

```
zod     z.object({ ... }).strict()
        z.string().trim().min(1).max(120) · z.enum([...]) · z.coerce.number().int()
        .default() · .optional() · .refine(fn, { message })
        safeParse → { success, data } | { success:false, error.issues[] }

joi     Joi.object({...}).unknown(false).validate(input, { abortEarly:false })
        error.details[] → { path, message, type }

middleware  req.validated[source] = result.data      ← NOT req.query (Express 5)

errors  422 Unprocessable Content (+ details[] with field + message)
        express 5: req.query / req.params are getter-only

traps   .partial() keeps .default()      → separate update schema
        no max on limit                  → cap it
        non-strict schema                → typo becomes "{}"
        Number(req.params.id) unvalidated → NaN → 500
```

---

[← 03. Service Layer](./03-service-layer.md) · [16 index](./README.md) · [Express index](../README.md) →
