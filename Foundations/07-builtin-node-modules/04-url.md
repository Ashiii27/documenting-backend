# `node:url` — Parsing URLs

Two APIs exist. One is a legacy Node invention, the other is the web standard.
Use the standard one.

| | `url.parse()` (legacy) | `new URL()` (WHATWG) |
|---|---|---|
| Status | deprecated (runtime `DEP0169` in newer use) | **the standard** |
| Same as browser? | ❌ | ✅ identical |
| `searchParams` | ❌ | ✅ |
| Validation | lenient, accepts garbage | throws `ERR_INVALID_URL` |
| Relative URLs | partial | ✅ with a base |

```js
import { URL, URLSearchParams, fileURLToPath, pathToFileURL } from 'node:url';
// or just use the global URL — it's available without importing
```

## 1. Parsing

```js
const u = new URL('https://user:pa%40ss@api.example.com:8443/v1/users/42?tab=posts&tag=a&tag=b#top');
```

Verified values, every field:

| Property | Value |
|---|---|
| `href` | the original string |
| `origin` | `'https://api.example.com:8443'` |
| `protocol` | `'https:'` (with the colon) |
| `username` | `'user'` |
| `password` | `'pa%40ss'` ← **still percent-encoded** |
| `host` | `'api.example.com:8443'` |
| `hostname` | `'api.example.com'` |
| `port` | `'8443'` (a **string**, `''` if default) |
| `pathname` | `'/v1/users/42'` |
| `search` | `'?tab=posts&tag=a&tag=b'` (with the `?`) |
| `hash` | `'#top'` (with the `#`) |

Two gotchas in that table:

- **`username`/`password` are not decoded.** `decodeURIComponent(u.password)`
  yourself if you need the plain value.
- **`port` is a string**, and empty when the scheme's default applies
  (`new URL('http://x/').port === ''`).

### Parsing a request's URL

`req.url` is only the path, so you need a base:

```js
const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
url.pathname;                              // '/users/42'
url.searchParams.get('tab');               // 'posts'
```

This also parses **relative** URLs, which is how routers and crawlers resolve
links:

```js
new URL('../orders', u).href;
// 'https://user:pa%40ss@api.example.com:8443/v1/orders'   (verified)
```

## 2. `URLSearchParams` — the query string

```js
const u = new URL('https://x.dev/search?tab=posts&tag=a&tag=b');
```

```js
u.searchParams.get('tab')            // 'posts'
u.searchParams.getAll('tag')         // ['a', 'b']   ← repeated keys
u.searchParams.has('tab')            // true
u.searchParams.append('page', '2')   // add another
u.searchParams.set('tab', 'all')     // replace all values for a key
u.searchParams.delete('tag')
u.searchParams.sort()                // sorts by key (verified)
u.searchParams.toString()            // 'page=2&tab=posts&tag=a&tag=b'
```

Mutating `searchParams` **updates the URL** — it's a live view:

```js
const u = new URL('https://x.dev/?a=1');
u.searchParams.append('page', '2');
u.search;                            // '?a=1&page=2'   (verified)
```

Building a query string from scratch:

```js
const qs = new URLSearchParams({ q: 'a b', page: '2' }).toString();
// 'q=a+b&page=2'          ← note: space becomes '+', not '%20'
```

That's the one non-obvious encoding detail: `URLSearchParams` uses
`application/x-www-form-urlencoded` rules, where space is `+`. If you need `%20`,
use `encodeURIComponent` on each value instead. **Servers must treat both as a
space** in query strings — most frameworks do.

Other encoders, and when each is right:

| Function | Leaves alone | Use for |
|---|---|---|
| `encodeURIComponent(v)` | `A-Za-z0-9-_.!~*'()` | a value inside a query or path segment |
| `encodeURI(u)` | also `;/?:@&=+$,#` | a **whole** URL |
| `URLSearchParams` | — | building query strings |
| `decodeURIComponent(v)` | — | decoding a single component |

```js
encodeURIComponent('a b&c');     // 'a%20b%26c'
encodeURI('https://x.dev/a b');  // 'https://x.dev/a%20b'  — keeps the structure
```

Wrong choice = double-encoding (`%2520`) or a broken URL. Rule of thumb: encode
**components**, never the assembled URL.

## 3. Building URLs

