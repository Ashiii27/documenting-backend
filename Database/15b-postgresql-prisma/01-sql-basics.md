# 01. SQL Basics

> "Show me all the customers who don't live in Bremen." You get an answer. Bob is missing from it, and nobody notices.

**New to this?** Sections 1 to 5, and type along.

## 1. You say what, not how

In JavaScript, you'd write a loop. In SQL, you describe the result:

```sql
SELECT name, email
FROM customers
WHERE city = 'Bremen'
ORDER BY name
LIMIT 20;
```

It nearly reads like a sentence. *How* the database finds the rows is its own business. That's why an [index](../22-databases-in-depth/01-indexes-and-query-plans.md) can make a query a hundred times faster without anybody changing the query.

⚠️ Texts go in **single** quotes. With double quotes, PostgreSQL thinks it's the name of a column:

```
SELECT * FROM customers WHERE name = "Ada"
ERROR:  column "Ada" does not exist
```

## 2. A table is a set of rules

```sql
CREATE TABLE products (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL UNIQUE,
  cents int  NOT NULL CHECK (cents > 0)
);
```

| Part | Means |
|---|---|
| `GENERATED ALWAYS AS IDENTITY` | the database gives out the numbers. In older texts: `SERIAL` |
| `PRIMARY KEY` | what identifies the row |
| `NOT NULL` | must be there. **Make this your normal case** |
| `UNIQUE` | doesn't exist twice |
| `CHECK (…)` | a rule of your own |

The types that you'll need in 95% of cases:

| For | Take | Not |
|---|---|---|
| text | `text` | `varchar(255)`: the 255 has no advantage in PostgreSQL |
| whole numbers | `int`, `bigint` (over 2 billion) | |
| money | `int` in cents, or `numeric(12,2)` | `float`: `0.1 + 0.2` is `0.30000000000000004` |
| a moment | `timestamptz` | `timestamp`: doesn't know which time zone |
| a day | `date` | `timestamptz`: a birthday has no time |
| yes or no | `boolean` | `0` and `1` |
| things of varying shape | `jsonb` | `json` |

[More about types that hurt](../22-databases-in-depth/06-column-types-that-bite.md).

## 3. The four commands

```sql
INSERT INTO customers (name, email) VALUES ('Dora', 'dora@example.com') RETURNING id;
SELECT name FROM customers WHERE id = 1;
UPDATE products SET cents = cents + 50 WHERE name = 'tea';
DELETE FROM orders WHERE id = 2;
```

- **`RETURNING`** gives you the new number straight away, with no second query.
- **`cents + 50`** is calculated by the database. If you fetch the number, add to it in your program and write it back, [you lose changes](../14-data-persistence-concepts/01-why-we-need-databases.md).

⚠️ **`UPDATE` and `DELETE` without `WHERE` hit all the rows.** Without asking. If you type something by hand, do it like this:

```sql
BEGIN;
DELETE FROM order_items;        -- DELETE 4   ← oh. I wanted one
ROLLBACK;                       -- nothing has happened
```

After `BEGIN`, it's only final with `COMMIT`. Look at the number after `DELETE` first.

**The numbers have gaps.** After a few failed attempts, Dora got number 7, though there were only three customers. A number that has been given out doesn't come back, even if the `INSERT` fails. That's intended. So never calculate "how many customers do we have?" from the highest number, and don't take it for invoices, which in many countries must have no gaps.

## 4. ⚠️ NULL: "I don't know"

We don't know Bob's city. So it says `NULL` there. That's not empty and not 0, it's **unknown**.

```sql
SELECT name FROM customers WHERE city <> 'Bremen';
```
```
(0 rows)
```

Bob doesn't live in Bremen, does he? The database says: "I don't know." And `WHERE` only takes what's certainly true.

```sql
SELECT name FROM customers WHERE city IS DISTINCT FROM 'Bremen';   -- Bob
```

| | Result |
|---|---|
| `NULL = NULL` | NULL (unknown). Not true! |
| `city = NULL` | never finds anything. Write `city IS NULL` |
| `'a' \|\| NULL` | NULL: the whole text is gone |
| `sum(cents)` over nothing | NULL, not 0. Write `coalesce(sum(cents), 0)` |
| `UNIQUE` | allows many `NULL`s |

And the nastiest one: in which of these cities do we have nobody?

```sql
… WHERE city NOT IN (SELECT city FROM customers);        -- (0 rows)
… WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.city = v.city);   -- Berlin
```

