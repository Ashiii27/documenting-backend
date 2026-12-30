# 02. Metrics

> A metric is a number over time. It's cheap, it's quick, and it can be very misleading.

> **Verification:** output from [`examples/metrics.mjs`](./examples/metrics.mjs) on Node 26. The response times in it are made up, so that the result is the same each time.

## The average lies

Of 100 requests, 97 are quick and 3 are terrible:

```
average 147 ms   p50 61 ms   p95 79 ms   p99 3,336 ms
```

The average says 147 ms. **Not one single request took 147 ms.** They took about 60 ms, or about 3 seconds.

**Percentiles** say what people really get. p50 is the middle one: half are faster. p99 means that 99 of 100 are faster than this.

Look at p95 as well: 79 ms, and all seems well. The problem sits in the last 3%, so p95 doesn't see it. Look at more than one.

### "It's only 3%"

```
a page that makes 1 request is slow for 3% of visitors, with 10 requests for 26%, with 30 for 60%
```

A page is as slow as its slowest request. If it makes thirty, **most visitors** meet that "rare" 3%. And your best customers click the most, so they see it most often.

### Don't average percentiles

```
server A p95 98 ms, server B p95 1,090 ms
  average of the two: 594 ms   the real p95 of all requests: 98 ms
```

Server A had 9,000 requests and server B only 100. The average of the two numbers describes nothing at all. Many dashboards do exactly this.

## How it's stored

That's why servers don't send percentiles. They count how many requests fell into each **bucket**, since counts can be added up:

```
http_request_duration_ms_bucket{route="/orders",le="50"} 2401
http_request_duration_ms_bucket{route="/orders",le="100"} 9703
http_request_duration_ms_bucket{route="/orders",le="1000"} 9703
http_request_duration_ms_bucket{route="/orders",le="5000"} 10000
```

(`le` means "less than or equal". This is the format of **Prometheus**, which asks each server for its numbers every 15 seconds or so. By custom, it uses seconds.)

From this, Prometheus **estimates** percentiles. An estimate is only as good as the buckets, so put some borders near the limit you care about. If your target is 300 ms, have a bucket at 300.

There are three kinds:

| Kind | Example | Look at |
|---|---|---|
| **Counter**, only goes up | requests, errors | how fast it grows: `rate(…[5m])` |
| **Gauge**, goes up and down | connections in use, queue length | the value, and the highest |
| **Histogram** | response times | percentiles |

## The label that costs a fortune

Every combination of labels is a separate series, kept in memory:

```
40 routes × 6 statuses × 10 servers × 8 buckets = 19,200 series
the same, plus a label with 50,000 user ids     = 960,000,000 series
```

One innocent label, and your monitoring falls over, or the bill does. **Never use ids, emails or full addresses as labels.** Use `/orders/:id`, not `/orders/81`. "Which user?" is a question for logs and traces.

## What to measure

For each service, **RED**:

- **R**ate: requests per second
- **E**rrors: how many fail
- **D**uration: p50, p95, p99

For each thing that can run out (processor, memory, disk, connection pool), **USE**:

- **U**tilisation: how full is it?
- **S**aturation: how many are **waiting** for it?
- **E**rrors

Waiting is the best early warning. A pool that's 100% busy with nobody waiting is fine. One request waiting is the beginning of trouble.

Then a few that only you know: orders per minute, sign-ups, failed payments. And the age of the oldest job in the queue.

## Dashboards

Make **one** page that answers "are our users all right?", with five or six graphs. Details go on other pages. Show deploys as vertical lines, and last week as a faint line behind today, so that you can see whether Monday morning always looks like this.

## Pitfalls

- **Errors without a rate.** 50 errors is terrible out of 100 and nothing out of a million.
- **Measuring only inside your server.** The user also waits for DNS, the network and the browser.
- **Fast errors make the average look good.** Look at successful and failed ones separately.
- **Averages over long times.** A 30-second outage is invisible in an hourly average.

## Cheat sheet

```
p50, p95, p99      never only the average; never average percentiles
buckets            can be added; put borders near your target
labels             few values each: route, status, region. Never ids
service            RED: rate, errors, duration
resource           USE: utilisation, saturation, errors
business           orders per minute
```

---

[← 01. Logs you can search](./01-logs-you-can-search.md) · [29 index](./README.md) · **Next:** [03. Traces](./03-traces.md) →
