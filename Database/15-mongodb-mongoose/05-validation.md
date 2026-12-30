# 05. Validation (Built-in & Custom)

> The schema says `min: 1`. In the database there's a product for -5 cents. Both are true.

## 1. The built-in rules

```js
const customerSchema = new Schema({
  name:  { type: String, required: [true, 'name is missing'], trim: true, minlength: 2, maxlength: 100 },
  age:   { type: Number, min: [13, 'at least 13 years old'], max: 130 },
  role:  { type: String, enum: { values: ['user', 'admin'], message: '{VALUE} is not a role' } },
  zip:   { type: String, match: [/^\d{5}$/, 'five digits'] },
});
```

With `[value, 'message']`, you give your own text. All the mistakes come at once:

```js
try {
  await Product.create({ name: 'x', cents: 1.5, kind: 'car' });
} catch (err) {
  for (const [field, e] of Object.entries(err.errors)) console.log(field, '→', e.message);
}
// cents → whole cents only
// kind → `car` is not a valid enum value for path `kind`.
```

## 2. Your own rules

```js
cents: {
  type: Number,
  validate: { validator: Number.isInteger, message: 'whole cents only' },
},
endsOn: {
  type: Date,
  validate: {
    validator(value) { return !this.startsOn || value > this.startsOn; },     // no arrow: we need `this`
    message: 'ends before it starts',
  },
},
```

⚠️ With an arrow function (`(value) => …`), there's no `this`. And with `updateOne`, `this` isn't the document but the query: `this.startsOn` doesn't exist there. Rules that compare two fields are better placed in [zod](../../Express/16-database-to-express/04-data-validation-zod-joi.md) or in the service.

**Don't ask the database in a rule** ("does this email exist already?"). Between asking and saving, there's a gap, and two people at the same time both get a "no". Only `unique` closes it.

## 3. ⚠️ Where the rules don't apply

I put a price of -5 into the database, past `min: 1`:

| Way | Are the rules checked? |
|---|---|
| `create`, `save`, `insertMany` | yes |
| `updateOne`, `updateMany`, `findByIdAndUpdate` | **no**, unless `runValidators: true` |
| `$inc` | **no**, not even with `runValidators`. That's how my pot got to a stock of -1 |
| `bulkWrite` with updates, `Model.collection.…` | no |
| `mongosh`, another program | no |

```mermaid
flowchart LR
  a["create, save"] --> r["schema:<br/>min: 1"] --> d[("MongoDB")]
  b["updateOne, $inc,<br/>mongosh, other app"] --> d
  class r good
  class b bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

What helps:

1. `mongoose.set('runValidators', true)` for the whole program.
2. For numbers that mustn't go below zero, the condition in the filter: `{ stock: { $gt: 0 } }`.
3. For what must **never** happen: a rule in the database itself (`$jsonSchema`, [note 3](./03-schemas-and-models.md)).

In PostgreSQL, a `CHECK (cents > 0)` applies to everybody, always. That's the difference, in one sentence.

(By the way, something that's often told wrongly: `required` **does** apply when changing, if you try to remove the field and `runValidators` is on.)

## 4. Three places, three tasks

| Where | Asks | Example |
|---|---|---|
| at the door (zod) | can I make sense of this? | `bookId` is a number |
| Mongoose schema | does a document look like this? | a product has a price |
| database (`unique`, `$jsonSchema`) | may this ever be? | no email twice |

Do you need all three? At the door: always, because Mongoose [converts](./03-schemas-and-models.md) and lets objects through. The schema: yes, it's your documentation as well. In the database: at least `unique`.

⚠️ **`unique` isn't a rule in this sense.** It doesn't come as a `ValidationError` but as `code: 11000`, and only from the database. If you only catch `ValidationError`, "email exists already" becomes a 500.

## 5. Sending it to the visitor

```js
if (err.name === 'ValidationError') {
  const fields = Object.values(err.errors).map((e) => ({ name: e.path, problem: e.message }));
  return res.status(422).json({ code: 'invalid', fields });
}
```

Don't send `err` as a whole. It contains the values, and also how your schema looks inside.

## Practice

`age` has `min: 13`. A visitor sends `{ "age": "" }`. What gets stored? And how do you prevent it?

<details>
<summary>Answer</summary>

`''` becomes `null` for a `Number`. And `null` isn't smaller than 13: `min` only checks if there's a value. So a customer without an age is stored, with no error.

To prevent it: `required: true` (`null` doesn't count as there), or better, check at the door: `z.int().min(13)` doesn't accept a text at all.

</details>

## Cheat sheet

```
required, min/max, minlength/maxlength, enum, match, validate
[value, 'your message']
function () for this, not an arrow
updateOne: runValidators: true. $inc: never checked
unique → code 11000, no ValidationError
'' → null for numbers, and min doesn't notice
```

---

[← 04. Reading and writing](./04-crud-with-mongoose.md) · [15 index](./README.md) · **Next:** [06. Methods, virtuals, hooks](./06-methods-and-statics.md) →
