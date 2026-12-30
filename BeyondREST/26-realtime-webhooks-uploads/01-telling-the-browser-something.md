# 01. Telling the Browser Something

> HTTP is polite: the server only speaks when spoken to. Here are three ways around that, from simple to powerful.

> **Verification:** output from [`examples/sse.mjs`](./examples/sse.mjs) on Node 26.

## Three ways

**Polling.** The browser asks every few seconds: "anything new?"

**Server-sent events (SSE).** The browser asks once, and the server never finishes answering. It adds a line whenever something happens.

**WebSocket.** The connection stops being HTTP and becomes a phone line. Both sides talk whenever they like.

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  rect rgba(128, 128, 128, 0.15)
    Note over B,S: Polling
    B->>S: anything new?
    S-->>B: no
    B->>S: anything new?
    S-->>B: yes, this
  end
  rect rgba(128, 128, 128, 0.15)
    Note over B,S: Server-sent events
    B->>S: tell me what happens
    S-->>B: this
    S-->>B: and this
  end
  rect rgba(128, 128, 128, 0.15)
    Note over B,S: WebSocket
    B->>S: hello
    S->>B: hello
    S->>B: news!
    B->>S: thanks
  end
```

| | Polling | SSE | WebSocket |
|---|---|---|---|
| Direction | the browser asks | server → browser | both ways |
| It's still ordinary HTTP | yes | yes | no |
| Reconnects by itself | not needed | **yes** | no, you write that |
| Catches up on what it missed | you do it | **built in** | no, you write that |
| Data | anything | text | text and bytes |
| Good for | "is my export ready?" | notifications, progress, live scores, AI answers | chat, games, editing together |

**Start at the left, and move right only when you need to.** Asking every 10 seconds is boring, and it survives restarts, proxies and bad networks. For many
features it's all you need. With an [ETag](../../Production/23-caching/02-the-cache-in-http.md), most answers are nearly free.

People often jump to WebSockets for something that only goes one way. SSE does that with a tenth of the trouble. It's how AI chat products show their answers word by word.

## What SSE looks like

It's just text, with an empty line after each event:

```
HTTP/1.1 200 OK
Content-Type: text/event-stream

id: 1
data: "order received"

id: 2
data: "being packed"
```

In the browser, this is all of it:

```js
const events = new EventSource('/events');
events.onmessage = (event) => show(JSON.parse(event.data));
```

## Missing nothing

A phone loses its connection for a moment. That's normal, and it's the part that demos skip:

```
phone got event 1: "order received"
phone got event 2: "being packed"
--- the train enters a tunnel ---
--- back online, and asking for everything after event 2 ---
phone got event 3: "handed to the courier"
phone got event 4: "out for delivery"
phone got event 5: "delivered"
```

Events 3 and 4 happened while the phone was away. When it reconnects, a browser automatically sends `Last-Event-ID: 2`, and the server sends what came after:

```js
const last = Number(req.headers['last-event-id'] ?? history.length);
for (const event of history.slice(last)) send(res, event);
```

So the server has to **keep** the events for a while, in a table or a Redis stream.

Whatever you use, plan for this. A real-time message can always get lost. Treat it as a hint that something changed, and make sure the page can always fetch **the real state** with a
normal request.

## Making SSE work outside your laptop

- **Proxies collect answers before passing them on**, so events arrive in clumps or never. In nginx, set `proxy_buffering off`, or send `X-Accel-Buffering: no`.
- **Silent connections get cut**, often after 60 seconds. Send a comment (`: still here`) every 15 seconds.
- **Compression** can hold events back too. Turn it off for this route.
- **With HTTP/1.1, a browser opens only 6 connections to a site.** Six tabs with SSE, and the seventh won't load at all. With HTTP/2 this isn't a problem.
- **`EventSource` can't send an `Authorization` header.** Use a cookie, or read the stream with `fetch`, as the example does.
- **When a million browsers reconnect at the same moment** after a deploy, you've attacked yourself. The server can send `retry: 5000` to set the wait. Vary it a little per client.

## Cheat sheet

```
every few seconds is fine       polling (+ ETag)
server → browser                SSE: text/event-stream, id + data + empty line
both ways, very fast            WebSocket
always                          keep recent events; let the page fetch the real state
SSE in production               no buffering · a sign of life every 15 s · HTTP/2
```

---

[26 index](./README.md) · **Next:** [02. WebSockets for real](./02-websockets-for-real.md) →
