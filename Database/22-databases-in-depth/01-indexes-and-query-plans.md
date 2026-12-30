# 01. Indexes and Query Plans

> When a page is slow, the cause is usually one query, and the fix is usually one index. The skill
> is knowing which one, and why PostgreSQL sometimes ignores it.

> **Verification:** every plan and time below came from [`examples/indexes.sql`](./examples/indexes.sql),
> run on PostgreSQL 17 with 500,000 orders. Your times will differ. Look at how they compare with
> each other.

## What an index is

Think of the index at the back of a book. Without it, finding every mention of "deadlock" means
reading all 600 pages. With it, you look up the word, get three page numbers, and turn to them.

A database index is the same: a sorted copy of one or more columns, each entry pointing to its row.
Because it's sorted, finding a value among millions takes only a few steps.

Looking for customer 42, simplified. Each step rules out most of what's left:

```mermaid
flowchart TD
  root["start here: which range is 42 in?"] --> l["1 – 9,999"]
  root --> r["10,000 – 50,000"]
  l --> l1["1 – 99"]
  l --> l2["100 – 9,999"]
  l1 --> leaf["42 → its rows are at these places in the table"]
  l1 --> other["43, 44, 45 …"]
  leaf --> rows["fetch only those rows"]
  class root,l,l1,leaf,rows good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

## Reading a query plan

Put `EXPLAIN ANALYZE` in front of a query. PostgreSQL runs it and tells you what it did:

```sql
EXPLAIN ANALYZE SELECT * FROM orders WHERE customer_id = 42;
```

```
Seq Scan on orders (actual rows=11 loops=1)
  Filter: (customer_id = 42)
  Rows Removed by Filter: 499989
Execution Time: 281.829 ms
```

`Seq Scan` means it read the whole table. The line to look for is **Rows Removed by Filter**: it
read 500,000 rows and threw away 499,989 of them to give you 11.

> `EXPLAIN ANALYZE` really runs the query. For an `UPDATE` or `DELETE`, wrap it in `BEGIN` and
> `ROLLBACK`, or leave out `ANALYZE` to see only the estimate.

Now add an index:

```sql
CREATE INDEX orders_customer ON orders (customer_id);
```

```
Bitmap Heap Scan on orders (actual rows=11 loops=1)
  Heap Blocks: exact=11
  ->  Bitmap Index Scan on orders_customer (actual rows=11 loops=1)
        Index Cond: (customer_id = 42)
Execution Time: 0.927 ms
```

From 282 ms to under 1 ms.

| You see | It means |
|---|---|
| `Seq Scan` | read the whole table. Fine if it's small, or if you want most of it |
| `Index Scan` | walked the index and fetched each row |
| `Bitmap Index Scan` + `Bitmap Heap Scan` | collected matches from the index, then fetched them in disk order |
| `Index Only Scan` | the index held everything needed, so the table wasn't read |
| `Rows Removed by Filter: (big number)` | probably missing an index |
| `loops=5000` | this step ran 5,000 times; multiply its time by that |
| estimated rows far from actual rows | the statistics are old: run `ANALYZE` |

## Indexes on several columns

"Show this customer's five latest orders" is a filter **and** a sort:

```sql
CREATE INDEX orders_customer_created ON orders (customer_id, created_at);
```

```
Limit (actual rows=5 loops=1)
  ->  Index Scan Backward using orders_customer_created on orders (actual rows=5 loops=1)
        Index Cond: (customer_id = 42)
```

The `Sort` step has gone. The entries are already in date order for each customer, so it reads the
last five and stops. Here each customer has about ten orders, so the time saved is small. For a
customer with 100,000 orders it would be enormous.

**The order of columns matters.** Search by date alone, and this index is no help:

```
Seq Scan on orders
  Filter: (created_at = '2026-03-01 00:00:00+00')
  Rows Removed by Filter: 499999
Execution Time: 336.453 ms
```

Think of a phone book sorted by surname, then first name. Finding every "Lovelace" is easy. Finding
every "Ada" means reading the whole book.

The rule for choosing the order:

1. columns you compare with `=`
2. then the column you sort by, or use with `<` and `>`

One index on `(customer_id, created_at)` also serves searches on `customer_id` alone. So the first
index, on just `customer_id`, is now extra weight and can be removed.

## Why PostgreSQL ignores your index

### You wrapped the column in a function

There's an index on `email`, and still:

```
Seq Scan on orders
  Filter: (lower(email) = 'user42@example.com')
