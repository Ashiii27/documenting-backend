# 23. Caching

> A cache is a copy of an answer, kept close by. Making the copy is easy. Knowing when it's out of date is
> the whole subject.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Do you need a cache?](./01-do-you-need-a-cache.md) | what's really slow, and the places a copy can live |
| 02 | [The cache in HTTP](./02-the-cache-in-http.md) | ETag, Cache-Control and CDNs: caching with nothing to install |
| 03 | [Keeping it right](./03-keeping-it-right.md) | six ways to update, four of them wrong |
| 04 | [When a popular key expires](./04-when-a-popular-key-expires.md) | why the database falls over, and three fixes |
| 05 | [Running Redis](./05-running-redis.md) | what happens when it's full, slow or gone |

## Try it

You need two throwaway servers:

```bash
docker run --rm -d --name learn-db -e POSTGRES_PASSWORD=learn -p 127.0.0.1:5440:5432 postgres:17-alpine
docker run --rm -d --name learn-redis -p 127.0.0.1:6379:6379 redis:8-alpine
```

Then, in [`examples/`](./examples/):

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
export DATABASE_URL=postgresql://postgres:learn@127.0.0.1:5440/postgres
export REDIS_URL=redis://127.0.0.1:6379

.venv/bin/python speed.py         # how far away is the data?
.venv/bin/python stale.py         # how a cache ends up wrong
.venv/bin/python stampede.py      # 50 visitors, one expired key
.venv/bin/python full.py          # what happens when Redis is full
node http-cache.mjs               # no servers needed

docker stop learn-db learn-redis
```

`full.py` changes Redis settings while it runs, so never point it at a Redis that matters.

> **Verification:** all output in this topic came from these files, on Python 3.14, Node 26, PostgreSQL 17 and Redis 8,
> with both servers in Docker on the same laptop.

## Prerequisites

- [Indexes and query plans](../../Database/22-databases-in-depth/01-indexes-and-query-plans.md). Try an index
  before you try a cache.

---

[← Production](../README.md) · **Next:** [01. Do you need a cache?](./01-do-you-need-a-cache.md) →
