# Request & Response Cycle

> One question, one answer. The interesting part is everything around it: who keeps the line open, how long you wait, and how you know
> that the answer is complete.

> **Verification:** the two timing lines in section 2 were measured with curl 8.24 against `example.com`. The other times are examples.

**New to this?** Read sections 1, 2, 5 and 9. The rest is **for later**.

## 1. One round

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: open a connection (TCP, TLS)
  C->>S: GET /users/42
  Note over S: find the right code<br/>ask the database<br/>build the answer
  S-->>C: 200 OK, first the headers…
  S-->>C: …then the body
  Note over C,S: keep the line open for the next question
```

### The answer can start before the work is finished

The status and the headers go first. The body may come in pieces, while your code is still working. That's **streaming**, and you've seen it: an AI chat that writes
word by word, or a big export that starts downloading at once.

There's a catch that courses rarely mention. **Once the first byte is out, you can't change the status any more.** If something breaks halfway, the client has already
been told `200`. All you can do is cut the connection, so that it notices the answer is incomplete.

It also means there are two different times: the **first byte** (how long the server thought) and the **total** (how long the sending took).

## 2. Connection lifecycle

Opening a connection is expensive, so everybody tries to use it again. The same address, asked twice over one connection:

```
first request      DNS 95 ms   connected 104 ms   TLS ready 369 ms   first byte 453 ms
second request     DNS  0 ms   connected   0 ms   TLS ready   0 ms   first byte  91 ms
```

Five times quicker, for doing nothing. This is called **keep-alive**, and it has been normal since HTTP/1.1.

**You only get it if your code reuses its client.** This is one of the most common mistakes in backends that call other services:

| Language | Reuses connections | Doesn't |
|---|---|---|
| Node.js | `fetch`, always | |
| Python | one `requests.Session()` or `httpx.Client()` for everything | `requests.get()` each time |
| Go | one shared `http.Client`, **and reading the body to the end** | leaving the body unread |
| Java | one shared `HttpClient` | a new one for each call |
| C# | `IHttpClientFactory`, or one shared `HttpClient` | `new HttpClient()` for each call |

In C#, a new one for each call is famous for bringing servers down: closed connections take a while to disappear, and at some point there are no ports left.

With HTTP/1.1, one connection handles one question at a time, so browsers open about six to each site. HTTP/2 and 3 mix many over a single one
([note 03](./03-http-https-basics.md)).

### Two sides, two clocks (the rare 502)

Both sides close a connection that nobody has used for a while. If **your server** gives up first, this can happen:

```mermaid
sequenceDiagram
  participant L as Load balancer (waits 60 s)
  participant A as Your app (waits 5 s)
  L->>A: request 1
  A-->>L: 200
  Note over A: 5 quiet seconds,<br/>so I close the line
  L->>A: request 2, at the same moment
  A--xL: the line is closed
  Note over L: tells the user: 502
```

It hits one request in thousands, never on your laptop, and nothing appears in your app's log. **The rule: your app must wait longer than whatever stands in front of it.**

Node.js closes after only **5 seconds**, and an AWS load balancer waits 60. So behind one, set:

```js
server.keepAliveTimeout = 65_000;   // longer than the load balancer's 60 s
```

## 3. How do you know the message is over? (For later)

The connection stays open, so silence doesn't mean "finished". The sender has to say it:

| Mechanism | Meaning |
|-----------|---------|
| `Content-Length: 36` | exactly 36 **bytes** follow. Not letters: `é` is 2 bytes |
| `Transfer-Encoding: chunked` | it comes in pieces, each with its own length, and a piece of length 0 at the end |
| the connection closes | the old way, and you can't tell "finished" from "broken off" |
| `204` and `304` | there's never a body |

Your framework does this for you. You'll only notice it when it goes wrong: if the length is too **large**, the client waits for bytes that never come. If it's too **small**,
the end is cut off.

It's also behind a serious attack. If a message contains **both** kinds, your proxy may believe one and your app the other. Then an attacker can hide a second request inside the
first. It's called **request smuggling**, and up-to-date servers refuse such messages.

## 4. Many at the same time (For later)

While one request waits for the database, others arrive. Each platform has its own answer:

| Model | Example | Scales by | Risk |
|-------|---------|-----------|------|
| One thread or process for each request | classic Java, PHP, Rails | adding more of them | each needs memory, so there's a limit |
| One thread that never waits (event loop) | Node.js, Nginx, Python `asyncio` | not waiting | one long calculation stops **everybody** ([04/03](../04-nodejs-core/03-blocking-vs-non-blocking.md)) |
| Very light threads | Go, Java 21+ (virtual threads), Elixir | having millions of them | the database still has only 100 places |
| A mixture | several Node or Python processes | one for each processor core | memory isn't shared between them |

Whatever the model, a running request takes up a **place**. If something behind you gets slow, requests stay longer, the places fill up, and new people wait outside. That's how one slow query
takes a whole site down.

## 5. How long do you wait?

Without a limit, forever. And each waiting request holds a place. So give everything a limit, and let the limits get **shorter as you go deeper**:

```mermaid
flowchart LR
  u["user's app<br/>waits 10 s"] --> g["load balancer<br/>waits 8 s"] --> a["your app<br/>waits 5 s in total"]
  a --> d[("database<br/>2 s")]
  a --> p["payment company<br/>3 s"]
