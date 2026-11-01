# Global Objects: `__dirname`, `__filename`, `process`

Node's global scope contains real globals (`process`, `Buffer`, timers) and, in
CommonJS, five **module-scoped pseudo-globals** that are not globals at all.
Knowing which is which prevents a lot of confusion.

## 1. The two categories

| Category | Members | Available where |
|---|---|---|
| **True globals** | `global`, `globalThis`, `process`, `Buffer`, `console`, `setTimeout`, `URL`, `fetch`, `structuredClone`, `queueMicrotask`, `TextEncoder`… | everywhere, in every module |
| **CJS pseudo-globals** | `require`, `module`, `exports`, `__dirname`, `__filename` | **only** CommonJS files |

The pseudo-globals are parameters of the function Node wraps your file in (see
[How the module system works](./06-how-module-system-works.md)):

```js
(function (exports, require, module, __filename, __dirname) {
  // your file's code goes here
});
```

Which is exactly why in ESM they don't exist:

```
$ node -e 'console.log(typeof __dirname, typeof require)'   # CJS eval
string function

$ node meta.mjs                                             # ESM
dirname: /tmp/modtest
filename: /tmp/modtest/meta.mjs
url: file:///tmp/modtest/meta.mjs
typeof __dirname: undefined
typeof require: undefined
```

## 2. `__dirname` and `__filename`

```js
// CommonJS
__filename   // '/srv/app/src/config.js'   — absolute path to THIS file
__dirname    // '/srv/app/src'             — directory of THIS file
```

Both are **absolute**, and both are resolved at module load. Compare with the
things people confuse them with:

| Expression | Value |
|---|---|
| `__dirname` | directory of the current module — **stable** |
| `process.cwd()` | the directory the process was *started* in — changes with `cd` |
| `'.'` / `'./x'` in `fs` calls | relative to `process.cwd()`, **not** to your file |
| `import.meta.dirname` | ESM equivalent (Node 20.11+) |

This is *the* classic deployment bug:

```js
// ❌ works locally (you run node from the project root), breaks under systemd/Docker
const config = JSON.parse(fs.readFileSync('./config.json', 'utf8'));

// ✅ always relative to the source file
const path = require('node:path');
const config = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')
);
```

Under systemd, Docker, or cron the working directory is often `/` or the
service's own `WorkingDirectory`, so `./config.json` points somewhere else
entirely.

### ESM equivalents

```js
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Node 20.11+ / 21.2+
const dir = import.meta.dirname;
const file = import.meta.filename;

// Portable fallback
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
```

`import.meta.url` is a `file://` URL — not a path — so string operations on it
break with spaces (`%20`) and on Windows (`file:///C:/…`). Convert with
`fileURLToPath`, never with `.replace('file://', '')`.

Resolving a sibling file relative to the module:

```js
// ESM, modern
const dataPath = path.join(import.meta.dirname, 'data.json');

// ESM, older Node
const dataPath = new URL('./data.json', import.meta.url);   // a URL
```

## 3. `process` — the object worth knowing properly

`process` is a global instance of `EventEmitter`, representing the running
program.

### Startup and identity

```js
process.argv          // ['/usr/bin/node', '/srv/app/index.js', '--port', '3000']
process.execArgv      // node flags only: ['--enable-source-maps']
process.pid           // current PID
process.ppid          // parent PID
process.platform      // 'linux' | 'darwin' | 'win32' | 'freebsd' | …
process.arch          // 'x64' | 'arm64' | …
process.version       // 'v22.22.3'
process.versions      // { node, v8, uv, openssl, modules, … }
process.release       // { name:'node', lts:'Jod', … }
process.title         // process name shown in `ps`
```

### Environment and working directory

```js
process.env.NODE_ENV           // string | undefined — always a string
process.env.PORT ?? '3000'
delete process.env.SECRET      // possible, and pointless for security
process.cwd()                  // '/srv/app'
process.chdir('/tmp')          // ⚠️ process-wide; avoid in a server
```

`process.env` values are **always strings or undefined** — `PORT=3000` is the
string `'3000'`. And it's mutable for the whole process, so a library can
overwrite your config. Copy what you need at startup and validate it.

### Lifecycle

```js
process.exitCode = 1;          // preferred: exit naturally with this code
process.exit(0);               // immediate; pending writes can be lost

process.on('exit', (code) => {
  // SYNCHRONOUS ONLY — you cannot await here
});

// graceful shutdown
process.on('SIGTERM', async () => {
  server.close();              // stop accepting new connections
  await drain();               // finish in-flight work
  process.exit(0);
});
process.on('SIGINT', () => { /* Ctrl+C */ });

process.on('uncaughtException', (err) => { log(err); process.exit(1); });
process.on('unhandledRejection', (reason) => { log(reason); process.exit(1); });
process.on('warning', (w) => log(w));
```

