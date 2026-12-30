# 04. CRUD with Mongoose

> `Customer.find({ emial: 'bob@example.com' })`. One letter is in the wrong place, and suddenly all the customers match. With a setting that many tutorials recommend.

**New to this?** Sections 1 to 4.

The output is from [`demo.mjs`](./examples/demo.mjs) and [`traps.mjs`](./examples/traps.mjs).

## 1. The four things

```js
// create
const cem = await Customer.create({ name: '  Cem ', email: ' CEM@Example.com' });
// stored: { name: 'Cem', email: 'cem@example.com', … }

// read
await Customer.findOne({ email: 'ada@example.com' });
await Customer.findById(id);
await Product.find({ cents: { $lt: 1000 } }).sort({ cents: -1 }).limit(20);

// change
await Product.findByIdAndUpdate(id, { $inc: { stock: -1 } }, { returnDocument: 'after', runValidators: true });

// delete
await Product.findByIdAndDelete(id);
```

| | Finds nothing |
|---|---|
| `findOne`, `findById`, `findByIdAndUpdate`, `findByIdAndDelete` | `null` |
| `find` | `[]` |
| `updateOne` | `{ matchedCount: 0, … }`, **no error** |
| `deleteOne` | `{ deletedCount: 0 }`, **no error** |

⚠️ `find` **without `limit`** gets the whole collection into your memory.

⚠️ Without `returnDocument: 'after'`, you get the document **as it was before** the change. In older texts it's called `new: true`; that still works, but there's a warning.

## 2. Two ways to change something

```js
// A: fetch, change, save
const product = await Product.findById(id);
product.cents = 550;
await product.save();                    // sends only { $set: { cents: 550 } }

// B: straight in the database
await Product.updateOne({ _id: id }, { $set: { cents: 550 } }, { runValidators: true });
```

| | A: `save()` | B: `updateOne` & co. |
|---|---|---|
| Round trips | 2 | 1 |
| Rules in the schema | always | **only with `runValidators: true`** |
| `pre('save')` hooks | yes | **no** |
| If two come at once | see section 4 | correct with `$inc`, `$push`, … |

