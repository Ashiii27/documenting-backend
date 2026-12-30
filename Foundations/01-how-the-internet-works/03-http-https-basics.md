# HTTP / HTTPS Basics

> HTTP is a letter with a fixed form: one line that says what you want, some notes about it, an empty line, and the content.
> HTTPS is the same letter in a sealed envelope.

> **Verification:** the redirect table was measured with curl 8.24, Node 26 and Python 3.14. The commands in "Try it yourself" were run
> against `example.com`.

**New to this?** Read sections 1, 2, 3 and 5. The parts marked **For later** will make sense once you've built something.

## 1. What the messages look like

There are only two kinds, and they have the same form.

### Request

```
POST /users/42/notes HTTP/1.1           ← what you want: method, path, version
Host: api.example.com                   ← headers: notes about the message
Accept: application/json                    "please answer in JSON"
Authorization: Bearer eyJhbGciOi…           "this is me"
Content-Type: application/json              "I'm sending JSON"
Content-Length: 21                          "21 bytes of it"
                                        ← empty line: that was all about the message
{"tab":"posts","x":1}                   ← the body: the content itself
```

### Response

```
HTTP/1.1 200 OK                         ← how it went
Content-Type: application/json
Content-Length: 36
Cache-Control: private, max-age=60          "you may keep this for a minute"
                                        ← empty line
{"id":42,"name":"Ada","tab":"posts"}    ← the body
```

Four rules that explain many strange errors:

- **Every line ends with `\r\n`**, two invisible characters. If you copy text from a user into a header, and that text contains them, the user can
  add headers of their own. Good libraries refuse this.
- **Names of headers don't care about capitals.** `content-type` and `Content-Type` are the same. Methods do care: it's `GET`, not `get`.
- **`Host` must be there.** One server often looks after many websites, and this says which one you mean.
- **A `GET` has no body.** The rules don't quite forbid it, but proxies and servers treat it differently, and `fetch` refuses. Put filters in the URL.

### HTTP remembers nothing

Each request stands alone. The server doesn't know that you were there a second ago. That's called **stateless**. "Being logged in" is an illusion:
your browser shows its ticket (a cookie or a token) **with every single request**.

## 2. Methods (verbs)

| Method | Safe | Idempotent | Has body | Typical use |
|--------|------|-----------|----------|-------------|
| `GET` | ✅ | ✅ | no | Read a resource; cacheable |
| `HEAD` | ✅ | ✅ | no | headers only: does it exist, how big is it? |
| `POST` | ❌ | ❌ | yes | Create, or any non-idempotent action |
| `PUT` | ❌ | ✅ | yes | Full replace at a known URI |
| `PATCH` | ❌ | ❌* | yes | Partial update |
| `DELETE` | ❌ | ✅ | rarely | Remove |
| `OPTIONS` | ✅ | ✅ | no | Capabilities; CORS preflight |

Two words in that table are worth learning, because interviews ask for them and real systems depend on them:

- **Safe:** it only looks, and changes nothing. A light switch you look at.
- **Idempotent:** doing it five times is the same as doing it once. An elevator button. That's why a program may simply try a `PUT` or `DELETE` again when the
  network breaks. Trying a `POST` again can order the same thing twice.

`PATCH` depends on what you send. "Set the name to Ada" can be repeated. "Add 1 to the counter" can't. So say "not guaranteed".

**Never change something with a `GET`**, such as `/deleteUser?id=3`. Search engines follow links, chat apps open them for a preview, and browsers load them in
advance. This has emptied real databases.

## 3. Headers you'll meet

Don't learn this list. Skim it, and come back.

### In a request

