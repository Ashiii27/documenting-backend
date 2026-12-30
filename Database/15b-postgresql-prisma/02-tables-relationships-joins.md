# 02. Tables, Relationships & Joins

> The report says: Ada has placed 3 orders. She says: 2. The query looks right, runs without an error, and is wrong.

**New to this?** Sections 1 to 4.

## 1. Why several tables at all?

You could put everything in one table:

| order | name | email | product | cents |
|---|---|---|---|---|
| 1 | Ada | ada@example.com | tea | 500 |
| 1 | Ada | ada@example.com | cup | 900 |
| 2 | Ada | ada@**exmaple**.com | pot | 2500 |

Ada is in there three times, once with a typing mistake. Which email is right? And if her orders are deleted, Ada is gone, too.

So: **each fact exactly once**, and connections via numbers.

## 2. Three kinds of connections

| | Example | How |
|---|---|---|
| one to many | a customer, many orders | the "many" side carries the number: `orders.customer_id` |
| many to many | orders and products | a table **in between**: `order_items` |
| one to one | a customer, one profile | like one to many, plus `UNIQUE` |

```sql
CREATE TABLE orders (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id int NOT NULL REFERENCES customers ON DELETE RESTRICT,
  …
);
CREATE INDEX orders_customer ON orders (customer_id);
```

`REFERENCES` is a promise: this customer exists. The database keeps an eye on it:

```
INSERT INTO orders (customer_id) VALUES (99)
ERROR:  insert or update on table "orders" violates foreign key constraint "orders_customer_id_fkey"
DETAIL:  Key (customer_id)=(99) is not present in table "customers".
```

⚠️ **PostgreSQL doesn't create an index for `REFERENCES`.** (MySQL does.) Without one, deleting a customer means reading through the whole orders table.

The table in between often holds the most interesting things: here, the number of pieces and **the price on that day**. If the tea gets more expensive tomorrow, yesterday's invoice must stay the same.

## 3. What happens when deleting?

| | If the customer is deleted | For |
|---|---|---|
| `RESTRICT` | "not possible, there are still orders" | anything to do with money |
| `CASCADE` | the orders are deleted too | what makes no sense alone: the lines of an order |
| `SET NULL` | the order stays, without a customer | "written by a deleted user" |

If you say nothing, it's nearly like `RESTRICT`. That's a good default. `CASCADE` across several tables can delete a lot from one harmless `DELETE`.

## 4. JOIN: putting it back together

```sql
SELECT c.name, o.id AS "order", p.name AS product, i.pieces
FROM customers c
JOIN orders o      ON o.customer_id = c.id
JOIN order_items i ON i.order_id = o.id
JOIN products p    ON p.id = i.product_id;
```
```
 name | order | product | pieces
------+-------+---------+--------
 Ada  |     1 | tea     |      2
 Ada  |     1 | cup     |      1
 Ada  |     2 | pot     |      1
 Bob  |     3 | tea     |      1
```

Cem isn't in it, because he has no orders. If you want everybody, take `LEFT JOIN`: "all from the left, and if there's nothing on the right, `NULL`".

```mermaid
flowchart LR
  subgraph j["JOIN"]
    a["Ada: 2 orders<br/>Bob: 1 order"]
  end
  subgraph l["LEFT JOIN"]
    b["Ada: 2 orders<br/>Bob: 1 order<br/><b>Cem: NULL</b>"]
  end
```

You only need these two. `RIGHT JOIN` is a `LEFT JOIN` written the other way round, and `FULL JOIN` is something for comparing two lists.

## 5. ⚠️ Five queries that lie

All of them run without an error. All of them are in [`traps.sql`](./examples/traps.sql), so you can try them out.

**1. `count(*)` with `LEFT JOIN`.** Cem has no orders, but the row with `NULL` counts as well:

```
 name | count(*) | count(o.id)
------+----------+-------------
 Ada  |        2 |           2
 Bob  |        1 |           1
 Cem  |        1 |           0      ← count(o.id) is right
```

**2. A condition in `WHERE` turns `LEFT JOIN` into `JOIN`.** "Everybody, with their paid orders":

```sql
… LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid'     -- Cem is gone
… LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'       -- Cem is there
```

For Cem, `o.status` is `NULL`, and `WHERE` throws that out. Conditions for the right side belong in the `ON`.

**3. Joining multiplies.** Ada has 2 orders. But the first one has 2 lines, so it comes up twice:

```sql
SELECT count(o.id)          … JOIN order_items i ON i.order_id = o.id    -- 3
SELECT count(DISTINCT o.id) … JOIN order_items i ON i.order_id = o.id    -- 2
```

