# 22. Databases in Depth

> You can store and read data. This topic is about what happens with a million rows, a thousand
> users, and two of them clicking at the same moment.

Most backend trouble in production turns out to be database trouble: a missing index, a pool that
ran dry, a migration that locked a table. Most courses stop before any of it, because none of it
shows up with ten rows and one user.

The examples use PostgreSQL. The ideas apply to MySQL, SQL Server and others, but the details
differ, so check their documentation.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Indexes and query plans](./01-indexes-and-query-plans.md) | why is this query slow, and why is my index ignored? |
| 02 | [Transactions and isolation](./02-transactions-and-isolation.md) | two people change the same data: who wins? |
| 03 | [Locks and deadlocks](./03-locks-and-deadlocks.md) | why is everything stuck when the CPU is idle? |
| 04 | [Connection pools](./04-connection-pools.md) | why does the API freeze when the database is fine? |
| 05 | [Changing tables safely](./05-changing-tables-safely.md) | how do I change a table while people are using it? |
| 06 | [Column types that bite](./06-column-types-that-bite.md) | money, time zones, NULL, ids and text |

## Run the experiments

Every number in these notes comes from [`examples/`](./examples/README.md). You need Docker and
Python, and setup takes about two minutes. Changing an example and guessing the result before you
run it will teach you more than reading twice.

## Suggested order

**In a hurry?** Read 01 and 04. They explain most slow or frozen APIs.

**Preparing for interviews?** Read 01, 02 and 03. "What isolation level would you use, and why?" and
"how would you find a slow query?" are common questions.

## Prerequisites

- [SQL basics](../15b-postgresql-prisma/01-sql-basics.md) and
  [joins](../15b-postgresql-prisma/02-tables-relationships-joins.md)
- [The last ticket](../../Languages/18-one-api-five-languages/03-the-last-ticket.md), which
  introduces race conditions

---

[← Database](../README.md) · **Next:** [01. Indexes and query plans](./01-indexes-and-query-plans.md) →
