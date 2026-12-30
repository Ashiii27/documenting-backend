# Request body (`req.body`)

> Somebody changes their name. They send `{"name": "Ada", "isAdmin": true}`. You store what has arrived. Congratulations, you have a new administrator.

**New to this?** Read sections 1 to 4.

## 1. Why is it `undefined`?

The question that every beginner asks. The body arrives in pieces, after the headers, and somebody has to collect it and make an object of it. Express only does that if you say so:

```js
app.use(express.json());        // before the routes!
app.post('/tasks', create);
```

If it's still `undefined`, it's one of these four:

```mermaid
flowchart TB
  a{{"express.json()<br/>is there?"}} -->|"no"| a1["add it"]
  a -->|"yes"| b{{"above<br/>the route?"}}
  b -->|"no"| b1["move it up"]
  b -->|"yes"| c{{"Content-Type:<br/>application/json?"}}
  c -->|"no"| c1["the client must send it"]
  c -->|"yes"| d["the body was empty"]
```

The third is the most common. `curl -d '{…}'` says that it's sending a **form**, unless you add `-H 'content-type: application/json'`. And `fetch` says "text".

With an empty body, you get `undefined` or `{}`, depending on the client. So check for both.

⚠️ `const { title } = req.body` crashes with `undefined`, and the client gets a 500, although it was **their** mistake. In Express 4 it was `{}`, and that's why old code does this without a check.

## 2. Never store what arrives

```js
Object.assign(user, req.body);                       // ❌
await db.users.update(id, req.body);                 // ❌

const { name, email } = req.body;                    // ✅ only what's allowed
await db.users.update(id, { name, email });
```

This is called **mass assignment**. In 2012, somebody used it to get write access to other people's projects at GitHub. The website never showed a field for it. That doesn't matter: anyone can send anything.

In the [example](./examples/tasks.mjs), I tried it with `{"title":"wash cup","isAdmin":true,"id":99}`:

```
{"id":2,"done":false,"title":"wash cup"}
```

Neither the `id` nor `isAdmin` came through.

## 3. Check it

`express.json()` only guarantees that it's **valid JSON**. Not that `title` is there, or that it's a text. So describe what you expect:

```js
import { z } from 'zod';

const NewTask = z.object({
  title: z.string().trim().min(1).max(200),
  done: z.boolean().default(false),
});

app.post('/tasks', (req, res) => {
  const result = NewTask.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: result.error.issues });
  const task = store.create(result.data);      // only title and done, whatever was sent
  res.status(201).location(`/tasks/${task.id}`).json(task);
});
```

`z.object` throws away everything that it doesn't know. This closes the hole from section 2 as well. More in [topic 16](../16-database-to-express/04-data-validation-zod-joi.md).

**Set a maximum for every text.** Otherwise, somebody stores 90 KB in "name", and each list that shows it becomes slow.

## 4. Errors before your function

Broken JSON never gets to you. Express answers itself, and with a web page:

```
<pre>SyntaxError: Unexpected end of JSON input<br> at JSON.parse …
```

With file names from your server in it, as long as `NODE_ENV` isn't `production`. For an API, you want JSON:

```js
app.use((err, req, res, next) => {              // four parameters, at the very end
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);        // for us
  res.status(status).json({ error: status < 500 ? 'that request makes no sense' : 'something went wrong' });
});
```

| | |
|---|---|
| broken JSON | 400 |
| larger than allowed (100 KB by default) | 413 |
| a strange character set | 415 |
| only `5` or `null` as body | 400. At the top, only `{…}` and `[…]` are allowed |

[The whole story about errors](../11-middleware/07-error-handling-middleware.md).

## 5. Size

100 KB is plenty for JSON. If one route needs more, allow it **there**:

```js
app.post('/import', express.json({ limit: '5mb' }), importTasks);
app.use(express.json());       // for all others, below it
```

Why not 50 MB for everything? The whole body goes into memory, and is taken apart in one piece. During that time, [nobody else gets an answer](../../Foundations/04-nodejs-core/03-blocking-vs-non-blocking.md). Files don't belong into JSON at all, but [here](../../BeyondREST/26-realtime-webhooks-uploads/).

## 6. Other formats (For later)

| | |
|---|---|
| `express.urlencoded({ extended: false })` | HTML forms. All values are texts, a box that isn't ticked is missing |
| `express.text()` | plain text |
| `express.raw({ type: 'application/json' })` | the unchanged bytes |
| forms with files | not included. [`busboy`, `multer`](../../BeyondREST/26-realtime-webhooks-uploads/) |

When do you need the unchanged bytes? For **webhooks**. Stripe or GitHub sign exactly what they send. If you parse it and turn it into JSON again, a space is different, and the signature is wrong. So this route has to be **above** `express.json()`. [An example](../../BeyondREST/26-realtime-webhooks-uploads/).

## 7. Big numbers get broken (For later)

```
sent:     {"n": 12345678901234567890}
arrived:  {"n": 12345678901234567000}
```

No error! JavaScript can't store such large numbers exactly. That's why APIs send large ids as text: `"id": "12345678901234567890"`. And a date is also just a text in JSON: you have to turn it into a date yourself. [More about this](../../JavaScript/03-javascript-fundamentals/).

## In your language

| | Reading and checking |
|---|---|
| Express | `express.json()`, then zod |
| Go | `json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&in)`. ⚠️ No limit without `MaxBytesReader` |
| FastAPI | `def create(task: NewTask)` with a Pydantic model |
| Spring | `create(@Valid @RequestBody NewTask task)`. ⚠️ Without `@Valid`, your rules aren't checked |
| ASP.NET | `(NewTask task) => …`, with checks since .NET 10 through `AddValidation()` |

In all of them: use a **special type for the input**, and not your database class. Otherwise, you've got mass assignment again.

## Cheat sheet

```
app.use(express.json())          above the routes
undefined?                       parser? order? Content-Type? empty?
const { a, b } = req.body        never the whole body into the database
z.object({…}).safeParse(body)    checks, and throws away the rest
max(200) for every text
limit                            100 KB. More only for single routes
express.raw                      for webhooks, above express.json
```

---

[← 03. After the question mark](./03-query-strings.md) · [10 index](./README.md) · **Next:** [05. Several methods, one address](./05-route-chaining.md) →
