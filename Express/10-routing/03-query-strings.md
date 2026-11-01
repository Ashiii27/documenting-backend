# Query strings (`req.query`)

Everything after `?` in the URL, parsed into an object:

```
GET /search?q=ada&limit=20&tags=a&tags=b
                │
                ▼
req.query = { q: 'ada', limit: '20', tags: ['a', 'b'] }
```

Query strings are for **modifying** a request whose resource is already identified
by the path: filtering, sorting, pagination, search, field selection.

> Verified on Express 5.3.0 / Node v22.22.3. Note the parser changed between
> Express 4 and 5 — §3 is the section that breaks copied code.

## 1. The basics

```js
app.get('/search', (req, res) => {
  res.json({ query: req.query, keys: Object.keys(req.query) });
});
```

```console
$ curl "http://localhost:3471/search?a=1"
{"query":{"a":"1"},"keys":["a"]}

$ curl "http://localhost:3471/search?a=1&a=2&a=3"
{"query":{"a":["1","2","3"]},"keys":["a"]}

$ curl "http://localhost:3471/search?q=hello+world"
{"query":{"q":"hello world"},"keys":["q"]}

$ curl "http://localhost:3471/search?empty="
{"query":{"empty":""},"keys":["empty"]}

$ curl "http://localhost:3471/search?noequals"
{"query":{"noequals":""},"keys":["noequals"]}

$ curl "http://localhost:3471/search?x=1&y="
{"query":{"x":"1","y":""},"keys":["x","y"]}
```

What that tells you:

| Input | `req.query` | Surprise |
|---|---|---|
| `?a=1` | `{ a: '1' }` | string, not number |
| `?a=1&a=2&a=3` | `{ a: ['1','2','3'] }` | repeated key → **array** |
| `?q=hello+world` | `{ q: 'hello world' }` | `+` decoded as space |
| `?empty=` | `{ empty: '' }` | present but falsy |
| `?noequals` | `{ noequals: '' }` | bare key allowed |
| no `?` at all | `{}` | never `undefined` |

**A key's type depends on how many times the client sent it.** That's the single
biggest source of query bugs:

```js
const tags = req.query.tags;      // 'a'  OR  ['a','b']  OR  undefined
```

Normalise once, at the edge:

```js
const asArray = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const tags = asArray(req.query.tags);      // always an array
```

## 2. Everything is a string — coerce and bound it

```js
const limit = Math.min(Number(req.query.limit) || 20, 100);
const page = Math.max(Number(req.query.page) || 1, 1);
```

Without bounds, `?limit=100000` is a denial-of-service, and `?page=-5` is a negative
`OFFSET` in your SQL.

A small parsing layer pays for itself immediately:

```js
function parseListQuery(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const sort = ['name', 'createdAt', 'id'].includes(query.sort) ? query.sort : 'id';
  const order = query.order === 'desc' ? 'DESC' : 'ASC';     // allowlist, not interpolation
  const q = typeof query.q === 'string' ? query.q.slice(0, 200) : undefined;
  return { page, limit, sort, order, q, offset: (page - 1) * limit };
}
```

Two rules encoded there:

- **Allowlist** anything that reaches `ORDER BY` or a column name. It can't be
  parameterised like a value can.
- **Clamp** anything numeric. Validation is not optional just because it came from
  the URL.

## 3. The parser changed: Express 4 ≠ Express 5

