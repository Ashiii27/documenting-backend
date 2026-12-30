# 02. The Cache in HTTP

> There's already a cache in every browser, and one at every CDN. You control them with two headers.

> **Verification:** output from [`examples/http-cache.mjs`](./examples/http-cache.mjs) on Node 26. The CDN parts weren't run.

## "Has it changed?"

The server puts a fingerprint on its answer, called an **ETag**. Next time, the client shows it and asks whether anything is
different:

```
first time                         200   21781 bytes  ETag "RQEBRz5F2Nxb6u34"
again, sending If-None-Match       304       0 bytes  ETag "RQEBRz5F2Nxb6u34"
again, after a price changed       200   21779 bytes  ETag "UiEGgtgv_aoPtCH3"
```

`304 Not Modified` means "what you have is still right". Twenty-one kilobytes became none, and the answer is never out of date.

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  B->>S: GET /products
  S-->>B: 200, 21,781 bytes, ETag "RQEB…"
  Note over B: keeps both
  B->>S: GET /products, If-None-Match "RQEB…"
  S-->>B: 304, 0 bytes: still the same
  Note over S: a price changes
  B->>S: GET /products, If-None-Match "RQEB…"
  S-->>B: 200, all of it, ETag "UiEG…"
```

```js
if (req.headers['if-none-match'] === etag) return res.writeHead(304).end();
```

Browsers do their half without being told. **Express also does this by itself** for `res.json` and `res.send`.

One thing it doesn't save: the server still did all the work to find out. If you make the ETag from a version number or `updated_at`, you can answer 304
before running the big query.

## Cache-Control

This header says who may keep it, and how long:

| Header | Meaning | Use for |
|---|---|---|
| `max-age=31536000, immutable` | keep it a year, don't even ask | files with a fingerprint in the name: `app.3f9a1c.js` |
| `no-cache` | keep it, but **ask before using it** | HTML pages, most API answers |
| `no-store` | don't keep it at all | bank details, tokens |
| `private` | only this person's browser may keep it | anything personal |
| `public, s-maxage=60` | shared caches may keep it for a minute | public lists |
| `stale-while-revalidate=300` | you may show the old one while fetching the new | nearly anything public |

**`no-cache` doesn't mean "don't cache".** It means "check first". For "don't cache", you want `no-store`. This may be the worst name in all of
HTTP.

If you say nothing, browsers are allowed to **guess**. Always say something.

## Never private things in a shared cache

A CDN keeps one copy and gives it to everybody. If `/me` gets in there, the next visitor becomes Ada.

- Send `Cache-Control: private, no-store` on everything that needs a login. Make it the default, and allow the exceptions.
- Be careful with rules such as "cache everything ending in `.js`". An attacker can send someone to `/me/x.js`. If your server answers that with their
  profile, the CDN keeps it. This is called **web cache deception**.
- Don't cache answers that contain `Set-Cookie`.

## Vary: when one address has several answers

If `/products` is in Dutch or English depending on a header, the cache has to know:

```
Vary: Accept-Language
```

Use it sparingly. `Vary: User-Agent` makes thousands of copies. A different address for each language is simpler.

## Changing something that's already out there

You can't reach into a million browsers. So:

- **Files:** put a fingerprint of the content in the name. New content, new name. Every build tool does this.
- **Pages:** `no-cache`, so that they always point to the newest files.
- **CDN:** you can delete copies ("purge"), often by tag. It takes a moment, and it can fail, so set an expiry time as well.

If you once send `max-age=31536000` on your home page by mistake, some people will have the old one for a year. Try a new rule with a short time first.

## Two people editing

ETags also solve a different problem. Ada and Alan open the same document. Ada saves. Alan saves, and Ada's work is gone.

```
PUT /documents/7
If-Match: "v12"          →   412 Precondition Failed: it's already v13
```

"Save this **only if** it's still the version I read." It's the same idea as the version column in
[transactions and isolation](../../Database/22-databases-in-depth/02-transactions-and-isolation.md).

## Cheat sheet

```
fingerprinted files    max-age=31536000, immutable
pages, API             no-cache + ETag           ("ask me first")
personal               private, no-store
public lists           s-maxage=60, stale-while-revalidate=300
no-cache               = check first      no-store = don't keep
If-None-Match → 304    nothing changed
If-Match → 412         somebody else changed it
```

---

[← 01. Do you need a cache?](./01-do-you-need-a-cache.md) · [23 index](./README.md) · **Next:** [03. Keeping it right](./03-keeping-it-right.md) →