The commands inside: `$set` (set), `$unset` (remove), `$inc` (count up or down), `$push` (add to a list), `$pull` (take out of a list), `$addToSet` (add if it isn't in there yet).

⚠️ Without `runValidators`, I could store a price of `-5` and the kind `'car'`, although the schema forbids both. Switch it on for the whole program: `mongoose.set('runValidators', true)`.

## 3. ⚠️ Filters that find too much

**A typing mistake.** `emial` instead of `email`, with two customers in the database:

| Setting | Found |
|---|---|
| nothing set | 0 |
| `strictQuery: true` | **2: everybody** |
| `strictQuery: 'throw'` | `StrictModeError: Path "emial" is not in schema` |

With `true`, Mongoose throws unknown fields out of the filter. What's left is `{}`, and that matches everyone. Imagine a `deleteMany` with this. An earlier version of this note recommended exactly that setting. Take `'throw'`.

**An object instead of a text.** A login:

```js
const customer = await Customer.findOne({ email: req.body.email });
```

The visitor doesn't send a text but this:

```json
{ "email": { "$ne": null } }
```

"Any email that isn't `null`." Found: Ada. Do the same with a reset code (`{ code: { $ne: null } }`), and you're in somebody else's account.

```mermaid
flowchart LR
  a["{ email:<br/>{ $ne: null } }"] --> b["findOne"] --> c["Ada.<br/>The first one"]
  a --> d["sanitizeFilter<br/>or zod"] --> e["error"]
  class c bad
  class e good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

1. **[Check the input](../../Express/16-database-to-express/04-data-validation-zod-joi.md)**: `email: z.email()`. An object doesn't get through there in the first place. That's the lock you always need.
2. As a second lock, `sanitizeFilter` for queries with something from outside:
   ```js
   await Customer.findOne({ email: req.body.email }).setOptions({ sanitizeFilter: true });
   // CastError: Cast to string failed for value "{ '$ne': null }"
   ```

⚠️ `mongoose.set('sanitizeFilter', true)` for the whole program is often recommended. But then your **own** commands are refused as well: `find({ cents: { $lt: 1000 } })` ended with a `CastError`. If you want it, you have to mark each of your own: `{ cents: mongoose.trusted({ $lt: 1000 }) }`.

It's the MongoDB version of [SQL injection](../../Security/20-api-security/01-injection.md). "NoSQL has no injection" is wrong.

## 4. ⚠️ If two come at the same time

The last pot, ten people:

```js
// ❌ look first, then save
const pot = await Product.findById(id);
if (pot.stock < 1) throw new Error('sold out');
pot.stock -= 1;
await pot.save();

// ✅ in one step
const pot = await Product.findOneAndUpdate(
  { _id: id, stock: { $gt: 0 } },
  { $inc: { stock: -1 } },
);
if (!pot) throw new Error('sold out');
```

| | Sold (there was one) |
|---|---|
| look first, then save | **8** |
| in one step | 1 |

If one step isn't enough, because you need to calculate something complicated: `new Schema({…}, { optimisticConcurrency: true })`. Then `save()` notices that somebody else was faster:

```
VersionError: No matching document found for id "…" version 0 modifiedPaths "stock"
```

One of ten got through, and the others get this error. You catch it, load again and try again.

⚠️ Without this setting, `save()` protects nearly nothing. The field `__v` in every document looks as if it did, but by default Mongoose uses it only for certain changes in lists.

## 5. `lean()`: without the packaging

What `find` returns isn't a simple object but a Mongoose document, with `save()`, conversion and memory of what has changed. If you only want to send it out as JSON, you don't need any of that:

```js
await Product.find().limit(20).lean();
```

With 20,000 documents, it took 1 to 2 seconds here instead of 5 to 6. With 20, you won't notice.

⚠️ But then **everything** is missing that Mongoose would have added: computed fields, methods, and also your `toJSON`, which throws out the internal things. In my example, `order.total` is `1900`, and with `lean()` it's `undefined`. So always combine it with `select`.

## 6. Errors

| Error | Means | Answer |
|---|---|---|
| `ValidationError` | breaks a rule in the schema. `err.errors` has all of them | `422` |
| `CastError` | `'abc'` isn't an id | `404` or `422` |
| `err.code === 11000` | exists already. `err.keyPattern` says which field | `409` |
| `VersionError` | somebody else was faster | try again, or `409` |

Without this translation, `GET /products/abc` is a **500**. [Where the translation belongs](../../Express/16-database-to-express/03-service-layer.md).

⚠️ The text for 11000 contains the value (`dup key: { email: "ada@example.com" }`). Don't pass it on.

## 7. All or nothing, across several documents (For later)

One document is always saved completely or not at all. If you need it for several:

```js
await mongoose.connection.transaction(async (session) => {
  await Product.updateOne({ _id: tea }, { $inc: { stock: -1 } }, { session });
  await Order.create([{ customer, items }], { session });         // with [ ], see below
});
```

⚠️ **`{ session }` with each command.** If you forget it with one, that one happens outside. I tried it: after an error, the tea was back at 100, and the pot, without `session`, stayed at -1. And `create` needs a **list** for this. With `create({…}, { session })`, Mongoose takes the second object for another document: afterwards, there were two new ones in the collection, although everything was supposed to be undone.

And one after the other, no `Promise.all` inside. That's not supported.

If you need this all the time, it's a hint: either things belong in **one** document, or the data in [PostgreSQL](../15b-postgresql-prisma/).

## 8. Counting and adding up

```js
await Order.aggregate([
  { $unwind: '$items' },                                                  // one line each
  { $group: { _id: '$items.name', pieces: { $sum: '$items.pieces' } } },  // like GROUP BY
  { $sort: { _id: 1 } },
]);
// [ { _id: 'cup', pieces: 1 }, { _id: 'tea', pieces: 3 } ]
```

Step by step, like an assembly line. Put `$match` (choose) at the very front, because only there can it use an index.

⚠️ `aggregate` doesn't convert anything. `{ $match: { customer: req.user.id } }` with a text finds **nothing**. You need `new mongoose.Types.ObjectId(req.user.id)`.

## Practice

```js
app.patch('/customers/:id', async (req, res) => {
  const customer = await Customer.findByIdAndUpdate(req.params.id, req.body);
  res.json(customer);
});
```

Find five problems.

<details>
<summary>Answer</summary>

1. `req.body` goes straight in: the visitor can change any field, for example `role: 'admin'`, and use commands like `$unset`.
2. No `runValidators`: rules in the schema don't count.
3. No `returnDocument: 'after'`: the answer is the old state.
4. `null` if the customer doesn't exist: `200` with `null` instead of `404`.
5. Nobody checks whether this is their own account.

(And `/customers/abc` gives a `CastError`, so a 500.)

</details>

## Cheat sheet

```
returnDocument: 'after', runValidators: true
always limit, always select
strictQuery 'throw'          never true: a typing mistake finds everybody
check with zod               { "$ne": null } isn't an email
findOneAndUpdate({ _id, stock: { $gt: 0 } }, { $inc: … })   → null = too late
lean() for reading only. No virtuals, no toJSON
11000 → 409   CastError → 404   ValidationError → 422
{ session } with every command
```

---

[← 03. Schemas and models](./03-schemas-and-models.md) · [15 index](./README.md) · **Next:** [05. Checking data](./05-validation.md) →
