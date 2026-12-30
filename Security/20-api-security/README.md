# 20. API Security

> An attacker doesn't use your API the way you imagined. This topic is about looking at your own code
> through their eyes.

Nearly every hole in this topic has one cause: **something a stranger sent was treated as an
instruction when it should have been treated as data.**

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Injection](./01-injection.md) | SQL, commands, file paths, regular expressions and objects |
| 02 | [When your server makes requests](./02-when-your-server-makes-requests.md) | why "enter a URL" is a dangerous field |
| 03 | [The browser's rules](./03-the-browsers-rules.md) | CORS, XSS and security headers |
| 04 | [Limits and abuse](./04-limits-and-abuse.md) | rate limiting, huge requests, bots and bills |
| 05 | [Secrets and dependencies](./05-secrets-and-dependencies.md) | keys, updates, and other people's code |
| 06 | [Thinking like an attacker](./06-thinking-like-an-attacker.md) | a method, a checklist, and what to do when it goes wrong |

## Try it

[`examples/holes.mjs`](./examples/holes.mjs) runs seven attacks, each against careless code and then
against safe code. Everything stays on your own machine and nothing needs installing:

```bash
cd examples
node holes.mjs          # Node 22.13 or newer
python3 holes.py        # the same ideas in Python
node ratelimit.mjs
```

> **Verification:** all output in this topic came from these files, on Node 26 and Python 3.14.

Only use what you learn on systems you own or have written permission to test.

## Prerequisites

- [Authentication and authorization](../19-authentication-and-authorization/). The most common API
  hole, reading someone else's data, is covered there.

---

[← Security](../README.md) · **Next:** [01. Injection](./01-injection.md) →
