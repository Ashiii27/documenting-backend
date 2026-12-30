# 04. Inside One Service

> Business rules shouldn't know whether they were called from a website, a job or a test.

> **Verification:** the example in [`examples/shop/`](./examples/shop/) was run on Node 26: 2 teas and 1 cake cost 1,195 cents. The patterns are described, not measured.

## Three layers

```
route           HTTP in, HTTP out: reads the request, chooses the status
   ↓
service         the rules: what's allowed, what it costs, what happens
   ↓
storage         SQL, or another service
```

Each layer knows only the one below. A quick test: does the word `req` or `status` appear in your service? Does SQL appear in your route? Then something's in the wrong place.

Why it's worth it: the same rule is used by the website, by a nightly job and by the admin tool. If it sits in a route, someone will copy it, and then there are two that slowly drift apart.

For a small program with ten simple routes, one file is fine. Layers that only pass things along are just more files.

## The rules in the middle

Separate **deciding** from **doing**:

```js
/** What an order costs. No database, no network, no clock: easy to test. */
export function total(lines, price = priceOf) {
  return lines.reduce((sum, { product, quantity }) => sum + price(product) * quantity, 0);
}
export const placeOrder = (lines) => pay(total(lines));
```

`total` only calculates. You can test a hundred cases in a millisecond. `placeOrder` does things, and hardly decides anything. Around a core like this you need few tests, and hardly any mocks.

## Turning the dependency around

Normally, your rules import the database code. **Ports and adapters** (also called hexagonal architecture) reverses that: the rules say what they need, and the database code fits itself to that.

```mermaid
flowchart LR
  web["website"] --> rules
  job["nightly job"] --> rules
  test["test"] --> rules
  rules["the rules"] --> port(["a port:<br/>findOrder, saveOrder"])
  port -.-|"fits"| pg["PostgresOrders<br/>an adapter"]
  port -.-|"fits"| mem["MemoryOrders<br/>an adapter for tests"]
  class rules good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

The rules are then free of frameworks, and you can swap the outside.

Is it worth it? For complicated rules, yes. For a program that mostly moves data in and out of tables, it's more ceremony than use. "We might change databases one day" is a poor reason, because you probably won't.

"Clean" and "onion" architecture are the same idea with different drawings.

## Make wrong things impossible

Better than checking everywhere is a design where the mistake can't be made:

```ts
type Order =
  | { status: 'open' }
  | { status: 'paid'; paidAt: Date }
  | { status: 'shipped'; paidAt: Date; trackingCode: string };
```

A shipped order without a tracking code can't exist. Compare that with one type and five optional fields, where every function has to guess.

- **Different ids, different types.** `UserId` and `OrderId` shouldn't be interchangeable just because both are numbers.
- **Check once, at the door.** Turn text into an `Email`, and inside you can rely on it.
- **Let the database help:** `NOT NULL`, `UNIQUE`, `CHECK`, foreign keys. They hold even when the code is wrong.

## Write down why

Code shows what you did. It doesn't show what you decided against. An **architecture decision record** (ADR) is half a page in the repository:

```markdown
# 7. Jobs in PostgreSQL, no separate queue
2026-03-14, accepted

Why now:   sign-up waits for the email server
Decision:  a jobs table, with SKIP LOCKED
Against:   RabbitMQ (one more thing to run), Redis (jobs lost on restart)
Price:     more load on the database. We look again at 500 jobs per second
```

The last line is the best one. It says when the decision stops being right. In two years, somebody will ask "why on earth did they…?", and there will be an answer.

Writing a few of these for your own project is also excellent in job interviews.

## How much is enough?

Two opposite mistakes:

- **None.** Everything in the routes. Fine for a month.
- **Too much.** Five layers, an interface for each class, a factory for the factories. To add a field, you change nine files.

A good measure: **how many files does an ordinary change touch?** And: can a new colleague find the place without asking?

The best time to abstract is the **third** time you need something. After the first, you don't know what it has in common. A bit of repetition is cheaper than the wrong abstraction.

## Cheat sheet

```
route → service → storage      HTTP stays above, SQL stays below
decide, then do                rules without a database or a clock
ports and adapters             for complicated rules, not for everything
types and constraints          make the wrong state impossible
ADR                            why, what else, at what price, until when
third time                     then abstract
```

---

[← 03. Talking through events](./03-talking-through-events.md) · [31 index](./README.md)
