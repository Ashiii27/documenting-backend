# 04. When a Popular Key Expires

> "A popular cache key just expired. Why did the database fall over?" Because everyone noticed at the same moment.

> **Verification:** output from [`examples/stampede.py`](./examples/stampede.py) on Python 3.14, with Redis 8 and PostgreSQL 17. The numbers of queries were the same
> in all four runs. The times changed a little.

## The stampede

The home page takes half a second to build, and it's in the cache for 60 seconds. When the minute is over, 50 visitors arrive before anybody has built a new one:

```
50 visitors, and the page isn't in the cache
careless          50 queries   slowest visitor 2.65 s
one builder        1 queries   slowest visitor 1.10 s
old page first     1 queries   slowest visitor 0.14 s
```

**Careless:** all fifty see an empty cache, and all fifty build the same page. The database can do ten at once, so the rest stand in line.

With 5,000 visitors, the queries slow each other down, building takes longer, and even more people arrive in the meantime. The database was only fine **because** of the
cache. This is called a **cache stampede**, or thundering herd.

```mermaid
flowchart TB
  subgraph all["Careless"]
    direction LR
    v1["visitor 1"] --> d[("database<br/>50 queries")]
    v2["visitor 2"] --> d
    v3["visitor 50"] --> d
  end
  subgraph one["Only one builds"]
    direction LR
    w2["visitor 2"] -.->|"waits for"| w1["visitor 1<br/>builds the page"] --> d1[("database<br/>1 query")]
    w3["visitor 50"] -.->|"waits for"| w1
  end
  all ~~~ one
  class d bad
  class d1 good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

## Fix 1: only one builds

```python
if cache.set(LOCK, me, nx=True, px=5000):     # only one request gets this
    page = build_page()
    cache.set(KEY, page, ex=60)
else:
    …wait a moment and look in the cache again…
```

`nx` means "only if it isn't there yet". One wins, and the others wait for its result.

Three details are easy to get wrong:

- **The lock needs a time limit** (`px`). Otherwise, if the builder crashes, nobody ever builds again.
- **Delete only your own lock.** If you took longer than 5 seconds, somebody else owns it by now. That's why it holds a random value, which is checked before deleting.
- **Look in the cache again after getting the lock.** Someone may have finished just before you got it.

The third one is easy to miss. An early version of this example forgot it in one place, and now and then 2 queries ran and not 1.

Inside **one** program, you don't need Redis for this. Go has `singleflight`. In Node, keep the promise in a `Map` and give the same one to everybody.

## Fix 2: show the old page

Is a page from 61 seconds ago really worse than one from 59? Usually not. So keep it longer than you call it fresh:

```python
cache.set(KEY, json.dumps({"page": page, "fresh_until": now + 60}), ex=86_400)
```

If it's old, **give it to the visitor anyway**, and let one of them start a refresh in the background. Nobody waits.

There's a bonus: if the database is down, you still have a page to show. In HTTP, `stale-while-revalidate` does the same thing.

You still need fix 1 for the very first time, when there's no old page.

## Fix 3: don't let them all expire together

After a deploy, you fill the cache with 10,000 products, each for 300 seconds. Five minutes later:

```
10,000 keys saved at the same moment. The most that expire in one second:
  all for 300 seconds           10000
  300 seconds, give or take 10% 195
```

One extra bit of code:

```python
cache.set(key, value, ex=int(300 * random.uniform(0.9, 1.1)))
```

## Asking for things that don't exist

```
GET /products/999999999      not in the cache → ask the database → not there either
```

There's nothing to store, so **every** such request reaches the database. Someone can do that on purpose, a million times.

- **Remember "nothing" too**, for a short time: `cache.set(key, "NONE", ex=30)`. And delete it when the thing is created.
- **Refuse nonsense early.** An id with the wrong shape doesn't need a lookup.
- For very large sets, a **Bloom filter** can say "certainly not there" using very little memory.

## One key that's too popular

A famous person posts something, and one key gets half of all your traffic. Adding Redis servers doesn't help, since one key lives on one server. Keep that value in your program's own
memory for a second or two. With twenty servers, that's twenty questions a second and not fifty thousand.

## An empty cache is an outage

If Redis restarts, everything is gone at once. Can your database handle **all** the traffic, even for five minutes?

If not, the cache isn't there to make things faster. It's holding the building up, and has to be treated like that:

- let traffic back in slowly
- fill the most important keys first
- limit how many rebuilds run at the same time
- **try it out** on a quiet morning, before it happens on a busy evening

## In an interview

*"What happens when a hot key expires?"* is a favourite. Say: stampede, one builder with a lock, serve the old one while refreshing, random expiry times. Then add: "and I'd check that the
database survives with an empty cache."

## Cheat sheet

```
stampede         one builder (lock: time limit, own value, look again)
                 or show the old one and refresh behind it
many keys        expiry time ± 10%
missing things   remember "not there" for 30 s
one hot key      keep it in the program's memory for a second
empty cache      can the database carry everything? test it
```

---

[← 03. Keeping it right](./03-keeping-it-right.md) · [23 index](./README.md) · **Next:** [05. Running Redis](./05-running-redis.md) →
