# Client vs Server Model

> One side asks, the other side answers. Who does which decides who needs an address, who can be trusted, and what you
> have to worry about.

> **Verification:** the five servers below are in [`examples/`](./examples/). Each was started and asked for `/tea`.

## The idea

Think of a restaurant. Guests come when they like, and ask for things. The kitchen stays in one place, is open all evening, and
waits for orders.

- A **client** starts the conversation. Your browser, a phone app, `curl`.
- A **server** waits, listens, and answers.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  Note over S: waiting…
  C->>S: may I have the menu?
  S-->>C: here it is
  Note over S: waiting…
```

**These are roles, not machines.** Your laptop can be both at once. And your backend plays both every day: it's a server for
the browser, and a client of its database.

## The smallest server there is

Five languages, and in each the same three steps: listen on a port, look at the question, send an answer.

```js
// Node.js
import { createServer } from 'node:http';
createServer((req, res) => {
  res.end(`Hello from Node.js! You asked for ${req.url}\n`);
}).listen(8080);
```

```python
# Python
from http.server import BaseHTTPRequestHandler, HTTPServer

class Hello(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(f"Hello from Python! You asked for {self.path}\n".encode())

HTTPServer(("", 8080), Hello).serve_forever()
```

```go
// Go
http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
	fmt.Fprintf(w, "Hello from Go! You asked for %s\n", r.URL.Path)
})
http.ListenAndServe(":8080", nil)
```

Java and C# are in [`examples/`](./examples/) too. Start one, and be the client from a second terminal:

| Language | Start it |
|---|---|
| Node.js | `node hello.mjs` |
| Python | `python3 hello.py` |
| Go | `go run hello.go` |
| Java 25 | `java Hello.java` |
| C# (.NET 10) | `dotnet run hello.cs` |

```console
$ curl http://localhost:8080/tea
Hello from Go! You asked for /tea
```

Notice what the program does: nothing, until somebody asks. It also doesn't end by itself, as other programs do. That's
what "server" means. Everything else in this course is about what goes between the question and the answer.

> curl can't tell which language answered. The two sides only share the **messages**. That's why a Python service can
> talk to a Go one, and why you can replace one without touching the other.

## What follows from the roles

| | Client | Server |
|---|---|---|
| Address | anywhere, may change | must be **known**, and stay the same |
| Running | when somebody needs it | always |
| How many at once | one person | thousands |
| Firewall and home router | going out is fine | coming in must be allowed |
| Can it be trusted? | **no** | it's yours, so you decide |

That's why you can browse from any café, and yet nobody can reach a server on your laptop without some extra work.

### Never trust the client

This is the most important line of the table. Whoever wrote the client, you don't control it. Anyone can open the developer
tools and change the price, or leave the browser out completely:

```bash
curl -X POST https://shop.example/orders -d '{"product": 7, "price": 0.01}'
```

Hiding a button is good design. It isn't protection. **Every rule that matters is checked on the server.** More on that in
[who may do what](../../Security/19-authentication-and-authorization/04-who-may-do-what.md).

## In real life: a chain of both

When you open a shop's website, your request passes through a row of programs. Each is a server for the one before it, and
a client of the one behind it:

```mermaid
flowchart LR
  b["browser"] --> cdn["CDN<br/>copies near you"] --> lb["load balancer<br/>picks a server"] --> app["your app"]
  app --> db[("database")]
  app --> cache[("Redis")]
  app --> pay["payment company"]
```

So "the server is slow" isn't an answer yet. **Which arrow is slow?** That's the real question, and you'll learn to measure
each one.

## Does the server remember you?

Imagine you call a shop's phone line twice, and get two different people. If the first one kept your order in their head, the
second can't help you.

- **Stateful:** the server keeps something about you in its own memory. Simple, until you have two servers, or restart one.
- **Stateless:** each request brings everything that's needed, or the server looks it up in a shared place.

```mermaid
flowchart TB
  subgraph bad["Remembering in memory"]
    direction LR
    u1["you, 1st request"] --> a1["server A: knows you"]
    u2["you, 2nd request"] --> a2["server B: who are you?"]
  end
  subgraph good["Remembering in a shared place"]
    direction LR
    v1["you, 1st request"] --> b1["server A"] --> r[("Redis or<br/>database")]
    v2["you, 2nd request"] --> b2["server B"] --> r
  end
  bad ~~~ good
```

**The usual answer:** servers that remember nothing, and one shared database that remembers everything. Then you can add a server,
restart one or lose one, and nobody notices.

## Two kinds of go-between

People mix these up all the time. Ask: **whose side is it on?**

- A **forward proxy** stands in front of **clients**, and speaks for them. A company network, a VPN. The website sees the proxy
  and not you.
- A **reverse proxy** stands in front of **servers**, and speaks for them. Nginx, Cloudflare, a load balancer. You see the proxy
  and not the server.

Every go-between can change headers. So behind one, your app sees the **proxy's** IP address as the visitor's, unless you set it up
properly. [Note 05](./05-ip-addresses-ports-dns.md) shows how.

## When the server wants to speak first

It can't. The client always starts. Here's how real products get around that:

| Way | Who starts | You know it from |
|---|---|---|
| Ask again every few seconds | client | "is my file ready?" |
| Server-sent events | client asks once, server keeps talking | live scores, AI answers appearing word by word |
| WebSocket | client opens the line, then both talk | chat, games |
| Webhook | **the other server** calls yours: roles swapped | "this payment went through" |

[Topic 26](../../BeyondREST/26-realtime-webhooks-uploads/) builds all of them.

There's also **peer-to-peer**, where everybody is both at once, as in BitTorrent. Even there, a normal server usually helps people find
each other first.

## Pitfalls

- **Checking only in the browser.** The check on the page is for comfort. The one on the server counts.
- **Calling `localhost` from a phone or a container.** `localhost` always means "this same machine". On a phone, that's the phone.
- **Keeping logins in a variable.** Works with one server, on your laptop. Fails with two.
- **No time limit on calls you make yourself.** As a client of a slow service, you become slow too.
  See [timeouts](../../Production/25-reliability/01-timeouts.md).

## Cheat sheet

```
client          starts, can be anywhere, can't be trusted
server          waits, needs a known address, serves many at once
your backend    both: server for the browser, client of the database
stateless       remember in a shared place, not in the program
forward proxy   on the client's side        reverse proxy   on the server's side
```

---

[← 01. What happens when you type a URL](./01-what-happens-when-you-type-a-url.md) · [01 index](./README.md) · **Next:** [03. HTTP and HTTPS](./03-http-https-basics.md) →
