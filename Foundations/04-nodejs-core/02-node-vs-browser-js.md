# Node vs Browser JavaScript

Same language, same V8 in Chrome's case, **different platforms**. Writing Node as
if it were a browser (or vice versa) is a reliable source of confusing errors.

## 1. The difference in one line

> The browser gives you **a page and a user**. Node gives you **a process and a
> machine**.

Browsers sandbox you away from the OS — no files, no sockets, no processes, by
design. Node does the opposite: it's the glue between JS and the operating
system, and it has no DOM at all.

```
             BROWSER                            NODE
   ┌────────────────────────┐        ┌────────────────────────┐
   │ window / document / DOM│        │ process / Buffer       │
   │ fetch, localStorage    │        │ fs, net, http, os      │
   │ Canvas, WebGL          │        │ child_process, cluster │
   │ sandboxed, untrusted   │        │ full OS access         │
   │ JS engine + renderer   │        │ V8 + libuv             │
   └────────────────────────┘        └────────────────────────┘
```

## 2. The global object

```js
// Browser
window;            // the global object
globalThis;        // standard alias — works everywhere
document;          // the DOM
self;              // window/worker alias

// Node
global;            // legacy alias for the global object
globalThis;        // standard alias — preferred
process;           // the process — not a global object property in the browser sense
window;            // ReferenceError / undefined
document;          // ReferenceError / undefined
```

Verbatim from a Node prompt:

```js
typeof window    // 'undefined'
typeof document  // 'undefined'
global === globalThis  // true
```

Use `globalThis` in any code that must run in both. And note that in Node,
`global` is the same object but its use is discouraged — ESM-strict code and
bundlers treat it inconsistently.

## 3. What only Node has

```js
// Process
process.argv            // CLI arguments
process.env             // environment variables
process.cwd()           // current working directory
process.exit(1)         // exit with a code
process.exitCode = 1    // set it and exit naturally (preferred!)
process.on('SIGINT', …) // signals
process.hrtime.bigint() // high-resolution time

// Filesystem & OS
const fs = require('node:fs/promises');
await fs.readFile('data.json', 'utf8');
const os = require('node:os');
os.availableParallelism();

// Networking (server side — browsers only make client requests)
const http = require('node:http');
http.createServer(handler).listen(3000);

// Raw bytes
const buf = Buffer.from('hello');       // Buffer is a global in Node
buf.toString('base64');

// Processes and threads
const { spawn } = require('node:child_process');
const { Worker } = require('node:worker_threads');

// Modules
require('./x');       // CommonJS
__dirname, __filename // CJS only
import.meta.url       // ESM

// Reach into native code
require('node:v8');
```

## 4. What only the browser has

```js
document;                       // DOM
localStorage, sessionStorage;
indexedDB;
navigator;                      // userAgent, geolocation, clipboard
history, location, alert();
WebSocket, EventSource;         // EventSource (SSE) has no Node core equivalent
requestAnimationFrame;
Canvas / WebGL / WebAudio;
XMLHttpRequest;                 // legacy; fetch replaced it
document.cookie;
```

Note that `localStorage` has **no Node equivalent** — it's a synchronous
browser-storage API. In Node you pick storage deliberately (file, Redis, SQLite).

## 5. Shared APIs (the good news)

These work in both, so they're the portable core:

| API | Node since |
|---|---|
| `fetch`, `Request`, `Response`, `Headers` | 18 (global, stable 21) |
| `URL`, `URLSearchParams` | long ago |
| `setTimeout`/`setInterval`, `clearTimeout` | yes, but see §7 |
| `queueMicrotask` | yes |
| `Promise`, `async`/`await` | yes |
| `TextEncoder` / `TextDecoder` | yes |
| `AbortController` / `AbortSignal` | yes |
| `structuredClone` | 17 |
| `Blob`, `FormData` | 18/20 |
| `crypto.subtle` (`webcrypto`) | 15+ |
| `EventTarget`, `CustomEvent` | 15+ |
| `performance.now()` | yes |
| `console.*` | yes (much richer in Node) |

```js
// Works identically in Chrome and Node 18+
const res = await fetch('https://api.example.com/users');
const data = await res.json();
```

This is why "isomorphic" / universal code is now realistic: the web platform APIs
landed in Node, so the gap narrowed. It has not closed — `fetch` is built on
`undici` in Node and behaves subtly differently around proxies, TLS, and
`keep-alive`.

## 6. `console` is not the same

```js
console.log({ a: 1 });            // Node: { a: 1 }  (inspected, expandable)
                                  // Browser: shows an object you can click into
console.log('%s is %d', 'x', 1);  // both: printf-style
console.table([{ a: 1 }]);        // Node prints an ASCII table too
console.dir(obj, { depth: 3 });   // Node: control inspection depth
console.time('t'); …; console.timeEnd('t');   // both

// Warning: in the browser, console.log of an object shows its LIVE state
// (by the time you look, it may have changed). In Node it's captured at log time.
```

