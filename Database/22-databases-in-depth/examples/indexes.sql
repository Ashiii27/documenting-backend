-- Half a million orders, and what indexes do to them.
\pset pager off
\set QUIET on
SELECT setseed(0.42);
SET max_parallel_workers_per_gather = 0; -- simpler plans to read
DROP TABLE IF EXISTS orders;
CREATE TABLE orders (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id int         NOT NULL,
  email       text        NOT NULL,
  status      text        NOT NULL,
  total_cents int         NOT NULL,
  created_at  timestamptz NOT NULL
);
INSERT INTO orders (customer_id, email, status, total_cents, created_at)
SELECT 1 + floor(random() * 50000),
       'User' || (n % 50000) || '@example.com',
       CASE WHEN random() < 0.01 THEN 'pending' ELSE 'shipped' END,
       100 + floor(random() * 20000),
       timestamptz '2026-01-01' + n * interval '1 minute'
FROM generate_series(1, 500000) AS n;
VACUUM ANALYZE orders;

\echo '=== 1. no index'
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM orders WHERE customer_id = 42;

\echo '=== 2. index on customer_id'
CREATE INDEX orders_customer ON orders (customer_id);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM orders WHERE customer_id = 42;

\echo '=== 3. latest five orders of one customer, single-column index'
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF)
SELECT * FROM orders WHERE customer_id = 42 ORDER BY created_at DESC LIMIT 5;

\echo '=== 4. the same, with an index on (customer_id, created_at)'
CREATE INDEX orders_customer_created ON orders (customer_id, created_at);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF)
SELECT * FROM orders WHERE customer_id = 42 ORDER BY created_at DESC LIMIT 5;

\echo '=== 5. only the second column of that index'
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF)
SELECT * FROM orders WHERE created_at = timestamptz '2026-03-01';

\echo '=== 6. a function around the column hides it from the index'
CREATE INDEX orders_email ON orders (email);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM orders WHERE lower(email) = 'user42@example.com';

\echo '=== 7. an index on the function'
CREATE INDEX orders_email_lower ON orders (lower(email));
ANALYZE orders;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM orders WHERE lower(email) = 'user42@example.com';

\echo '=== 8. a common value: the index exists and is ignored'
CREATE INDEX orders_status ON orders (status);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM orders WHERE status = 'shipped';
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM orders WHERE status = 'pending';

\echo '=== 9. partial index size'
CREATE INDEX orders_pending ON orders (created_at) WHERE status = 'pending';
SELECT relname, pg_size_pretty(pg_relation_size(oid)) AS size
FROM pg_class WHERE relname LIKE 'orders%' AND relkind IN ('r', 'i') ORDER BY pg_relation_size(oid) DESC;

\echo '=== 10. page 20,001 with OFFSET, then by remembering the last id'
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM orders ORDER BY id LIMIT 20 OFFSET 400000;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM orders WHERE id > 400000 ORDER BY id LIMIT 20;

\echo '=== 11. what indexes cost when writing 50,000 rows'
CREATE TABLE plain (LIKE orders);
CREATE TABLE indexed (LIKE orders);
CREATE INDEX ON indexed (customer_id);
CREATE INDEX ON indexed (customer_id, created_at);
CREATE INDEX ON indexed (email);
CREATE INDEX ON indexed (lower(email));
CREATE INDEX ON indexed (status);
\timing on
INSERT INTO plain SELECT * FROM orders LIMIT 50000;
INSERT INTO indexed SELECT * FROM orders LIMIT 50000;
\timing off
DROP TABLE plain, indexed;
