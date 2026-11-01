# Built-in Node Modules

Six core modules that cover most of what a backend actually does: manipulate
paths, touch the filesystem, speak HTTP, parse URLs, ask the OS questions, and
broadcast events. They need no dependencies and no install step, and every
framework you'll use is built on them.

## Contents

| # | Module | What it's for | Notes |
|---|--------|---------------|-------|
| 01 | `node:path` | treating file paths as data (no I/O) | [01-path.md](./01-path.md) |
| 02 | `node:fs` | reading/writing files, sync + async | [02-fs.md](./02-fs.md) |
| 03 | `node:http` | **raw HTTP server and client** ⭐ | [03-http.md](./03-http.md) |
| 04 | `node:url` | parsing and building URLs | [04-url.md](./04-url.md) |
| 05 | `node:os` | CPUs, memory, platform, temp dirs | [05-os.md](./05-os.md) |
| 06 | `node:events` | `EventEmitter`, the observer pattern | [06-events.md](./06-events.md) |

## Always use the `node:` prefix

```js
import fs from 'node:fs';           // ✅ unambiguous, can't be shadowed
import fs from 'fs';                // ⚠️ works, but an npm package can claim it
```

## How they fit together

A single request to `GET /files/report.pdf` touches five of the six:

```
   HTTP request line:  "GET /files/report.pdf?dl=1 HTTP/1.1"
        │
        ▼
   ① node:http        server callback fires with (req, res)
        │                req.method, req.url, req.headers
        ▼
   ② node:url         new URL(req.url, base) → pathname + searchParams
        │                pathname = '/files/report.pdf'
        ▼
   ③ node:path        join(UPLOAD_DIR, 'report.pdf') + containment check
        │                and join(__dirname, …) so cwd doesn't matter
        ▼
   ④ node:fs          createReadStream(file) → pipe into res
        │                (streams are ⑤ EventEmitters underneath)
        ▼
   ⑤ node:events      'data' / 'end' / 'error' events drive the copy
        │
        ▼
   ⑥ node:os          hostname + load in the log line for this request
```

That chain is the mental model: **HTTP in, URL parsed, path resolved, filesystem
read, events propagated, OS observed.**

## Which module for which job

| I need to… | Module | Function |
|---|---|---|
| know if a path is absolute | `path` | `path.isAbsolute` |
| stop cwd-dependent bugs | `path` | `path.join(__dirname, …)` |
| read a config file at boot | `fs` | `readFileSync` (blocking is fine here) |
| serve a file without loading it | `fs` | `createReadStream` + `pipeline` |
| write a file atomically | `fs` | temp file + `rename` |
| create an endpoint with no framework | `http` | `createServer` |
| call an internal service without `fetch` | `http` | `request` + an `Agent` |
| read `?page=2` from a request | `url` | `new URL(req.url, base).searchParams` |
| build a link safely | `url` | `new URL()` + `searchParams.set` |
| size a worker pool | `os` | `availableParallelism()` |
| write to a temp dir | `os` | `tmpdir()` + `mkdtemp` |
| decouple two parts of an app | `events` | `EventEmitter` |
| await a one-off event | `events` | `once(emitter, name)` |
| consume a stream of events | `events` | `on(emitter, name)` |

## The four rules that prevent most bugs in this area

1. **`path`, not string concatenation.** `'a' + '/' + 'b'` breaks on Windows and
   mangles `..`. Use `join`/`resolve`, and remember `resolve` lets an absolute
   argument win.
2. **Relative paths resolve against `process.cwd()`, not your file.** Any path
   you read must be built from `__dirname` / `import.meta.dirname`.
3. **Never buffer what you can stream.** `readFile` on a large file, or `http`
   without a body-size limit, is an outage waiting for a big input.
4. **Handle `err.code`, and check it.** `ENOENT`, `EACCES`, `EADDRINUSE`,
   `EMFILE` mean different things and deserve different responses. Never branch on
   `err.message`.

## Reference: the imports

```js
import path from 'node:path';
import fs from 'node:fs';                 // callbacks + *Sync
import fsp from 'node:fs/promises';       // promises — prefer for request paths
import http from 'node:http';
import https from 'node:https';
import { URL, URLSearchParams, fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import { EventEmitter, once, on } from 'node:events';
```

## Versions used

Examples were run on **Node v22.22.3**, and quoted outputs are actual
observations. Version-dependent bits are flagged inline, notably:
`os.availableParallelism()` (18.14+), `fs.readdir({recursive})` (20+),
`fs.glob` (22+), `path.matchesGlob` (22.5+), `server.closeIdleConnections()`
(18.2+), `URL.canParse` (18.17+), and keep-alive being on by default for
`http.globalAgent` (19+).
