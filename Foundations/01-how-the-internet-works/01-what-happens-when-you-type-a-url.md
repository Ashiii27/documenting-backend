# What Happens When You Type a URL

> You press Enter, and half a second later there's a page. In between, your computer has asked for directions, shaken
> hands twice, checked an ID card, and only then asked its question.

> **Verification:** the times and the raw request below were captured with curl 8.24, against `https://example.com` and
> [`examples/raw.mjs`](./examples/raw.mjs). `api.example.com` in the explanations is a made-up name.

It's also the most popular interview question about the web, because one question touches everything. The short answer
takes a minute. This note is the long one.

We'll follow this address: `https://api.example.com:443/users/42?tab=posts#top`

Here is the whole trip. The numbers match the steps below.

```mermaid
sequenceDiagram
  participant B as Browser
  participant D as DNS
  participant S as Server
  Note over B: 0. split the URL into parts<br/>1. already in the cache?
  B->>D: 2. where is api.example.com?
  D-->>B: 203.0.113.10
  B->>S: 3. TCP: can we talk?
  S-->>B: yes
  B->>S: 4. TLS: prove who you are
  S-->>B: certificate, then everything is encrypted
  B->>S: 5. GET /users/42?tab=posts
  Note over S: 6. proxy, app, database
  S-->>B: 7. 200 OK and the data
  Note over B: 8. read it and draw the page
```

## Step 0: Take the URL apart

A URL looks like one thing, and it's really six:

| Part | Value | Meaning |
|------|-------|---------|
| Scheme | `https` | Which protocol to speak; also implies default port 443 |
| Host | `api.example.com` | Name that must be resolved to an IP |
| Port | `443` | Explicit here, but often omitted and defaulted by scheme |
| Path | `/users/42` | The resource identifier, interpreted by the *server* |
| Query | `?tab=posts` | Parameters, interpreted by the *application* |
| Fragment | `#top` | **never sent to the server**; the browser keeps it |

Two things people get wrong here:

- **Everything after `#` stays in the browser.** The server never sees it, so you'll never find it in a server log.
- **The path isn't a file.** There's no folder called `users` with a file `42` in it. The server decides what `/users/42`
  means.

## Step 1: Do I have it already?

The quickest request is the one you don't send. So the browser looks at home first:

- **The HTTP cache.** Did we fetch this a moment ago, and did the server say we may keep it? Then we're finished.
  ([More on this](../../Production/23-caching/02-the-cache-in-http.md))
- **A service worker.** Some sites install a small script that can answer by itself, even without a network.
- **The HTTPS-only list.** If the site once said "always use HTTPS with me" (a header called `Strict-Transport-Security`,
  or HSTS), the browser changes `http://` to `https://` by itself, before anything is sent.

## Step 2: Find the address (DNS)

Computers don't find each other by name. They need a number, such as `203.0.113.10`. **DNS** is the address book of the
internet: you give it a name, and it gives you the number.

The answer is remembered in several places, so most of the time this takes no time at all.
[Note 05](./05-ip-addresses-ports-dns.md) shows who gets asked when nobody remembers.

If this step fails you get `ERR_NAME_NOT_RESOLVED` / `NXDOMAIN`. The connection
is never even attempted, so nothing appears in the server's log either.

## Step 3: Shake hands (TCP)

Now the browser calls that address. Before anybody says anything useful, both sides check that they can hear each other.
That's the **three-way handshake**:

```mermaid
sequenceDiagram
  participant C as Browser
  participant S as Server
  C->>S: SYN: can you hear me?
  S-->>C: SYN + ACK: yes. Can you hear me?
  C->>S: ACK: yes
  Note over C,S: connected
```

Both also agree on numbers to count the bytes with. That's how TCP notices later that a piece is missing, and asks for it
again.

**What it costs:** one trip there and back, called a **round trip**, before a single useful byte. From India to a server in
the USA, that's roughly 200 ms, and nothing you write in your code can change it. You can only avoid it: keep connections
open and use them again, or put servers closer to people (a **CDN** does that).

**What can break here** are two errors that look alike and mean very different things:

- **Refused**, at once: the computer is there, but no program is listening on that port. Did your app crash?
- **Timed out**, after a long wait: nobody answers at all. Usually a firewall throws your packets away without a word.

**For later:** a name can have an old-style address (IPv4) and a new one (IPv6). Browsers try both at nearly the same time
and take whichever answers first. This trick is really called *Happy Eyeballs*.

## Step 4: Check the ID card (TLS)

Only for `https`. Two things have to be settled before anything private is said: **is this really api.example.com?** and
**which secret key do we use from now on?**

```mermaid
sequenceDiagram
  participant C as Browser
  participant S as Server
  C->>S: hello, I'm looking for api.example.com, and here's my half of a key
  S-->>C: here's my half, and my certificate
  Note over C: is it signed by someone I trust?<br/>for this name? still valid?
  C->>S: all good
  Note over C,S: from here on, everything is encrypted
```

A **certificate** is an ID card for a website. A company that your computer already trusts has signed it. The browser
checks three things: the signature, the name, and the date. If one is wrong, you get the big red warning.

**What it costs:** one more round trip with today's version (TLS 1.3), and two with the older 1.2.

**For later:**

- The slow kind of encryption (with a public and a private key) is only used to agree on a key. After that, a much faster
  kind does the work.
- The **name** of the site is still sent openly in the first message, so that one server can hold certificates for many
  sites. This is called SNI. Your Wi-Fi café can't see *what* you read, but it can see *where*.
