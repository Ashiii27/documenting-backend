# 02. Splitting It Up

> Microservices solve a problem of **people**: too many of them in one codebase. If you don't have that problem, you'll only get the bill.

> **Verification:** output from [`examples/network.mjs`](./examples/network.mjs) on Node 26, on a slow laptop.

## What a call costs now

```
function call          0.025 µs
the same, over HTTP    4533 µs   (same machine: a real network adds to this)
1 call in 100 fails, an order needs 5 calls: 5.0% of orders fail
```

This laptop is unusually slow at this: a single byte there and back already took 3,000 µs. Between ordinary servers in one data centre, expect about 500 µs. That's still **around 20,000 times** more than a function call.

The last line is worse than the first two. A function call doesn't get lost. A network call can be slow, fail, or **succeed without you hearing about it**. Everything in [topic 25](../../Production/25-reliability/) becomes necessary.

## What you give up

| In one program | With several |
|---|---|
| a transaction | [sagas and outboxes](../../Production/24-background-jobs-and-queues/04-saving-and-telling.md) |
| a join | several calls, or copies of the data |
| rename a function, and the compiler finds every use | [versions, and two deploys](../../Operations/28-docker-cicd-deployment/04-releasing-safely.md) |
| one log, one stack trace | [traces](../../Operations/29-observability/03-traces.md) |
| start one program | start fifteen |

## What you get

- **Teams deploy without waiting for each other.** This is the main reason.
- **Separate scaling.** Video processing needs 50 machines, and login needs 2.
- **Separate failure**, if you build it that way. Otherwise you get more ways to fail together.
- **Different tools** where they're really needed, such as Python for machine learning.
- **Stronger walls** around something sensitive, such as card data.

A useful rule of thumb: if one team can look after the whole thing, keep it whole. Many companies do well with 3 to 5 larger services, and never need 50.

## The worst of both

A **distributed monolith** has all the costs and none of the benefits. You have one if:

- services must be deployed together, or in a certain order
- a change to one feature touches four repositories
- several services use **the same database tables**
- one that's down takes the others with it

The shared database is the usual reason. It looks practical, but now nobody can change a table without asking everybody.

**Each service owns its data.** Others ask through its API, or keep their own copy, which is updated through events.

## How to take something out

Rewriting everything at once nearly always fails, because the old system keeps changing while you build the new one. Do it piece by piece, like a **strangler fig** that slowly grows around a tree:

1. Give it clear walls **inside** the monolith first. If you can't do that, splitting it won't help.
2. Separate its tables. No more joins across the line.
3. Put something in front that can send requests to either side.
4. Build the new service, and send it a copy of the traffic. Compare the answers.
5. Move 1% over, then more, then everything.
6. **Delete the old code.** Many teams never get here, and keep two systems forever.

Step 5, halfway there:

```mermaid
flowchart LR
  u["requests"] --> f{{"switch"}}
  f -->|"99%"| m["the monolith<br/>email code still inside"]
  f -->|"1%, then more"| n["the new email service"]
  m --- dm[("its tables")]
  n --- dn[("its own tables")]
  class n good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

Start with something at the edge, such as sending email. Not with the heart of the system.

## Questions before you split

1. Which problem do we have **today** that this solves?
2. Would a module do?
3. Who will be on call for it?
4. What do the others do when it's down?
5. Do we have automated deploys, traces and tests? If not, get those first.

## In an interview

*"Monolith or microservices?"* isn't a trick question, but it's a test for fashion. A good answer:

> "I'd start with one program with clear modules, because we don't know the boundaries yet. I'd split something out when there's a concrete reason: a team that keeps being blocked, a part that has to scale differently, or a security boundary. And I'd be aware that I give up transactions, so I'd need an outbox and idempotent consumers."

## Cheat sheet

```
reason to split     teams block each other · different scaling · security
not a reason        "it's modern", "it's clean"
the price           no transactions, no joins, partial failure, versions
never               two services on one set of tables
how                 walls inside → own tables → piece by piece → delete the old
```

---

[← 01. One program, clear rooms](./01-one-program-clear-rooms.md) · [31 index](./README.md) · **Next:** [03. Talking through events](./03-talking-through-events.md) →
