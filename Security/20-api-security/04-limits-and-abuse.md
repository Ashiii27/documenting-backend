# 04. Limits and Abuse

> Every part of your API that has no limit will be tested by someone, on purpose or by accident.

> **Verification:** output from [`examples/ratelimit.mjs`](./examples/ratelimit.mjs).

## Counting requests, three ways

The limit is 100 a minute. A client sends 100 requests just before the minute ends, and 100 more just after:

```
limit: 100 per minute. 200 requests arrive within 0.2 seconds.
fixed window   200 allowed
sliding window 100 allowed
token bucket   20 allowed (bucket of 20)
```

**Fixed window** counts from the start of each minute. It's simple, and it let through **double** the limit in a fifth of a
second.

**Sliding window** looks at the last 60 seconds from now. It's accurate, but it has to remember the time of every request.
A common compromise mixes the counts of this minute and the last one.

**Token bucket** is a bucket that holds 20 tokens and refills steadily. Each request takes one. Short bursts are fine, long
ones aren't. It only needs two numbers per user, which is why so many APIs use it.

## Count who?

| By | Good | Not so good |
|---|---|---|
| IP address | works before login | a whole office or mobile network can share one |
| User or API key | fair | doesn't exist before login |
| Both | best | a little more work |

For login, count by account **and** by address, as in
[the flows people forget](../19-authentication-and-authorization/06-the-flows-people-forget.md).

**Behind a proxy, every request seems to come from the proxy.** The real address is in `X-Forwarded-For`, which the client can
also write themselves. So only trust the part added by **your own** proxy. In Express, set `trust proxy` to the exact number of
proxies you have. With `true`, anyone can pretend to be a new address on every request.

## Count where?

If you have five servers and each counts in its own memory, the real limit is five times higher. Keep the count in Redis,
where one script can check and add in a single step.

**And if Redis is down?** Either let everyone through or stop everyone. For most routes, let them through. For login, think
harder. Decide now, because otherwise it will be decided for you during an outage.

## Say no politely

```
HTTP/1.1 429 Too Many Requests
Retry-After: 30
```

Without `Retry-After`, well-meaning clients try again at once and make it worse.

## Requests aren't the only thing to limit

| Limit | Without it |
|---|---|
| Body size | a 2 GB JSON body fills your memory |
| Page size | `?limit=1000000` |
| Items in a list | `{"ids": [… 50,000 …]}` becomes one enormous query |
| How deep JSON goes | thousands of nested brackets can crash a parser |
| Time per request | slow ones pile up |
| Uploaded files, **after unzipping** | a 40 KB zip can hold gigabytes |
| Image size **in pixels** | a tiny file can be a 50,000 × 50,000 picture |
| Emails and texts per user | your bill, and your reputation as a sender |
| Jobs per customer | one customer's import delays everyone else |

One request can also cost far more than another. A search or an export may be worth 50 simple reads, so give expensive routes
their own, lower limit.

## Abuse that follows all the rules

Some attacks use your API exactly as it was built:

- **Text message fraud.** A script asks for login codes to be sent to expensive foreign numbers whose owners get part of the
  price. Companies have lost huge sums this way. Limit by country, by number and by day.
- **Testing stolen cards** with tiny purchases. Watch for many failed payments.
- **Buying all the tickets** with bots.
- **Copying your whole catalogue** page by page.
- **Free trials** used a thousand times.

A rate limit doesn't stop these, because each request looks normal. Think about what each feature **costs you** and what someone
might **gain**, then count that: codes sent per day, failed cards per hour, trials per card.

Set spending alerts with every provider that charges by use. They're the cheapest security you'll ever buy.

## Big attacks

If someone sends millions of requests a second, your code can't help. The traffic has to be stopped before it reaches you, by a
CDN or your cloud provider. Know where that switch is **before** you need it, and make sure nobody can go around it by reaching
your server's own address directly.

## Pitfalls

- **Limiting after the hard work.** Check first, then parse, look things up and hash.
- **A limit that also blocks your health checks**, so your servers are restarted during an attack.
- **No way to raise it** for one good customer without a deploy.
- **Never looking at who gets blocked.** Sometimes it's your best customer.

## Cheat sheet

```
token bucket           good default: allows short bursts
count by               user or key; IP before login; both for login
shared count           Redis, not each server's memory
answer                 429 + Retry-After
also limit             body · page size · list length · time · unzipped size · pixels
ask                    what does this feature cost me, and what could someone gain?
```

---

[← 03. The browser's rules](./03-the-browsers-rules.md) · [20 index](./README.md) · **Next:** [05. Secrets and dependencies](./05-secrets-and-dependencies.md) →
