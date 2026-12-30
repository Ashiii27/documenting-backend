# 03. The Job Ran Twice

> "The job ran twice. Was that a bug?" No. It's a promise your queue made, and it's in the documentation.

> **Verification:** output from [`examples/demo.py`](./examples/demo.py) on Python 3.14 and PostgreSQL 17.

## Why it can't be avoided

A worker sends an email, and the power goes out before it can write "done":

```
 0.0 s  *** the worker died after the work, before saving 'done' ***
 1.0 s  job 4 receipt      try 2  done

emails sent for orders: [1, 2, 2]
```

```mermaid
sequenceDiagram
  participant Q as Queue
  participant A as Worker A
  participant B as Worker B
  participant M as Mail server
  Q->>A: receipt for order 2
  A->>M: send it
  M-->>A: sent
  Note over A: dies before it can say "done"
  Note over Q: the lease runs out
  Q->>B: receipt for order 2
  B->>M: send it, again
  B->>Q: done
```

Order 2's customer got two receipts. When the lease ran out, the queue saw a job that was started and never finished. Did the email go
out? **Nobody can know.** There are only two choices:

| | If the worker dies | Name |
|---|---|---|
| Mark it done **before** working | the job may never happen | at most once |
| Mark it done **after** working | the job may happen twice | **at least once** |

Nearly every queue chooses the second, because doing something twice is usually easier to live with than not doing it.

Some systems advertise "exactly once". Read the small print. It applies inside their own system. The moment your job talks to the outside
world, the gap is back.

## Make twice the same as once

If running it again changes nothing, you don't have to care. That's **idempotent**. Here are four ways, easiest first.

### 1. Say what it should be, not what to do

| Changes every time | Safe to repeat |
|---|---|
| `points = points + 10` | `points = 110` |
| "add a row" | "add it unless it's there" |
| "ship the order" | "ship it if it's still `paid`" |

```sql
UPDATE orders SET status = 'shipped' WHERE id = 7 AND status = 'paid';
```

### 2. Remember what you've handled, in the same transaction

```python
with db.transaction():     # the note "I did this" and the work itself: both, or neither
    new = db.execute(
        "INSERT INTO demo_handled (key) VALUES (%s) ON CONFLICT DO NOTHING RETURNING key", (payload["key"],)
    ).fetchone()
    if new:
        db.execute("UPDATE demo_points SET careful = careful + 10")
```

Both versions ran twice, because of the same crash:

```
points added: careless 20, careful 10
```

This is the strongest method, and it works whenever the effect is in **your own database**. The transaction does the hard part.

### 3. Let the other side recognise it

An email or a payment happens somewhere else, so your transaction can't cover it. Send a key that's **the same on every try**, and let
them ignore the repeat:

```js
await stripe.charges.create({ … }, { idempotencyKey: `order-${order.id}` });
```

Use something from the job, such as the order number. If you create a new random key on each try, you've protected nothing.
[Topic 25](../25-reliability/03-idempotency.md) builds the receiving side.

### 4. Accept it

Two welcome emails, very rarely, aren't a disaster. Choosing not to fix something is a fair decision, as long as you **chose**.

What you shouldn't do is write "sent" before sending, and think it's solved. You've only swapped "maybe twice" for "maybe never".

## Order isn't promised either

With several workers, job 2 can finish before job 1. Add a retry, and job 1 may come minutes later. So "address changed to Paris" and
"address changed to Rome" can arrive the wrong way round, and the customer ends up in Paris.

- **Send only the id**, and let the worker read the current state. Now it doesn't matter which job is last.
- **Add a version number**, and ignore anything older than what you have.
- **Use a queue that keeps order for each customer.** Kafka partitions and SQS FIFO groups do this. The price is that one stuck job blocks
  that customer's others.

## What goes in a job

```js
addJob('receipt', { orderId: 81 });                     // ✅ small, and always up to date
addJob('receipt', { order: { …the whole thing… } });    // ⚠️ may be old by the time it runs
```

- **Send ids**, not whole objects. Two exceptions: if you need things **as they were then**, such as the price at the time of sale, send
  them. And if the worker can't reach your database, it needs the data.
- **The thing may be gone.** The user deleted their account while the job was waiting. That's not an error.
- **Old jobs meet new code.** After a deploy, jobs written by yesterday's version are still waiting. Add fields, and don't rename them.
- **No secrets.** Payloads end up in logs and dashboards.

## Cheat sheet

```
queues promise       at least once, in no particular order
your job must        give the same result when it runs twice
your database        "handled" row + the work, in one transaction
someone else's API   an idempotency key made from the job, not random
payload              ids, small, no secrets; new fields only
```

---

[← 02. A queue in PostgreSQL](./02-a-queue-in-postgresql.md) · [24 index](./README.md) · **Next:** [04. Saving and telling](./04-saving-and-telling.md) →