- HTTP/3 does steps 3 and 4 together, in a single round trip.

## Step 5: Ask the question (HTTP)

Now, finally, the request itself. It's just text. This is what arrives at a server, exactly as it came
([`raw.mjs`](./examples/raw.mjs) prints it):

```
$ curl -H 'Content-Type: application/json' -d '{"tab":"posts","x":1}' 'http://127.0.0.1:8099/users/42?tab=posts#top'

POST /users/42?tab=posts HTTP/1.1\r\n
Host: 127.0.0.1:8099\r\n
User-Agent: curl/8.24.0\r\n
Accept: */*\r\n
Content-Type: application/json\r\n
Content-Length: 21\r\n
\r\n
{"tab":"posts","x":1}
```

Look for three things:

- **`#top` is gone.** curl kept it, just as a browser would.
- **`Host` repeats the name**, because one server may look after hundreds of websites.
- **The empty line** in the middle. It means "that was all about the message, now comes the message".

`\r\n` is the line ending. Normally you don't see it.

## Step 6: The server gets to work

This is the part you'll write. A request usually passes through several hands:

```mermaid
flowchart TD
  lb["load balancer: picks a server, and TLS usually ends here"] --> app["your app: which code belongs to GET /users/42?"]
  app --> mw["middleware: log it, count it, who is this?"]
  mw --> h["your function: may they see it? what do we need?"]
  h --> db[("database or cache")]
  db --> ser["turn it into JSON, choose a status code"]
```

**When a page is slow, it's nearly always here**, and not in the network: a query without an
[index](../../Database/22-databases-in-depth/01-indexes-and-query-plans.md), or fifty queries where one would do.

## Step 7: The answer

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: private, max-age=60
ETag: "a1b2c3"
Content-Length: 36

{"id":42,"name":"Ada","tab":"posts"}
```

It has the same form: a first line, some headers, an empty line, and the content. `200` means it worked.
[Note 06](./06-status-codes.md) is about the others.

## Step 8: Draw the page

The browser looks at `Content-Type` to find out what it got. For HTML, it reads the page and finds more addresses: styles,
scripts, pictures. **Each of those goes through the same steps.** That's why one page is often a hundred requests. Then the
scripts run, and ask for even more.

The connection stays open for a while, so the next requests can skip steps 2, 3 and 4.

## Where did the time go?

Two requests to `example.com`, measured one after the other over the same connection:

```mermaid
gantt
  dateFormat x
  axisFormat %L
  section First
  DNS, 95 ms : 0, 95
  TCP, 10 ms : 95, 105
  TLS, 264 ms : 105, 369
  question and answer, 85 ms : 369, 454
  section Second
  question and answer, 91 ms : 0, 91
```

(The numbers along the bottom are milliseconds.)

**454 ms, and 91 ms.** The first time, more than three quarters of it was getting ready to talk. This one picture explains a
lot of backend advice: keep connections open, use a pool for the database, and don't make ten small requests where one would do.

## Try it yourself

```bash
# 1. Look up the address
dig +short example.com

# 2. See each step: the address, the certificate, what was sent (>) and what came back (<)
curl -v https://example.com/ -o /dev/null

# 3. Measure each step. The times count from the start, so subtract to get one step
curl -s -o /dev/null https://example.com/ \
  -w 'DNS %{time_namelookup}  TCP %{time_connect}  TLS %{time_appconnect}  first byte %{time_starttransfer}  total %{time_total}\n'

# 4. Write the request by hand, with no browser and no curl
printf 'GET / HTTP/1.1\r\nHost: example.com\r\nConnection: close\r\n\r\n' | nc example.com 80
```

And open your browser's developer tools (F12), choose **Network**, load a page, and click on any line. Under **Timing**
you'll find the same steps.

Number 3 is worth keeping. When somebody says "it's slow", it tells you in a second whether to look at the name, the
network or the code.

## What went wrong, and in which step?

| You see | Step | Usually because |
|---------|------|--------------|
| `ERR_NAME_NOT_RESOLVED` | 2 | Typo, missing record, DNS outage |
| `ERR_CONNECTION_REFUSED` | 3 | Nothing listening / wrong port / app down |
| `ERR_CONNECTION_TIMED_OUT` | 3 | Firewall dropping packets silently |
| `ERR_CERT_*` | 4 | Expired cert, wrong hostname, incomplete chain |
| `ERR_SSL_PROTOCOL_ERROR` | 4 | Speaking HTTP to a TLS port |
| `301`/`308` redirect loop | 5/7 | Redirect config, proxy header mismatch |
| `502` / `504` | 6 | your app crashed / is too slow |
| Fast load, stale data | 1 | Aggressive caching |

## In an interview

Tell it as a story, in this order, and stop where they get curious: address → cache → DNS → TCP → TLS → request → server
and database → answer → drawing the page. Two things show that you've really done this:

- **What it costs:** "TCP and TLS are each a round trip, so we keep connections open."
- **What breaks:** "Refused means nobody is listening. A timeout usually means a firewall."

## Cheat sheet

```
URL          scheme://host:port/path?query#fragment      the fragment never leaves the browser
before HTTP  DNS (where?) → TCP (can you hear me?) → TLS (who are you?)
refused      the computer is there, the program isn't
timeout      nobody answers: firewall, or the wrong address
slow         nearly always step 6: your code and its queries
reuse        a second request on the same connection skips steps 2, 3 and 4
```

---

[01 index](./README.md) · **Next:** [02. Client and server](./02-client-server-model.md) →
