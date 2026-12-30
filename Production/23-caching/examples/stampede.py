"""A popular key has just expired, and 50 requests arrive at that moment.

The "slow page" is a real PostgreSQL query that takes half a second, through a pool of 10 connections.
Run: python3 stampede.py   (see the README for the two throwaway servers)
"""
import json
import os
import random
import threading
import time
import uuid
from collections import Counter

import redis
from psycopg_pool import ConnectionPool

cache = redis.Redis.from_url(
    os.environ.get("REDIS_URL", "redis://localhost:6379"), decode_responses=True, max_connections=200
)
pool = ConnectionPool(os.environ["DATABASE_URL"], min_size=10, max_size=10, timeout=30)
KEY, LOCK = "learn:home", "learn:home:lock"
queries = Counter()
count_lock = threading.Lock()


def build_page(name):
    with count_lock:
        queries[name] += 1
    with pool.connection() as db:
        db.execute("SELECT pg_sleep(0.5)")
    return "the home page"


def careless():
    if page := cache.get(KEY):
        return page
    page = build_page("careless")
    cache.set(KEY, page, ex=60)
    return page


# Delete the lock only if it is still ours. Another request may own it by now.
RELEASE = cache.register_script(
    "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0"
)


def one_builder():
    for _ in range(200):
        if page := cache.get(KEY):
            return page
        me = uuid.uuid4().hex
        if cache.set(LOCK, me, nx=True, px=5000):  # only one request gets this
            try:
                if page := cache.get(KEY):  # someone may have finished just before we got the lock
                    return page
                page = build_page("one builder")
                cache.set(KEY, page, ex=60)
                return page
            finally:
                RELEASE(keys=[LOCK], args=[me])
        time.sleep(0.02)
    raise TimeoutError("waited too long for the page")


def refresh(me):
    try:
        # Look again: another refresh may have finished just before we got the lock.
        if json.loads(cache.get(KEY))["fresh_until"] < time.time():
            save_with_age(build_page("old page first"))
    finally:
        RELEASE(keys=[LOCK], args=[me])


def save_with_age(page, fresh_for=60):
    # Redis keeps it for a day. We decide when it counts as old.
    cache.set(KEY, json.dumps({"page": page, "fresh_until": time.time() + fresh_for}), ex=86_400)


def old_page_first():
    entry = json.loads(cache.get(KEY))
    if entry["fresh_until"] < time.time():
        me = uuid.uuid4().hex
        if cache.set(LOCK, me, nx=True, px=5000):
            threading.Thread(target=refresh, args=[me]).start()
    return entry["page"]


def rush(name, handler, visitors=50):
    times, start_together = [], threading.Barrier(visitors)

    def visit():
        start_together.wait()
        start = time.perf_counter()
        assert handler() == "the home page"
        times.append(time.perf_counter() - start)

    threads = [threading.Thread(target=visit) for _ in range(visitors)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    time.sleep(0.8)  # let a background refresh finish
    print(f"{name:<16}{queries[name]:>4} queries   slowest visitor {max(times):.2f} s")


pool.wait()
# Open the Redis connections first, so that all visitors really do arrive together.
ready = [cache.connection_pool.get_connection() for _ in range(50)]
[cache.connection_pool.release(connection) for connection in ready]

print("50 visitors, and the page isn't in the cache")
cache.delete(KEY, LOCK)
rush("careless", careless)
cache.delete(KEY, LOCK)
rush("one builder", one_builder)
cache.delete(KEY, LOCK)
save_with_age("the home page", fresh_for=-1)  # in the cache, but old
rush("old page first", old_page_first)
cache.delete(KEY, LOCK)
pool.close()

print("\n10,000 keys saved at the same moment. The most that expire in one second:")
random.seed(1)
print("  all for 300 seconds          ", max(Counter(300 for _ in range(10_000)).values()))
print("  300 seconds, give or take 10%", max(Counter(int(random.uniform(270, 330)) for _ in range(10_000)).values()))
