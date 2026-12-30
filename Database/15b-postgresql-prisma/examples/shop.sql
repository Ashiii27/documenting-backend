-- A small shop. Can be run as often as you like: it starts from the beginning each time.
DROP TABLE IF EXISTS order_items, orders, products, customers;

CREATE TABLE customers (
  id         int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       text NOT NULL CHECK (length(trim(name)) > 0),
  email      text NOT NULL UNIQUE,
  city       text,                                              -- may be missing
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL UNIQUE,
  cents int  NOT NULL CHECK (cents > 0)                         -- money in cents, never as a float
);

CREATE TABLE orders (
  id          int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id int  NOT NULL REFERENCES customers ON DELETE RESTRICT,  -- no order without a customer
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid', 'cancelled')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_customer ON orders (customer_id);           -- PostgreSQL doesn't do this by itself

CREATE TABLE order_items (
  order_id   int NOT NULL REFERENCES orders ON DELETE CASCADE,  -- without the order, the lines make no sense
  product_id int NOT NULL REFERENCES products,
  pieces     int NOT NULL CHECK (pieces > 0),
  cents      int NOT NULL CHECK (cents > 0),                    -- the price on that day!
  PRIMARY KEY (order_id, product_id)
);

INSERT INTO customers (name, email, city) VALUES
  ('Ada', 'ada@example.com', 'Bremen'), ('Bob', 'bob@example.com', NULL), ('Cem', 'cem@example.com', 'Bremen');
INSERT INTO products (name, cents) VALUES ('tea', 500), ('cup', 900), ('pot', 2500), ('spoon', 300);
INSERT INTO orders (customer_id, status, created_at) VALUES
  (1, 'paid', '2026-11-30 23:30+00'), (1, 'open', '2026-12-05 10:00+00'), (2, 'paid', '2026-12-05 11:00+00');
INSERT INTO order_items VALUES (1, 1, 2, 500), (1, 2, 1, 900), (2, 3, 1, 2500), (3, 1, 1, 450);
