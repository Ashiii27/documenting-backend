# 05. Five More, in Short

> Each classic question hides one hard idea. Find it, and the rest is ordinary.

> **Verification:** worked out on paper. Links lead to the notes where the parts were built and measured.

Use these as practice. Read the question, work for 40 minutes, then compare.

## 1. A news feed (Twitter, Instagram)

**The hard idea: do the work when writing, or when reading?**

| | When Ada posts | When Alan opens his feed |
|---|---|---|
| **On writing** | copy the post's id into the feed of all 500 followers | read one list: very quick |
| **On reading** | save it once | collect from the 300 people he follows, and sort: slow |

People read far more than they post, so do it on writing. Until someone with 100 million followers posts, and that's 100 million writes.

**The answer is both.** On writing for normal people. For the famous few, collect on reading, and mix the two.

```mermaid
flowchart LR
  ada["Ada posts<br/>500 followers"] -->|"500 small writes, now"| feed[("Alan's feed<br/>a ready list")]
  star["a star posts<br/>100 million followers"] -->|"one write"| posts[("the star's posts")]
  feed --> alan["Alan opens the app"]
  posts -->|"fetched while reading"| alan
```

Also: store only ids in the feeds. Keep only the newest 1,000. Don't build feeds for people who haven't been here for a month. Use "older than this id" for paging, not page numbers.

## 2. Chat (WhatsApp, Slack)

**The hard idea: who is connected where, and nothing may be lost.**

- Each phone holds a [WebSocket](../../BeyondREST/26-realtime-webhooks-uploads/02-websockets-for-real.md) to one of many servers. A table in Redis says who is on which.
- **Save first, then deliver.** The sender gets one tick when it's stored, and two when it has arrived.
- Every conversation has its own **counter**. After a tunnel, the phone says "I have up to 9012", and gets the rest. This also settles the order, since clocks on phones are wrong.
- The phone gives each message an id, so that sending it again doesn't make a second one.
- Not connected? A push notification.
- "Online" and "typing…" are allowed to get lost. Don't store them.
- Data: by conversation, sorted by number. That's the key to split by.

## 3. Selling concert tickets

**The hard idea: 500,000 people, 20,000 seats, the same second.**

- **A waiting room.** Let in only as many as the system can handle. It's fairer, and it protects everything behind it.
- **Reserve, then pay.** The seat is yours for 8 minutes: `status = 'held', held_until = …`, in [one statement](../../Languages/18-one-api-five-languages/03-the-last-ticket.md). If you don't pay, it becomes free again.
- What if the payment arrives **after** the 8 minutes? Decide: give the seat if it's still free, otherwise refund. This question separates good answers from average ones.
- The seat map may be a few seconds old. The reservation may not.
- [Idempotency keys](../../Production/25-reliability/03-idempotency.md) for paying. People will click ten times.
- Bots: limits per account and card, and names on tickets.

[The capstone project](../../Projects/33-projects/) is a small version of this.

## 4. Search suggestions while typing

**The hard idea: an answer in under 100 ms for each letter.**

- Don't search. **Look up.** For each beginning ("ber"), store the ten best suggestions in advance.
- Work them out in the background from real searches, every hour or so. Nobody minds if they're an hour old.
- Short beginnings are asked constantly: keep them in memory and at the CDN.
- In the browser: wait until nobody has typed for 150 ms, and ignore answers that arrive late.
- Filter: what others typed isn't always something you want to show. Leave out rare searches as well, since they may contain names.

## 5. A payment system

**The hard idea: never lose money, never invent it.**

- **Double-entry bookkeeping.** Every movement has two lines that add up to zero: Ada −50, the shop +50. **Never change a line.** A mistake is corrected with a new one. The balance is the sum.
- Idempotency on every step, all the way to the bank.
- A payment is a small state machine: `created → authorized → captured → refunded`. Allow only valid steps.
- "Timeout" from the bank means **I don't know**. Ask them. Never just assume it failed.
- **Compare every night** with the bank's list. You will find differences. Someone has to look at them.
- Whole cents, and the currency beside them.
- Prefer being down to being wrong. This is the clearest case for strong consistency.
- Don't touch card numbers. Leave them to the provider, and most of the rules (PCI DSS) aren't your problem.

## More to practise

A rate limiter ([20/04](../../Security/20-api-security/04-limits-and-abuse.md)) · a job scheduler ([topic 24](../../Production/24-background-jobs-and-queues/)) · sending notifications · file sync such as Dropbox (cut files into blocks) · nearby drivers (geohash, positions in memory) · a web crawler (politeness, and not visiting twice) · a leaderboard (sorted set) · editing a document together (CRDT or operational transformation)

For each, ask yourself: **what's the one hard idea?**

## Cheat sheet

```
feed          work on writing, except for the famous
chat          save first, number per conversation, catch up after N
tickets       waiting room, hold with an end time, late payments
suggestions   look up, don't search
payments      two lines that add to zero, never edit, compare nightly
```

---

[← 04. A URL shortener](./04-a-url-shortener.md) · [32 index](./README.md)
