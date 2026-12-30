# Built-in Node Modules

> Before you install a package, look in the box that came with Node. Files, web servers, addresses and events are already in there.

> **Verification:** all programs in [`examples/`](./examples/) were run, in Node.js 26.15, Python 3.14 and Go 1.27. Outputs in the notes are copied from there.

## Notes

| # | Note | For | The thing courses forget |
|---|---|---|---|
| 1 | [`path`](./01-path.md) | names of files and folders | a visitor who asks for `../../etc/passwd` |
| 2 | [`fs`](./02-fs.md) | reading and writing files | a file that's only half written |
| 3 | [`http`](./03-http.md) | a web server without a framework | one strange request that ends your server |
| 4 | [`url`](./04-url.md) | taking addresses apart and building them | `new URL('javascript:…')` is a valid URL |
| 5 | [`os`](./05-os.md) | the computer that you're running on | what the numbers mean in a container |
| 6 | [`events`](./06-events.md) | telling others that something happened | waiting for one event, with a time limit |

**New to this?** Read 1 to 4. The other two are short, and **for later**.

## Why learn this, if there's Express?

Because Express is a thin layer on top of it. Here's one request for a file, and who does what:

```mermaid
flowchart LR
  r["GET<br/>/files/tea.pdf"] --> h["http<br/>receives it"] --> u["url<br/>takes it apart"] --> p["path<br/>in our folder?"] --> f["fs<br/>reads it"]
```

If you've built this once by hand, you know what a framework does for you. And when an error says `ERR_HTTP_HEADERS_SENT`, you know where it comes from.

## Always write `node:`

```js
import fs from 'node:fs/promises';
```

It works without `node:` as well, for historical reasons. With it, everybody sees that this is built in and not a package.

## The same box in other languages

| For | Node.js | Python | Go | Java | C# |
|---|---|---|---|---|---|
| Paths | `node:path` | `pathlib` | `path/filepath` | `java.nio.file.Path` | `System.IO.Path` |
| Files | `node:fs/promises` | `pathlib`, `open()` | `os` | `java.nio.file.Files` | `System.IO.File` |
| Web server | `node:http` | `http.server` (only for trying things) | **`net/http`** (used for real) | `com.sun.net.httpserver` | ASP.NET Core |
| Addresses | `URL` | `urllib.parse` | `net/url` | `java.net.URI` | `System.Uri` |
| The computer | `node:os` | `os`, `platform` | `runtime`, `os` | `Runtime` | `Environment` |

Go is special here. Its built-in web server is so good that many companies use it without any framework.

---

[← 06. Asynchronous JavaScript](../../JavaScript/06-async-javascript/) · [Foundations](../README.md) · **Next:** [01. `path`](./01-path.md) →
