"""How far away is the data? Median of 2,000 reads. Run: python3 speed.py"""
import os
import statistics
import time

import psycopg
import redis

cache = redis.Redis.from_url(os.environ.get("REDIS_URL", "redis://localhost:6379"))
db = psycopg.connect(os.environ["DATABASE_URL"], autocommit=True)
db.execute("CREATE TEMP TABLE products AS SELECT i AS id, 'product ' || i AS name, i % 500 AS category FROM generate_series(1, 200000) i")
db.execute("ALTER TABLE products ADD PRIMARY KEY (id)")
db.execute("ANALYZE products")
memory = {"learn:p": b"product 77"}
cache.set("learn:p", b"product 77", ex=60)


def measure(name, read, times=2000):
    samples = []
    for _ in range(times):
        start = time.perf_counter()
        read()
        samples.append((time.perf_counter() - start) * 1e6)
    samples.sort()
    print(f"{name:<34}{statistics.median(samples):>12,.1f} µs   p99 {samples[int(times * 0.99)]:>10,.1f} µs")


measure("a dict in this process", lambda: memory["learn:p"])
measure("Redis GET", lambda: cache.get("learn:p"))
measure("PostgreSQL, by primary key", lambda: db.execute("SELECT name FROM products WHERE id = 77").fetchone())
measure("PostgreSQL, count without an index", lambda: db.execute("SELECT count(*) FROM products WHERE category = 77").fetchone(), 100)
cache.delete("learn:p")
