# 29. Observability

> A customer writes: "It didn't work yesterday afternoon." Can you find out what happened, without adding a `console.log` and waiting for it to happen again?

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Logs you can search](./01-logs-you-can-search.md) | how to find one failed request among millions |
| 02 | [Metrics](./02-metrics.md) | why the average lies, and what to measure |
| 03 | [Traces](./03-traces.md) | where the time went, across services |
| 04 | [Alerts and being on call](./04-alerts-and-being-on-call.md) | waking people up only when it matters |

The three kinds of information answer different questions:

| | Answers | Like |
|---|---|---|
| **Metrics** | is something wrong, and since when? | the warning light in a car |
| **Traces** | where is it wrong? | the mechanic's diagram |
| **Logs** | what exactly happened? | the logbook |

You usually go through them in that order.

## Try it

In [`examples/`](./examples/), with Node 22 or newer and nothing to install:

```bash
node find-it.mjs       # 300 orders, one failure, one slow one: find them
node metrics.mjs       # why the average lies
```

[`observe.mjs`](./examples/observe.mjs) has small versions of all three, about 80 lines together. They're there to show how it works. For real projects, use OpenTelemetry.

> **Verification:** all output in this topic came from these files, on Node 26.

---

[← Operations](../README.md) · **Next:** [01. Logs you can search](./01-logs-you-can-search.md) →