Express 4 defaulted to the `extended` parser (`qs`), which turns bracketed keys
into nested objects. **Express 5 defaults to `simple`** (Node's `querystring`),
which treats them as literal keys. Verified on 5.3.0:

```console
$ curl -g "http://localhost:3472/search?filter[name]=x&filter[age]=2"
{"query":{"filter[name]":"x","filter[age]":"2"}}

$ curl -g "http://localhost:3472/search?arr[]=1&arr[]=2"
{"query":{"arr[]":["1","2"]}}
```

So in Express 5, `req.query.filter` is `undefined` and you have two keys literally
named `filter[name]` and `filter[age]`. Code written for v4 that does
`req.query.filter.name` breaks silently.

### Opting back into `extended`

```js
app.set('query parser', 'extended');
```

```console
$ curl -g "http://localhost:3473/ext?filter[name]=x&filter[age]=2"
{"query":{"filter":{"name":"x","age":"2"}}}
```

The setting is per-app and must be set before routes are used. Options:

| Value | Behaviour |
|---|---|
| `'simple'` | default in v5; flat keys, arrays on repeat |
| `'extended'` | default in v4; nested objects/arrays via `qs` |
| `false` | `req.query` is an empty object (access `req.url` yourself) |
| custom function | `(str) => parsedObject` — full control |

**Recommendation:** keep `simple`. Nested query objects are a specification
nobody's frontend actually uses, they invite prototype-pollution bugs
(`?__proto__[x]=1`), and flat keys are trivially validated. If your clients already
send `filter[role]=admin`, switch to `extended` deliberately and document it.

### curl gotcha

```console
$ curl "http://localhost:3471/search?filter[name]=x"
# (no output — curl treats [] as a glob)

$ curl -g "http://localhost:3471/search?filter[name]=x"      # ✅ -g disables globbing
```

`curl` interprets `[` `]` as URL glob ranges. Use `-g` (or `--globoff`) whenever
you test bracket-style query params. This cost me an empty response the first time.

## 4. Validating: parse, don't validate in place

Handlers stay readable if parsing happens once, up front:

```js
const LIMITS = { page: [1, 10_000], limit: [1, 100] };

app.get('/items', async (req, res) => {
  const { page, limit } = coercePagination(req.query);   // throws 400 on garbage
  res.json(await db.items.list({ page, limit }));
});
```

Or with a schema library — `zod` in particular maps cleanly because query values
are strings:

```js
import { z } from 'zod';

const ListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(['name', 'createdAt', 'id']).default('id'),
  q: z.string().max(200).optional(),
});

app.get('/items', (req, res) => {
  const parsed = ListQuery.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ errors: parsed.error.issues });
  res.json(parsed.data);      // numbers, defaults, allowlisted values
});
```

`z.coerce` is the key: it converts `"20"` → `20` and rejects `"abc"`. This is the
one place where a schema library clearly beats hand-written checks.

## 5. Arrays, repeated keys, and CSV

```
?tag=a&tag=b        → ['a','b']       (works with both parsers)
?tag=a,b            → 'a,b'           (a string — split it yourself)
?tag[]=a&tag[]=b    → {'tag[]': [...]}  (simple) / { tag: [...] } (extended)
```

Accept both forms if your clients are inconsistent:

```js
function tagsFrom(query) {
  const raw = query.tag ?? query['tag[]'];
  if (raw === undefined) return [];
  const list = Array.isArray(raw) ? raw : String(raw).split(',');
  return list.map((t) => t.trim()).filter(Boolean);
}
```

## 6. `req.query` vs the rest of the URL

```js
app.get('/search', (req, res) => {
  res.json({
    path: req.path,                 // '/search'
    originalUrl: req.originalUrl,   // '/search?q=ada'
    query: req.query,               // { q: 'ada' }
    raw: req.url,                   // '/search?q=ada'
  });
});
```

Inside a mounted router `req.path` is the remainder and `req.baseUrl` is the
prefix — but `req.query` is always the full query string. There's no per-router
partition of the query.

## 7. Caching and CDNs — why query strings matter

A URL with a query string is a **different resource** to browsers and (when
configured) to CDNs, but many caches ignore queries by default. Consequences:

- `GET /items?page=2` may be served from a cache that only keys on `/items`.
- Marketing params (`?utm_source=…`) fragment your cache and Google's indexing.
- If a response varies by query, say so:
  `res.set('Cache-Control', 'public, max-age=60')` plus
  `res.set('Vary', 'Accept-Encoding')` as appropriate — and don't cache
  authenticated responses at all (`Cache-Control: private, no-store`).

## 8. Pitfalls

- **Assuming a string.** `?tag=a&tag=b` gives an array; `.toLowerCase()` crashes.
- **Assuming a nested object (Express 4 habit).** In v5 `req.query.filter` is
  `undefined` unless you set the parser to `extended`.
- **`Number()` without bounds.** `?limit=999999` or `?page=-1` reaches your DB.
- **Interpolating `sort`/`order` into SQL.** Allowlist them.
- **Trusting `q` blindly.** It goes into `LIKE` patterns, log lines, and sometimes
  HTML — escape per destination.
- **Prototype pollution with `extended`.** `?__proto__[admin]=true` has historically
  poisoned objects; another reason to prefer `simple`.
- **curl returning nothing** for `?a[b]=1` — you forgot `-g`.
- **Using query params for resource identity** (`/users?id=7`) — breaks caching and
  reads badly; put it in the path.

## 9. Cheat sheet

```js
req.query                       // {} when absent, strings when present
req.query.a                     // '1'
req.query.a                     // ['1','2','3'] when repeated
const asArray = (v) => v === undefined ? [] : [].concat(v);

app.set('query parser', 'extended');   // v4-style nesting (opt-in)

Number(req.query.limit) || 20
Math.min(Number(req.query.limit) || 20, 100)
['id','name'].includes(req.query.sort) ? req.query.sort : 'id'
z.coerce.number().int().min(1).max(100)
```

```
params → select the resource      /users/7
query  → modify the response      /users?role=admin&sort=name
body   → the payload              { "name": "Ada" }

curl gotcha: use -g for ?a[b]=1
```
