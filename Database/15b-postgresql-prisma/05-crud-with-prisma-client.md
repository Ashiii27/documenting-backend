# 05. CRUD with Prisma Client

> `deleteMany({ where: { orderId: id } })`. Because of a typing mistake, `id` is `undefined`. The table is empty.

**New to this?** Sections 1 to 4.

All the outputs are from [`demo.mjs`](./examples/prisma-shop/demo.mjs) and [`traps.mjs`](./examples/prisma-shop/traps.mjs). They also show the SQL that Prisma makes. Look at it now and then: you'll learn both at once.

## 1. The four things

```js
// create
await prisma.customer.create({ data: { name: 'Cem', email: 'cem@example.com' }, select: { id: true, name: true } });
// INSERT INTO customers (name,email,created_at) VALUES ($1,$2,$3) RETURNING id, name

// read
await prisma.customer.findUnique({ where: { email: 'ada@example.com' } });     // one, or null
await prisma.customer.findMany({
  where: { name: { contains: 'a', mode: 'insensitive' } },
  orderBy: { id: 'desc' },
  take: 20,
});

// change
await prisma.product.update({ where: { id: 1 }, data: { stock: { decrement: 1 } } });
// UPDATE products SET stock = (stock - 1) WHERE id = 1

// delete
await prisma.customer.delete({ where: { id: 3 } });
```

| | Finds nothing |
|---|---|
| `findUnique`, `findFirst` | `null` |
| `findMany` | `[]` |
| `update`, `delete` | **an error**, `P2025` |
| `updateMany`, `deleteMany` | no error, `{ count: 0 }` |

⚠️ `findMany` **without `take`** gets the whole table. Always give it an upper limit.

## 2. ⚠️ `undefined` means "no condition"

That's the worst trap in this topic, and it's hardly mentioned anywhere:

```js
const { emial } = { email: 'bob@example.com' };                       // a typing mistake
await prisma.customer.findFirst({ where: { email: emial } });         // → Ada!
```

Searched for Bob, found Ada. For Prisma, `undefined` means: "leave out this condition". And without a condition, everybody matches. Imagine this in a login.

```js
await prisma.orderItem.deleteMany({ where: { orderId: undefined } });
```

This deleted **all** the lines of all the orders. No error.

```mermaid
flowchart LR
  a["where: { id: undefined }"] --> b["Prisma: no<br/>condition"] --> c["DELETE FROM<br/>order_items"] --> d["everything<br/>gone"]
  class d bad
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

Three things against it. Take all three:

1. **Switch on the protection.** It's been available for a while, but it's off:
   ```prisma
   generator client {
     provider        = "prisma-client"
     output          = "../generated/prisma"
     previewFeatures = ["strictUndefinedChecks"]
   }
   ```
   With it, I got: `Invalid value for argument 'where': explicitly 'undefined' values are not allowed.`
2. **[Check the input](../../Express/16-database-to-express/04-data-validation-zod-joi.md)** before it gets here.
3. For **one** row, take `delete` and `findUnique`. They insist on a value.

And `null` is something else: `{ city: null }` looks for customers without a city.

## 3. Only fetch what you need

```js
await prisma.customer.findFirst();
// id, name, email, city, createdAt: everything. If there's a password, that too
```

| | |
|---|---|
| `select: { id: true, name: true }` | only these |
| `omit: { passwordHash: true }` | everything but this |
| `include: { orders: true }` | everything, plus the orders |

You can also leave out a field **for the whole program**, and that's a good idea for passwords:

```js
new PrismaClient({ adapter, omit: { customer: { passwordHash: true } } });
```

## 4. Connected things

```js
await prisma.customer.findMany({
  select: { name: true, orders: { select: { items: { select: { pieces: true, product: { select: { name: true } } } } } } },
});
```
```json
[{"name":"Ada","orders":[{"items":[{"pieces":2,"product":{"name":"tea"}},{"pieces":1,"product":{"name":"cup"}}]}]},
 {"name":"Bob","orders":[]}]
```

Exactly the shape that an API wants. With SQL, you'd have to build it from single rows. Prisma made four queries of it: customers, orders, items, products. Whether there are 3 customers or 300, it stays at four.

The mistake is doing it in a loop:

| | Queries for 102 customers |
|---|---|
| `for (const c of customers) await prisma.order.findMany(…)` | **103** |
| `include: { orders: true }` | **2** |

⚠️ With `include`, there's no limit either. A customer with 50,000 orders? `include: { orders: { take: 10, orderBy: { id: 'desc' } } }`.

Creating also works in one go, and it's all or nothing:

```js
await prisma.customer.create({ data: {
  name: 'Ada', email: 'ada@example.com',
  orders: { create: { items: { create: [{ productId: 1, pieces: 2, cents: 500 }] } } },
} });
```

## 5. If two come at the same time

The last pot. Ten people:

```js
// ❌ look first, then write
const pot = await prisma.product.findUnique({ where: { id: 3 } });
if (pot.stock < 1) throw new Error('sold out');
await prisma.product.update({ where: { id: 3 }, data: { stock: pot.stock - 1 } });

