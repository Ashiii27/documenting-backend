# HTTP Status Codes

> Three digits that say how it went, so that a program can react without reading a word.

> **Verification:** what clients do with redirects was measured with curl 8.24, Node 26 and Python 3.14. The meanings follow the HTTP standard (RFC 9110).

The first digit already tells you most of it:

| Class | Says | Who has to do something |
|-------|---------|-------------------|
| **2xx** | it worked | nobody |
| **3xx** | not here, look there | the client, usually by itself |
| **4xx** | **you** made a mistake | whoever sent the request |
| **5xx** | **we** made a mistake | whoever runs the server |
| 1xx | wait, there's more to come | nobody. You'll rarely see it |

The difference between 4 and 5 matters most. **5xx wakes somebody up at night. 4xx doesn't.** If your server answers 500 because a user typed a wrong date, you'll be woken for nothing. If it answers 400 because your
database is down, nobody will be woken at all.

## The twelve you really need

| Code | Say it when | Example |
|---|---|---|
| `200` OK | it worked, here's the result | show an order |
| `201` Created | something new exists now | sign up |
| `204` No Content | it worked, and there's nothing to say | deleted |
| `301` / `308` | moved for good | old address of a page |
| `304` Not Modified | what you have is still right | [caching](../../Production/23-caching/02-the-cache-in-http.md) |
| `400` Bad Request | I can't read this | broken JSON |
| `401` Unauthorized | I don't know **who you are** | not logged in |
| `403` Forbidden | I know you, and you **may not** | a member opens the admin page |
| `404` Not Found | that doesn't exist | a typing mistake |
| `409` Conflict | it clashes with how things are now | email already used, seat already sold |
| `422` Unprocessable Content | I can read it, and it makes no sense | age: −5 |
| `429` Too Many Requests | slow down | too many login attempts |
| `500` | something broke in our code | an error nobody expected |
| `503` | we can't right now, try again soon | overloaded, or just being updated |

(All right, fourteen.) Learn these, and look up the rest below when you meet them.

## Which one do I send?

```mermaid
flowchart TD
  a{{"did it work?"}} -->|"yes"| b{{"what happened?"}}
  b -->|"something new exists"| c201["201, with Location"]
  b -->|"it will be done later"| c202["202"]
  b -->|"nothing to show"| c204["204"]
  b -->|"here's the result"| c200["200"]
  a -->|"no"| w{{"whose mistake?"}}
  w -->|"ours"| s{{"will it pass soon?"}}
  s -->|"yes"| c503["503, with Retry-After"]
  s -->|"no idea, a bug"| c500["500"]
  w -->|"theirs"| k["next picture"]
  class c200,c201,c202,c204 good
  class c500,c503 bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

If it's **their** mistake, ask in this order, and stop at the first "no":

```mermaid
flowchart TD
  a{{"can I read it at all?"}} -->|"no"| c400["400"]
  a -->|"yes"| b{{"do I know who you are?"}} -->|"no"| c401["401"]
  b -->|"yes"| c{{"does it exist, for you?"}} -->|"no"| c404["404"]
  c -->|"yes"| d{{"may you do this?"}} -->|"no"| c403["403"]
  d -->|"yes"| e{{"do the values make sense?"}} -->|"no"| c422["422"]
  e -->|"yes"| f{{"does it fit the current state?"}} -->|"no"| c409["409"]
```

The order isn't only for tidiness. If you check the values **before** asking who it is, strangers can learn how your API works by trying things.

## In your language

Nobody should have to remember what 422 means while reading code. Every platform has names:

| Language | Names | Send one |
|---|---|---|
| Express | none, the numbers are usual | `res.status(404).json({ error: 'not found' })` |
| Python | `http.HTTPStatus.NOT_FOUND` | `raise HTTPException(status_code=404)` in FastAPI |
| Go | `http.StatusNotFound` | `http.Error(w, "not found", http.StatusNotFound)` |
| Spring | `HttpStatus.NOT_FOUND` | `throw new ResponseStatusException(HttpStatus.NOT_FOUND)` |
| ASP.NET Core | `StatusCodes.Status404NotFound` | `Results.NotFound()` |

And as a client, remember that **an error status isn't an error in your program**, unless you make it one. `fetch` in Node and `http.Get` in Go are perfectly happy with a 500.
[What each failure means](../../Express/13-calling-and-debugging-your-api/02-what-each-failure-means.md) has the table.

---

# The full list, to look things up

## 1xx: wait, there's more

- **`100 Continue`**: "yes, go ahead and send that big file". curl asks for this before large uploads.
- **`101 Switching Protocols`**: this connection becomes a WebSocket now.
- **`103 Early Hints`**: "I'm still thinking, but you'll need this stylesheet". The browser can fetch it already.

The real answer comes afterwards.

---

## 2xx: it worked

### `200 OK`
The normal one, with something in the body.

### `201 Created`
Something new exists. Say where, with a `Location` header, so that the client doesn't have to guess the address.

```http
HTTP/1.1 201 Created
Location: /users/43
Content-Type: application/json

