# Built-in middleware

> One line, and your website has pictures. One dot too many in it, and the whole world can read your source code.

## 1. What's included

| | For |
|---|---|
| `express.json()` | JSON in the [body](../10-routing/04-request-body.md) |
| `express.urlencoded({ extended: false })` | HTML forms |
| `express.raw()`, `express.text()` | bytes, plain text. For webhooks |
| `express.static('folder')` | files |

If a tutorial tells you to `npm install body-parser`: not needed since 2017.

## 2. Files

```js
app.use('/assets', express.static(path.join(import.meta.dirname, 'public')));
```

`GET /assets/style.css` now gives you `public/style.css`, with the right type. And with a fingerprint (`ETag`): if the browser has the file already, the answer is a `304` without content.

### ⚠️ Never the project folder

```js
app.use(express.static('.'));          // ❌
```

```console
$ curl http://localhost:3000/package.json
{"name":"shop","dependencies":{…}}
$ curl http://localhost:3000/server.js
import express from 'express'; …
```

Everything's there: your code, your backups, `users-export.csv`. Only names with a dot at the beginning, such as `.env`, are left out. So: **a folder of its own, with nothing in it except what's meant for everyone.**

Express stops attempts to get out of the folder (`/../server.js`, also written as `%2e%2e%2f`): 404 in my test. But it does follow **symbolic links** to other places.

### ⚠️ Why does it work here, and not on the server?

`express.static('public')` means: `public`, seen from the folder **in which you've typed `node`**. Not from the file with the code. I started the same program from two places:

```
from /home/ada/shop   200
from /                404
```

A server is often started from somewhere else. With `import.meta.dirname` (in CommonJS: `__dirname`), it doesn't matter any more.

### How long may the browser keep it?

```js
express.static(folder, { maxAge: '1y', immutable: true })
```

Only for files with a changing name, such as `app.3f9c1a.js`, which is what tools like Vite make. If you do that for `index.html`, your visitors will see the old page for a year, and **there's no way for you to call it back**.

## 3. Should your backend send files at all?

For a small app: sure. When it grows, a CDN or nginx does it better, and your Node process has its time for the things that only it can do. For files from users, there are [other rules](../../BeyondREST/26-realtime-webhooks-uploads/), and the first one is: not into the `public` folder.

## 4. Which one's first?

If an address exists as a file and as a route, the first one gets it. I'd put files **behind** the API and under their own beginning (`/assets`). Otherwise, Express looks on the disk for a file called `api/tasks` at every single API request.

## Cheat sheet

```
express.json()                 bodies, 100 KB
express.static(path.join(import.meta.dirname, 'public'))
never static('.')              everything's public then
/assets                        a beginning of its own
maxAge: '1y'                   only for names like app.3f9c1a.js
```

---

[← 04. For a part of it](./04-router-level-middleware.md) · [11 index](./README.md) · **Next:** [06. From others](./06-third-party-middleware.md) →
