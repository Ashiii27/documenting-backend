# 03. Webhooks

> "Don't call us, we'll call you." A webhook is another company's server sending a request to yours when something happens.

> **Verification:** output from [`examples/webhooks.mjs`](./examples/webhooks.mjs) on Node 26.

A payment provider tells you an order was paid. GitHub tells you someone pushed. The alternative is asking them every minute, all day.

## Receiving them

Your address is public, so anyone can send anything to it. Here's a receiver that's ready for that:

```
a real event                           200 saved
the same one again                     200 seen it before
someone changed the amount             400 wrong signature
no signature                           400 wrong signature
a real one, recorded an hour ago       400 too old
```

```mermaid
flowchart TD
  m["a message arrives"] --> s{{"is the signature right?"}}
  s -->|"no"| r1["400"]
  s -->|"yes"| o{{"newer than 5 minutes?"}}
  o -->|"no"| r2["400"]
  o -->|"yes"| d{{"seen this id before?"}}
  d -->|"yes"| ok2["200, and do nothing"]
  d -->|"no"| ok["save it, say 200,<br/>do the work in a job"]
  class ok,ok2 good
  class r1,r2 bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

### 1. Is it really them?

They sign each message with a secret you both know. You make the same signature and compare:

```js
const expected = createHmac('sha256', SECRET).update(`${time}.${rawBody}`).digest();
```

**Use the text exactly as it arrived.** This is the bug everybody has on the first day:

```
checked against the text that arrived  ok
checked against JSON.parse → stringify wrong signature
```

The data is the same, but the spaces are different, so the signature is too. In Express, use `express.raw({ type: 'application/json' })` on this route, **before** `express.json()`. Other frameworks have a way to read
the raw body as well.

Don't switch the check off "until it works". It will stay off.

### 2. Is it new?

An attacker who once got hold of a real message could send it again. The time is part of what's signed, so refuse anything older than five minutes.

### 3. Have I seen it?

They **will** send some events twice, for instance when your answer got lost. Each has an id. Make it a primary key:

```sql
INSERT INTO events (id, body) VALUES (…) ON CONFLICT DO NOTHING
```

Answer `200` for a repeat. If you send an error, they'll keep on trying.

### 4. Answer first, work later

Save it, say `200`, and do the work in a [background job](../../Production/24-background-jobs-and-queues/). Most senders wait only 5 to 30 seconds. If you're slower, they count it as failed and send it again, while you're still
busy with the first.

### Two more things

- **They arrive in any order.** "Subscription cancelled" may come before "subscription created". For anything that matters, use the event as a hint and **ask their API** for the current state.
- **Some never arrive.** Your server was down, or theirs was. Once a night, compare your records with theirs. For payments, this isn't optional.

### On your laptop

They can't reach `localhost`. Use the provider's own tool (`stripe listen`, `gh webhook forward`), or a tunnel such as ngrok or cloudflared. And save a few real messages as files for your tests.

## Sending them

When your own customers want to hear from you:

```
the receiver is restarting:
  try 1: 503
  try 2: 503
  try 3: 200 saved
```

| Do | Because |
|---|---|
| Send from a queue | their slow server mustn't slow down yours |
| Try again, for a day or more, waiting longer each time | they have outages too |
| Sign every message, with the time in it | so they can check |
| Give each event an id that **stays the same** on every try | so they can spot repeats |
| Wait at most about 10 seconds | someone will never answer |
| Switch an address off after days of failures, **and email them** | otherwise you'll send to nobody forever |
| Show them a log, with a "send again" button | it saves you a hundred support emails |
| Allow two secrets at once | so they can change theirs without a gap |
| Check the address they give you | "send it to `http://169.254.169.254`" is [an attack](../../Security/20-api-security/02-when-your-server-makes-requests.md) |
| Let one slow customer slow down only themselves | separate limits for each |

**What to put in it:** either the full data, or only "order 81 changed". The short one is always correct, because they fetch the newest state, and it leaks nothing. The full one saves them a request.

[Standard Webhooks](https://www.standardwebhooks.com/) describes one common way to do all this. Following it means your customers may already have a library.

## Cheat sheet

```
receive     signature over the raw text → time → seen before? → save → 200 → work later
            nightly comparison for what never came
send        queue · signed · same id on every try · hours of retries · log with "send again"
order       not promised, in either direction
```

---

[← 02. WebSockets for real](./02-websockets-for-real.md) · [26 index](./README.md) · **Next:** [04. File uploads](./04-file-uploads.md) →
