# 02. WebSockets for Real

> A chat app is twenty lines of code. A chat app that still works on Monday is a different project.

> **Verification:** output from [`examples/websocket.mjs`](./examples/websocket.mjs) on Node 26. It's a tiny server written by hand, for learning. The parts about several servers weren't
> run.

## What it is

It begins as a normal HTTP request that asks to change the subject:

```
GET /chat HTTP/1.1
Connection: Upgrade
Upgrade: websocket
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==

HTTP/1.1 101 Switching Protocols
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

After that, no more HTTP: no headers, no status codes, no paths. Just small packages in both directions, each with a byte for the kind and a byte or more for the length. The example does this
in about 30 lines:

```
alan received: hello, both of you
ada  received: hello, both of you
```

Reading it once takes away the magic. **In real projects, use a library:** `ws` or Socket.IO (Node.js), `websockets` or FastAPI (Python), `coder/websocket` (Go), Spring WebSocket (Java),
SignalR (C#).

## The connection that's open and dead

A phone goes into a lift. It doesn't say goodbye. It can't. Your server sees an open connection, and may go on seeing it for a very long time:

```
connected: 3 (one of them is a phone with no signal)
after two checks: 2
```

The cure is a **heartbeat**. Every 30 seconds the server sends a *ping*. A living client answers *pong* by itself. Whoever hasn't answered by the next round is disconnected:

```js
for (const client of rooms) {
  if (!client.alive) { client.socket.destroy(); continue; }
  client.alive = false;
  client.socket.write(frame(PING));
}
```

Without it, your list of "online" people grows forever, and so does your memory. The browser side needs one as well, since browsers can't send pings from JavaScript. Send a small message of your own, and
reconnect if nothing comes back.

## Who's calling?

**CORS doesn't cover WebSockets.** Any website can open one to your server, and the browser adds your user's cookies. So check the `Origin` header yourself:

```
a page on evil.example tries to connect: 403
```

**Logging in.** The browser's `WebSocket` can't send an `Authorization` header. Use one of these:

- the normal session cookie, together with the `Origin` check
- a ticket: fetch one with a normal request, valid for 30 seconds and one use, and put it in the address
- the token as the first message. Disconnect whoever doesn't send it within a few seconds

Don't put a long-lived token in the address, because addresses end up in logs.

**And check every message.** Being connected doesn't mean being allowed into every room. Also, somebody whose account was blocked an hour ago is **still connected**. Check again now and then, or close their
connections when you block them.

## More than one server

Ada is connected to server 1 and Alan to server 2. Ada's message never reaches Alan, because server 1 doesn't know him.

```
Ada → server 1 → Redis pub/sub (or NATS, Kafka) → server 2 → Alan
```

Each server passes on every message, and delivers what arrives to its own people.

Two more changes compared with normal HTTP:

- **Load stays uneven.** A new server gets no old connections. Balance by the number of connections, and close very old ones now and then.
- **A deploy disconnects everybody.** They all come back at once. Close connections in small groups, and let clients wait a **random** time before reconnecting
  ([why](../../Production/25-reliability/02-retries.md)).

## Too fast for the client

You send 1,000 updates a second, and one phone can handle 50. The rest pile up **in your server's memory**, and one slow phone can use it all up.

Look at how much is waiting (`ws.bufferedAmount` in Node), and choose: skip updates (fine for a stock price), send only the newest state, or disconnect.

And limit the other direction: the size of a message, and messages per second.

## Messages need a plan

There are no paths or status codes, so you design them yourself:

```json
{ "type": "chat.send", "id": "c-17", "room": 5, "text": "hi" }
{ "type": "ack", "id": "c-17", "messageId": 9012 }
```

- `type` says what it is. Ignore the ones you don't know, so old and new clients can live together.
- `id` comes from the client. The answer refers to it, and it catches **repeats** after a reconnect.
- `messageId` is a number that goes up. After reconnecting: "give me everything after 9012".

**A sent message isn't a received one.** WebSocket keeps order while the connection lives, but whatever was on its way when it broke is gone. Save first, then send.

## Or let someone else do it

Holding hundreds of thousands of connections is a job in itself. Pusher, Ably, Supabase Realtime, AWS API Gateway and Cloudflare Durable Objects do it for you. Your backend then just says "send this to room 5".

## Cheat sheet

```
heartbeat        ping every 30 s, drop whoever doesn't answer
strangers        check Origin: CORS doesn't help you here
login            cookie, one-time ticket, or first message
every message    check permission, size and speed
several servers  pub/sub between them
slow clients     watch the waiting data: skip or disconnect
reconnect        random wait, then "everything after id N"
```

---

[← 01. Telling the browser something](./01-telling-the-browser-something.md) · [26 index](./README.md) · **Next:** [03. Webhooks](./03-webhooks.md) →
