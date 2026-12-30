# The `next()` function

> You measure how long your requests take. Every one: 0 milliseconds. You're either a genius, or measuring in the wrong place.

**New to this?** Read sections 1 to 3.

## 1. Four ways to call it

| | |
|---|---|
| `next()` | carry on with the next in the list |
| `next(error)` | jump to the [error handler](./07-error-handling-middleware.md), past all others |
| `next('route')` | skip the rest of **this** route |
| `next('router')` | leave this router |

You need the first one all the time, the second sometimes, the other two hardly ever.

⚠️ Everything that you pass is an **error**, except for the two words. `next(user)` doesn't pass on the user, but ends in a 500. To pass something on: `req.user = user`.

## 2. Errors don't need `next` any more

In Express 5, it's enough if the function fails:

```js
app.get('/tasks/:id', async (req, res) => {
  const task = await db.find(req.params.id);    // fails? → error handler
  if (!task) return res.status(404).json({ error: 'no such task' });
  res.json(task);
});
```

No `try`, no `catch(next)`. In older code you'll see `express-async-handler` or a function called `wrap`. That was necessary in Express 4: without it, the visitor waited forever.

**But only what you wait for counts.** An error that comes later isn't caught by anyone:

```js
app.get('/cb', () => {
  setTimeout(() => { throw new Error('in a callback'); }, 10);
});
```

I tried it. The **whole server** ended, and all other visitors were thrown out as well. That's true for all old functions with callbacks. Use the ones with promises, and `await` them. If you deliberately don't wait for something, put a [`.catch`](../../JavaScript/06-async-javascript/03-async-await.md) on it.

## 3. ⚠️ After `next()` isn't "afterwards"

```js
app.use((req, res, next) => {
  const start = performance.now();
  next();
  console.log('took', performance.now() - start);     // ❌
});
```

My route takes 300 ms. [The result](./examples/onion.mjs):

```
after next(): 5 ms
on 'close':    355 ms
```

`next()` only **starts** the next function. As soon as it gets to its first `await`, it comes back, and your code continues, long before the answer is finished. So wait for the event:

```js
res.on('close', () => console.log('took', performance.now() - start));
```

Why `close` and not `finish`? `finish` means "everything sent". If the visitor closes the tab before that, it never comes, and exactly the slowest requests are missing from your log. `close` always comes. With `res.writableFinished`, you can see which of the two it was.

## 4. How others do it

In Go, Python and C#, it's like an onion. The request goes in through all layers, and the answer comes back out through them:

```mermaid
flowchart LR
  subgraph go["Go, FastAPI, ASP.NET, Hono"]
    direction LR
    a["before"] --> b["next"] --> c["handler<br/>300 ms"] --> d["after"]
  end
  subgraph ex["Express"]
    direction LR
    e["before"] --> f["next()"] --> g["after<br/>0 ms"]
    f -.-> h["handler<br/>300 ms"] --> i["'close'"]
  end
  class d,i good
  class g bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

```go
func timing(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		fmt.Println(time.Since(start))      // here it's really "afterwards"
	})
}
```

```
Go:      after next: 310 ms
FastAPI: after next: 301 ms
```

The same program in [Go](./examples/onion.go) and [Python](./examples/onion.py). If you change from one of these to Express, this is the trap that you'll walk into.

## 5. `next('route')` (For later)

```js
app.get('/report',
  (req, res, next) => (req.query.format === 'csv' ? next() : next('route')),
  sendCsv);
app.get('/report', sendJson);
```

"Not for me, try the next route for this address." It works, but an `if` in one function is nearly always easier to understand.

## Cheat sheet

```
next()                carry on
next(err) / throw     to the error handler
next(anything)        is an error as well!
await everything      an error in a callback ends the server
after next()          isn't afterwards
res.on('close', …)    is
```

---

[← 01. What is middleware?](./01-what-is-middleware.md) · [11 index](./README.md) · **Next:** [03. For the whole app](./03-application-level-middleware.md) →
