# 04. A URL Shortener, From Start to Finish

> The most popular practice question there is, because it's small enough to finish and deep enough to be interesting.

> **Verification:** the collision counts come from [`examples/shortcodes.mjs`](./examples/shortcodes.mjs) on Node 26. The rest is worked out on paper.

**Try it yourself first.** 40 minutes, a sheet of paper, and talk out loud. Then read on.

## 1. Ask

> *What must it do?* Long address in, short one out. Visiting the short one leads to the long one.
> *How many?* 100 million new links a month. Each is opened about 100 times.
> *How long do they live?* Five years.
> *Own names, statistics?* Statistics would be nice, later. Leave out accounts.
> *What matters most?* The redirect must be quick and must work. A dead link is worse than a delay when creating one.

## 2. Estimate

```
new links    100 M ÷ 30 days ÷ 86,400 s       ≈     40 per second     peak    120
visits       × 100                            ≈  4,000 per second     peak 12,000
storage      100 M × 500 bytes                =     50 GB a month  →    3 TB in 5 years
links        100 M × 60 months                =      6 billion
```

**What it means:** writing is easy. Reading is the work, and it's the simplest kind of read there is. 3 TB is large, but still possible for one server.

## 3. API and data

```
POST /links    {"url": "https://…"}      → 201 {"code": "4C92xKq"}
GET  /4C92xKq                            → 302  Location: https://…
```

```sql
CREATE TABLE links (
  code       text PRIMARY KEY,
  url        text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);
```

There's only one question: "which address belongs to this code?" A lookup by primary key.

### 301 or 302?

- **301, permanent:** browsers remember it and don't ask again. Less traffic for you, but you can't count visits, and you **can't change the link or switch it off**.
- **302, temporary:** each visit comes to you.

We want statistics later, and must be able to stop harmful links. So **302**, with a short `Cache-Control`. The price is more traffic, which we've planned for.

## 4. The simple version

```mermaid
flowchart LR
  b["browser"] --> cdn["CDN"] --> lb["load<br/>balancer"] --> s["servers<br/>no state"]
  s -->|"first"| r[("Redis<br/>popular links")]
  s -->|"if it isn't there"| p[("PostgreSQL<br/>all links")]
```

A few servers without any state. Redis holds the popular links. If 10 million are in there, that's 10 M × 500 bytes = 5 GB, which is one ordinary machine.

If Redis answers 90% of the visits, PostgreSQL gets 1,200 a second at peak. It hardly notices.

## 5. Go deep: how do we make the code?

**How long?** With 62 letters and digits:

```
6        56,800,235,584
7        3,521,614,606,208
```

For 6 billion links, 6 characters would be 10% full. With 7, it's 0.2%. So **seven**.

**Option A: hash the address** and take the first 7 characters. The same address gives the same code. But two different ones can collide, and then you need a second try anyway.

**Option B: count up**, and write the number with 62 digits:

```
counting up:  4C92, 4C93, 4C94  ← never collide, and anyone can guess the next
```

It never collides. But people use these links for private documents, and with counting, **anyone can go through all of them**. You also need one place that counts. (Each server can take 1,000 numbers at a time.)

**Option C: random**, and try again if it's taken:

```
random codes: how many of 300,000 were already taken?
4 characters   3,107
5 characters   44
6 characters   1
7 characters   0
```

After five years, with 6 billion stored, a new random code of 7 is already taken about once in 600 times. Then you try again. The primary key notices it for you:

```sql
INSERT INTO links (code, url) VALUES ($1, $2) ON CONFLICT DO NOTHING
```

**Decision: C.** It needs no central counter and can't be guessed in order. The price is a second insert now and then, and at 40 a second that doesn't matter.

## 6. Go deep: a link goes viral

One link gets 10,000 visits a second.

- **CDN:** if it may keep the redirect for 60 seconds, almost nothing reaches us. The price: after we block a link, it works for up to a minute longer.
- **Memory in each server** for one or two seconds, in front of Redis.
- When the key expires, [only one builds it again](../../Production/23-caching/04-when-a-popular-key-expires.md).
- **Codes that don't exist:** remember "not there" for 30 seconds. Otherwise, a script trying random codes goes straight to the database.

## 7. Statistics

Writing a row for each visit would be 12,000 writes a second, and would make the redirect slower. So the server puts a small event in a queue and answers at once. A worker adds them up per link and hour, and writes the totals.

If a few are lost in a crash, that's all right for statistics. **Say so.** If customers were charged per click, it wouldn't be.

## 8. What could go wrong?

| Problem | Answer |
|---|---|
| Redis is down | Read from PostgreSQL: 12,000 a second at peak, by primary key. Tight, but possible with a replica. Test it |
| PostgreSQL is down | Popular links keep working from the cache. Creating new ones fails. A replica takes over |
| Links to fraud and malware | Check against a blocklist when creating **and later**, because pages change. A way to report, and to switch off |
| `javascript:` or our own address as the target | Allow only `http` and `https`. Refuse our own domain, or it goes round in circles |
| Someone creates millions | A rate limit per address and per key |
| Deleting after 5 years | By month, in partitions: dropping one is instant |

**Watch:** p99 of the redirect, errors, and the share answered from the cache.

## 9. The next thing to break

"With ten times the traffic, 120,000 visits a second, the CDN and more servers handle the reading. Storage would be 30 TB, and that's where I'd split PostgreSQL by code, or move to a key-value store such as DynamoDB. We only ever look up by one key, so we lose nothing by it. I'd do that when we get near 5 TB, not now."

## Questions they may add

- *Own names?* The same table. The primary key refuses doubles. Reserve words such as `login` and `api`.
- *The same address twice?* Two codes. It's simpler, and each customer gets separate statistics.
- *Users all over the world?* Read-only copies in each region. Links almost never change, so being slightly behind hardly matters. But somebody who has **just** created one may get a 404 in another region. On a miss, ask the primary.

## Cheat sheet

```
numbers      40 writes, 4,000 reads per second, 3 TB
code         7 random characters + primary key + try again
redirect     302, because we want to count and block
reading      CDN → memory → Redis → database
counting     through a queue, added up
breaks next  storage, at ten times the size: split by code
```

---

[← 03. Building blocks](./03-building-blocks.md) · [32 index](./README.md) · **Next:** [05. Five more, in short](./05-five-more-in-short.md) →
