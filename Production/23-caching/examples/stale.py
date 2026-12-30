"""How the cache and the database end up disagreeing. Steps are written in a fixed order,
so the bad timing happens every time. Run: python3 stale.py"""
import os

import redis

cache = redis.Redis.from_url(os.environ.get("REDIS_URL", "redis://localhost:6379"), decode_responses=True)
KEY = "learn:price"
database = {}


def start(price=10):
    database.update(price=price, version=1)
    cache.delete(KEY)


def report(name):
    cached = cache.get(KEY) or cache.hget(KEY + ":v", "value")
    verdict = "ok" if cached in (None, str(database["price"])) else "WRONG until it expires"
    print(f"{name:<38} database {database['price']}   cache {cached or 'empty':<6} {verdict}")


start()
cache.set(KEY, 10)
database["price"] = 12
report("1. forgot about the cache")

start()
cache.set(KEY, 10)
cache.delete(KEY)  # the writer clears the cache first…
cache.set(KEY, database["price"])  # …a reader misses, reads 10, and saves it…
database["price"] = 12  # …and only now does the writer save
report("2. cleared the cache, then saved")

start()
database["price"] = 11  # writer A saves 11
database["price"] = 12  # writer B saves 12
cache.set(KEY, 12)  # B updates the cache
cache.set(KEY, 11)  # A was slower
report("3. two writers update the cache")

start()
cache.set(KEY, 10)
database["price"] = 12
cache.delete(KEY)
report("4. saved, then cleared the cache")

start()
seen = database["price"]  # a reader misses and reads 10, then gets delayed…
database["price"] = 12
cache.delete(KEY)  # …the writer does everything right…
cache.set(KEY, seen)  # …and the reader wakes up and saves 10
report("5. the same, with a slow reader")

# Save a version with the value, and refuse to replace a newer version with an older one.
SAVE_IF_NEWER = cache.register_script("""
local current = tonumber(redis.call('hget', KEYS[1], 'version') or '0')
if tonumber(ARGV[1]) <= current then return 0 end
redis.call('hset', KEYS[1], 'version', ARGV[1], 'value', ARGV[2])
redis.call('expire', KEYS[1], 60)
return 1
""")
start()
cache.delete(KEY + ":v")
seen = dict(database)  # the slow reader again: version 1
database.update(price=12, version=2)
SAVE_IF_NEWER(keys=[KEY + ":v"], args=[database["version"], database["price"]])
SAVE_IF_NEWER(keys=[KEY + ":v"], args=[seen["version"], seen["price"]])  # refused
report("6. slow reader, but with versions")
cache.delete(KEY, KEY + ":v")
