# 05. Running Redis

> Redis is simple to start and easy to misunderstand. Most surprises come from three questions: what if it's full, what if it's slow, and what if it's gone?

> **Verification:** output from [`examples/full.py`](./examples/full.py) with Redis 8. The rest follows the Redis documentation.

## What if it's full?

Everything in Redis is in memory, and memory runs out. What happens next depends on **one setting**:

```
noeviction    saved 2792, still there 2792, popular key kept: True
              command not allowed when used memory > 'maxmemory'.
allkeys-lru   saved 6000, still there 2775, popular key kept: True
              no errors
```

- **`noeviction`**, the default: writes fail. Right for a **queue or sessions**, where nothing may disappear without a word.
- **`allkeys-lru`**: throw out what hasn't been used for longest. Right for a **cache**. The key that was read often survived.
- `allkeys-lfu` keeps what's used most often, and `volatile-…` only removes keys that have an expiry time.

So **don't use the same Redis for your cache and your queue.** With one setting you lose jobs, and with the other your cache breaks the site when it's full.

Also set `maxmemory`. Without it, on most systems, Redis grows until the operating system kills it.

## What if it's slow?

Redis runs commands **one at a time**. One slow command holds up everybody:

| Don't | Do |
|---|---|
| `KEYS user:*` looks at every key | `SCAN`, which goes in small steps |
| `HGETALL` or `SMEMBERS` on a million items | smaller keys, or `HSCAN` |
| `DEL` on something enormous | `UNLINK`, which cleans up in the background |
| 100 separate `GET`s | `MGET`, or a pipeline: one trip |
| values of several MB | less data, or put it elsewhere |

`SLOWLOG GET` shows what took long.

Each call from your code is also a trip over the network, around 0.7 ms in [our measurement](./01-do-you-need-a-cache.md). A loop with 100 calls is 70 ms.

## What if it's gone?

A cache must be something you can live without:

```python
try:
    page = cache.get(key)
except redis.RedisError:
    page = None          # carry on without it
```

And set a **short time limit**, such as 50–100 ms. A cache that takes 5 seconds to say "I'm down" is worse than having none. Then ask whether the database can take it
([note 04](./04-when-a-popular-key-expires.md)).

## It's more than a cache

| Need | Type | Example |
|---|---|---|
| A counter | `INCR` | page views, rate limits |
| Fields of one thing | hash | a session |
| A ranking | sorted set | top players |
| "Have I seen this?" | set | handled webhook ids |
| Roughly how many different | HyperLogLog | visitors per day, in 12 KB |
| A queue you can read again | stream | events |
| Tell everyone **now** | pub/sub | "this key changed". Whoever isn't listening misses it |

Each command is done in one go, so `INCR` never loses a count. For several steps together, use a Lua script or `MULTI`.

The classic mistake is `INCR` followed by `EXPIRE` as two commands. If the program dies in between, that counter never expires, and a user stays blocked forever.

## Does it remember after a restart?

By default it saves a snapshot now and then, so you can lose the last few minutes. With the append-only file (`appendfsync everysec`), you lose about a second. For a cache, neither matters. For
sessions or a queue, it does. And copies on other servers are a little behind, so a failover can lose the newest writes.

If losing it would hurt, the truth belongs in a database.

## Locks with Redis

`SET lock … NX PX` is fine for **saving work**, as in the last note. If two do it at once, no harm is done.

It's not enough for **correctness**, such as "never charge twice". The lock can expire while you're still working, or get lost in a failover. For that, use a database transaction or
[an idempotency key](../25-reliability/03-idempotency.md).

## Keep it private

Redis was made for trusted networks. An open Redis on the internet is found and taken over within hours. Bind it to a private address, set a password (ACLs), and use TLS if the traffic leaves your
network.

## Names you'll meet

**Valkey** is an open-source branch of Redis from 2024, started when Redis changed its licence. For what's in these notes, it behaves the same way, and several clouds offer it. **Memcached** is
older and simpler: only keys and values, and very good at that.

## Cheat sheet

```
cache            maxmemory + allkeys-lru, everything has an expiry time
queue/sessions   noeviction + append-only file, in a SEPARATE Redis
never            KEYS in production · huge values · open to the internet
calls            pipeline or MGET; time limit 50–100 ms; carry on if it's gone
locks            to save work, yes; to be correct, no
```

---

[← 04. When a popular key expires](./04-when-a-popular-key-expires.md) · [23 index](./README.md)
