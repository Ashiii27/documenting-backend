# 03. Traces

> "The checkout is slow." A trace shows you where the time went, like a receipt.

> **Verification:** output from [`examples/find-it.mjs`](./examples/find-it.mjs) on Node 26.

## A picture of one request

Half of all orders took less than 45 ms. This one took 151:

```
shop: POST /orders/:id               ████████████████████████████████████████    151 ms
  shop: load the cart                ██████████████████████████████████          128 ms
    shop: SELECT product             ███                                          12 ms
    shop: SELECT product                ███                                       11 ms
    shop: SELECT product                   ███                                    10 ms
    shop: SELECT product                      ███                                 12 ms
    …eight more…
  shop: pay                                                            ██████     23 ms
    payments: POST /charge/:id                                         █████      21 ms
      payments: bank                                                   █████      20 ms
```

You don't need to know the code to see it. The bank isn't slow. Somebody loads products **one by one, in a loop**. It should be a single query.

No log line would have told you, since each query was quick. No metric either.

### Shapes to look for

| Shape | Meaning |
|---|---|
| A staircase of many small steps | a query in a loop (N+1), or calls that could run side by side |
| One long bar | this is the slow thing |
| A gap with nothing in it | waiting for something you don't measure: a free connection, a lock, the processor |
| A long bar, repeated | a timeout and a retry |

The gap is the one people miss. **Empty time is information.**

## How it works

Each piece of work is a **span**: a name, a start, an end, and the id of its **parent**. All spans with the same **trace id** make one picture.

To follow a request into the next service, the ids go along in a standard header:

```
traceparent: 00-dac68c7e…-b7ad6b7169203331-01
              │     │              │         └ keep this trace?
              │     │              └ the caller's span: my parent
              │     └ the trace
              └ version
```

The other service continues the same trace, in whatever language it's written.

It has to be passed on **everywhere**, and it breaks most often at queues. Put it into the job, and the worker can carry on. Then you see that an email arrived four minutes later because the queue was full.

## Use OpenTelemetry

**OpenTelemetry** is the standard that nearly everyone has agreed on. You add it to your app, and it creates spans for HTTP, database calls and queues **by itself**:

| Language | Start here |
|---|---|
| Node.js | `@opentelemetry/auto-instrumentations-node` |
| Python | the `opentelemetry-instrument` command |
| Go | `otelhttp`, `otelpgx` and others. You add these by hand |
| Java | the Java agent: one option when starting, no code |
| C# | mostly built in. `AddOpenTelemetry()` |

Send the result to whatever you like: Jaeger or Grafana Tempo if you run it yourself, or Datadog, Honeycomb and many others. You can change later without touching your code.

Then add a few of your own, around things that matter to **your** business, and attach facts to them: number of items, type of customer, which flag was on.

## Which ones to keep

Keeping everything is expensive.

- **Decide at the start** (head sampling): keep 5% of all traces. It's simple, and you'll probably lose the one with the error.
- **Decide at the end** (tail sampling): keep all the failed and slow ones, and 1% of the rest. That's what you want, but it needs a collector that holds on to them for a moment.

## Everything together

```
an alert      checkout: p99 above 2 seconds since 14:05
a graph       only on version 3f9a1c2, deployed at 14:03
a trace       12 queries in a row, in "load the cart"
the logs      for that trace: a cart with 12 products
the fix       one query. And go back to the previous version first
```

Five minutes, without adding any code. That's the goal of this topic.

## Pitfalls

- **Ids in span names.** `GET /orders/:id`, not `/orders/81`, or you can't group them.
- **Private data in spans.** SQL text with values in it, or full addresses with tokens.
- **Clocks that differ** between servers make children start before their parents.
- **Installing it and never looking.** Open one trace of a normal request each week. You'll nearly always find something.

## Cheat sheet

```
span          name, start, end, parent
trace         all spans with one id, across services
traceparent   pass it on: HTTP, queues, jobs
staircase     N+1            gap      waiting for something unseen
tool          OpenTelemetry, mostly automatic
keep          all slow and failed, 1% of the others
```

---

[← 02. Metrics](./02-metrics.md) · [29 index](./README.md) · **Next:** [04. Alerts and being on call](./04-alerts-and-being-on-call.md) →
