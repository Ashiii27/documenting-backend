# Request body (`req.body`)

`req.body` is **not** parsed for you. Express hands you a raw stream, and until a
body-parsing middleware consumes it, `req.body` is `undefined`.

```js
app.use(express.json());          // ← without this line, req.body is undefined
app.post('/echo', (req, res) => res.json({ body: req.body }));
```

> Verified on Express 5.3.0 / Node v22.22.3. The 400/413 responses quoted below are
> the actual default error pages.

## 1. The one-line setup

```js
const express = require('express');
const app = express();

app.use(express.json());                                  // application/json
app.use(express.urlencoded({ extended: false }));         // HTML forms
```

`express.json`, `express.urlencoded`, `express.raw`, and `express.text` are
re-exports of `body-parser` — bundled since Express 4.16, so **you don't install
anything extra**. Older tutorials that say `npm i body-parser` are pre-2018.

Order matters: parsers must be registered **before** the routes that read the body.

## 2. Without the parser: `undefined`, not `{}`

This is the Express 5 behaviour change that quietly breaks v4 code:

```console
json body        -> {"body":{"user":{"name":"ada"},"tags":[1,2]},"typeof":"object"}
empty body       -> {"typeof":"undefined"}
no content-type  -> {"typeof":"undefined"}
form-urlencoded  -> {"typeof":"undefined"}
```

Three separate conditions all have to line up:

1. **A parser is mounted** (`express.json()`).
2. **The request has a matching `Content-Type`** — `application/json`, optionally
   with `charset=utf-8`. A `POST` with no content type or `text/plain` is ignored.
3. **The body is non-empty.** With `Content-Type: application/json` and zero bytes,
   `req.body` is `undefined` in Express 5.

So defensive code looks like:

```js
app.post('/echo', (req, res) => {
  const body = req.body ?? {};         // ← v4 habit: assume {}
  res.json({ body });
});
```

Or validate strictly, which is better:

```js
if (req.body === undefined) return res.status(400).json({ error: 'expected a JSON body' });
```

`typeof req.body === 'object'` is true for arrays and `null` as well — the guard that
actually means "usable JSON object" is:

```js
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
```

## 3. JSON

```js
app.use(express.json());
```

```console
$ curl -X POST -H 'content-type: application/json' \
       -d '{"user":{"name":"ada"},"tags":[1,2]}' http://localhost:3471/echo
{"body":{"user":{"name":"ada"},"tags":[1,2]},"typeof":"object"}
```

Nested objects and arrays come back as real JS values — JSON is a type-preserving
format, so unlike query strings you get numbers and booleans for free.

### Options you'll actually use

```js
app.use(
  express.json({
    limit: '1mb',                              // default 100kb — verified
    strict: true,                              // only arrays/objects at the top level
    type: ['application/json', 'application/vnd.api+json'],
    verify: (req, res, buf) => {               // raw Buffer, for signature checks
      req.rawBody = buf;
    },
  }),
);
```

| Option | Default | Why change it |
|---|---|---|
| `limit` | `100kb` | uploads / batch endpoints need more; **keep it small elsewhere** |
| `strict` | `true` | `false` accepts primitives (`"hello"`, `42`) as the whole body |
| `type` | `application/json` | accept vendor media types (verified working) |
| `inflate` | `true` | set `false` to reject compressed bodies |
| `verify` | – | capture the raw bytes for HMAC/webhook verification |

The default limit is real — verified: a **150 KB** JSON body gets `413`, a 90 KB one
is accepted, and the error carries `limit: 102400`.

```console
$ curl -o /dev/null -w "%{http_code}" -X POST -H 'content-type: application/json' --data-binary @huge.json http://localhost:3477/j
413
```

## 4. HTML forms (`express.urlencoded`)

```js
app.use(express.urlencoded({ extended: false }));
```

```console
$ curl -X POST -H 'content-type: application/x-www-form-urlencoded' -d 'a=1&b=2' http://localhost:3473/tasks
{"verb":"POST","body":{"a":"1","b":"2"}}
```

Values are **strings** — forms don't have types. `extended` controls bracket syntax:

```console
flat   (extended: false)  a[b]=1&c=2  →  {"a[b]":"1","c":"2"}
nested (extended: true )  a[b]=1&c=2  →  {"a":{"b":"1"},"c":"2"}
```

- `extended: false` uses Node's `querystring` — flat, no nesting, no
  prototype-pollution surface. **Prefer it.**
- `extended: true` uses `qs` — nested objects, needed for `user[address][city]`
  style forms.

Note this mirrors the `req.query` parser story in
[03-query-strings.md](./03-query-strings.md): same trade-off, same advice.

## 5. Non-JSON bodies

```js
app.use(express.text());                   // text/plain → string
app.use(express.raw({ type: 'application/octet-stream' }));   // → Buffer
```

```console
$ curl -X POST -H 'content-type: text/plain' -d 'raw text here' http://localhost:3477/text
{"body":"raw text here","typeof":"string"}
```