With sums, it gets expensive: if there's a shipping cost for each order, it's added up once **per line**. For sums, `DISTINCT` doesn't help (two orders may cost the same). Add up first, then join:

```sql
WITH items AS (SELECT order_id, sum(pieces * cents) AS cents FROM order_items GROUP BY order_id)
SELECT o.id, items.cents FROM orders o JOIN items ON items.order_id = o.id;
```

**4. `NOT IN` with a `NULL`.** [See note 1](./01-sql-basics.md).

**5. Whose November?** Order 1 was at 23:30 on November 30, in London. In Berlin, it was December already:

```sql
WHERE created_at >= '2026-11-01+00' AND created_at < '2026-12-01+00'       -- order 1 is in it
WHERE created_at AT TIME ZONE 'Europe/Berlin' >= '2026-11-01' AND …        -- order 1 isn't
```

Both are right, for different questions. Ask which one accounting means. And always write "from … up to **before** …" (`>=` and `<`), not `BETWEEN … AND '2026-11-30'`: that leaves out nearly the whole last day.

**How do you find this kind of mistake?** Not by staring at it. Take **one** customer, count by hand, and compare. If the number of rows after a `JOIN` is larger than before, know why.

## 6. All or nothing

```sql
BEGIN;
INSERT INTO orders (customer_id) VALUES (2) RETURNING id;     -- 4
INSERT INTO order_items VALUES (4, 1, 2, 500);
UPDATE products SET … ;
COMMIT;
```

If one of them fails, none of it happened. From your program, all of it has to go through **the same connection**. The library in [topic 16](../../Express/16-database-to-express/03-service-layer.md) shows what happens otherwise.

## 7. The error codes

Your program doesn't get the text, but a code (`err.code`). It's the same in every language, and it doesn't change:

| Code | Means | Usually answered with |
|---|---|---|
| `23505` | exists already (`UNIQUE`) | `409` |
| `23503` | belongs to something that doesn't exist, or something still belongs to it | `409` or `422` |
| `23502` | is missing (`NOT NULL`) | `422` |
| `23514` | breaks a rule (`CHECK`) | `422` |
| `40001`, `40P01` | got in each other's way | just try again |
| `42P01`, `42703` | there's no such table, or column | `500`. Did you forget a migration? |

Take the code and `err.constraint`, not the text. The text may be in another language, and `DETAIL` contains data of your customers:

```
DETAIL:  Key (email)=(ada@example.com) already exists.
```

If you pass that on, you tell everybody who's a customer.

## 8. When it's allowed to be twice (For later)

"Each fact once" is the starting point, not a law. Good reasons for a copy:

- **It's a different fact.** The price on that day.
- **Counting takes too long.** `likes_count` next to the post, updated in the same transaction. First measure whether you need it.
- **History.** The address on an invoice, as it was.

Each copy needs an answer to: who updates it, and what if they forget?

## Practice

1. Every customer with the sum of their orders in cents. Cem should appear, with 0.
2. Which products has nobody ever ordered?
3. A colleague's report shows twice the turnover for some orders. What do you look at first?

<details>
<summary>Answers</summary>

```sql
SELECT c.name, coalesce(sum(i.pieces * i.cents), 0) AS cents
FROM customers c
LEFT JOIN orders o      ON o.customer_id = c.id
LEFT JOIN order_items i ON i.order_id = o.id     -- LEFT here as well, or Cem is gone again
GROUP BY c.id ORDER BY c.id;                     -- Ada 4400, Bob 450, Cem 0

SELECT name FROM products p
WHERE NOT EXISTS (SELECT 1 FROM order_items i WHERE i.product_id = p.id);     -- spoon
```

3: a `JOIN` that was added recently. For example with a table of payments: whoever paid in two parts is in there twice, and each time with the full sum. Look for the order that's wrong, and run the query without `sum`, just for this one.

</details>

## Cheat sheet

```
each fact once, connected by numbers
many to many       a table in between, with a primary key of both
REFERENCES         plus an index of your own!
ON DELETE          RESTRICT for money, CASCADE only for parts
JOIN               only what exists on both sides
LEFT JOIN          all from the left. Conditions for the right side in ON
count(o.id)        not count(*)
more rows after the JOIN?     then the sums are wrong
>= start AND < next start     and which time zone?
23505 exists already · 23503 foreign key · 40001 try again
```

---

[← 01. SQL basics](./01-sql-basics.md) · [15b index](./README.md) · **Next:** [03. Setting up PostgreSQL](./03-setting-up-postgresql.md) →
