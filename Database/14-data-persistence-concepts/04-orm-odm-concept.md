# 04. ORM / ODM Concept

> "With an ORM, you don't need SQL any more." Until the page takes three seconds and nobody can say why.

## 1. The problem it solves

In your program, there are objects. In the database, there are rows. Somebody has to translate:

```js
// without: you write SQL and translate the names yourself
const { rows } = await pool.query('SELECT id, name, created_at FROM customers WHERE id = $1', [id]);
const customer = { id: rows[0].id, name: rows[0].name, createdAt: rows[0].created_at };

// with an ORM (here Prisma)
const customer = await prisma.customer.findUnique({ where: { id } });
```

**ORM** means *object-relational mapper*: an interpreter between objects and tables. For documents, it's called **ODM** (Mongoose for MongoDB). As with every interpreter: practical, but you no longer hear for yourself what's being said.

## 2. Four steps from close to far

```mermaid
flowchart LR
  a["<b>driver</b><br/>pg, mysql2"] --> b["<b>SQL with types</b><br/>sqlc, jOOQ"] --> c["<b>query builder</b><br/>Kysely, Drizzle, Knex"] --> d["<b>ORM</b><br/>Prisma, Hibernate,<br/>Entity Framework"]
```

| | You write | You get |
|---|---|---|
| Driver | all of the SQL | full control, full responsibility |
| SQL with types | SQL, and code is made from it | mistakes in SQL are noticed when building |
| Query builder | SQL in the shape of functions | parts can be put together, types |
| ORM | objects | little code, migrations, connections between tables |

There's no "right" one. Many teams take an ORM for the everyday things, and SQL by hand for the difficult 10%.

## 3. The most frequent mistake: N+1

You want to show 200 orders with the name of the customer:

```js
const orders = await db.query('SELECT * FROM orders LIMIT 200');            // 1 query
for (const order of orders) {
  order.customer = await db.query('SELECT * FROM customers WHERE id = $1', [order.customer_id]);
}                                                                           // + 200 queries
```

It looks harmless. I measured it with PostgreSQL. A question and its answer took 5 to 10 ms here:

| | Queries | Time |
|---|---|---|
| in a loop | 201 | **1,516 ms** |
| all at once with `Promise.all` | 201 | 392 ms |
| fetch all the customers with a second query | 2 | 36 ms |
| `JOIN` | 1 | **18 ms** |

It's like shopping: 201 times to the supermarket for one thing each, or once with a list. `Promise.all` just sends ten people off at the same time.

**Why does it happen with ORMs so often?** Because you don't see it. With some (Hibernate, Django, Rails), a harmless `order.customer.name` is enough to send a query. No `await`, no SQL, nothing. And with 5 rows in your test database, you won't notice.

What you do about it:

| Tool | Fetch together |
|---|---|
| Prisma | `include: { customer: true }` |
| Mongoose | `.populate('customer')` |
| Django | `select_related('customer')`, `prefetch_related('items')` |
| SQLAlchemy | `selectinload(Order.customer)` |
| Hibernate | `JOIN FETCH` |
| Entity Framework | `.Include(o => o.Customer)` |
| Rails | `includes(:customer)` |

And how do you **find** it? Switch on the log of queries and load a page. If the same line rushes past 200 times, you've got it.

## 4. What an ORM doesn't do for you

**It doesn't make you safe by itself.** What protects against [SQL injection](../../Security/20-api-security/01-injection.md) is that text and command are sent **separately** (`$1`). A driver does that too. And every ORM has a way around it that's dangerous. I tried it with Prisma:

```js
const email = "x' OR '1'='1";
await prisma.$queryRawUnsafe(`SELECT name FROM customers WHERE email = '${email}'`);  // all customers!
await prisma.$queryRaw`SELECT name FROM customers WHERE email = ${email}`;            // nobody. Right
```

They look nearly the same. In a review, look for `Unsafe`, `raw` and `literal`.

**It doesn't solve the problem with "at the same time".** Read an object, change it, save it: that's the [gap](../../Express/16-database-to-express/03-service-layer.md) from the library. With an ORM, this is even the most convenient way to write it.

**It doesn't replace indexes.** You have to know which ones you need.

**It fetches too much.** `findMany()` gets all the columns, including the password and the 2 MB description. Choose with `select`.

## 5. What it's really good for

- **Migrations**: changes to the tables as files, in Git, in order, the same everywhere
- **Types**: a typing mistake in a column's name is noticed while you're writing
- **Less routine**: adding, changing and reading one row, a hundred times
- **Nested things**: customer with orders with items as one object, instead of putting it together yourself

## 6. And should I learn SQL?

Yes. First SQL, then the ORM.

- The error messages come from the database.
- For slow pages, you have to be able to read what it does.
- Evaluations ("sales per city and month") are easier in SQL than in any ORM.
- The ORM changes with every job. SQL has been the same for 40 years.

That's why the [next topic](../15b-postgresql-prisma/) starts with SQL and only then gets to Prisma.

## Practice

A page shows 50 articles. For each one: the author, the number of comments, and "have I liked it?". Written naively, how many queries are that? And how many do you really need?

<details>
<summary>Answer</summary>

Naively: 1 + 50 + 50 + 50 = **151**. At 5 ms each, that's three quarters of a second, just for waiting.

Three or four are enough: the articles with their authors (`JOIN`), the number of comments with `WHERE article_id IN (…) GROUP BY article_id`, and my likes with `WHERE user_id = $1 AND article_id IN (…)`. Whether 50 articles or 100, the number of queries stays the same. That's the actual goal.

</details>

## Cheat sheet

```
driver → SQL with types → query builder → ORM      from close to far
N+1               a query in a loop. Fetch together: include, populate, JOIN
find it           switch on the query log, load one page
injection         values separate from the command. Beware of "Unsafe" and "raw"
select            only the columns you need
first SQL, then the ORM
```

---

[← 03. Which one?](./03-choosing-a-database.md) · [14 index](./README.md) · **Next topic:** [15b. PostgreSQL and Prisma](../15b-postgresql-prisma/) →
