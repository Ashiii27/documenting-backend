# 03. Talking Through Events

> "Do this!" is a command. "This has happened" is an event. The difference decides who depends on whom.

> **Verification:** this note explains ideas. The mechanics were measured in [topic 24](../../Production/24-background-jobs-and-queues/).

## Turning the arrow around

When an order is paid, the warehouse has to pack, the customer gets an email, and the points go up:

```mermaid
flowchart LR
  subgraph calls["With calls: orders knows everyone"]
    direction LR
    o1["orders"] --> w1["warehouse"]
    o1 --> e1["email"]
    o1 --> p1["points"]
  end
  subgraph events["With events: orders knows nobody"]
    direction LR
    o2["orders"] --> b(["order 81<br/>was paid"])
    b -.->|"heard by"| w2["warehouse"]
    b -.->|"heard by"| e2["email"]
    b -.->|"heard by"| p2["points"]
  end
  calls ~~~ events
```

With calls, `orders` has to know everybody. When marketing wants something too, you change `orders` again. With events, it knows nobody. New listeners come without anyone touching it.

| | Command | Event |
|---|---|---|
| Says | `ReserveSeats` | `OrderPaid` |
| Form | an order | past tense, a fact |
| Receivers | exactly one | none, one or many |
| Can be refused | yes | no, it has already happened |

If your event is called `SendWelcomeEmail`, it's a command in disguise.

## The price

- **Nobody sees the whole process any more.** What happens after an order is paid? You have to search six services. Keep a list of all events and who listens.
- **Everything is a little late.** The order is paid, and the points come a second later. This is **eventual consistency**. The screen has to deal with it.
- **Twice, and out of order.** See [the job ran twice](../../Production/24-background-jobs-and-queues/03-the-job-ran-twice.md).
- **Changing an event is like changing an API.** Add fields. Never change what one means.

So use calls when you need an answer **now** ("is there a seat?"), and events when others should **know** ("a seat was sold").

### Who's the conductor?

For a process with several steps there are two styles:

- **Everyone listens to everyone** (choreography). Loose, and good for two or three steps.
- **One part leads** (orchestration). It says "now you", and knows where things stand. Better with more steps, and when something has to be undone.

If you regularly ask "where is order 81 stuck?", you want a conductor.

## Two big words

### CQRS: writing and reading separately

*Command Query Responsibility Segregation.* The model for changing things and the model for showing them don't have to be the same.

A shop writes orders carefully in normal tables. The dashboard needs totals per region per day. Rather than squeezing both into one model, you build a **second table made for reading**, and keep it up to date from events or a job.

You can do it with two tables in the same database. It doesn't need two services, and it doesn't need the next idea either.

### Event sourcing: keep what happened, not what is

Normally you store "balance: 70". With event sourcing you store:

```
opened · deposited 100 · withdrew 50 · deposited 20      → adding it up gives 70
```

That's how a bank account works, and bookkeeping has for 500 years. You get a complete history, and you can answer "what was it on 3 March?"

The price is real:

- To show anything, you need separate reading tables.
- An event from five years ago must still be understood by today's code.
- **Deleting personal data** is hard when nothing is ever deleted.
- The whole team has to learn it.

Good for money, stock and anything with audits. For a user profile, it's a lot of trouble for nothing. Often a simple `history` table is enough.

## What's in an event?

```json
{
  "id": "evt_9f2c", "type": "order.paid", "version": 1,
  "occurredAt": "2026-03-14T09:26:53Z",
  "orderId": 81, "customerId": 17, "cents": 5000
}
```

- an **id**, to notice repeats
- a **type** in the past tense
- **when it happened**, not when it was sent
- enough that most listeners don't have to come back and ask, and nothing private that they don't need

Send it with an [outbox](../../Production/24-background-jobs-and-queues/04-saving-and-telling.md), or one day you'll have an order that nobody heard about.

## Cheat sheet

```
need an answer now       call
others should know       event, past tense
2–3 steps                everyone listens     more, or undo      one conductor
CQRS                     a separate table for reading; works in one database
event sourcing           store what happened; for money and audits
always                   id, time, outbox, idempotent listeners, a list of events
```

---

[← 02. Splitting it up](./02-splitting-it-up.md) · [31 index](./README.md) · **Next:** [04. Inside one service](./04-inside-one-service.md) →
