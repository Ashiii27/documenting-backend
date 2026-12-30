# 01. Logs You Can Search

> "How do you find one failed request among millions?" By giving each one a name, and writing that name on every line.

> **Verification:** output from [`examples/find-it.mjs`](./examples/find-it.mjs) on Node 26.

## The log that doesn't help

300 orders went through two services, 30 at a time. One failed. This is what `console.log` gives you around the error:

```
charging card
order done
Error: currency missing
order done
order done
```

Which order? Which customer? The lines around it belong to **other people**. On your laptop, with one request at a time, this log looked perfectly fine.

## The log that does

The same run, the same number of lines, filtered by one id:

```
{"level":"info","service":"shop","message":"new order","order":217,"customer":17}
{"level":"info","service":"payments","message":"charging card","order":217,"cardNumber":"[hidden]"}
{"level":"error","service":"payments","message":"bank refused","order":217,"reason":"currency missing"}
{"level":"error","service":"shop","message":"request failed","route":"POST /orders/:id","error":"payments answered 502"}
```

The whole story, across two services, in order. Two things make it possible.

### 1. Lines a computer can read

```js
log.info(`Order ${id} by ${customer} failed: ${err}`);            // ❌ a sentence
log.error('order failed', { order: id, customer, error: err });   // ✅ fields
```

With JSON you can ask real questions: *all errors for customer 17 since Tuesday*, or *how many refusals per reason*. With sentences, you're guessing at patterns.

Keep the message **always the same**, and put what changes in the fields. Then you can count it.

### 2. One id per request

The first service makes up an id. Every line has it, and it's passed on to the next service in a header:

```
traceparent: 00-dac68c7e…-b7ad6b7169203331-01
```

You don't want to hand that id to every function. Each language has a way to carry something along with a request:

| Language | How |
|---|---|
| Node.js | `AsyncLocalStorage` |
| Python | `contextvars` |
| Go | `context.Context` (you do pass it, on purpose) |
| Java | MDC in SLF4J (careful when you switch threads) |
| C# | `ILogger.BeginScope`, `Activity` |

Also **send the id to the user**, in a header and on the error page: "Something went wrong. Code: dac68c7e". When they write to support, you find it in seconds.

## What to write down

**One good line per request** is worth more than twenty small ones. At the end, write a single line with everything you know:

```json
{"message":"request","route":"POST /orders/:id","status":201,"ms":84,"customer":17,"items":3,"dbQueries":5,"cache":"miss","version":"3f9a1c2"}
```

With this you can ask questions you hadn't thought of beforehand: "are the slow ones all on the new version?"

| Level | For | Someone should |
|---|---|---|
| `error` | something failed that shouldn't have | look at it |
| `warn` | strange, but we coped | look if there are many |
| `info` | normal events that matter | nothing |
| `debug` | details, off in production | nothing |

A customer typing a wrong password isn't an `error`. If normal things are errors, nobody reads the errors.

## What never to write down

Passwords, tokens, card numbers, cookies, `Authorization` headers, whole request bodies. Logs are copied to many places, kept for long, and read by many people.

```js
const HIDE = /password|token|secret|authorization|card/i;
```

The example hides fields by name in **one place**, so nobody has to remember. Better still, list the fields that are **allowed**.

Personal data in logs also falls under privacy law. Write the customer's id, not their name and email. Then deleting the customer is enough.

## Practical matters

- **Write to standard output**, one line each. The platform collects them.
- **Use UTC**, with milliseconds.
- **Use a logging library** (pino, structlog, `log/slog` in Go, Logback, Serilog). `console.log` can slow a busy Node server down.
- **Log an error once.** If every layer logs it and throws it on, one problem looks like five.
- **Keep the original error**, including its cause and stack. `throw new Error('failed', { cause: err })`.
- **Logs cost money**, often more than the servers. Keep every error, and a part of the normal ones. Throw them out after 30 days or so.

## Cheat sheet

```
format      JSON, fixed message, facts in fields
id          one per request, on every line, passed on, shown to the user
one line    per request at the end, with everything you know
never       passwords, tokens, cards, whole bodies
level       error = someone should look
```

---

[29 index](./README.md) · **Next:** [02. Metrics](./02-metrics.md) →