Execution Time: 2513.902 ms
```

The index holds `User42@…`, not `user42@…`. Index what you actually search for:

```sql
CREATE INDEX orders_email_lower ON orders (lower(email));
```

```
Bitmap Heap Scan on orders …  Execution Time: 1.011 ms
```

From 2.5 seconds to 1 millisecond. The same thing happens with dates. `WHERE created_at::date =
'2026-03-01'` can't use an index on `created_at`, but this can:

```sql
WHERE created_at >= '2026-03-01' AND created_at < '2026-03-02'
```

### Too many rows match

```
status = 'shipped'   →  Seq Scan     494,957 rows
status = 'pending'   →  Index Scan     5,043 rows   18.120 ms
```

One index, one column, two different plans, and both are right. If you want nearly every page of a
book, using the index at the back is slower than just reading it.

When you only ever look for the rare value, index only that:

```sql
CREATE INDEX orders_pending ON orders (created_at) WHERE status = 'pending';
```

This **partial index** takes 128 kB, against 3.4 MB for the full one on `status`. It suits "jobs
still to do", "unread messages" and "accounts not deleted".

### Other common reasons

- `LIKE '%phone'`: a sorted list can't help when you don't know how the word starts. Look at the
  `pg_trgm` extension, or full-text search.
- The table is small. Reading 200 rows directly is quicker than using any index.
- `WHERE a = 1 OR b = 2` needs an index for each side.

## Page 20,001

Most APIs do paging like this:

```sql
SELECT * FROM orders ORDER BY id LIMIT 20 OFFSET 400000;
```

```
Index Scan using orders_pkey on orders (actual rows=400020 loops=1)
Execution Time: 680.514 ms
```

`OFFSET` doesn't jump. It reads 400,020 rows and throws away 400,000. Every page is slower than the
one before.

Remember where the last page ended instead:

```sql
SELECT * FROM orders WHERE id > 400000 ORDER BY id LIMIT 20;
```

```
Index Scan using orders_pkey on orders (actual rows=20 loops=1)
Execution Time: 0.764 ms
```

This is **keyset** or **cursor** pagination, and it takes the same time on every page. It also fixes
a subtler bug: with `OFFSET`, if a new row arrives while someone is reading, everything shifts and
they see an item twice or miss one.

The cost is that you can't jump straight to page 500. That's fine for feeds and "load more", which
is why social media apps work this way. For an admin table with page numbers, `OFFSET` with a
maximum page is acceptable.

If you sort by something that isn't unique, such as `created_at`, add the id to break ties:

```sql
WHERE (created_at, id) < ('2026-03-01 10:00', 8812)
ORDER BY created_at DESC, id DESC
LIMIT 20
```

## Indexes aren't free

Adding 50,000 rows:

| Table | Time |
|---|---|
| no indexes | 870 ms |
| five indexes | 7,685 ms |

Nearly nine times slower, because every new row has to be added to every index. They take space as
well: here the table is 40 MB and its indexes add up to more than that again.

So add an index because a real query needs it, not just in case. To find the ones nobody uses:

```sql
SELECT relname AS table, indexrelname AS index, idx_scan AS times_used,
       pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes
ORDER BY idx_scan, pg_relation_size(indexrelid) DESC;
```

Before you delete one, check that it isn't enforcing a `UNIQUE` rule, that it isn't used only by a
monthly report, and that your read replicas don't use it either. They count separately.

## Finding the query to fix

Don't guess. The `pg_stat_statements` extension records every query and its total time:

```sql
SELECT calls, round(mean_exec_time) AS avg_ms, round(total_exec_time) AS total_ms, query
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 10;
```

Sort by **total** time, not average. A 5 ms query that runs two million times a day costs far more
than a 3-second report that runs once.

## Pitfalls

- **Forgetting to index foreign keys.** PostgreSQL doesn't do it for you. Deleting a customer then
  reads the whole orders table to look for their rows.
- **Testing with 50 rows.** Everything is fast with 50 rows. Generate realistic amounts, as the
  example does with `generate_series`.
- **`CREATE INDEX` on a busy table** stops people from writing. [Note 05](./05-changing-tables-safely.md)
  has the safe version.
- **One index per column.** Five single-column indexes are rarely as good as one well-chosen index
  on two columns.

## Cheat sheet

```
EXPLAIN (ANALYZE, BUFFERS) SELECT …

"Rows Removed by Filter" is huge   → missing index
column order                       equals first, then sort or range
lower(email) = …                   index lower(email)
rare value only                    CREATE INDEX … WHERE status = 'pending'
deep pages                         WHERE id > last_id, not OFFSET
which query first?                 pg_stat_statements, by total time
```

---

[22 index](./README.md) · **Next:** [02. Transactions and isolation](./02-transactions-and-isolation.md) →