```

If it were the other way round, your app would still be working for somebody who gave up long ago.

There are really two limits for each call: a short one for **connecting** (1 second is plenty), and one for **the whole answer**. Not every library gives you both, and several have none
unless you ask. [The timeouts note](../../Production/25-reliability/01-timeouts.md) has the line for each language.

### When the user closes the tab

Your server keeps on working, unless you tell it to stop. For something expensive, listen for it:

| Language | How you find out |
|---|---|
| Node.js | `res.on('close', …)`, and check `res.writableFinished`: false means they left early |
| Python (FastAPI) | `await request.is_disconnected()` |
| Go | `r.Context()` is cancelled. Pass it to the database, and the query stops too |
| C# | `HttpContext.RequestAborted` |

(In Node, older tutorials use `req.on('aborted')`. It's deprecated.)

## 6. "Did it work?" You can't always know

You send a payment, and the connection breaks. Did the request get lost, or only the answer? **From your side, both look exactly the same.**

So programs try again, and the server must be ready for it. Reading twice is harmless. Paying twice isn't. The solution is a number that the client sends along, so that the server recognises the second
try. It's one of the most useful ideas in this course, and it has [its own note](../../Production/25-reliability/03-idempotency.md).

## 7. "Not here, over there"

An answer in the 300s says: ask again at another address. So a redirect is a **second full round**. Three in a row, and the page is noticeably slower. If your links always go through `http://` → `https://` → `www.`,
fix the links.

Be careful with `301` (moved forever): browsers remember it, sometimes for months. While you're trying things out, use `302` or `307`.

## 8. Show your timings (For later)

A header almost nobody knows, and it's a gift for debugging: **`Server-Timing`**. Whatever you put there appears in the browser's Network tab:

```
Server-Timing: db;dur=53, render;dur=12
```

For everything else, give each request an id and write it on every log line. [Topic 29](../../Operations/29-observability/) shows how.

## 9. An example: the slow report

```
$ curl -w '\nDNS:%{time_namelookup} TCP:%{time_connect} TLS:%{time_appconnect} TTFB:%{time_starttransfer} Total:%{time_total}\n' \
    -o /dev/null -s https://api.example.com/reports
DNS:0.003 TCP:0.021 TLS:0.048 TTFB:2.310 Total:2.360
```

Each number counts from the start, so look at the **jumps**. Name, connection and certificate were ready after 48 ms. Then nothing happened until 2,310 ms. The network is fine. **The server was thinking for more than two
seconds**, so look at your code and its queries.

If the first byte had come after 90 ms and the total were 2,360, it would be the opposite: a quick server and a very large answer. Then send less.

One command, and you know where to look.

## Cheat sheet

```
connection     reuse it: 91 ms and not 453
your app       must keep idle connections longer than the load balancer does
streaming      after the first byte, the status can't change
limits         every call has one, and they get shorter as you go deeper
lost answer    looks the same as a lost request: use an idempotency key
curl -w        big jump before the first byte: your code.   After it: too much data
```

## Practice

A page takes 3 seconds. You measure: `DNS 0.004  TCP 0.030  TLS 0.071  first byte 0.120  total 3.050`. Where's the problem, and what would you try first?

<details>
<summary>Answer</summary>

The server answered after 120 ms, so your code is quick. Almost 3 seconds go into **sending** the body. It's too big, or the connection is slow. Look at the size first (`curl -w '%{size_download}'`). Then: switch
on compression, send pages of 50 and not all 20,000 rows, and leave out fields nobody uses.

</details>

---

[← 03. HTTP and HTTPS](./03-http-https-basics.md) · [01 index](./README.md) · **Next:** [05. IP addresses, ports and DNS](./05-ip-addresses-ports-dns.md) →