Use `express.raw` for webhooks — Stripe, GitHub, and Slack sign the **raw bytes**,
and `JSON.parse` → re-stringify would break the signature:

```js
app.post('/webhooks/stripe',
  express.raw({ type: 'application/json' }),
  (req, res) => {
    const sig = req.get('stripe-signature');
    const event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_SECRET);
    // req.body is a Buffer here
    res.json({ received: true });
  });
```

That's why a global `app.use(express.json())` before the webhook route is a bug: it
consumes the stream first, and the route can't get the raw bytes back.

## 6. When parsing fails

Bad JSON doesn't reach your handler — `body-parser` throws, and because it's
synchronous middleware the error goes to Express's error path. With no error
handler, you get the default HTML page. Verified:

```console
$ curl -i -X POST -H 'content-type: application/json' -d '{"a":' http://localhost:3471/echo
HTTP/1.1 400 Bad Request
Content-Type: text/html; charset=utf-8

<pre>SyntaxError: Unexpected end of JSON input<br> ...
```

And for an oversized body:

```console
status=413 type=text/html; charset=utf-8
<pre>PayloadTooLargeError: request entity too large
```

The thrown error carries machine-readable fields:

```
{ statusCode: 400, type: 'entity.parse.failed', body: '{"a":' }
{ status: 413, type: 'entity.too.large', limit: 1024, expected: 2008, length: 2008 }
```

So one error handler turns both into JSON for an API client:

```js
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'malformed JSON body' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'payload too large' });
  }
  next(err);                       // anything else → the real handler
});
```

That's 8 lines and it replaces a 20-line HTML stack trace in your logs with a
useful client error. Note `err.status`/`err.statusCode` is already set — use it
rather than hardcoding 400.

## 7. `req.body` is untrusted input

The parser guarantees *shape* (valid JSON, size within limit), nothing else. It
will not stop:

- **mass assignment**: `PATCH /users/7` with `{"role":"admin"}` — if you spread the
  body into an update, you just privilege-escalated a user.

  ```js
  await db.users.update(id, req.body);                        // ❌ role, isAdmin, id…
  const { name, email } = pick(req.body, ['name', 'email']);  // ✅ allowlist
  await db.users.update(id, { name, email });
  ```

- **type confusion**: `{"id":"7"}` vs `{"id":7}`; `{"tags":"a"}` where you expect
  an array.
- **huge nesting / deep objects**: bounded by `limit` in bytes, not in depth.
- **`__proto__` keys**: `JSON.parse` creates a real own property, so
  `Object.assign(target, req.body)` can still poison things. Merge with an
  allowlist, or use `Object.create(null)` targets.

Validate at the boundary with a schema (zod/joi/ajv) and pass a typed object onward:

```js
const CreateUser = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  age: z.number().int().min(0).optional(),
});

app.post('/users', (req, res) => {
  const parsed = CreateUser.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ errors: parsed.error.issues });
  // parsed.data has exactly the declared fields — no extras
});
```

Stripping unknown keys is the default in zod object schemas, which is precisely the
mass-assignment defence.

## 8. Bodies on GET and DELETE

`GET` and `HEAD` shouldn't have bodies — caches, proxies, and clients disagree about
what to do with them, and `fetch()` refuses `GET` with a body outright. Put filters
in the query string.

`DELETE` *may* have a body in the spec, but support is patchy (`fetch` allows it,
some proxies strip it). For bulk deletes prefer `POST /items/bulk-delete` or ids in
the path/query.

## 9. Pitfalls

- **`req.body` is `undefined`** → no parser mounted, wrong/missing `Content-Type`, or
  an empty body (Express 5 doesn't default to `{}`).
- **Parser mounted after the route** → the route sees `undefined`.
- **`app.use(express.json())` before a webhook route** → the raw bytes are gone.
- **Trusting `extended: true` on public forms** → nesting enables prototype
  pollution tricks.
- **`limit` left at default for an upload endpoint** → 413 at 100kb. Raise it
  *there*, not globally.
- **Spreading `req.body` into an ORM update** → mass assignment.
- **Returning `err.message` to the client** → leaks internals; map error types to
  statuses instead.
- **Expecting numbers.** JSON preserves types; form-urlencoded does not. Two code
  paths, one schema — coerce in the schema, not in twenty handlers.

## 10. Cheat sheet

```js
app.use(express.json());                              // 100kb default
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));     // HTML forms
app.use(express.text());                              // text/plain → string
app.use(express.raw({ type: 'application/json' }));   // webhooks → Buffer

req.body                    // undefined if nothing matched
req.body ?? {}
req.is('application/json')  // did the client send JSON?

// error mapping
err.type === 'entity.parse.failed'  → 400
err.type === 'entity.too.large'     → 413
```

```
body-parser is bundled with Express (≥4.16) — no extra install
order: middleware → routes
never: spread req.body into an update
```
