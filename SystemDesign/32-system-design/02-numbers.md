# 02. Numbers

> You need about ten numbers and the courage to round.

> **Verification:** the times are well-known orders of magnitude, not measurements. Measurements from a slow laptop are in [caching](../../Production/23-caching/01-do-you-need-a-cache.md). The sums are simple arithmetic.

## How long things take

| | About | If a memory read took 1 second |
|---|---|---|
| Read from memory | 100 ns | 1 second |
| Read from an SSD | 100 µs | 17 minutes |
| There and back in one data centre | 500 µs | 1 hour 20 minutes |
| A simple database query | 1 ms | 3 hours |
| Read from a spinning disk | 10 ms | a day |
| Europe ↔ US East, there and back | 80–100 ms | 11 days |
| Europe ↔ Australia, there and back | 250–300 ms | a month |

What follows from it:

- **Ten calls one after another** within a data centre are nothing. Across an ocean, they're a second.
- **You can't make light faster.** For users far away, you need a copy near them.
- Memory is a thousand times quicker than an SSD, and the network is slower than the SSD.

## How much things can do

Very rough, for one ordinary machine:

| | Per second |
|---|---|
| Your API, with a database query | 1,000–10,000 requests |
| PostgreSQL, simple reads | 10,000–50,000 |
| PostgreSQL, writes | a few thousand to 10,000 or more |
| Redis | 100,000 or more |
| Kafka, one machine | hundreds of thousands of messages |

A single good database server gets you surprisingly far. Say so.

## How big things are

| | |
|---|---|
| A number, a date | 8 bytes |
| A UUID | 16 bytes |
| A row in a table | 100–1,000 bytes |
| A photo from a phone | 3 MB, and 200 KB when resized |
| A minute of video | 10–50 MB |

Thousand → KB, million → MB, billion → GB, trillion → TB. So **a million rows of 1 KB are 1 GB**, and a billion are 1 TB.

## Estimating

**A day has 86,400 seconds. Say 100,000.** Then:

```
1 million a day     ≈     10 per second
100 million a day   ≈  1,000 per second
```

The busiest moment is about 3 times the average, and more for things such as ticket sales.

### An example

*"10 million people use our app every day. Each opens it 5 times, and each time it loads 20 items. One in ten writes something."*

```
opening      10 M × 5        =  50 M a day   ≈    500 per second     peak  1,500
writing      10 M × 0.1      =   1 M a day   ≈     10 per second     peak     30
new data     1 M × 1 KB      =   1 GB a day  ≈    365 GB a year
```

What does it tell you?

- 30 writes a second: one database, no splitting.
- 1,500 reads a second: also possible with one, comfortable with a cache or a copy.
- 365 GB a year: fits on one disk for years.

So this "big" app needs a normal setup. **That's a result**, and it took a minute.

If they also upload a photo of 200 KB each, that's 200 GB a day. Now the photos are the problem, not the database. Put them in object storage, with a CDN.

## Little's law again

```
at the same time = per second × seconds each

1,500 per second × 0.05 s = 75 requests at once  → about 75 database connections, at most
```

It tells you how many servers, threads and connections you need. [Timeouts](../../Production/25-reliability/01-timeouts.md) shows what happens when the second number grows.

## Practice

Work these out in your head, then check.

1. A chat app has 50 million messages a day, 200 bytes each. How many per second, and how much a year?
2. A video site gets 500 hours of video a minute. At 30 MB a minute, how much is that per day?
3. You have 200,000 sensors, and each reports every 10 seconds. How many writes per second?

<details>
<summary>Answers</summary>

1. 50 M ÷ 100,000 = **500 a second**, peak 1,500. 50 M × 200 bytes = 10 GB a day = **3.6 TB a year**. The writes are fine. The size is what needs thought.
2. 500 h = 30,000 minutes of video each minute. × 30 MB = 900 GB a minute. × 1,440 = **1.3 PB a day**, before making copies in other sizes.
3. 200,000 ÷ 10 = **20,000 a second**, all day and night. Too many single inserts for comfort: collect them and write in batches.

</details>

## Cheat sheet

```
a day          ≈ 100,000 seconds
1 M a day      ≈ 10 per second          peak = × 3
1 M × 1 KB     = 1 GB
memory 100 ns · SSD 100 µs · data centre 0.5 ms · ocean 100 ms
one PostgreSQL thousands of writes, tens of thousands of reads per second
then say       what it means: "so one database is enough"
```

---

[← 01. A method for 40 minutes](./01-a-method-for-40-minutes.md) · [32 index](./README.md) · **Next:** [03. Building blocks](./03-building-blocks.md) →
