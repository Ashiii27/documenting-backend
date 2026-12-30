# 13. Calling and Debugging Your API

> You've built an API. Now learn to poke it, break it, and work out what went wrong when
> all you have is "it doesn't work".

A backend has no buttons to click, so you need another way to use it. You also need to
read failures well: "connection refused" and "timeout" look alike to a beginner, and they
point to completely different problems.

This topic isn't only about Express. Everything here works the same for an API written in
any language.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [curl, properly](./01-curl-properly.md) | how to send any request, and the defaults that trip people up |
| 02 | [What each failure means](./02-what-each-failure-means.md) | refused, reset, timeout, cut off: where to look for each one |
| 03 | [API clients](./03-api-clients.md) | Postman, Bruno and `.http` files, and when they beat curl |
| 04 | [A method for debugging](./04-a-method-for-debugging.md) | going from "it's broken" to the exact line |

## Try it yourself

The [`examples/`](./examples/) folder has a server that fails on purpose, and clients in
Node, Python and Go that call it. None of them need any packages installed.

```bash
cd Express/13-calling-and-debugging-your-api/examples
node server.mjs            # leave this running

# in a second terminal, any of these:
node client.mjs
python3 client.py
go run client.go
```

Before you read note 02, guess what each endpoint will do to your client. Then run it and
compare.

## Prerequisites

- [Request/response cycle](../../Foundations/01-how-the-internet-works/04-request-response-cycle.md)
- [Status codes](../../Foundations/01-how-the-internet-works/06-status-codes.md)
- Something to call: the API from [topic 12](../12-restful-api-design/), or the example
  server above

---

[← Express index](../README.md) · **Next:** [01. curl, properly](./01-curl-properly.md) →
