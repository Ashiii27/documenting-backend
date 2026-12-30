# Application-level middleware

> You block an attacker by their IP address. One second later, nobody in the whole world can reach your API any more.

## 1. For everything, or for a part

```js
app.use(f);                  // each request, each method
app.use('/api', f);          // everything below /api
app.get('/tasks', f, list);  // only this route, only GET
```

| | `app.use('/api', f)` | `app.get('/api', f)` |
|---|---|---|
| `/api` | yes | yes |
| `/api/tasks` | **yes** | no |
| `/apix` | no | no |
| `POST /api` | **yes** | no |

`use` means "everything that **begins** like this", `get` means "exactly this".

In a middleware with a path, the beginning is cut off: `req.path` is `/tasks`, not `/api/tasks`. For logs, use `req.originalUrl`.

## 2. A log that you can use

```js
app.use((req, res, next) => {
  const start = performance.now();
  res.on('close', () => {
    console.log(JSON.stringify({
      id: req.id,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.writableFinished ? res.statusCode : 'visitor left',
      ms: Math.round(performance.now() - start),
    }));
  });
  next();
});
```

```
{"id":"b552862a-…","method":"GET","path":"/account/admin","status":403,"ms":3}
```

Three decisions in it:

- **One line, one JSON object.** Programs can search in it.
- **Without what's after the `?`.** People put tokens and email addresses there, whether you want it or not.
- **A number for each request.** You send it along in the answer. If somebody calls you: "it says error `b552862a`", you find it in ten seconds.

For the number, you can accept one that comes along (`x-request-id`), so that you can follow a request through several services. But check it: otherwise, a stranger writes 5 KB of nonsense into your log. [The example](./examples/stack.mjs) does that. The rest is in [topic 29](../../Operations/29-observability/).

## 3. ⚠️ Whose address is `req.ip`?

On your computer, `req.ip` is the visitor. On a server, there's nearly always something in front of it: nginx, a load balancer, Cloudflare. Then all requests come from **there**, and `req.ip` is the same for everybody. Block it, and you've blocked the world.

The real address is in a header, `X-Forwarded-For`. But anyone can write that. So Express wants to know how many of the last stations it can trust:

```js
app.set('trust proxy', 1);      // exactly one of our own stands in front
```

I sent a forged header, `X-Forwarded-For: 6.6.6.6, 203.0.113.9`. The second address is what my own proxy would have added:

| `trust proxy` | `req.ip` | |
|---|---|---|
| not set | the proxy | the same for all |
| `true` | **`6.6.6.6`** | the attacker chooses! |
| `1` | `203.0.113.9` | right |

```mermaid
flowchart LR
  a["attacker writes<br/>6.6.6.6"] --> p["your proxy adds<br/>203.0.113.9"] --> s["6.6.6.6, 203.0.113.9"]
  s -->|"1: count from<br/>the right"| ok["203.0.113.9"]
  s -->|"true: take<br/>the first"| no["6.6.6.6"]
  class ok good
  class no bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

`true` is in many tutorials. With it, every limit per IP address is worthless: the attacker takes a new address for each attempt. Count your proxies, and enter that number.

This isn't special to Express. In Go it's `r.RemoteAddr`, in Spring `server.forward-headers-strategy`, in ASP.NET `ForwardedHeaders`, in Python `--forwarded-allow-ips` of uvicorn. The question is always the same: **who has written this header?**

## 4. Small things worth having

```js
app.disable('x-powered-by');           // don't tell everyone what you use
app.use(express.json({ limit: '100kb' }));
```

And only on your own computer:

```js
if (process.env.NODE_ENV !== 'production') app.use('/debug', debugRoutes);
```

⚠️ Read that line again: if somebody **forgets** to set `NODE_ENV` on the server, the debug routes are public. The other way round is safer: `if (process.env.DEBUG_ROUTES === 'yes')`. If it's forgotten, they're simply missing.

## Cheat sheet

```
app.use('/api', f)          begins with /api, all methods
req.originalUrl             the whole address. For logs, without ?…
one JSON line per request, with a number
trust proxy = 1             the number of your own proxies. Never true
dangerous things            must be switched on, not off
```

---

[← 02. `next()`](./02-next-function.md) · [11 index](./README.md) · **Next:** [04. For a part of it](./04-router-level-middleware.md) →