// ✅ in one step
const { count } = await prisma.product.updateMany({
  where: { id: 3, stock: { gt: 0 } },
  data: { stock: { decrement: 1 } },
});
if (count === 0) throw new Error('sold out');
```

| | Pots sold (there was one) | `stock` afterwards |
|---|---|---|
| look first | **10** | 0 |
| look first, **in a `$transaction`** | **9 or 10** | 0 |
| in one step | 1 | 0 |

Look at the second line. "I've put it in a transaction" doesn't help! A transaction makes sure that everything or nothing happens. That others don't get in between is a different matter. And `stock` is 0 each time, as if everything were in order.

If one step isn't enough: `$queryRaw` with `FOR UPDATE`, or `isolationLevel: 'Serializable'` and trying again. [Topic 22](../22-databases-in-depth/02-transactions-and-isolation.md) explains both.

## 6. Transactions

```js
await prisma.$transaction(async (tx) => {
  await tx.product.update({ … });
  await tx.order.create({ … });
});
```

⚠️ **Only `tx` in there, never `prisma`:**

```js
await prisma.$transaction(async (tx) => {
  await tx.product.update({ where: { id: 1 }, data: { stock: 1 } });
  await prisma.product.update({ where: { id: 2 }, data: { stock: 1 } });    // ❌
  throw new Error('changed my mind');
});
// tea: 100 (undone)     cup: 1 (stays changed!)
```

- **After 5 seconds, it's over**: `P2028`. That's good. Don't call other services in there: no emails, no payments.
- **Catching an error and carrying on doesn't work.** After an error, PostgreSQL refuses everything else in this transaction: `25P02 current transaction is aborted`.

## 7. The errors

```js
} catch (err) {
  if (err.code === 'P2002') throw new RuleError('email_taken', 'this email is taken');
  throw err;
}
```

| Code | Means | In PostgreSQL |
|---|---|---|
| `P2002` | exists already | `23505` |
| `P2003` | belongs to something that doesn't exist, or something still belongs to it | `23503` |
| `P2025` | the row to change isn't there | (0 rows) |
| `P2028` | the transaction took too long, or got no free connection in time | |

⚠️ With several unique fields, you want to know which one. In version 6, it was in `err.meta.target`. In version 7 with a driver, that's empty, and it's at `err.meta.driverAdapterError.cause.constraint` (`{ index: 'customers_email_key' }`). After each big update, have a test for it.

Where this translation belongs: [in one place](../../Express/16-database-to-express/03-service-layer.md), not in each route.

## 8. SQL by hand

For evaluations, SQL is shorter:

```js
await prisma.$queryRaw`
  SELECT c.name, sum(i.pieces * i.cents)::int AS cents
  FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items i ON i.order_id = o.id
  WHERE c.id = ${id}
  GROUP BY c.id`;
```

It looks as if text were being put together here, but it isn't: the backticks right after `$queryRaw` make a `$1` of `${id}`. With `$queryRawUnsafe(…)`, on the other hand, it's just text, and open to [injection](../../Security/20-api-security/01-injection.md).

The `::int` is there because `sum` returns a `bigint`. That becomes a `BigInt` in JavaScript, and `JSON.stringify` can't do anything with it.

## Practice

What's wrong here? There are four things.

```js
app.delete('/orders/:id', async (req, res) => {
  const order = await prisma.order.findFirst({ where: { id: req.body?.id } });
  await prisma.orderItem.deleteMany({ where: { orderId: req.body?.id } });
  await prisma.order.delete({ where: { id: order.id } });
  res.json(order);
});
```

<details>
<summary>Answer</summary>

1. The number is in `req.params.id`, not in the body. So it's `undefined`, and `findFirst` takes **any** order.
2. `deleteMany` with `undefined` empties the table with all the items.
3. No transaction: if the second one fails, there's an order without items.
4. Nobody checks whether this order belongs to whoever's asking. That's [the most common hole in APIs](../../Security/19-authentication-and-authorization/04-who-may-do-what.md).

(And if there are no orders, `order.id` breaks: a 500 instead of a 404. That's a fifth.)

Right: check the input, then `prisma.order.delete({ where: { id, customerId: req.user.id } })`. The items go by themselves because of `onDelete: Cascade`. If nothing's found: `P2025` → 404.

</details>

## Cheat sheet

```
findUnique → null     update/delete → error P2025     …Many → count
undefined = no condition!     strictUndefinedChecks
always take, always select or omit
include instead of a loop
updateMany({ where: { id, stock: { gt: 0 } } }) → count === 0?
$transaction: only tx, short, nothing outside. Doesn't prevent the gap
P2002 exists already · P2003 foreign key · P2025 not there
$queryRaw`…${x}…` is safe, $queryRawUnsafe isn't
```

---

[← 04. Prisma: tables and migrations](./04-prisma-schema-and-migrations.md) · [15b index](./README.md) · **Next topic:** [15. MongoDB and Mongoose](../15-mongodb-mongoose/) →
