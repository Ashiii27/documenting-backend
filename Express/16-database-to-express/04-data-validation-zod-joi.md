# 04. Data Validation with Joi or Zod

> Somebody ticks off a task as done. Its priority jumps from "high" to "normal". Nobody has touched the priority, and there is no error anywhere.

**New to this?** Read sections 1 to 4.

## 1. Two different questions

| | Question | Where? | Answer |
|---|---|---|---|
| **Checking** | can I make sense of this? Is `bookId` a number? | at the door | `422` |
| **Rule** | is it allowed right now? Is there a copy left? | [in the service](./03-service-layer.md) | `409` |

The first needs only the request. The second needs to know what's in the database. If you mix them, you'll soon be asking the database whether a text is a number.

## 2. Describe instead of checking

```js
import { z } from 'zod';

const NewTask = z.strictObject({
  title: z.string().trim().min(1, 'title is missing').max(200),
  dueOn: z.iso.date().nullable().default(null),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
});

const result = NewTask.safeParse(req.body);
```

`result.data` is a **new** object: spaces cut off, defaults filled in, and with only what's in the description. From here on, only use this one, and never `req.body` again.

What you easily forget:

| | |
|---|---|
| `.max(200)` | for **every** text and every list |
| `.trim().min(1)` | in this order. Otherwise `"   "` is a valid name |
| `z.iso.date()` | knows that there's no February 30 |
| `z.int().max(2_147_483_647)` | larger numbers don't fit into an `int` in PostgreSQL: a 500 |
| `strictObject` | unknown fields are an error. With `z.object`, they just disappear. A typing mistake (`titel`) is only noticed with `strict` |

## 3. ⚠️ The trap with `.partial()`

For changing, all fields are optional. There's a practical shortcut for this:

```js
const ChangeTask = NewTask.partial();              // ❌
```

And now the client sends `{ done: true }`. I tried it:

```js
z.object({
  title: z.string(),
  done: z.boolean().default(false),
  priority: z.enum(['low', 'normal']).default('normal'),
}).partial().safeParse({ done: true }).data

// { done: true, priority: 'normal' }              ← where does that come from?
```

`.partial()` makes the fields optional, but **the defaults stay**. Each change therefore overwrites the priority. No error, just data that quietly gets worse.

```mermaid
flowchart LR
  a["PATCH<br/>{ done: true }"] --> b[".partial() with<br/>defaults"] --> c["{ done: true,<br/>priority: 'normal' }"] --> d["'high' is<br/>overwritten"]
  a --> e["without<br/>defaults"] --> f["{ done: true }"] --> g["only done<br/>changes"]
  class d bad
  class g good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

So: put the fields **without** defaults in one place, and add the defaults only for creating:

```js
const fields = {
  title: z.string().trim().min(1).max(200),
  done: z.boolean(),
  priority: z.enum(['low', 'normal', 'high']),
};
const ChangeTask = z.strictObject(fields).partial()
  .refine((v) => Object.keys(v).length > 0, 'send at least one field');
const NewTask = z.strictObject({
  ...fields,
  done: fields.done.default(false),
  priority: fields.priority.default('normal'),
});
```

And a test that changes one field and checks that all the others are **the same**.

## 4. Once for all routes

```js
export const validate = (schemas) => (req, res, next) => {
  req.input = {};
  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {});
    if (!result.success) throw new InputError(result.error.issues);
    req.input[part] = result.data;
  }
  next();
};

router.get('/:id', validate({ params: Id }), …);
router.post('/', validate({ body: NewLoan }), …);
```

The result goes into `req.input`. Why not back into `req.query`? Because Express 5 doesn't allow it:

```
TypeError: Cannot set property query of #<IncomingMessage> which has only a getter
```

(`req.body` and `req.params` can be overwritten. But a name of your own shows at once that this has been checked.)

The answer names all mistakes at once, so that a website can mark the right fields:

```json
{ "code": "invalid", "fields": [
  { "name": "bookId", "problem": "Invalid input: expected number, received string" },
  { "name": "dueOn", "problem": "Unrecognized key: \"dueOn\"" }
] }
```

⚠️ Don't send back the **values**. Somebody's password would end up in the log of whoever writes down error messages.

## 5. Texts that become numbers

In the address, everything is text. `z.coerce.number()` converts it. In JSON, on the other hand, there are real numbers. There, be strict: `z.int()`, not `z.coerce`. Otherwise, `true` becomes 1, `null` becomes 0, and `""` as well.

And `z.coerce.boolean()` turns `"false"` into `true`. Better: `z.enum(['true', 'false']).transform((v) => v === 'true')`.

## 6. Zod, Joi, or something else?

| | Good | Consider |
|---|---|---|
| **zod** | TypeScript knows the types from the description | the usual choice today |
| **Joi** | old, solid, very many rules | converts by itself: `"5"` becomes `5`, `"true"` becomes `true`. Switch it off with `convert: false` |
| **Ajv** with JSON Schema | very fast, the description can also be used in OpenAPI | harder to read. Included in Fastify |

If your project has one, stay with it. The mistakes from above are possible with all of them.

With Joi, also set `abortEarly: false`. Otherwise you only get the first mistake, and people have to correct their form five times.

## 7. Also check what doesn't come from visitors (For later)

- **Settings** at the start. [Topic 9](../../Foundations/09-essential-dev-tools/).
- **Answers from other services.** Their format changes one day, and nobody tells you. If you check them, you'll see "the payment service sends something strange", instead of an `undefined` three files further on.
- **Jobs in a queue.** They may be from the version of yesterday.

## In your language

| | | The same trap? |
|---|---|---|
| Python | Pydantic. `model_dump(exclude_unset=True)` for changes | yes! Without `exclude_unset`, all defaults are in it |
| Go | `encoding/json` + `validator`. For changes, pointers (`*string`), to tell "missing" from "empty" | yes: a missing number is 0 |
| Java | `@Valid`, `@NotBlank`, `@Size` | yes: missing becomes `null` |
| C# | `[Required]`, FluentValidation | yes: missing becomes `null` or 0 |

"Not sent" and "sent as empty" look the same in most languages. For creating, it doesn't matter. For changing, it's exactly the bug from the beginning.

## Cheat sheet

```
checking: can I read it? → 422     rule: is it allowed now? → 409
z.strictObject({…}), .max() everywhere
use result.data, never req.body again
.partial() keeps the defaults!     defaults only for creating
z.coerce only for addresses, not for JSON
all mistakes at once, without the values
req.query can't be overwritten     → req.input
```

---

[← 03. The service layer](./03-service-layer.md) · [16 index](./README.md) · **Next topic:** [22. Databases in depth](../../Database/22-databases-in-depth/) →
