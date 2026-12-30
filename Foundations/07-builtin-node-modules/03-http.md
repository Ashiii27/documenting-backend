# `node:http`: A Raw HTTP Server ⭐

> Build a small API without any framework, once. After that, Express isn't magic any more, only convenient.

> **Verification:** [`tiny-server.mjs`](./examples/tiny-server.mjs) was run with Node.js 26.15, and every answer below came from it through curl.

**New to this?** Read sections 1 to 5. The rest is **for later**.

## 1. The smallest one

```js
import http from 'node:http';

const server = http.createServer((req, res) => {
  res.end('hello');
});
server.listen(3000);
```

The function runs **once for each request**. `req` is what the visitor wants, and `res` is how you answer.

If you forget `res.end()`, the visitor waits. Forever, from their point of view.

## 2. What's in `req`

| | Example | Watch out |
|---|---|---|
| `req.method` | `'POST'` | |
| `req.url` | `'/teas?page=2'` | only the last part, without `https://…` |
| `req.headers` | `{ host: '…', cookie: '…' }` | all names are in **small letters** |
| the body | | isn't there yet. See section 4 |

## 3. What to do with `res`

```js
res.writeHead(201, { 'content-type': 'application/json' });
res.end(JSON.stringify({ id: 2 }));
```

First status and headers, then the body. **After the first byte of the body, status and headers can't be changed**, because they're already on their way. If you try, you get the most famous error of all Node servers:

```
Error [ERR_HTTP_HEADERS_SENT]: Cannot set headers after they are sent to the client
```

It nearly always means that you've answered twice. A `return` is missing:

```js
if (!user) send(res, 401, …);          // ❌ and it simply goes on
send(res, 200, user);

if (!user) return send(res, 401, …);   // ✅
```

## 4. The body comes in pieces

A large body arrives bit by bit. You collect the pieces and then put them together:

```js
const MAX_BODY = 100 * 1024;                    // 100 KB

async function readJson(req) {
  const pieces = [];
  let size = 0;
  for await (const piece of req) {
    size += piece.length;
    if (size > MAX_BODY) throw new HttpError(413, 'too large');
    pieces.push(piece);
  }
  try {
    return JSON.parse(Buffer.concat(pieces).toString('utf8'));
  } catch {
    throw new HttpError(400, 'that is not JSON');
  }
}
```

Three things in there are easy to forget:

1. **A limit.** Without it, somebody sends you 10 GB, and your memory is full. Express does this for you: `express.json()` stops at 100 KB.
2. **`JSON.parse` can fail.** That's the visitor's mistake, so 400, not 500.
3. **Put the pieces together first, then turn them into text.** An `é` is two bytes. If a piece ends in the middle of it, `text += piece` gives you `�`.

## 5. The whole thing

[`tiny-server.mjs`](./examples/tiny-server.mjs) has two routes and fits on one screen. This is its heart:

```js
const server = http.createServer(async (req, res) => {
  try {
    const url = URL.parse(req.url, 'http://localhost');         // null if it's nonsense
    if (!url) throw new HttpError(400, 'strange address');
    const route = routes[`${req.method} ${url.pathname}`];
    if (!route) throw new HttpError(404, 'not found');
    const { status, data } = await route(req);
    send(res, status, data);
  } catch (error) {
    if (!error.status) console.error(error);    // ours: write it down
    send(res, error.status ?? 500, { error: error.status ? error.message : 'something went wrong' });
  }
});
```

