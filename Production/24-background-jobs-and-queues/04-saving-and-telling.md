# 04. Saving and Telling

> Save the order, then tell the warehouse. Two systems, two steps, and a gap between them exactly the size of your worst day.

> **Verification:** output from [`examples/outbox.py`](./examples/outbox.py) on Python 3.14 and PostgreSQL 17. The broker is a plain list.

## The gap

```js
await db.saveOrder(order);
await broker.publish('order.created', order);
```

If the server dies between these two lines, the order exists and the warehouse never hears of it. So you swap them, and it gets worse:

```
save_then_send   orders saved [1]   messages sent []    THEY DISAGREE
send_then_save   orders saved []    messages sent [1]   THEY DISAGREE
outbox           orders saved [1]   messages sent [1]   they agree
```

In the second row, the warehouse ships an order that doesn't exist.

This is the **dual write** problem. It appears whenever one piece of code changes two systems: a database and a queue, a database and a search
index, a database and an email service. `try/catch` doesn't help, because a dead program doesn't run its `catch`.

## The outbox

A database can promise "both or neither", but only about its own tables. So put the message **in a table**:

```python
with db.transaction():     # both rows, or neither
    db.execute("INSERT INTO demo_orders VALUES (%s)", (order,))
    db.execute("INSERT INTO demo_outbox (order_id) VALUES (%s)", (order,))
```

Then a separate small program, the **relay**, reads that table, sends each message, and deletes the row:

```python
for row_id, order in rows:
    broker.append(order)      # a crash after this line sends it twice, never zero times
    db.execute("DELETE FROM demo_outbox WHERE id = %s", (row_id,))
```

It's like putting a letter in the tray on your desk. You might be called away, but the letter is still there, and the post is collected every
hour.

Notice the comment. The relay can send something **twice**. That's fine, because the receiver already handles repeats, as in
[note 03](./03-the-job-ran-twice.md). The two patterns belong together:

```
outbox:       it is never lost
idempotent:   it never counts twice
```

Together they give you what people mean by "exactly once".

```mermaid
flowchart LR
  app["your code"] --> o & b
  subgraph t["one transaction"]
    o[("orders")]
    b[("outbox")]
  end
  b --> relay["relay"] -->|"at least once"| w["warehouse<br/>ignores repeats"]
```

## If your queue is already in your database

Then you have this for free. Adding the job in the same transaction as the order **is** an outbox. It's a very good reason to begin with a
queue in PostgreSQL.

## Without a relay: reading the database's own diary

PostgreSQL writes every change to a log before anything else. Tools such as Debezium read that log and turn each change into a message. This is
**change data capture** (CDC). It catches everything, even changes made by hand. But it's one more system to run, and it shows others your table
layout, so many teams still use it to read an outbox table.

## When several services must agree

Booking a trip means a flight, a hotel and a payment, in three services. There's no transaction across all three. Instead, each step gets an
**undo**:

```mermaid
flowchart LR
  f["reserve flight"] -->|"ok"| h["reserve hotel"] -->|"ok"| p["take payment"]
  p -->|"refused"| ch["cancel hotel"]
  ch --> cf["cancel flight"]
  class f,h good
  class p bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

This is a **saga**. Some things to know before you build one:

- **Undo isn't "as if it never happened".** You refund a payment. You can't un-send an email. So put the steps you can't undo **last**.
- **Undoing can fail too**, so those steps must be repeatable.
- **Others can see the halfway state**, such as a seat that's reserved and then free again. Use a status like `pending`.
- **Save where you are**, so that a restart can carry on. Tools such as Temporal and AWS Step Functions do this for you.

If you need a saga for an ordinary feature, ask whether those things belong in one service after all.

## Pitfalls

- **Publishing inside the transaction.** If the commit fails, the message is already out.
- **Publishing "after commit" from memory.** That's the first row of the table again.
- **An outbox nobody empties.** Watch the age of its oldest row.
- **Two relays running at once** can change the order of messages. `SKIP LOCKED` makes it safe, not ordered.

## Cheat sheet

```
one change, two systems   → they will disagree one day
outbox                    message in a table, same transaction, sent by a relay
receiver                  must handle repeats
CDC                       reads the database log instead
several services          saga: every step has an undo; what cannot be undone goes last
```

---

[← 03. The job ran twice](./03-the-job-ran-twice.md) · [24 index](./README.md) · **Next:** [05. Choosing and running one](./05-choosing-and-running-one.md) →