That last point is a real debugging difference: browser consoles can show you a
mutated object that never existed in that state.

## 7. Behavioural differences worth knowing

### Timers

```js
setTimeout(fn, 0);                // browser: 4ms minimum after 5 nested levels
                                  // Node: 1ms minimum
setImmediate(fn);                 // Node only
process.nextTick(fn);             // Node only
```

`requestAnimationFrame` doesn't exist in Node (there are no frames), and
`setImmediate` is Node-specific (though it's a web API in a different form). Use
`queueMicrotask` for portable "run after this tick".

### `this` at top level

```js
// Browser (classic script): this === window
// Browser (ES module):      this === undefined
// Node (CommonJS module):   this === module.exports (an object)
// Node (ES module):         this === undefined
```

Four different answers for the same source line. One more reason to prefer
modules and never rely on top-level `this`.

### Module systems

```js
// Browser: <script type="module"> , ESM only
// Node:    CommonJS (default in .js) + ESM (.mjs or "type":"module")
```

The browser cannot `require()` anything, and there's no `__dirname`/`__filename`
in either browser or Node ESM. Relative imports in the browser need a real URL
path (`./util.js`); Node ESM needs the **extension**; bundlers accept both.

### Security posture

- **Browser**: untrusted code in a sandbox. Same-origin policy, CORS. Everything
  from the network is hostile.
- **Node**: trusted code with full machine access. No sandbox, no same-origin
  policy, no CORS (CORS is a **browser** enforcement — `curl` ignores it
  entirely). `eval` of user input in Node is remote code execution on your
  server.

That asymmetry explains a classic bug class: a developer sees "CORS blocked" in
the browser and tries to fix it in the frontend. CORS is a response-header
contract the *browser* checks; the server just declares who's allowed.

### Environment variables

```js
process.env.API_URL           // Node: real env vars
                              // Browser: ❌ undefined — nothing is secret in a bundle
```

Frontend "env vars" are **build-time string substitution** (`process.env.X` is
literally replaced at build time by Vite/webpack), not runtime configuration. They
are visible to anyone who opens DevTools. Never put a secret in a frontend env
var — this is the #1 secret-leak in JS projects.

## 8. Feature detection, not environment sniffing

Bad:

```js
if (typeof window !== 'undefined') { /* browser */ }
```

Brittle (breaks in workers, React Native, Deno, Bun, edge runtimes). Better:

```js
if (typeof document !== 'undefined') { /* DOM available */ }
if (typeof process !== 'undefined' && process.versions?.node) { /* Node */ }
if (typeof Deno !== 'undefined') { /* Deno */ }
if (globalThis.Bun) { /* Bun */ }

// Best: don't branch at all — inject the platform-specific piece
// (dependency injection) and keep the shared logic environment-agnostic.
```

In a bundler, prefer `package.json` `"browser"` / `"exports"` conditions over
runtime checks: bundlers can then tree-shake the unused branch instead of shipping
both.

## 9. Porting checklist (browser → Node)

| Browser thing | Node replacement |
|---|---|
| `fetch` to your own API | `fetch` (works) or a direct DB call |
| `localStorage` | file, Redis, SQLite — explicit choice |
| `document.cookie` | `Cookie` header parsing, or `cookie` npm package |
| DOM manipulation | none — server renders HTML strings or JSON |
| `window.location` | `new URL(req.url, 'http://host')` |
| `navigator.userAgent` | `req.headers['user-agent']` (untrusted!) |
| `alert()` / `confirm()` | console, logs, or nothing |
| `EventSource` (SSE client) | not in core; use `undici`/`eventsource` pkg |
| `setImmediate` in browser polyfill | native in Node |
| `require` in ESM browser code | not available; use ESM everywhere |

And the reverse: `fs`, `path`, `process`, `Buffer` are unavailable in the browser.
Bundlers either fail loudly ("Module not found: Can't resolve 'fs'") or silently
polyfill a broken shim — a frequent source of mysterious frontend bundle bloat.

## 10. Summary

| Aspect | Browser | Node |
|---|---|---|
| Purpose | render UI for a user | run a program on a machine |
| Globals | `window`, `document` | `process`, `Buffer`, `global` |
| I/O | network only (sandboxed) | files, sockets, processes |
| Trust | untrusted, sandboxed | fully trusted — you're the sandbox |
| Modules | ESM only | CJS + ESM |
| Concurrency | one UI thread + workers | one JS thread + libuv + workers |
| Secrets | none — everything is public | `process.env` is safe(ish) |
| Errors at top level | logged, page continues | **process crashes** |

That last row is the mindset shift: in the browser an uncaught error ruins one
page view; in Node an uncaught error takes down the service for everyone.
