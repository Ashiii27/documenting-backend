# 25. Reliability

> Everything you depend on will be slow or down one day. Reliable systems aren't the ones where nothing breaks. They're the ones where a
> broken part stays a small problem.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Timeouts](./01-timeouts.md) | why slow is worse than broken |
| 02 | [Retries](./02-retries.md) | when trying again helps, and when it finishes you off |
| 03 | [Idempotency](./03-idempotency.md) | the payment worked but the answer was lost: is it safe to retry? |
| 04 | [When something you need is down](./04-when-something-you-need-is-down.md) | circuit breakers, separate limits, and doing less |
| 05 | [How reliable is enough?](./05-how-reliable-is-enough.md) | targets, health checks, practising failure, learning from it |

Rate limiting belongs here as well. It's explained in [limits and abuse](../../Security/20-api-security/04-limits-and-abuse.md).

## Try it

In [`examples/`](./examples/), with Node 22.13 or newer and nothing to install:

```bash
node degrade.mjs          # a service your page needs stops answering
node retries.mjs          # one tap, 27 calls
node idempotency.mjs      # paying twice, and how to stop it
```

> **Verification:** all output in this topic came from these files, on Node 26.

---

[← Production](../README.md) · **Next:** [01. Timeouts](./01-timeouts.md) →
