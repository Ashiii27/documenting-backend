# 26. Real-time, Webhooks and Uploads

> Three things that don't fit "ask, and get an answer": news that arrives by itself, other companies calling you, and
> files too big to hold.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Telling the browser something](./01-telling-the-browser-something.md) | asking again and again, server-sent events, or WebSockets? |
| 02 | [WebSockets for real](./02-websockets-for-real.md) | dead connections, strangers, and more than one server |
| 03 | [Webhooks](./03-webhooks.md) | receiving them safely, and sending them well |
| 04 | [File uploads](./04-file-uploads.md) | memory, limits, disguised files, and uploading straight to storage |

## Try it

In [`examples/`](./examples/), with Node 22.13 or newer and nothing to install:

```bash
node sse.mjs                      # a phone goes through a tunnel and misses nothing
node websocket.mjs                # a WebSocket server written by hand
node webhooks.mjs                 # real, forged, old and repeated messages
node --expose-gc uploads.mjs      # three 90 MB files at once
```

> **Verification:** all output in this topic came from these files, on Node 26.

## Prerequisites

- [HTTP basics](../../Foundations/01-how-the-internet-works/03-http-https-basics.md)
- [Idempotency](../../Production/25-reliability/03-idempotency.md), for webhooks

---

[← Beyond REST](../README.md) · **Next:** [01. Telling the browser something](./01-telling-the-browser-something.md) →
