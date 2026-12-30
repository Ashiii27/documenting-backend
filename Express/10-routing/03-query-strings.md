# Query strings (`req.query`)

> `/tasks?tag=tea` works. One day somebody sends `/tasks?tag=tea&tag=milk`, and your server answers with a 500: "`toLowerCase` is not a function".

**New to this?** Read sections 1 to 3.

## 1. What arrives

Everything after the `?` is for wishes: filter, sort, "page 2, please".

| Somebody sends | `req.query` |
|---|---|
| `?a=1` | `{ a: "1" }`, a text |
| `?a=1&a=2` | `{ a: ["1", "2"] }`, **a list** |
| `?a=` or `?a` | `{ a: "" }` |
| `?a=x+y` or `?a=x%20y` | `{ a: "x y" }` |
| `?a[b]=1` | `{ "a[b]": "1" }` |
| nothing | `{}` |

So `req.query.a` can be three things: a text, a list, or not there. And the **client** decides which, not you. That's the 500 from the beginning.

```js
const one = (v) => (Array.isArray(v) ? v[0] : v);
const many = (v) => (v === undefined ? [] : [].concat(v));
```

A real plus has to be sent as `%2B`. If somebody searches for `C++` and your log says `"C  "`, their client has forgotten that.

## 2. Limits, or somebody else sets them

```js
const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
```

Read from the inside: make it a number, take 20 if it isn't one, at least 1, at most 100. Without this line, `?limit=99999999` fetches your whole database into memory. **Every list needs an upper limit.** And tell people about it in your documentation.

Should nonsense be corrected quietly (as here), or refused with a 400? For `limit`, both are fine. For a filter, always refuse: if somebody writes `?stauts=open`, they believe that they're seeing only open orders, and in fact they're seeing all of them.

## 3. ⚠️ Sorting

```js
db.query(`SELECT * FROM tasks ORDER BY ${req.query.sort}`);   // ❌
```

Whatever is in there becomes part of the command: [SQL injection](../../Security/20-api-security/01-injection.md). And here, the usual protection with `$1` doesn't work, because names of columns can't be passed that way. So use a list of what's allowed:

```js
const columns = { title: 'title', newest: 'created_at DESC' };
const order = Object.hasOwn(columns, req.query.sort) ? columns[req.query.sort] : 'id';
```

(Why `Object.hasOwn` and not just `columns[…] ?? 'id'`? Because `?sort=constructor` exists on every object.)

## 4. Let a library do it

If there are more than two, describe what you expect, and check it in one go:

```js
import { z } from 'zod';

const ListQuery = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(['title', 'newest']).default('newest'),
  done: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});

app.get('/tasks', (req, res) => {
  const result = ListQuery.safeParse(req.query);
  if (!result.success) return res.status(400).json({ error: result.error.issues });
  const { page, limit, sort, done } = result.data;   // real numbers, real defaults
});
```

`strictObject` refuses names that it doesn't know. That catches `stauts`.

⚠️ For `done`, don't use `z.coerce.boolean()`. It turns the text `"false"` into **`true`**, because in JavaScript, every text that isn't empty counts as true.

And one new thing in Express 5: you can't store the result in `req.query` any more.

```
TypeError: Cannot set property query of #<IncomingMessage> which has only a getter
```

Many older validation packages do exactly that. Put it into `res.locals.query`, or use it directly.

## 5. Lists inside of lists (For later)

Express 4 turned `?filter[name]=ada` into an object. Express 5 doesn't, unless you ask for it:

```js
app.set('query parser', 'extended');
```

I'd leave it. With objects, there are more possible shapes, and so more to check. A MongoDB query like `find({ email: req.query.email })` even becomes [a security hole](../../Security/20-api-security/01-injection.md) if somebody sends `?email[$ne]=x`.

There's also a silent limit: only the first **1,000** entries arrive. I sent 1,200, and 200 were simply gone. For large amounts, use a [body](./04-request-body.md).

## 6. Pages (For later)

`?page=2&limit=20` is easy to build. With a lot of data, two problems appear: page 5,000 is slow, because the database has to count past 100,000 rows first. And if something new comes in while somebody is turning the page, they see one entry twice.

The better way is "20 after **this** one": `?after=8812&limit=20`. [Topic 12](../12-restful-api-design/) and [the one on databases](../../Database/22-databases-in-depth/) show how.

## Things people get wrong

- **Searching with `curl` without quotation marks.** `curl localhost:3000/tasks?a=1&b=2` sends only `a=1`. The `&` is a command of the shell. Always put the address in quotation marks.
- **Secrets in the address.** `?token=…` ends up in every log.
- **"Caches ignore what's after the question mark."** Most don't: for browsers and most CDNs, `?a=1` and `?a=2` are two entries. And that's why `?utm_source=…` can make your cache useless. In your CDN, you can set which ones count.

## In your language

| | The first value | All of them |
|---|---|---|
| Express | could be a list! | `[].concat(req.query.tag ?? [])` |
| Go | `r.URL.Query().Get("tag")` | `r.URL.Query()["tag"]` |
| FastAPI | `tag: str` | `tag: Annotated[list[str], Query()]` |
| Spring | `@RequestParam String tag` | `@RequestParam List<String> tag` |
| ASP.NET | `string tag` | `string[] tag` |

In the last three, you write the type down, and the check happens automatically: `limit: int` with `?limit=abc` is an error of the client at once. In Express, it's your job.

## Cheat sheet

```
always text, or a list of texts. Never a number
[].concat(v ?? [])               always a list
Math.min(Math.max(n || 20, 1), 100)
sort                             only from a list of allowed names
unknown filter                   400, not silently ignored
z.coerce.boolean()               "false" becomes true!
req.query = …                    not possible in Express 5
curl "…?a=1&b=2"                 with quotation marks
```

---

[← 02. Parts of the address](./02-route-parameters.md) · [10 index](./README.md) · **Next:** [04. The body](./04-request-body.md) →
