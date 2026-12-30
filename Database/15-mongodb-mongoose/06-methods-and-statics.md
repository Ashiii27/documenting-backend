# 06. Schema Methods & Statics

> A hook encrypts every password before saving. The function "change password" uses `updateOne`. Since then, they've been in the database in plain text.

## 1. Four places for your own code

```js
// a method: something one document can do
orderSchema.methods.isLate = function (now = new Date()) {
  return !this.sentAt && now - this.createdAt > 3 * 86_400_000;
};

// a static: something the whole collection can do
customerSchema.statics.byEmail = function (email) {
  return this.findOne({ email });
};

// a virtual: a field that's calculated and not stored
orderSchema.virtual('total').get(function () {
  return this.items?.reduce((sum, i) => sum + i.cents * i.pieces, 0);
});
```

```js
order.isLate();
await Customer.byEmail('ada@example.com');
order.total;                                    // 1900
```

⚠️ **`function`, never `=>`.** With an arrow, `this` isn't the document.

⚠️ **Why the `?.` in `total`?** Because of a mistake I made myself. A list only needed the customers: `Order.find().select('customer')`. So there were no `items`. When it was turned into JSON, `total` was calculated, and the whole answer broke with `Cannot read properties of undefined (reading 'reduce')`. A virtual must cope with fields that are missing.

## 2. What gets out: `toJSON`

`res.json(customer)` calls `toJSON`. That's the right place to decide what the world gets to see:

```js
customerSchema.set('toJSON', {
  virtuals: true,                               // id and total come along
  versionKey: false,                            // no __v
  transform: (doc, out) => { delete out._id; delete out.passwordHash; return out; },
});
```

```json
{"name":"Cem","email":"cem@example.com","createdAt":"2026-12-30T18:20:18.856Z","id":"6b354b627b924181776401c2"}
```

But there's a way around it:

| | Is `passwordHash` in it? |
|---|---|
| `await Customer.findById(id)` | no, thanks to `select: false` in the schema |
| `… .select('+passwordHash')`, then `res.json` | no, thanks to `toJSON` |
| `… .select('+passwordHash').lean()`, then `res.json` | **yes!** `lean()` doesn't know `toJSON` |

So `select: false` **and** `toJSON`. Or, better still, a small function that [chooses the fields](../../Express/16-database-to-express/01-mvc-pattern.md): deleting what's secret is easily forgotten with the next field. Choosing what's public isn't.

## 3. ⚠️ Hooks: only on this one path

```js
customerSchema.pre('save', async function () {
  if (this.isModified('password')) this.password = await hash(this.password);
});
```

```js
await Customer.create({ password: 'x' });               // hash(x)     ✅
await Customer.updateOne({}, { password: 'new' });      // new         ❌ plain text!
```

I tried it. `pre('save')` only runs with `save()` and `create()`. All the `update…` functions go past it.

```mermaid
flowchart LR
  a["create, save"] --> h["pre('save')<br/>encrypts"] --> d[("hash(x)")]
  b["updateOne"] ----> e[("new")]
  class e bad
  class d good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

There's also `pre('findOneAndUpdate')`, `pre('updateOne')`, and so on. But one day, there'll be a path you haven't thought of.

**My advice: nothing in hooks that must not go wrong.** Encrypt passwords in **one** function `changePassword(id, password)` that everybody uses. You can see it when you read the code. A hook is something you have to know about.

What hooks are good for: conveniences whose absence doesn't hurt, such as a `slug` from the title.

⚠️ And if your hook says this, it's from an old tutorial:

```js
pre('save', function (next) { …; next(); })     // Mongoose 9: TypeError: next is not a function
```

In version 9, there's no `next` any more. Take `async function ()` and just let it end. Throwing an error cancels the saving.

## 4. What belongs where?

| | Where | Why |
|---|---|---|
| "is this order late?" | method | only needs this one document |
| "all open orders of a customer" | static, or repository | a question to the collection |
| total | virtual | can always be calculated |
| "place an order": check stock, save, send a mail | [service](../../Express/16-database-to-express/03-service-layer.md) | several collections, rules, all or nothing |

If a method needs a second model, it's a sign that it belongs in the service.

⚠️ You can't search or sort by virtuals: they're not in the database. If you need `find({ total: { $gt: 5000 } })`, you have to store the value, and also update it.

## In your language

| | Hooks have the same trap |
|---|---|
| Django | `save()` and signals don't run with `queryset.update()` |
| Rails | `update_all`, `update_column` skip callbacks |
| SQLAlchemy | events don't run for each object in bulk updates |
| Hibernate | `@PreUpdate` doesn't run with JPQL `UPDATE` |
| Entity Framework | `ExecuteUpdate` goes past `SaveChanges` |

Always the same: what loads an object goes through the hook. What writes straight in the database doesn't.

## Cheat sheet

```
methods     one document         this = document
statics     the collection       this = model
virtual     calculated           can't be searched. Beware of missing fields
function    never =>
toJSON      what gets out. Not with lean()!
pre('save') not with updateOne. Nothing important in hooks
Mongoose 9: no next()
```

---

[← 05. Checking data](./05-validation.md) · [15 index](./README.md) · **Next:** [07. Populate](./07-populate.md) →