{"id":43,"name":"Grace"}
```

### `202 Accepted`
"I'll do it, but not right now." For work that takes long, such as making a video smaller. Give an address where the client can ask how it's going. Don't say `200` for something you
haven't done. [Topic 24](../../Production/24-background-jobs-and-queues/01-why-do-it-later.md) shows how.

### `204 No Content`
It worked, and there's nothing to show. Usual after a `DELETE`. There must be **no body at all**. So on the client side, `await response.json()` fails on a 204, which catches many people.

### `206 Partial Content`
"Here's the piece you asked for." This is how you can jump to the middle of a video, or continue a broken download.

There's also `207`, `208` and `226`. You can safely forget them.

---

## 3xx: not here, over there

Two questions decide which one. **Is it for good?** And **does a `POST` stay a `POST`?**

| Code | Name | For good? | A `POST` stays a `POST`? | Remembered by browsers |
|------|------|-----------|-------------------|-----------|
| `301` | Moved Permanently | yes | no, it becomes a `GET` | yes, for a long time |
| `302` | Found | no | no, it becomes a `GET` | no |
| `303` | See Other | no | no, and that's the purpose | no |
| `307` | Temporary Redirect | no | **yes** | no |
| `308` | Permanent Redirect | yes | **yes** | yes, for a long time |
| `304` | Not Modified | isn't really a redirect: "use your copy" | | |

This is what clients really did with a `POST` that carried `x=1`:

```
301, 302, 303     curl -L, fetch and urllib:  GET, body: none
307, 308          curl -L and fetch:          POST, body: x=1
                  Python's urllib:            HTTP Error 307
```

### When to use which

- **After a form, use `303`.** The browser then loads the result page with a normal `GET`. Without it, pressing "reload" sends the order again. That's why shops do it.
- **While you're trying things out, use `302` or `307`.** Browsers remember a `301` so well that you may have to clear your cache to get rid of a mistake. Your users won't know how.
- **For an API, use `307` or `308`**, or the data disappears on the way.
- **From `http://` to `https://`**, do it at the load balancer or CDN and not in your app.

### Traps

- **Chains:** A → B → C. Each one costs another round trip. Go straight to the end.
- **Loops:** "too many redirects". Nearly always this one: the load balancer talks to your app over plain HTTP. Your app thinks "that isn't secure" and redirects to HTTPS. And again. The app has to look at `X-Forwarded-Proto` (in Express, set
  `trust proxy`).
- **Sending people where the URL says:** `/login?next=https://evil.example`. That's an **open redirect**, and it's great for phishing, because the link begins with your name. Only allow paths on your own site.

---

## 4xx: you made a mistake

Sending exactly the same thing again won't help (except for 408 and 429, which say "later").

| Code | Name | Use when |
|------|------|----------|
| `400` | Bad Request | it can't be read: broken JSON, a missing parameter |
| `401` | Unauthorized | **who are you?** No login, or a wrong or expired one. The standard also wants a `WWW-Authenticate` header |
| `403` | Forbidden | **I know who you are, and no** |
| `404` | Not Found | doesn't exist, or you're not supposed to know that it does |
| `405` | Method Not Allowed | the address is right, the method isn't. List the right ones in `Allow` |
| `406` | Not Acceptable | you want a format I don't have |
| `408` | Request Timeout | **you** took too long to send your request |
| `409` | Conflict | clashes with the current state: email taken, someone else changed it first |
| `410` | Gone | it was here, and it won't come back |
| `411` | Length Required | `Content-Length` missing where required |
| `412` | Precondition Failed | "only if it's still version 7", and it isn't |
| `413` | Content Too Large | too big. Older name: Payload Too Large |
| `414` | URI Too Long | the address is too long. Often a redirect that keeps adding to it |
| `415` | Unsupported Media Type | you sent a format I don't read. Did you forget `Content-Type: application/json`? |
| `416` | Range Not Satisfiable | you want a piece that isn't there |
| `418` | I'm a teapot | an April joke from 1998 |
| `422` | Unprocessable Content | I can read it, but the values are wrong |
| `428` | Precondition Required | tell me which version you're changing |
| `429` | Too Many Requests | slow down. Say how long, in `Retry-After` |
| `431` | Request Header Fields Too Large | usually: too many or too big cookies |
| `451` | Unavailable For Legal Reasons | a court or a law forbids it |

### The ones people confuse

**`401` or `403`?** At the door of a club: 401 is "your ID, please". 403 is "I've seen your ID, and you're not coming in". The names are unlucky, since "Unauthorized" really means "not logged in".

**`403` or `404`?** If someone asks for a stranger's invoice, `403` confirms that it exists. `404` tells them nothing. Many APIs, GitHub's for example, answer `404` for private things.
[More here](../../Security/19-authentication-and-authorization/04-who-may-do-what.md).

**`400` or `422`?** People argue about this. A good rule: `400` if it can't be read, `422` if it can be read and the values are wrong. Many large APIs use `400` for both. That's fine as well. **Be consistent**, and write it down.

