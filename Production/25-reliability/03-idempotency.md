# 03. Idempotency

> "The payment succeeded but the response was lost. Is it safe to retry?" Only if you built it to be.

> **Verification:** output from [`examples/idempotency.mjs`](./examples/idempotency.mjs) on Node 26.

## Paying twice

Ada presses **Pay**. The server charges her card, and then her train enters a tunnel. The app never gets an answer, so it does the natural thing:

```
careless
  pay                                no answer: the connection broke
  try again                          201
  times charged                      2
```

Nobody made a mistake here. From Ada's side, "it never arrived" and "it worked, but I didn't hear back" look **exactly the same**.

## A number for each intention

The app makes up a random id **when Ada presses the button**, and sends the same one with every try:

```
POST /charges
Idempotency-Key: 5f0c7d1e-…
```

The server remembers what it did for each key:

```
with an Idempotency-Key
  pay                                no answer: the connection broke
  try again, same key                201  (saved answer, sent again)
  same key, different amount         422 this key was used for a different request
  times charged                      1
```

It's like a cloakroom ticket. Show it twice, and you still get one coat.

```mermaid
sequenceDiagram
  participant A as Ada's app
  participant S as Shop
  participant B as Bank
  Note over A: she presses Pay: key 5f0c…
  A->>S: pay, key 5f0c…
  S->>B: charge the card
  B-->>S: done
  Note over S: saves the answer<br/>beside the key
  S--xA: 201, lost in the tunnel
  A->>S: pay, key 5f0c…
  Note over S: seen it before
  S-->>A: 201, the saved answer
```

Stripe, PayPal, Adyen and most other payment companies work this way.

## Building it

```sql
CREATE TABLE idempotency_keys (
  customer TEXT NOT NULL, key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status INTEGER, body TEXT,          -- empty while the first request is still running
  PRIMARY KEY (customer, key)
);
```

1. **Claim the key first**, in one statement:

   ```sql
   INSERT INTO idempotency_keys (…) VALUES (…) ON CONFLICT DO NOTHING
   ```

   One row added means you're first. None means somebody was here before.
2. **First?** Do the work, save the answer beside the key, and send it.
3. **Not first, and there's a saved answer?** Send exactly that, with the same status.
4. **Not first, and it's still running?** Say `409`, and let them ask again shortly.
5. **Same key, but a different request?** Say `422`. Somebody has a bug, and hiding it would be worse.

Step 1 matters most. "Look whether the key exists, then insert it" would let a double click through, because both look before either inserts:

```
a double click: two at the same moment
  first                              201
  second                             409 still working on it, try again soon
  times charged                      1
```

## The details that matter

**Whose key is it?** The primary key includes the customer. Otherwise, someone who guesses or copies a key gets to see another customer's saved answer.

**What if your server dies halfway?** The key is claimed, there's no answer, and every retry says 409 forever. The example doesn't handle this, and a real
one must:

- If the work is only in **your database**, put the work and the saved answer in **one transaction**. Either both are there or neither is.
- If you call **another company**, pass a key on to them. After a minute or so, let a retry take over the abandoned key and make the same call with the same key.
  They'll recognise it.

**Should errors be saved?** Save the ones that are final, such as "card refused". For a temporary failure where nothing happened, free the key, so that a
retry can succeed.

**How long do you keep them?** At least as long as anybody might retry. A day is common.

**Where does the key come from?** From the client, once per **intention**. A new key for each try protects nothing. One key per customer means they can only
ever buy one thing.

## Often there's something simpler

| Situation | Instead of a key |
|---|---|
| Creating something | let the client choose the id: `PUT /orders/5f0c…`. The second try finds it there |
| One per customer | a `UNIQUE` rule in the database |
| Moving to a new state | `UPDATE … WHERE status = 'pending'` |
| Setting a value | `PUT` the new value, not "add 10" |
| Deleting | already repeatable. Decide whether the second gets 204 or 404 |

"Idempotent" is about the **result** on the server, not about getting the same status code each time.

## Where you'll use this

- payments, orders, bookings, and sending money
- webhooks you receive: the sender's event id is the key
- [background jobs](../24-background-jobs-and-queues/03-the-job-ran-twice.md), which can always run twice
- mobile apps, where lost answers are part of daily life

## In an interview

"Design a payment API" nearly always leads here. A strong answer: *the client creates a key for each payment, the server claims it with a unique insert in the
same database, stores the answer, replays it on a retry, and passes a key on to the bank.* Then mention the crash in the middle before they ask.

## Cheat sheet

```
key          made by the client, one per intention, same on every try
claim        INSERT … ON CONFLICT DO NOTHING, before any work
repeat       done → the saved answer · running → 409 · different body → 422
belongs to   the customer
crash        one transaction, or a takeover after a while + a key for the next service
keep         a day or more
```

---

[← 02. Retries](./02-retries.md) · [25 index](./README.md) · **Next:** [04. When something you need is down](./04-when-something-you-need-is-down.md) →