| Header | Says | More |
|---|---|---|
| `Host` | which website I mean | |
| `Content-Type` | what kind of body I'm **sending** | [request bodies](../../Express/10-routing/04-request-body.md) |
| `Accept` | what kind of answer I'd **like** | |
| `Authorization` | who I am, usually `Bearer …` | [tokens](../../Security/19-authentication-and-authorization/02-sessions-and-tokens.md) |
| `Cookie` | what you gave me last time. The browser adds it by itself | |
| `If-None-Match` | I have this version already. Is there a newer one? | [caching](../../Production/23-caching/02-the-cache-in-http.md) |
| `Origin` | which website this request comes from | [the browser's rules](../../Security/20-api-security/03-the-browsers-rules.md) |
| `User-Agent` | which program I am. Anyone can lie here | |

### In a response

| Header | Says | More |
|---|---|---|
| `Content-Type` | what this is. If it's wrong, `é` turns into `Ã©`, or JSON is shown as text | |
| `Content-Length` | how long the body is | [note 04](./04-request-response-cycle.md) |
| `Cache-Control` | who may keep this, and how long | [caching](../../Production/23-caching/02-the-cache-in-http.md) |
| `Set-Cookie` | keep this, and show it to me every time | [staying logged in](../../Security/19-authentication-and-authorization/03-staying-logged-in.md) |
| `Location` | go there (3xx), or: the new thing is there (201) | [note 06](./06-status-codes.md) |
| `Access-Control-Allow-Origin` | which other websites may read this | [the browser's rules](../../Security/20-api-security/03-the-browsers-rules.md) |
| `Strict-Transport-Security` | always use HTTPS with me from now on | |

You may make up your own. Older ones start with `X-`, such as `X-Request-Id`. The rule to do that was dropped in 2012, and the names stayed.

## 4. HTTP versions (For later)

Your code doesn't change between them. What changes is how the messages travel:

```mermaid
flowchart TB
  subgraph h1["HTTP/1.1: one lane, no overtaking"]
    direction LR
    a1["style.css"] --> a2["huge photo"] --> a3["script.js waits"]
  end
  subgraph h2["HTTP/2 and 3: many lanes in one connection"]
    direction LR
    b1["style.css"] --> done1["done"]
    b2["huge photo"] --> done2["done, later"]
    b3["script.js"] --> done3["done"]
  end
  h1 ~~~ h2
```

| Version | Transport | Key trait | Gotcha |
|---------|-----------|-----------|--------|
| **1.0** | TCP | New connection per request | Huge handshake cost |
| **1.1** | TCP | `keep-alive`, `Host`, chunked encoding | **Head-of-line blocking** at the HTTP layer |
| **2** | TCP | Binary framing, multiplexing, HPACK header compression, server push (dead) | Still HoL blocking at **TCP** level |
| **3** | QUIC (UDP) | Per-stream loss recovery, 0/1-RTT handshake, encrypted by default | UDP sometimes blocked by networks |

- **Head-of-line blocking** means: the first in the queue is slow, so everybody waits. Browsers got around it by opening 6 connections to each site.
- **HTTP/2** sends many things at once over one connection. But if TCP loses one packet, everything still waits for it.
- **HTTP/3** doesn't use TCP any more. A lost packet delays only the file it belongs to. You notice it on a train.

In practice you switch on 2 and 3 at the CDN or load balancer. Behind it, your own server usually speaks plain 1.1.

## 5. HTTPS = HTTP + TLS

HTTPS isn't another language. It's the same HTTP, put into an encrypted channel (TLS) first. It promises three things:

1. **Nobody can read it** on the way: not the café's Wi-Fi, not your internet provider.
2. **Nobody can change it** without being noticed.
3. **You're talking to the right server.** A company your computer trusts has confirmed it.

The detail most people don't know is **what can still be seen**:

| Someone on the same Wi-Fi sees | HTTP | HTTPS |
|---|---|---|
| Which site: `shop.example` | yes | **yes**, usually |
| Which page: `/orders/81?code=secret` | yes | no |
| Headers, cookies, passwords | yes | no |
| What the page says | yes | no |
| How much, and when | yes | **yes** |

And three things HTTPS does **not** do:

- It doesn't protect you **from the server**. A fake shop can have a perfectly good certificate.
- It doesn't fix mistakes in your code.
- It doesn't keep addresses out of **logs**. The server itself sees the whole URL and usually writes it down. So never put a password or a key after the `?`.

### Certificates (For later)

- **Chain**: leaf (your domain) ← intermediate ← root (in the client's trust
  store). Your server must send the intermediate as well. Forgetting it is the
  classic "works in Chrome, fails in curl and on some phones" bug, because
  Chrome can often find the missing one by itself.
- **Validation**: hostname (SAN), validity dates, chain trust, and revocation via
  CRL/OCSP (or the newer, shorter-lived-cert + industry logs approach).
- **Let's Encrypt** made short-lived, free, auto-renewed certs the norm;
  **ACME** `http-01`/`dns-01` challenges are how renewal is automated.
- **TLS termination** usually happens at the load balancer/CDN, meaning the hop
  from LB to app server is plaintext unless you re-encrypt (mTLS or just TLS
  again). Know where your plaintext lives.
- **mTLS** (mutual TLS) additionally requires the *client* to present a cert,
  used for service-to-service auth.

**What does it cost?** One extra round trip when the connection starts, and almost no computing. "HTTPS is too slow" was true twenty years ago. Certificates are
free as well, from Let's Encrypt.

## 6. Showing who you are

Because HTTP remembers nothing, each request has to carry a ticket. These are the usual ones. [Topic 19](../../Security/19-authentication-and-authorization/) builds the first and third.

| Approach | Where state lives | Trade-off |
|----------|-------------------|-----------|
| Cookie + server session | Server (memory/Redis) | Revocable, fast; needs shared store |
| Signed cookie | Client (tamper-evident) | Stateless; size limits, hard to revoke |
| JWT in `Authorization` | Client (self-contained) | Stateless, cross-domain; revocation and size issues |
| Basic auth | Every request | Simple; credentials on every hop (needs TLS) |
| API key | Every request | Simple; leaks are long-lived |

A cookie that holds a login always needs these:

```
Set-Cookie: session=abc123; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=3600
```

- `HttpOnly`: scripts on the page can't read it, so an injected script can't steal it.
- `Secure`: it's only ever sent over HTTPS.
- `SameSite=Lax`: other websites can't make your browser send it along with their forms.

## 7. Try it yourself

```bash
# See everything: the certificate, what was sent (>) and what came back (<)
curl -v https://example.com/

# The same page over different versions of HTTP
curl --http1.1 -sI https://example.com/
curl --http2   -sI https://example.com/
curl --http3   -sI https://example.com/    # needs curl built with HTTP/3

# Only the headers, and only the status
curl -sI https://example.com/
curl -s -o /dev/null -w '%{http_code}\n' https://example.com/

# "Has it changed since last time?" The answer is 304: no, use your copy
LAST=$(curl -sI https://example.com/ | sed -n 's/^last-modified: //p' | tr -d '\r')
curl -sI -H "If-Modified-Since: $LAST" https://example.com/ | head -1

# Who signed this certificate?
openssl s_client -connect example.com:443 -servername example.com -showcerts </dev/null
```

## 8. Things people get wrong

- **`200 OK` with `{"error": "…"}` inside.** Browsers, proxies, retries and alarms all look at the number. If it says 200, everybody believes all is well.
- **`Content-Type` is a label, not a proof.** Anyone can write `image/png` on anything. Check it yourself when it matters.
- **Redirects can lose what you sent.** A `POST` that is answered with 301 or 302 usually arrives as a `GET`, without its body:

| Answer to a `POST` | curl `-L` | Node `fetch` | Python `urllib` |
|---|---|---|---|
| 301, 302, 303 | `GET`, body gone | `GET`, body gone | `GET`, body gone |
| 307, 308 | `POST`, body kept | `POST`, body kept | **error**: it refuses to follow |

If your `POST` route suddenly sees empty `GET` requests, look for a redirect. Very often it's `http://` → `https://`, or a missing `/` at the end.

## In other languages

Everybody writes the same letter, with different pens. Reading a header, and sending JSON back:

| Language | Read a header | Answer with JSON |
|---|---|---|
| Express | `req.get('authorization')` | `res.status(200).json(data)` |
| FastAPI | `request.headers.get("authorization")` | `return data` |
| Go | `r.Header.Get("Authorization")` | `json.NewEncoder(w).Encode(data)` |
| Spring | `@RequestHeader("Authorization") String auth` | `return data;` |
| ASP.NET Core | `request.Headers.Authorization` | `Results.Json(data)` |

(Complete programs that were run in all five are in [topic 18](../../Languages/18-one-api-five-languages/).)

**Where people trip in Go:** headers must be set **before** you write the body. After that they're ignored, without any error.

## Cheat sheet

```
message      first line · headers · empty line · body
safe         only looks: GET, HEAD              idempotent   can be repeated: GET, PUT, DELETE
HTTPS        hides page, headers and content; not which site, and not from the server
secrets      never in the URL: it ends up in logs
cookie       HttpOnly; Secure; SameSite=Lax
redirect     301/302 turn POST into GET; 307/308 keep it
```

---

[← 02. Client and server](./02-client-server-model.md) · [01 index](./README.md) · **Next:** [04. Request and response](./04-request-response-cycle.md) →