**`409` or `422`?** Send it again tomorrow. Could it work then? A taken seat may become free: `409`. An age of −5 will never be right: `422`.

**`429`** should say when to come back:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 30
```

**`413` and `431`** often come from **Nginx**, not from your app. Nothing in your log, and an HTML page where the client expected JSON. Set the limit in both places.

---

## 5xx: we made a mistake

Trying again may help.

| Code | Name | Meaning |
|------|------|---------|
| `500` | Internal Server Error | our code broke, and nobody expected it |
| `501` | Not Implemented | this server can't do that at all |
| `502` | Bad Gateway | the one behind me crashed, or talked nonsense |
| `503` | Service Unavailable | too busy, or closed for the moment. Say when to come back, in `Retry-After` |
| `504` | Gateway Timeout | the one behind me didn't answer in time |

### Who is speaking?

500 comes from **your app**. 502 and 504 come from **the one in front of it**. That tells you where to look:

```mermaid
flowchart LR
  c["client"] --> lb["load balancer<br/>or Nginx"] --> app["your app"] --> db[("database")]
  lb -.->|"502: it hung up on me"| c
  lb -.->|"504: it never answered"| c
  app -.->|"500: my code broke"| c
```

| You see | It means | Look at |
|---|---|---|
| `500` | the app answered, and it was an error | the app's log. There's a stack trace |
| `502` | the app isn't running, or died in the middle | did it restart? Out of memory? **Its own log may be empty** |
| `503` | someone refuses on purpose: overloaded, updating, no healthy server left | health checks, load |
| `504` | the app is **slow**, not dead | slow queries, services you call |

### Don't use `500` for the user's mistakes

If someone sends text where a number belongs and you answer `500`, three things happen: an alarm goes off, their program tries again and again, and they never learn what was wrong. Check the input, and answer with a `4xx` that says which field.

### Is it worth trying again?

| Yes, after a short wait | No |
|---|---|
| 502, 503, 504 | 400, 401, 403, 404, 422: the same question gets the same answer |
| 429, after the time in `Retry-After` | 409, unless you look at the new state first |
| no answer at all | 500: perhaps, if it's safe to repeat |

And only if it does no harm to do it twice. [Retries](../../Production/25-reliability/02-retries.md) has the whole story.

---

## Numbers that aren't in the standard

- **`499`** in Nginx's log: **the visitor left** before the answer came. It isn't an error in your app, but if there are many, you're too slow.
- **`444`** in Nginx: closed the connection without a word, on purpose.
- **`520` to `527`** from Cloudflare: Cloudflare couldn't reach your server. 521 is "refused", and 522 is "timed out".

---

## Some answers are remembered without asking you

Even without a `Cache-Control` header, caches may keep certain answers for a while: `200`, `203`, `204`, `206`, `300`, `301`, `308`, **`404`**, `405`, `410`, `414` and `501`. The others only if you allow it.

So if a page was missing, you repair it, and some people still get a 404, look at the CDN. Say `Cache-Control: no-store` on answers that must not be kept.

## Try it yourself

```bash
# Only the code
curl -s -o /dev/null -w '%{http_code}\n' https://example.com/does-not-exist

# The code and the first headers
curl -s -o /dev/null -D - https://example.com/ | head -5

# In a script: stop if the site isn't healthy
test "$(curl -s -o /dev/null -w '%{http_code}' https://example.com/health)" = "200" || exit 1

# A page that hasn't changed: 304
curl -s -o /dev/null -w '%{http_code}\n' -H "If-Modified-Since: $(date -uR | sed 's/+0000/GMT/')" https://example.com/
```

## Cheat sheet

```
2xx  fine     201 new thing + Location    202 later    204 no body, so no .json()
3xx  moved    303 after a form            307/308 keep the POST     301 is hard to undo
4xx  you      400 can't read   401 who?   403 no      404 isn't there   409 clash   422 nonsense   429 slow down
5xx  us       500 my code      502 app is dead       503 not now       504 app is slow
alarm         on 5xx, not on 4xx
```

## Practice

Which code would you send?

1. Someone signs up with an email address that already has an account.
2. Someone asks for `/orders/81`, which belongs to someone else.
3. Your payment company isn't answering, so nobody can pay at the moment.
4. A phone app sends `{"date": "tomorrow"}`, and you expect `2026-03-14`.
5. Someone presses "make my yearly report", which takes four minutes.

<details>
<summary>Answers</summary>

1. `409`. It clashes with something that exists. (Think about whether you want to tell strangers who has an account: [flows people forget](../../Security/19-authentication-and-authorization/06-the-flows-people-forget.md).)
2. `404`. A `403` would confirm that order 81 exists.
3. `503`, with `Retry-After`. It isn't the user's mistake, and it will pass.
4. `422`, and name the field: `date`. `400` is fine as well, if your API uses it for everything.
5. `202`, with an address where they can see how far it is.

</details>

---

[← 05. IP addresses, ports and DNS](./05-ip-addresses-ports-dns.md) · [01 index](./README.md) · **Next topic:** [02. Terminal basics](../02-terminal-command-line-basics/) →
