"""What happens when Redis is full? It depends on one setting. Run: python3 full.py
This changes the server's settings while it runs, so only use a throwaway Redis."""
import os

import redis

cache = redis.Redis.from_url(os.environ.get("REDIS_URL", "redis://localhost:6379"), decode_responses=True)
before = cache.config_get("maxmemory*")
VALUE = "x" * 1000


def fill(policy, count=6000):
    clean()
    cache.config_set("maxmemory-policy", policy)
    cache.config_set("maxmemory", cache.info("memory")["used_memory"] + 3_000_000)
    cache.set("learn:popular", "read all the time")
    saved = 0
    try:
        for i in range(count):
            cache.set(f"learn:full:{i}", VALUE)
            saved += 1
            if i % 20 == 0:
                cache.get("learn:popular")
        error = "no errors"
    except redis.exceptions.RedisError as err:
        error = str(err)
    cache.config_set("maxmemory", 0)
    left = sum(1 for _ in cache.scan_iter("learn:full:*", count=1000))
    print(f"{policy:<13} saved {saved}, still there {left}, popular key kept: {cache.exists('learn:popular') == 1}")
    print(f"{'':<13} {error}")


def clean():
    keys = list(cache.scan_iter("learn:*", count=1000))
    for i in range(0, len(keys), 1000):
        cache.unlink(*keys[i : i + 1000])


try:
    fill("noeviction")
    fill("allkeys-lru")
finally:
    clean()
    for name in ("maxmemory", "maxmemory-policy"):
        cache.config_set(name, before[name])
