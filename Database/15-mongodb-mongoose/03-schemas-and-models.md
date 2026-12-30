# 03. Schemas & Models

> "MongoDB has no schema." It does. Either it's in one file, or it's in the heads of five people who each remember something different.

**New to this?** Sections 1 to 3.

## 1. Describe what a document looks like

```js
import mongoose from 'mongoose';
const { Schema, model } = mongoose;

const productSchema = new Schema({
  name:  { type: String, required: true, unique: true, trim: true },
  cents: { type: Number, required: true, min: 1 },
  stock: { type: Number, default: 0, min: 0 },
  kind:  { type: String, enum: ['drink', 'dishes'], default: 'dishes' },
  details: { type: Map, of: String },          // different for each one: colour, litres, …
}, { timestamps: true });

export const Product = model('Product', productSchema);
```

- **Schema**: the plan.
- **Model** (`Product`): the workshop. With it, you search and create. The collection is called `products`: Mongoose makes it plural and small by itself.
- **Document**: one product.

`timestamps: true` adds `createdAt` and `updatedAt`. Always switch it on. One day, you'll want to know "since when?".

⚠️ **All of this only exists in your program.** MongoDB itself knows nothing of it. Whoever writes past Mongoose (another app, a script, `mongosh`) can store anything.

## 2. It converts

Mongoose doesn't just check, it also **converts** first. Mostly that's practical:

| You give | Field | You get |
|---|---|---|
| `'  CEM@Example.com'` | `String, lowercase, trim` | `'cem@example.com'` |
| `'42'` | `Number` | `42` |
| `'yes'`, `'1'`, `'true'` | `Boolean` | `true` |

And sometimes it isn't:

| You give | Field | You get |
|---|---|---|
| `''` | `Number` | `null` |
| `true` | `Number` | `1` |
| `true` | `String` | `'true'` |
| `'2027-02-30'` | `Date` | **March 2** |
| `'on'` (an HTML tick box) | `Boolean` | an error |

No error for February 30! So don't rely on this for what comes from outside. [Check it at the door](../../Express/16-database-to-express/04-data-validation-zod-joi.md), with zod for instance. There, `z.iso.date()` knows the calendar.

## 3. What belongs in a schema?

| | |
|---|---|
| `required: true` | must be there. An empty text `''` doesn't count either |
| `default: …` | if nothing's given |
| `enum: [...]` | only these |
| `unique: true` | ⚠️ creates an **index**, doesn't check. See below |
| `index: true` | for fields you search by |
| `select: false` | only comes along if you ask for it. For passwords! |
| `immutable: true` | can't be changed afterwards |
| `ref: 'Customer'` | what the pointer points to. See [populate](./07-populate.md) |

Lists are empty by default (`[]`), you don't have to write `default: []`.

⚠️ **With `default: Date.now()`, all documents get the same time**: the moment your server started. Without the brackets, it's right: `default: Date.now`. The same trap as in [Python with `def f(list=[])`](../../Languages/).

**Money**: `Number`, in cents. A field called `type` is a special case, because Mongoose uses this word itself: `type: { type: String }`.

## 4. ⚠️ `unique` can silently not work

`unique: true` tells Mongoose to create an index when connecting. In the background. If there are already doubles in the collection, that fails:

```
MongoServerError 11000: Index build failed: … E11000 duplicate key error
```

And if you don't look, you'll never find out. Your schema says `unique`, and there are two Adas.

```js
await Customer.init();             // waits, and throws the error if it failed
```

For real projects, it's better to switch off the automatic (`autoIndex: false`), and to create indexes in a [migration](../15b-postgresql-prisma/04-prisma-schema-and-migrations.md) or a script. On a big collection, an index is also a lot of work, and you don't want that at the moment your server starts.

## 5. Inside, with a plan of its own

```js
const orderSchema = new Schema({
  customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  items: {
    type: [new Schema({
      product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
      name:    { type: String, required: true },
      cents:   { type: Number, required: true },
      pieces:  { type: Number, required: true, min: 1 },
    }, { _id: false })],
    validate: { validator: (items) => items.length > 0 && items.length <= 100, message: 'between 1 and 100 lines' },
  },
});
```

- `_id: false`: otherwise every line gets a number of its own that nobody needs.
- **Always set a maximum** for lists. That's your protection against the document that only ever grows.

`Schema.Types.Mixed` ("anything goes") switches everything off: no checking, and Mongoose doesn't even notice if you change something inside (`doc.markModified('field')`). Usually, a `Map` is what you're looking for.

## 6. The schema changes, the data don't (For later)

You add `required: true` for `phone`. The 10,000 old customers don't have a phone number. What happens?

- **Reading**: works. `customer.phone` is `undefined`.
- **Changing with `save()`**: may fail, although the person only changed their name.

There's no `ALTER TABLE` that forces you to think about it. So do it by yourself, in three steps: optional → fill in the old ones with `updateMany` → required. The same as [with SQL](../15b-postgresql-prisma/04-prisma-schema-and-migrations.md), except that nobody stops you.

If you want the database itself to know rules, that works too:

```js
await db.createCollection('products', { validator: { $jsonSchema: {
  required: ['cents'], properties: { cents: { bsonType: 'int', minimum: 1 } },
} } });
// insertOne({ cents: -5 }) → MongoServerError 121: Document failed validation
```

This applies to everybody, no matter which program they come with.

## In your language

| | |
|---|---|
| TypeScript | `InferSchemaType<typeof productSchema>` makes a type of the schema |
| Python | Beanie or MongoEngine (with Pydantic) |
| Java | Spring Data MongoDB, `@Document` |
| C# | the official driver with classes, or Entity Framework |
| Go | the official driver with `bson:"name"` on the fields. No checking included |

## Cheat sheet

```
new Schema({ … }, { timestamps: true })   →   model('Product', schema)
converts first, then checks. '' → null, Feb 30 → March 2
default: Date.now        without ()
unique = index           await Model.init() shows whether it worked
select: false            for passwords
lists: validate a maximum
everything applies only in your program, unless $jsonSchema
```

---

[← 02. Connecting](./02-connecting-with-mongoose.md) · [15 index](./README.md) · **Next:** [04. Reading and writing](./04-crud-with-mongoose.md) →
