# 15b. PostgreSQL + Prisma (SQL Path)

> SQL is from 1974. Programming languages, frameworks and companies have come and gone since then. You'll still be using it in your last job.

> **Verification:** all SQL was run on PostgreSQL 17, and Prisma 7.10 on Node 26 against the same database. The commands and the output are from [`examples/`](./examples/).

## Notes

| # | Note | The thing courses forget |
|---|---|---|
| 1 | [SQL basics](./01-sql-basics.md) | `NULL` isn't empty and isn't 0, and it's not equal to itself either |
| 2 | [Tables and joins](./02-tables-relationships-joins.md) | five queries that work and give the wrong number |
| 3 | [Setting up PostgreSQL](./03-setting-up-postgresql.md) | why the new password doesn't work |
| 4 | [Prisma: tables and migrations](./04-prisma-schema-and-migrations.md) | renaming a field deletes the data |
| 5 | [Prisma: reading and writing](./05-crud-with-prisma-client.md) | `undefined` deletes the whole table |

**New to this?** Start the database (next section), then notes 1 and 2, typing along. Then 4 and 5. You only need note 3 completely when you put something online.

## Start

You need [Docker](../../Operations/28-docker-cicd-deployment/), nothing else for now:

```console
$ cd Database/15b-postgresql-prisma/examples
$ docker compose up -d --wait
$ docker compose exec -T db psql -U postgres -d shop < shop.sql
$ docker compose exec db psql -U postgres -d shop
shop=# SELECT name FROM customers;
```

`\d orders` shows a table, and `\q` ends it.

## The shop that everything here is about

```mermaid
erDiagram
  customers ||--o{ orders : "places"
  orders ||--|{ order_items : "consists of"
  products ||--o{ order_items : "is in"
  customers {
    int id PK
    text name
    text email UK
    text city "may be missing"
  }
  orders {
    int id PK
    int customer_id FK
    text status
  }
  order_items {
    int order_id PK, FK
    int product_id PK, FK
    int pieces
    int cents "price on that day"
  }
  products {
    int id PK
    text name UK
    int cents
  }
```

How to read it: `||` means "exactly one", and the crow's foot means "many". One customer has many orders; an order belongs to exactly one customer.

---

[← 14. Why databases?](../14-data-persistence-concepts/) · [Database](../README.md) · **Next:** [01. SQL basics](./01-sql-basics.md) →
