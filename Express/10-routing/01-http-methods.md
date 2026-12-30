# HTTP Methods (GET, POST, PUT, PATCH, DELETE)

> A search robot visits your website and follows every link, as robots do. One of these links is `GET /tasks/7/delete`. In the evening, your list is empty.

**New to this?** Read sections 1 to 4.

## 1. The verbs

The address says **what** it's about, the method what should **happen** to it:

```js
app.get('/tasks', list);            // show me
app.post('/tasks', create);         // here's a new one
app.get('/tasks/:id', show);
app.patch('/tasks/:id', change);    // change a part
app.put('/tasks/:id', replace);     // replace all of it
app.delete('/tasks/:id', remove);   // away with it
```

`GET /tasks` and `POST /tasks` are two different routes, though the address is the same.

## 2. Two questions behind it

They sound like theory, but whole systems depend on them:

- **Safe:** does it change nothing? Then robots, caches and browsers may call it whenever they like. Browsers sometimes load links **before** you click.
- **Repeatable** (the word is *idempotent*): is the result the same if it arrives twice? Then it can be sent again without fear if the connection breaks.

| | Safe | Repeatable | For |
|---|---|---|---|
| `GET` | ✅ | ✅ | reading |
| `PUT` | | ✅ | "it should look like this". Twice is the same as once |
| `DELETE` | | ✅ | gone is gone. The second answer may be a 404, but nothing else is destroyed |
| `PATCH` | | it depends | `{"done": true}` yes. `{"add": 5}` no |
| `POST` | | **no** | creating, paying, sending |

A lift button and a doorbell: pressing the lift button twice changes nothing. Ringing twice is ringing twice.

```mermaid
flowchart LR
  c["client sends,<br/>no answer comes"] --> q{{"did it arrive?<br/>nobody knows"}}
  q -->|"GET, PUT, DELETE"| a["send it again"]
  q -->|"POST"| b["again? Then maybe<br/>paid twice"]
  class a good
  class b bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

Proxies and libraries know this table and send `GET` again by themselves. So the rule is: **never change anything in a GET.** And how do you make a `POST` repeatable? With an [idempotency key](../../Production/25-reliability/03-idempotency.md).

## 3. PUT or PATCH?

The task is `{"title": "buy tea", "done": false}`. A client sends `{"done": true}`:

| | Result |
|---|---|
| `PATCH` | `{"title": "buy tea", "done": true}` |
| `PUT` | the title is missing: 400. `PUT` replaces **everything** |

Many write `PUT` and mean `PATCH`. If you're unsure, take `PATCH`: it's nearly always what a client wants. You don't have to offer both.

## 4. Which number do I answer with?

| | |
|---|---|
| found, changed | `200` and the thing |
| created | `201`, the thing, and `Location: /tasks/3` |
| deleted | `204`, with no body: `res.status(204).end()` |
| nonsense was sent | `400` |
| doesn't exist | `404` |
| the address exists, but not with this method | `405` |

More in [topic 12](../12-restful-api-design/04-proper-status-codes.md). One trap right now: `res.send(404)` doesn't send a 404, but **200 with the text "404"**. I tried it. The right way is `res.status(404)` or `res.sendStatus(404)`.

## 5. What Express does without being asked

**`HEAD`** is `GET` without the body. Express takes your `GET` route for it:

```console
$ curl -I http://localhost:3000/tasks
HTTP/1.1 200 OK
```

⚠️ And it really **runs** your function. I had a counter in it, and after `GET`, `HEAD`, `GET` it was at 3. So don't count your visitors there.

**`OPTIONS`** asks what's possible. Express answers `Allow: GET, HEAD, POST` from the list of your routes. But if you have a 404 function at the end that takes everything (and you should have one), it's quicker, and the answer is 404. That matters if a website at another address uses your API: the browser asks with `OPTIONS` first. The solution is the [`cors` package](../../Security/20-api-security/03-the-browsers-rules.md), before all routes.

**An unknown method** gives a 404, not a 405. [Note 5](./05-route-chaining.md) shows how you get 405.

## 6. What if my search is too long for an address? (For later)

Addresses are cut off by some servers from 8 KB on, and they end up in logs, along with everything in them. Up to now, people have used `POST /search` for this. But then nobody can see that it only reads.

Since June 2026, there's a method for it: **`QUERY`** ([RFC 10008](https://www.rfc-editor.org/info/rfc10008)). It has a body like `POST`, but is safe and repeatable like `GET`. Express 5 knows it already:

```js
app.query('/tasks', (req, res) => res.json(search(req.body)));
```

It worked in my test. But proxies, firewalls and clients must know it as well. For a public API, `POST /search` is still the safer choice.

## In your language

| | A route | Unknown method |
|---|---|---|
| Express | `app.get('/tasks', f)` | 404 |
| FastAPI | `@app.get("/tasks")` | 405 |
| Go | `mux.HandleFunc("GET /tasks", f)` | 405 |
| Spring | `@GetMapping("/tasks")` | 405 |
| ASP.NET | `app.MapGet("/tasks", f)` | 405 |

(Run in all but Spring.) Express is the only one here that doesn't tell you.

⚠️ In Go, `mux.HandleFunc("/tasks", f)` without a method means **all** methods.

## Cheat sheet

```
GET      read. Never change anything!
POST     create, trigger. Not repeatable
PATCH    change a part
PUT      replace all of it
DELETE   remove
res.status(201).location('/tasks/3').json(task)
res.status(204).end()
res.send(404)          wrong: 200 with the text "404"
HEAD                   runs your GET function
```

---

[← 10 index](./README.md) · **Next:** [02. Parts of the address](./02-route-parameters.md) →
