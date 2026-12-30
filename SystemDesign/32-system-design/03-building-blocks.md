# 03. Building Blocks

> Large systems are made of about ten parts, used again and again. Know what each one costs.

> **Verification:** output from [`examples/hashing.mjs`](./examples/hashing.mjs) on Node 26 and [`examples/ids.py`](./examples/ids.py) on PostgreSQL 17.

## The order to try things

When the database gets too busy, go from cheap to expensive:

1. a better query or [index](../../Database/22-databases-in-depth/01-indexes-and-query-plans.md)
2. a bigger machine
3. a [cache](../../Production/23-caching/)
4. **copies** for reading
5. move one big thing elsewhere: files, logs, search
6. **split** the data over several machines

Most products never get to number 6. Skipping to it is a classic interview mistake.

## Copies (replication)

One **primary** takes the writes, and **replicas** follow it. Reads can go to any of them.

- The copies are a little **behind**, usually by milliseconds, sometimes by seconds. Someone saves, reloads, and sees the old value. So read your **own** changes from the primary for a moment.
- If the primary dies, a replica takes over. Whatever hadn't been copied yet is lost, unless writes wait for at least one replica (**synchronous**), which makes them slower.
- Copies help with reading. **They don't help with writing**, since every copy has to do every write.

```mermaid
flowchart LR
  app["your servers"] -->|"all writes"| p[("primary")]
  p -.->|"copies, a little later"| r1[("replica 1")]
  p -.->|"copies, a little later"| r2[("replica 2")]
  r1 -->|"reads"| app
  r2 -->|"reads"| app
```

## Splitting (sharding)

Each machine holds part of the data. Now writes are spread as well. The price is high: joins and transactions across machines are gone or painful.

**Everything depends on the key you split by:**

| Split by | Good | Bad |
|---|---|---|
| customer | all of one customer's data is together | one giant customer |
| time | old data is easy to delete | today's machine does all the work |
| hash of an id | even | questions such as "all from last week" go to every machine |

Choose the key that's in nearly every query. Changing it later is a huge job.

### Adding a machine

The simple rule is `hash(key) % number of servers`. Now add a fifth:

```
hash % number of servers     moved  80%    share of A B C D: 25% 25% 25% 25%
ring, 1 point each           moved  17%    share of A B C D: 3% 1% 40% 55%
ring, 200 points each        moved  19%    share of A B C D: 27% 26% 26% 21%
```

With the first method, **80% of all keys** suddenly belong somewhere else. For a cache, that means it's as good as empty, and the database gets everything at once.

**Consistent hashing** puts the servers on a circle, and each key belongs to the next server along. A new server takes only its own share, ideally 20% here.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./images/hash-ring-dark.svg">
  <img src="./images/hash-ring-light.svg" alt="Two circles, showing which part moves when server E is added. With 1 point for each server, E takes one piece of 17%, and the servers sit unevenly: D and B are almost at the same place. With 200 points each, E takes many thin slices from all around the circle, 19% in total.">
</picture>

The second line shows why the simple version isn't enough: with one point each, chance gave B 1% and D 55%. Real systems give every server many points (**virtual nodes**).

Another way, used by Redis Cluster and many others: cut the data into a fixed number of small parts, for instance 16,384, and give each server a list of parts. Then you move parts, not single keys.

## Ids

300,000 rows, three kinds of primary key:

```
bigint, counting up         index   6.4 MB   written to the log     24 MB
UUID v4, random             index  11.4 MB   written to the log     33 MB
UUID v7, starts with time   index   9.0 MB   written to the log     29 MB
```

| Kind | Good | Not so good |
|---|---|---|
| counting up | small and quick | one place has to count; others can guess how many you have |
| UUID v4 | anyone can make one, anywhere | random places in the index, so pages are half full |
| **UUID v7** | the same, and new ones go at the end | shows when it was created |
| Snowflake: time + machine + counter | 8 bytes, sorted | each machine needs its own number |

With 300,000 rows everything fits in memory, and the difference is only in size. When the index no longer fits, random ids get much slower, because each insert touches a different page on disk.

**A good default:** `bigint` inside, and a UUID v7 or a random code for the outside.

## CAP, without the myths

A network between machines can break. While it's broken, a system with copies has to choose:

- **stay consistent:** refuse some requests rather than give a wrong answer (CP)
- **stay available:** answer everything, and risk being out of date (AP)

"Pick two of three" is misleading. You can't choose not to have network problems. The choice is only: **what do we do during one?**

And it isn't one choice for the whole system. A shop can show old product descriptions, and still refuse to sell when it isn't sure.

In normal times there's a choice too: wait for the other copies (slower, correct) or don't (quicker, perhaps old). That comes up far more often than a broken network.

### How sure do you need to be?

| | Means | Example |
|---|---|---|
| **Strong** | everyone sees the newest | bank balance, last ticket |
| **Read your own writes** | you see your own changes at once | your profile |
| **Eventual** | everyone will see it, some time soon | likes |

If a majority must agree on each write **and** each read, you always see the newest. With 3 copies that's 2 and 2 (`2 + 2 > 3`). It's called a **quorum**.

## Which database?

| Need | Kind | Examples |
|---|---|---|
| Nearly everything | relational | PostgreSQL, MySQL |
| Huge amounts, always asked by one key | wide column, key-value | DynamoDB, Cassandra |
| Very fast, may be lost | in memory | Redis |
| Text search | search engine | Elasticsearch, OpenSearch |
| Sums over billions of rows | column store | ClickHouse, BigQuery |
| Measurements over time | time series | TimescaleDB, InfluxDB |
| Similar meaning | vector | pgvector and others |

Start with PostgreSQL. It does the first, and a decent job of text search, vectors and queues. Add a second when you can name what the first can't do. Each additional one is a copy that has to be kept up to date.

## More parts, one line each

- **Load balancer:** spreads requests. *Least connections* is better than *taking turns* when some requests take long.
- **CDN:** copies near the user.
- **Queue:** flattens peaks. **Log:** facts for many readers.
- **Bloom filter:** "certainly not" or "probably yes", in very little memory.
- **Leader election:** exactly one does the job. Use etcd, ZooKeeper or a database lock. Never write your own.
- **Geohash, H3:** turn a place on a map into a text, so that "nearby" becomes an ordinary index lookup.

## Cheat sheet

```
order          index → bigger → cache → copies → move out → split
copies         help reading; a little behind
split          by the key in every query; hard to undo
ring           a new server moves 1/n of the keys, not 80%; many points each
ids            bigint inside, UUID v7 outside
CAP            only about broken networks: refuse, or risk being old?
database       PostgreSQL until you can name what's missing
```

---

[← 02. Numbers](./02-numbers.md) · [32 index](./README.md) · **Next:** [04. A URL shortener](./04-a-url-shortener.md) →
