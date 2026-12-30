-- Eight queries that look right. Run shop.sql first.
\pset null '(null)'
\echo '1. Who does not live in Bremen? (Bob has no city)'
SELECT name FROM customers WHERE city <> 'Bremen';
SELECT name FROM customers WHERE city IS DISTINCT FROM 'Bremen';

\echo '2. How many orders does everyone have? Cem has none.'
SELECT c.name, count(*) AS wrong, count(o.id) AS "right"
  FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id ORDER BY c.id;

\echo '3. Everyone with their paid orders. Where has Cem gone?'
SELECT c.name, o.id FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid';
SELECT c.name, o.id FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid';

\echo '4. The sum of nothing is not 0'
SELECT sum(cents) AS wrong, coalesce(sum(cents), 0) AS "right" FROM order_items WHERE order_id = 99;

\echo '5. How many orders does Ada have? Joining the lines multiplies the orders.'
SELECT count(o.id) AS wrong, count(DISTINCT o.id) AS "right"
  FROM orders o JOIN order_items i ON i.order_id = o.id WHERE o.customer_id = 1;

\echo '6. In which of these cities do we have nobody? One NULL in the list is enough.'
SELECT city FROM (VALUES ('Berlin'), ('Bremen')) AS v(city) WHERE city NOT IN (SELECT city FROM customers);
SELECT city FROM (VALUES ('Berlin'), ('Bremen')) AS v(city) WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.city = v.city);

\echo '7. Whole numbers and floats'
SELECT 10 / 4 AS wrong, 10 / 4.0 AS "right", 0.1::float8 + 0.2::float8 AS float, 0.1 + 0.2 AS numeric;

\echo '8. The orders of November. In Berlin, order 1 was in December.'
SELECT id FROM orders WHERE created_at >= '2026-11-01+00' AND created_at < '2026-12-01+00';
SELECT id FROM orders WHERE created_at AT TIME ZONE 'Europe/Berlin' >= '2026-11-01' AND created_at AT TIME ZONE 'Europe/Berlin' < '2026-12-01';