```mermaid
flowchart LR
  r["request"] --> t["inside try:<br/>address, route, body, work"] -->|"fine"| a["answer<br/>200, 201"]
  t -->|"throws"| e["catch:<br/>one place for all errors"] --> b["answer<br/>400, 404, 413, 422, 500"]
  class a good
  class b bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

```console
$ curl localhost:3000/teas
[{"id":1,"name":"Assam"}]                      200
$ curl localhost:3000/teas -d '{"name":"Earl Grey é"}'
{"id":2,"name":"Earl Grey é"}                  201
$ curl localhost:3000/teas -d '{"name":""}'
{"error":"name is missing"}                    422
$ curl localhost:3000/teas -d 'not json'
{"error":"that is not JSON"}                   400
$ curl localhost:3000/teas --data-binary @300kb.txt
{"error":"too large"}                          413
$ curl localhost:3000/nope
{"error":"not found"}                          404
```

Now compare this with Express: `app.get`, `express.json()`, error middleware. You've just built small versions of all three.

### One request that ends the whole server

Why does the code say `URL.parse` and not the usual `new URL(req.url, …)`? And why is it **inside** the `try`? Because of this. An earlier version of this very note had the line outside. Then I sent an address that no browser would ever send:

```console
$ printf 'GET http:// HTTP/1.1\r\nHost: x\r\n\r\n' | nc localhost 3460
$ curl localhost:3460/health
curl: (7) Failed to connect
```

`new URL('http://')` throws. Nobody caught it. **The whole server was gone, for everyone, because of one line of text.** You don't need a password for that, or any special knowledge.

Two rules come out of it:

- Everything in a request is text from a stranger. **Even the address.**
- All of your code belongs inside the `try`, from the first line on.

## 6. How long do you wait? (For later)

Node has limits already. You can look at them:

| Setting | Normal | For |
|---|---|---|
| `server.headersTimeout` | 60 s | the headers must have arrived |
| `server.requestTimeout` | 300 s | the whole request must have arrived. For a normal API, 30 s is plenty |
| `server.keepAliveTimeout` | **5 s** | how long an unused connection stays open |

Set the last one higher than the value of your load balancer (65 s if that waits for 60), or you'll get [rare and mysterious 502 errors](../01-how-the-internet-works/04-request-response-cycle.md).

None of them limits **your own** slow code. That's a [separate topic](../../Production/25-reliability/01-timeouts.md).

## 7. Stopping politely (For later)

```js
process.on('SIGTERM', () => server.close());    // finish what's running, then end
```

`close()` takes no new visitors, and finishes with the ones who are there. I tried it: the program ended with 0. In real projects, add a time limit and close the database as well. [Topic 28](../../Operations/28-docker-cicd-deployment/) has the full version.

## 8. Asking others

`http.request` can also send requests. But `fetch` is much easier, and built in:

```js
const res = await fetch('https://api.example.com/teas', { signal: AbortSignal.timeout(3000) });
if (!res.ok) throw new Error(`they said ${res.status}`);
```

Both lines matter: `fetch` waits for minutes without a limit, and it doesn't think that a 500 is an error. [Topic 13](../../Express/13-calling-and-debugging-your-api/) has more.

## In other languages

[Topic 18](../../Languages/18-one-api-five-languages/) builds the same API in Node.js, Python, Go, Java and C#, so that you can compare. And would you use the built-in server for real work?

| Language | Built in | For real projects |
|---|---|---|
| Node.js | `node:http` | usually Express, Fastify or NestJS on top |
| Python | `http.server` | **never**. Its own documentation says so. Use FastAPI or Django |
| Go | `net/http` | yes, very often without a framework |
| Java | `com.sun.net.httpserver` | rarely. Spring Boot |
| C# | none in the base library | ASP.NET Core |

## When would you do it by hand?

For a tiny helper with one or two routes, or a health check in a program that isn't a web server. For everything else, take a framework. It's been tested by thousands of people against exactly this kind of surprise.

## Things people get wrong

| Mistake | Better |
|---|---|
| No limit for the body | always one |
| `'content-length': body.length` | `Buffer.byteLength(body)`. Bytes, not letters |
| Sending `error.message` to visitors with a 500 | "something went wrong". The details belong in your log |
| `req.on('data')` with `text += piece` | collect, then `Buffer.concat` |

## Cheat sheet

```
http.createServer((req, res) => …)     once for each request
req.url                                only path and ?query. Text from a stranger!
URL.parse(req.url, 'http://localhost') null instead of an exception
res.writeHead(status, headers)         before the body, and only once
return send(…)                         don't answer twice
try { everything } catch               one uncaught error ends the server
```

## Practice

Add `DELETE /teas/1` to [`tiny-server.mjs`](./examples/tiny-server.mjs). Which status do you send if it worked, if the tea doesn't exist, and if someone asks for `/teas/abc`?

<details>
<summary>Answer</summary>

`204` without a body, `404`, and `400` or `404` (choose one, and stay with it).

You'll notice that `routes['DELETE /teas/1']` can't work, since the number changes. You need something like `/^\/teas\/(\d+)$/`. That's the moment when people begin to like [routers](../../Express/10-routing/).

</details>

---

[← 02. `fs`](./02-fs.md) · [07 index](./README.md) · **Next:** [04. `url`](./04-url.md) →