```js
const u = new URL('https://api.example.com');
u.pathname = '/v1/users';
u.searchParams.set('page', '2');
u.hash = 'top';
u.toString();                        // full URL string

// Base-relative construction (no string concatenation!)
new URL('/v1/users', 'https://api.example.com').href;
```

Never build URLs with `+`:

```js
// ❌ breaks with a base that has a path, and doesn't encode anything
base + '/api?q=' + term;

// ✅
const u = new URL('/api', base);
u.searchParams.set('q', term);
u.href;
```

## 4. Validation

```js
URL.canParse('https://x.dev');        // true   (Node 19+/18.17)
URL.canParse('not a url');            // false
URL.canParse('/relative', 'https://x.dev');   // true — with a base

new URL('not a url');                 // throws ERR_INVALID_URL (verified)
```

`canParse` for a boolean check, `new URL` in a `try/catch` when you also need the
parsed object:

```js
function parseHttpUrl(input) {
  let u;
  try { u = new URL(input); }
  catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  return u;
}
```

**Scheme validation is a security control, not a nicety.** `new URL('javascript:alert(1)')`
parses fine, and so does `file:///etc/passwd`. If you take a URL from a user and
later fetch it, redirect to it, or render it as a link, an allowlist of
`http:`/`https:` is mandatory — otherwise you have SSRF or XSS.

Related SSRF rules for anything you fetch from user input:

- allow only `http:`/`https:`;
- block private ranges (`10.`, `192.168.`, `172.16–31.`, `127.`, `169.254.`, `::1`)
  **after DNS resolution**, not by string matching;
- don't follow redirects blindly (`redirect: 'manual'` then re-validate);
- set a timeout.

## 5. File paths ↔ file URLs

`import.meta.url` is a **URL**, and `%20` lives in it. Convert properly:

```js
import { fileURLToPath, pathToFileURL } from 'node:url';

fileURLToPath('file:///tmp/a%20b/c.txt');       // '/tmp/a b/c.txt'   (verified)
String(pathToFileURL('/tmp/a b/c.txt'));        // 'file:///tmp/a%20b/c.txt'

// Read a file next to the module (ESM)
await readFile(new URL('./data.json', import.meta.url));   // URL is accepted directly
```

The broken idiom you'll see in old code, and why it's broken:

```js
import.meta.url.replace('file://', '')     // ❌ keeps %20; breaks on Windows
```

`fileURLToPath` handles percent-encoding and the Windows `file:///C:/…` form.

## 6. `urlToHttpOptions`

Bridging a URL into `http.request` options without hand-copying fields:

```js
import { urlToHttpOptions } from 'node:url';

http.request(urlToHttpOptions(new URL('http://h:8080/p')), cb);
// verified: { protocol: 'http:', hostname: 'h', port: 8080, path: '/p', … }
```

Note it converts `port` from string to **number** — exactly what `http.request`
wants.

## 7. Legacy `url.parse`

You'll meet it in older code:

```js
const url = require('node:url');
const parsed = url.parse('https://x.dev/a?b=1');
parsed.pathname;      // '/a'
parsed.query;         // 'b=1'  ← a STRING, not an object, unless you pass true
parsed.hash;
```

Differences that bite when migrating:

- `parse` returns `query` as a string unless you pass `true` (and even then it's a
  plain object, not `URLSearchParams`).
- It accepts almost anything — `url.parse('not a url')` succeeds with nonsense.
- `pathname` can be `null`; WHATWG always gives a string.
- No `origin`, no `searchParams`, no validation.

Migration is mechanical:

```js
- url.parse(req.url, true).query.tab
+ new URL(req.url, 'http://localhost').searchParams.get('tab')
```

## 8. Reference

```js
new URL(input[, base])              // throws ERR_INVALID_URL
URL.canParse(input[, base])         // boolean

u.href  u.origin  u.protocol  u.username  u.password
u.host  u.hostname  u.port  u.pathname  u.search  u.hash
u.searchParams                      // URLSearchParams (live)

sp.get(k) sp.getAll(k) sp.has(k) sp.set(k,v) sp.append(k,v)
sp.delete(k) sp.sort() sp.toString() [...sp]  for (const [k,v] of sp)

encodeURIComponent(v) / decodeURIComponent(v)   // components
encodeURI(u)                                     // whole URL
fileURLToPath(u) / pathToFileURL(p)
urlToHttpOptions(u)                              // for http.request

// Legacy — avoid
url.parse(s[, parseQueryString])
```