A single `NULL` in the list, and `NOT IN` **never** finds anything again. It works for years, until the first customer without a city comes along. So always take `NOT EXISTS`.

## 5. Counting and adding up

```sql
SELECT city, count(*) AS customers
FROM customers
GROUP BY city
HAVING count(*) > 1;
```

`GROUP BY` puts the rows in piles, and `count` counts each pile. `WHERE` chooses rows **before**, `HAVING` chooses piles **after**.

That becomes clear if you know the order in which a query is thought through:

```mermaid
flowchart LR
  a["FROM<br/>JOIN"] --> b["WHERE"] --> c["GROUP<br/>BY"] --> d["HAVING"] --> e["SELECT"] --> f["ORDER<br/>BY"] --> g["LIMIT"]
```

You write `SELECT` first, but it comes fifth. This explains two error messages that everybody gets sooner or later:

```
SELECT name AS n FROM customers WHERE n = 'Ada'
ERROR:  column "n" does not exist            -- WHERE is before SELECT: there's no n yet

SELECT name, count(*) FROM customers
ERROR:  column "customers.name" must appear in the GROUP BY clause …   -- which of the names, then?
```

⚠️ And **without `ORDER BY` there's no order.** Not even "in the order I added them". It only looks like that until you change a row:

```
SELECT id, name FROM customers;                      -- 1 Ada, 2 Bob, 3 Cem
UPDATE customers SET city = 'Kiel' WHERE id = 1;
SELECT id, name FROM customers;                      -- 2 Bob, 3 Cem, 1 Ada
```

## 6. From your program

```js
const { rows } = await pool.query('SELECT name FROM customers WHERE email = $1', [email]);
```

The value goes in **separately**, with `$1`. Never like this:

```js
await pool.query(`SELECT name FROM customers WHERE email = '${email}'`);   // ❌
```

If somebody enters `x' OR '1'='1`, they get all the customers. [SQL injection](../../Security/20-api-security/01-injection.md) is as old as the web and still happens every day.

`$1` only works for **values**, not for names of tables or columns. For "sort by …", take a fixed list and look it up there.

## 7. Small things that make life easier (For later)

**Add or update** in one step, also correct if two come at once:

```sql
INSERT INTO customers (name, email) VALUES ('Ada L.', 'ada@example.com')
ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
RETURNING id, name;
```

**Give a name to parts** of a query, and read it from top to bottom:

```sql
WITH per_customer AS (
  SELECT customer_id, count(*) AS orders FROM orders GROUP BY customer_id
)
SELECT * FROM per_customer WHERE orders > 1;
```

**Whole numbers divide as whole numbers**: `10 / 4` is `2`. With `10 / 4.0`, you get `2.5`.

**Capital letters disappear.** `CREATE TABLE Customer` creates `customer`. With `"Customer"` in quotes, it stays, and from then on you have to write the quotes everywhere. So: small letters with `_`.

## In your language

| | Placeholder |
|---|---|
| Node (`pg`) | `$1, $2` |
| Python (`psycopg`) | `%s` (but not Python's `%` or an f-string!) |
| Go (`pgx`) | `$1, $2` |
| Java (JDBC) | `?` |
| C# (Npgsql) | `@name` or `$1` |

## Practice

In [`examples/`](./examples/), with the shop:

1. All products that cost less than €10, the most expensive first.
2. How many orders are there for each `status`?
3. Raise all prices by 10%. Before you do: what could go wrong?

<details>
<summary>Answers</summary>

```sql
SELECT name, cents FROM products WHERE cents < 1000 ORDER BY cents DESC;

SELECT status, count(*) FROM orders GROUP BY status ORDER BY status;

BEGIN;
UPDATE products SET cents = round(cents * 1.1) RETURNING name, cents;
-- look at it. Then COMMIT or ROLLBACK
```

For 3: here, there's really no `WHERE`. But it must not run **twice**. And the old orders mustn't get more expensive: that's why the price is in `order_items` as well.

</details>

## Cheat sheet

```
SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY … LIMIT
'text' in single quotes          "name" is a column
BEGIN … look … COMMIT / ROLLBACK when typing by hand
NULL = unknown                   IS NULL, IS DISTINCT FROM, coalesce(x, 0)
NOT EXISTS instead of NOT IN
no ORDER BY = no order
RETURNING                        the new row straight away
$1 for values                    never put the text together yourself
```

---

[← 15b index](./README.md) · **Next:** [02. Tables and joins](./02-tables-relationships-joins.md) →
