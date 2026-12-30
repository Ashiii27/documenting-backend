# `node:url`: Parsing URLs

> Someone searches for `tea & cake`. Your address becomes `/search?q=tea & cake`, and the server only sees `tea `. Addresses look like text, but you shouldn't treat them like text.

> **Verification:** all results were printed by Node.js 26.15.

## 1. The parts

`URL` is always there. You don't have to import it.

```js
const url = new URL('https://api.example.com:8443/v1/users/42?tab=posts&tag=a&tag=b#top');
```

| Part | Value | |
|---|---|---|
| `url.protocol` | `https:` | with the colon |
| `url.hostname` | `api.example.com` | |
| `url.port` | `8443` | as text. **Empty** if it's the usual one (443, 80) |
| `url.host` | `api.example.com:8443` | both together |
| `url.origin` | `https://api.example.com:8443` | what browsers compare for CORS |
| `url.pathname` | `/v1/users/42` | |
| `url.search` | `?tab=posts&tag=a&tag=b` | |
| `url.hash` | `#top` | **never reaches the server** |

## 2. What comes after the `?`

```js
url.searchParams.get('tab');        // 'posts'
url.searchParams.getAll('tag');     // ['a', 'b']
url.searchParams.get('nope');       // null
```

Everything is text, or `null`. `?page=2` gives `'2'`. And a visitor can write `?page=-1`, `?page=abc`, or `?page=1&page=2`. So check it before you use it:

```js
const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1);
```

## 3. Building addresses

Never with `+`:

```js
const bad = 'https://shop.example/search?q=' + term;       // ❌ breaks with & # ? and spaces

const url = new URL('https://shop.example/search');        // ✅
url.searchParams.set('q', 'tea & cake');
url.href;                                                  // …/search?q=tea+%26+cake
```

If you only need one value inside a path, use `encodeURIComponent`:

```js
`/files/${encodeURIComponent('a b&c')}`                    // /files/a%20b%26c
```

A space becomes `+` after the `?`, and `%20` elsewhere. Servers understand both there. If you see `%2520`, something was encoded **twice**.

### Joining a base and a path: the slash matters

```js
new URL('x',  'https://a.dev/api/v1').href;      // https://a.dev/api/x        v1 is gone!
new URL('x',  'https://a.dev/api/v1/').href;     // https://a.dev/api/v1/x
new URL('/x', 'https://a.dev/api/v1/').href;     // https://a.dev/x
```

This is an evening-eater when the base address comes from a setting. Without a slash at the end, the last part counts as a file and gets replaced. Rule: **the base ends with `/`, and the part doesn't begin with one.**

## 4. Is it a good address?

```js
URL.canParse('not a url');                 // false
URL.parse('not a url');                    // null
new URL('not a url');                      // throws ERR_INVALID_URL
```

If the address comes from outside, `new URL` can throw. In a server, that can [end everything](./03-http.md). `URL.parse` is the safe one.

**But "valid" doesn't mean "harmless":**

```js
URL.canParse('javascript:alert(1)');       // true
URL.canParse('file:///etc/passwd');        // true
```

| You want to | Check as well |
|---|---|
| show it as a link | `protocol` is `https:` or `http:`. Otherwise somebody can run code in your page |
| fetch it from your server | also that it doesn't lead into your **own network**: [SSRF](../../Security/20-api-security/02-when-your-server-makes-requests.md) |
| send people there after login (`?next=…`) | that it stays on your site |

For the third, people often check `next.startsWith('/')`. That isn't enough:

```js
new URL('//evil.example', 'https://a.dev').href;      // https://evil.example/
```

Compare the origin instead:

```js
const target = URL.parse(next, 'https://a.dev');
const safe = target?.origin === 'https://a.dev' ? target.pathname + target.search : '/';
```

## 5. In other languages

| Language | Take apart | Build the `?…` part |
|---|---|---|
| Node.js | `URL.parse(text)` | `new URLSearchParams({ q: term })` |
| Python | `urllib.parse.urlsplit(text)` | `urllib.parse.urlencode({"q": term})` |
| Go | `url.Parse(text)` | `url.Values{"q": {term}}.Encode()` |
| Java | `URI.create(text)` | `URLEncoder.encode(term, UTF_8)` |
| C# | `new Uri(text)` | `QueryHelpers.AddQueryString(…)` |

(Not run here.) Different languages don't always agree about strange addresses. Attackers use that: one program checks it, and another one fetches it. So use the address that you've **checked and put together again**, and not the original text.

## 6. Two old things you'll still see

- **`url.parse(…)`** (with a small `u`, from `node:url`) is deprecated. It accepts nonsense, and Node warns you: "prone to errors that have security implications". The new one is `URL.parse(…)`, with capital letters. Confusing, I know.
- **`fileURLToPath(import.meta.url)`** was needed to find your own folder. Today, there's [`import.meta.dirname`](../05-nodejs-essentials/03-global-objects.md).

## Cheat sheet

```
URL.parse(text, base)          null if it's nonsense
url.searchParams.get / getAll  text or null. Check it!
url.searchParams.set(k, v)     encodes for you
encodeURIComponent(v)          one value in a path
base ends with /               or the last part is replaced
valid ≠ harmless               check protocol and origin
```

## Practice

A setting says `API_URL=https://partner.example/v2`. The code: `new URL('/orders', process.env.API_URL)`. The partner answers 404. Why?

<details>
<summary>Answer</summary>

`/orders` begins with a slash, so it starts from the top: `https://partner.example/orders`. The `/v2` is gone. It needs `API_URL=https://partner.example/v2/` **and** `new URL('orders', …)`. Changing only one of the two isn't enough.

</details>

---

[← 03. `http`](./03-http.md) · [07 index](./README.md) · **Next:** [05. `os`](./05-os.md) →
