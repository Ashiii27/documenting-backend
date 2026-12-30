# 01. Do You Need a Cache?

> A cache can hide a slow query. It also hides the reason, and adds a second place where the truth might be.

> **Verification:** output from [`examples/speed.py`](./examples/speed.py), with Redis 8 and PostgreSQL 17 in Docker on one
> laptop.

## How far away is the data?

```
a dict in this process                     0.2 µs   p99        0.6 µs
Redis GET                                677.8 µs   p99      909.1 µs
PostgreSQL, by primary key               769.4 µs   p99    1,294.7 µs
PostgreSQL, count without an index   101,605.4 µs   p99  240,775.4 µs
```

(1,000 µs is one millisecond.) Read lines 2 and 3 again. **Redis was hardly faster than PostgreSQL** for a simple lookup. Both had
the answer in memory, so nearly all the time went on the trip there and back.

"Put it in Redis, it's faster" isn't true for everything. What Redis saves you is **work**: the last line, a count over 200,000
rows, is 150 times slower than reading a saved result.

So a cache is worth it when the answer is:

- **expensive** to work out,
- **asked for often**,
- and allowed to be **a little old**.

If one of the three is missing, you probably don't want one.

## Try these first

1. **Look at the query plan.** That slow count needs an index, not a cache. See
   [indexes and query plans](../../Database/22-databases-in-depth/01-indexes-and-query-plans.md).
2. **Stop asking 101 times.** The N+1 problem is common, and a cache only covers it up.
3. **Fetch less:** fewer columns, smaller pages.
4. **Work it out beforehand.** A `comment_count` column, or a table that a job refreshes every hour.

A cache on top of a bad query still has to run the bad query now and then, usually at the worst moment.
[Note 04](./04-when-a-popular-key-expires.md) shows that moment.

## Where a copy can live

From closest to the user to farthest away:

| Place | Speed | Good for | Watch out |
|---|---|---|---|
| **Browser** | no request at all | files, images | you can't delete it from there |
| **CDN**, servers around the world | a few ms | public things | private data must never get in |
| **Memory of your program** | under 1 µs | settings, exchange rates | each server has its own copy, and they differ |
| **Redis** | under 1 ms | shared results, sessions, counters | one more thing that can break |
| **The database's own memory** | already there | everything | give it enough RAM |

The closer it is, the faster it is, and the harder it is to correct.

Many systems use two together: a few seconds in the program's memory, with Redis behind it. Keep the first one **small** and
**short**. A `Map` that only grows is a memory leak with a nice name. Use one with a size limit (an LRU cache).

## The usual pattern: cache-aside

```python
def get_home_page():
    if page := cache.get("home"):          # 1. look in the cache
        return page
    page = build_page()                    # 2. not there: do the work
    cache.set("home", page, ex=60)         # 3. keep it for a minute
    return page
```

| Name | How it works |
|---|---|
| **Cache-aside** | your code checks, then fills it, as above. The normal choice |
| **Read-through** | the cache fetches it by itself |
| **Write-through** | every write goes to the cache and the database together |
| **Write-behind** | writes go to the cache, and to the database later. Fast, **and you lose data if it crashes** |

## Choosing the key

The key must contain **everything that changes the answer**:

```
❌  products                       which page? which currency?
❌  dashboard                      whose?
✅  v3:shop:products:nl:EUR:page=2
✅  v3:shop:dashboard:user=81
```

Leaving out the user is how one customer sees another's data. It has happened to large, well-known companies, and it's worse than any slow
page.

The `v3` is useful too. When the shape of the data changes, raise the number, and new code never reads old entries.

## Measure it

**Hit rate** is how often the answer was already there. If it's 20%, you pay for the extra trip every time and gain little. Look at two more
things: how old the answers are that people see, and what happens to the database when the cache is empty.

## Cheat sheet

```
worth it if    expensive + asked often + may be a little old
first          index · N+1 · fetch less · work it out beforehand
key            everything that changes the answer, including who is asking
always         an expiry time
Redis saves    work, not the trip: a primary key lookup gains almost nothing
```

---

[23 index](./README.md) · **Next:** [02. The cache in HTTP](./02-the-cache-in-http.md) →
