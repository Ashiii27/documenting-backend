# 07. Populate (References Between Models)

> Bob deletes his account. The next day, the page with all the orders breaks. For everyone.

## 1. Follow the pointer

In the order, there's only Bob's number. `populate` fetches what's behind it:

```js
const orders = await Order.find().select('customer').populate('customer', 'name');
```
```json
[ { "customer": { "name": "Bob", "id": "…" } }, { "customer": { "name": "Ada", "id": "…" } } ]
```

For it to work, the schema has to say where the pointer points to: `ref: 'Customer'`.

## 2. What really happens

It's not a `JOIN`. Mongoose asks **twice** and puts it together in your program:

```
orders.find({})
customers.find({ _id: { $in: [ …96, …95 ] } }, { projection: { name: 1 } })
```

```mermaid
sequenceDiagram
  participant A as app
  participant D as MongoDB
  A->>D: orders
  D-->>A: 200 orders with 40 different customers
  A->>D: these 40 customers, please
  D-->>A: 40 customers
  Note over A: Mongoose puts them together
```

Whether there are 2 orders or 200, it's two queries. That's the big difference to a loop (`for (const o of orders) await Customer.findById(o.customer)`), which makes 201 of it. The [N+1 problem](../14-data-persistence-concepts/04-orm-odm-concept.md) again.

But `populate` **in** a loop is the same mistake in disguise. Put it on the `find`.

## 3. Always say which fields

```js
.populate('customer', 'name')            // only the name
.populate('customer')                    // everything, including email and address
```

Without a selection, every page that shows an order also tells the world the customer's email address. You don't see it on the website, but it's in the JSON.

## 4. ⚠️ Pointers into nothing

I deleted Bob and then loaded his order:

```
order of Bob, customer: null
```

And so `order.customer.name` breaks, on the page with **all** the orders. In PostgreSQL, the database would have refused to delete him (`REFERENCES`). MongoDB doesn't know that there's a connection.

So you have to decide it yourself:

| | How |
|---|---|
| Don't delete, only mark | `deletedAt: new Date()`, and empty the personal data |
| Delete along with it | the orders too, in one [transaction](./04-crud-with-mongoose.md) |
| Cope with it | `order.customer?.name ?? 'deleted account'` |

You'll need the third one **anyway**. Sooner or later, a pointer points into nothing.

⚠️ With `match`, the same thing happens, and that surprises many people:

```js
Order.find().populate({ path: 'customer', match: { city: 'Bremen' } })
```

This doesn't return "orders from Bremen". It returns **all** the orders, and for the others, `customer` is `null`. If you want to select by a field of the customer, you need `$lookup`, or you fetch the customers first.

## 5. The other direction

The customer doesn't know which orders they have, and that's right (the list would only ever grow). For reading, you can still make it look that way:

```js
customerSchema.virtual('orders', { ref: 'Order', localField: '_id', foreignField: 'customer' });

await Customer.findById(id).populate({ path: 'orders', options: { sort: { createdAt: -1 }, limit: 10 } });
```

Two things to think of: an **index** on `customer` in the orders, and a `limit`.

⚠️ If you load **several** customers like this, `limit: 10` applies to all of them together. For "10 for each one", it's called `perDocumentLimit: 10`.

## 6. Or just copy it?

If you show the name of the customer 1,000 times a day and it hardly ever changes, you can put it into the order: `customer: { id, name }`. One query, no `populate`.

The price: if Ada changes her name, it's still the old one in 200 orders. Three kinds of copies:

| | |
|---|---|
| **must** stay old | price and name of a product in an order |
| may be old | the display name next to a comment |
| must never be old | rights, account balance. **Never copy** |

For the second kind, you need something that updates it, for example a [job](../../Production/24-background-jobs-and-queues/) after each change of name.

## 7. When it becomes too much (For later)

```js
Order.find().populate({ path: 'customer', populate: { path: 'company', populate: 'country' } })
```

Four queries, one after the other, and everything's put together in your program. If you do this often, your data has many connections. That's not bad, but it's a job for [a database with `JOIN`](../15b-postgresql-prisma/02-tables-relationships-joins.md).

## Practice

A forum: threads, posts, people. A page shows one thread with 20 posts, each with the name and picture of the author, and "372 posts by this person".

How do you store it, and how many queries does the page need?

<details>
<summary>Answer</summary>

- Posts in a collection of their own (a thread can become endless), with pointers to `thread` and `author`, and an index on `{ thread: 1, _id: 1 }`.
- `postCount` **stored** on the person, counted up with `$inc` for each new post. Counting each time would be 20 more queries.
- Name and picture: `populate('author', 'name picture postCount')`.

Three queries: the thread, 20 posts, their authors. If you copy the name and the picture into each post, two. I'd start with `populate` and only copy when measurements show that it's needed.

And if an author deletes their account? `post.author?.name ?? 'deleted'`.

</details>

## Cheat sheet

```
populate('customer', 'name')    a second query, not a JOIN. Always with fields
never in a loop
deleted → null                  order.customer?.name
match in populate               doesn't select the orders!
virtual with foreignField       the other direction. Index + limit (perDocumentLimit)
copies: may they be old? who updates them?
nested several times            → rather SQL
```

---

[← 06. Methods, virtuals, hooks](./06-methods-and-statics.md) · [15 index](./README.md) · **Next topic:** [16. Connecting the database to Express](../../Express/16-database-to-express/) →