The `exit` handler can't do async work. Anything you must finish before dying has
to be handled on `SIGTERM`, before returning.

### Streams

```js
process.stdout.write('no newline');
process.stderr.write('to stderr\n');
process.stdin.on('data', (chunk) => {});
process.stdin.setEncoding('utf8');

// stdout is a pipe/file when redirected, a TTY when interactive
process.stdout.isTTY           // undefined when piped
process.stdin.isTTY
```

`console.log` writes to `stdout`; `console.error` to `stderr`. Keeping them
separate is why `node app.js > out.log 2> err.log` works, and why logs should go
to stderr (so `stdout` can carry data).

### Resources and timing

```js
process.memoryUsage()          // { rss, heapTotal, heapUsed, external, arrayBuffers }
process.cpuUsage()             // { user, system } in microseconds
process.uptime()               // seconds since start
process.resourceUsage()        // maxRSS, fsRead, fsWrite, …
process.hrtime.bigint()        // monotonic nanoseconds — use for durations
process.hrtime()               // legacy [seconds, nanoseconds]
```

```js
const t = process.hrtime.bigint();
doWork();
console.log(`took ${Number(process.hrtime.bigint() - t) / 1e6}ms`);
```

Prefer `performance.now()` (from `node:perf_hooks`, global since 16) for
durations — it's monotonic, high-resolution, and the same API as the browser.
`Date.now()` is wall-clock and can jump backwards on NTP adjustments.

### `process.nextTick` and the queue

```js
process.nextTick(() => { /* microtask-ish, highest priority */ });
```

Covered in detail in [event-driven architecture](../04-nodejs-core/04-event-driven-architecture.md).

## 4. Other globals you'll actually use

```js
// Cross-platform global object
globalThis.setTimeout === setTimeout     // true
global === globalThis                    // true in Node (don't rely on it in ESM-strict code)

// Bytes — Node-specific, no browser equivalent at this position
Buffer.from('hello').toString('base64')  // 'aGVsbG8='
Buffer.alloc(1024)

// Web-standard APIs now available in Node
new URL('https://x.dev/a?b=1').searchParams.get('b')   // '1'
new TextEncoder().encode('hi')                          // Uint8Array
structuredClone({ a: { b: 1 } })                        // deep copy
await fetch('https://example.com')                      // Node 18+
new AbortController().signal
performance.now()
crypto.randomUUID()                                     // webcrypto, global
queueMicrotask(fn)
```

Timers and scheduling: `setTimeout`, `setInterval`, `setImmediate`,
`clearTimeout`, `clearInterval`, `clearImmediate`, `queueMicrotask`.

## 5. Don't add to the global object

```js
// ❌ pollutes every module, breaks in ESM-strict bundlers, invisible dependencies
global.myHelper = function () {};
```

Reasons to refuse:

- Any module can read or clobber it; name collisions with future Node APIs are
  real (`crypto`, `navigator`, `fetch`, `structuredClone` all became globals and
  broke packages that had claimed those names).
- It defeats static analysis, so bundlers and test tools can't see the dependency.
- In a worker, `globalThis` is a different object — the "global" you set in the
  main thread simply isn't there.

Use a module export instead. The only sanctioned exceptions are TypeScript
declaration merging for a framework-level feature (e.g. `declare global`) and
test setup that must run before modules load (`--import ./setup.js`).

## 6. Environment detection, correctly

```js
// Am I in Node?
typeof process !== 'undefined' && process.versions?.node

// Do I have a DOM?
typeof document !== 'undefined'

// Am I in a worker thread?
import { isMainThread } from 'node:worker_threads'

// Am I CommonJS?
typeof module !== 'undefined' && typeof module.exports !== 'undefined'
// (or, better, just don't write format-agnostic module code)
```

Don't sniff `process.browser` (a bundler convention), `window`, or `navigator` —
each one has become a Node global at some point and made the check lie.

## 7. Cheat sheet

```js
// Paths
__dirname                 // CJS: directory of this file
__filename                // CJS: full path of this file
import.meta.dirname       // ESM (Node 20.11+)
import.meta.filename
import.meta.url           // file:// URL — convert with fileURLToPath
process.cwd()             // where the process was started (NOT your file)

// Process
process.argv.slice(2)     // CLI args
process.env.KEY           // always string | undefined
process.exitCode = 1      // preferred over process.exit()
process.platform / arch / version / pid
process.memoryUsage()     // rss, heapUsed, external
performance.now()         // durations
process.hrtime.bigint()   // nanosecond monotonic

// Signals
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
process.on('uncaughtException', fatal)
process.on('unhandledRejection', fatal)
```
