# 31. Architecture

> Architecture is the set of decisions that are expensive to change later. Good architecture makes that list short.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [One program, clear rooms](./01-one-program-clear-rooms.md) | why to start with a monolith, and how to keep it tidy |
| 02 | [Splitting it up](./02-splitting-it-up.md) | what microservices give you, and what they really cost |
| 03 | [Talking through events](./03-talking-through-events.md) | events, commands, CQRS and event sourcing, in plain words |
| 04 | [Inside one service](./04-inside-one-service.md) | layers, and code that doesn't depend on the framework |

## Try it

In [`examples/`](./examples/), with Node 22 or newer and nothing to install:

```bash
node boundaries.mjs shop      # checks that modules only use each other's front door
node network.mjs              # a function call against a network call
```

> **Verification:** the output in these notes came from these files, on Node 26. Advice about teams and companies is judgement, and labelled as such.

---

[← System Design](../README.md) · **Next:** [01. One program, clear rooms](./01-one-program-clear-rooms.md) →
