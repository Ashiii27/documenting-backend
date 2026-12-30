# Error-handling middleware

> The payment service has a problem. Your customer reads: `bad key sk_live_123`. Now they have your key.

**New to this?** Read sections 1 to 4.

## 1. One place for all errors

```js
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'something went wrong' });
});
```

**Four** parameters. That's how Express recognises it: it counts them. It belongs at the very end, after all routes and after the 404.

⚠️ Your editor will tell you that `next` isn't used. If you delete it, there are three, and it's a normal middleware: it's never called for errors any more, and your visitors see Express's own page. (And an ordinary route with four parameters is never called at all.)

```mermaid
flowchart LR
  a["throw in a route"] --> e
  b["a promise fails"] --> e
  c["next(err)"] --> e
  d["express.json():<br/>broken JSON"] --> e
  e["your handler<br/>(err, req, res, next)"] --> l["log: everything"]
  e --> v["visitor: only what<br/>they need to know"]
  class e good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

## 2. Two kinds of errors

| | Expected | Unexpected |
|---|---|---|
| Example | no such task, not logged in | the database is gone, a typo in the code |
| Whose fault? | the request | ours |
| Status | 4xx | 500 |
| What does the visitor see? | what they can do about it | "something went wrong", and a number |
| Into the log? | one line is enough | everything, with where it happened. Maybe wake somebody |

For the first kind, make your own type:

```js
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

if (!task) throw new HttpError(404, 'no such task');
```

## 3. ⚠️ Don't believe every `err.status`

This is in nearly every tutorial:

```js
res.status(err.status ?? 500).json({ error: err.message });      // ❌
```

Looks clever. But errors from **other libraries** have a `status`, too. Say you call a payment service with the wrong key. It says 401, and its library throws an error with `status: 401`. In my test, the visitor got this:

```
401  {"error":"payment service: bad key sk_live_1"}
```

Two things went wrong. The visitor's app sees a 401, thinks "not logged in", and throws them out. And the message contained our key. So only trust your **own** type:

```js
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const ours = err instanceof HttpError;
  if (!ours) console.error({ id: req.id, err });
  res.status(ours ? err.status : 500)
     .json({ error: ours ? err.message : 'something went wrong', id: req.id });
});
```

```
500  {"error":"something went wrong","id":"7f3462fd-…"}
```

With the `id`, you find the whole story in your log. (Broken JSON should still be a 400 and not a 500. [The example](./examples/stack.mjs) includes that.)

## 4. What Express does without you

It answers with a web page. And on your computer, it's a very talkative one:

```
<pre>Error: cannot reach the database at 10.0.0.7
   at file:///srv/shop/server.js:15:38
```

With `NODE_ENV=production`, it only says `Internal Server Error`. Set that on every server. But don't rely on it: with your own handler, it doesn't matter if somebody forgets.

## 5. The one that ends everything

```js
app.get('/cb', () => {
  setTimeout(() => { throw new Error('in a callback'); }, 10);
});
```

No handler can catch that. The process ends, for all visitors. What helps:

1. Use functions with promises, and `await` them.
2. Something has to start the server again: Docker, systemd, Kubernetes.
3. Write it down before it ends:

```js
process.on('uncaughtException', (err) => {
  console.error(err);
  process.exit(1);           // yes, end it!
});
```

⚠️ Many use this function to simply **carry on**. After an error like that, nobody knows what state the program is in: half a payment, a connection that was never given back. Ending and starting fresh takes two seconds, and is honest.

## 6. If the answer has already begun (For later)

You're sending a large export, and in the middle of it the database fails. The 200 has already gone out. You can't take it back. That's what `if (res.headersSent) return next(err)` is for: Express then cuts the connection, and the client notices that something's missing:

```
curl: (18) transfer closed with outstanding read data remaining
```

Without this line, you'd get a second error in the error handler.

## 7. What should an error look like?

For small APIs, `{"error": "…", "id": "…"}` is fine. The main thing is that it's **always the same**. For larger ones, there's a standard with the title "Problem Details" (RFC 9457): [topic 12](../12-restful-api-design/04-proper-status-codes.md).

## In your language

| | One place for all errors | Careful |
|---|---|---|
| FastAPI | `@app.exception_handler(MyError)` | |
| Go | there isn't one: `if err != nil` in each place. A small wrapper around your handlers helps | a `panic` in your own goroutine ends the server |
| Spring | `@RestControllerAdvice` | |
| ASP.NET | `app.UseExceptionHandler()`, `IExceptionHandler` | `UseDeveloperExceptionPage` only at home |

## Practice

Your handler answers with `err.message` for everything under 500. What could be in it?

<details>
<summary>Answer</summary>

Whatever any library has written: addresses of internal servers, file paths, parts of an SQL command, keys. "Under 500" says nothing about who made the error. The question isn't which number it has, but **whether you've written this text yourself, for a visitor**.

</details>

## Cheat sheet

```
(err, req, res, next)       four! At the very end
throw new HttpError(404, …) for expected ones
instanceof HttpError        only show texts of your own
everything else             500, "something went wrong", with a number
res.headersSent             → next(err)
callbacks                   an error in there ends the server
uncaughtException           write it down, then exit(1)
```

---

[← 06. From others](./06-third-party-middleware.md) · [11 index](./README.md) · **Next:** [08. The order](./08-execution-order.md) →
