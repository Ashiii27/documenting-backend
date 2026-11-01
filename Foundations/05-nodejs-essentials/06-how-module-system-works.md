# The "module" System — How It Works

Using `require` and `import` is easy. Understanding what they do explains caching,
circular-dependency bugs, dual-package problems, and why `__dirname` exists in one
system and not the other.

## 1. Two systems, one Node

| | CommonJS | ESM |
|---|---|---|
| Introduced | Node 2009 | ES2015, Node 12+ |
| Resolution | at **runtime**, during execution | **before** execution |
| Loading | **synchronous** | **asynchronous** |
| Format detection | file extension / `type` | file extension / `type` / syntax |
| Caching | `require.cache` (visible) | internal module map |
| Graph | discovered by executing | computed statically |

The essential difference: **CJS loads modules by running code; ESM runs code after
the whole graph is loaded.**

## 2. CommonJS: nothing but a function wrapper

Node does not give your file a special scope by magic. It **wraps** your source in
a function before compiling it:

```js
require('node:module').wrapper
// [ '(function (exports, require, module, __filename, __dirname) { ',
//   '\n});' ]
```

Verified — that's the exact string from Node 22. Which explains, precisely:

| Question | Answer |
|---|---|
| Where do `__dirname`/`__filename` come from? | They're **parameters** of that wrapper |
| Why can't I use them in ESM? | There's no wrapper in ESM |
| Why is `this` at module top-level `module.exports`? | Node calls the wrapper with `this = module.exports` |
| Are `require`/`module`/`exports` globals? | **No** — they're locals of the wrapper |
| Why is top-level `var` not global? | It's inside a function |

Consequences worth knowing:

```js
// Vars are module-scoped, not global (this is why your file can't collide)
var thing = 1;            // NOT global.thing

// The wrapper is a function, so `return` at top level is legal in CJS
if (skip) return;         // works in CJS, SyntaxError in ESM

// Stack traces show it as `Module._compile`
```

### The load, in five steps

When you call `require('./math')`:

```
1. RESOLVE  → path.resolve + extension probing + node_modules walk
              → /srv/app/math.js
2. CACHE    → is that exact filename in Module._cache?
              → yes: return module.exports immediately (STOP — no re-execution)
3. CREATE   → new Module instance, put it in the cache BEFORE executing
                (this is what makes circular requires return a partial object)
4. COMPILE  → read the file, wrap it in the wrapper function, compile with V8
5. EXECUTE  → call the wrapper; whatever module.exports holds at the end is the result
```

Step 3 is the important, subtle one: the module is cached **before** its body runs.
So during a cycle, the second module finds a cache entry that exists but is only
partially populated — exactly the `{}` you saw in
[CommonJS modules](./04-commonjs-modules.md) §5.

And step 4 is why `require` **blocks**: it does synchronous file I/O and
compilation on the event loop.

### Resolution algorithm (CJS)

For `require(X)`:

```
1. X is a core module?              → return it (node:fs, fs, path, …)
2. X starts with '/', './', '../'?  → LOAD_AS_FILE then LOAD_AS_DIRECTORY
3. else (bare specifier)            → walk up node_modules looking for X
                                       (also NODE_PATH, global folders — legacy)
```

`LOAD_AS_FILE(X)` tries, in order: `X`, `X.js`, `X.json`, `X.node`.
`LOAD_AS_DIRECTORY(X)` tries `X/package.json` `"main"`, else `X/index.js`,
`X/index.json`, `X/index.node`.

Verified, both cases:

```
dir/package.json = {"main":"main.js"}   → require('./dir') → 'from dir package main'
dir2/index.js only                      → require('./dir2') → 'index.js'
node_modules/dup.js + dup.json          → require('dup') → 'dup.js'   (.js before .json)
```

The **`node_modules` walk** is why resolution is a filesystem search: from
`/srv/app/src/lib/`, `require('lodash')` checks
`/srv/app/src/lib/node_modules`, `/srv/app/src/node_modules`,
`/srv/app/node_modules`, `/srv/app/node_modules`… up to `/`. That's also why a
missing dependency produces that long `Require stack:` list.

### The `exports` field changes resolution

For packages that declare `"exports"`, it **replaces** the old main/index
behaviour and can block deep paths:

```json
{ "name": "pkg", "exports": { ".": "./lib/entry.js", "./feature": "./lib/feature.js" } }
```

Verified:

```
require('pkg')               → entry
require('pkg/feature')       → feature
require('pkg/lib/entry.js')  → ERR_PACKAGE_PATH_NOT_EXPORTED
```

That error is a **feature**: `exports` encapsulates internals so package authors
can refactor freely. The catch — `exports` applies to **bare specifiers only**. A
relative `require('./pkg')` is just a directory and ignores `exports` entirely
(which is why my first attempt failed with `MODULE_NOT_FOUND` until the package
lived in `node_modules`).

`exports` also supports **conditions**, which is how one package serves both
module systems:

```json
{
  "exports": {
    ".": {
      "types":   "./dist/index.d.ts",
      "import":  "./dist/index.mjs",
      "require": "./dist/index.cjs",
      "default": "./dist/index.cjs"
    }
  }
}
```

## 3. ESM: three phases

ESM separates concerns that CJS entangles. The spec mandates:

```
1. CONSTRUCTION  — parse each file, find its import statements (no execution)
                   → build the module graph, resolve every specifier
2. INSTANTIATION — link: create the bindings, connect importers to exports
                   (still no execution; this is where a missing named export errors)
3. EVALUATION    — execute module bodies, deepest dependencies first
```

Why this matters in practice:

- **An invalid named import fails before anything runs.**
  `import { ad } from './math.js'` gives a `SyntaxError` at link time — not
  `undefined` at 3 AM.
- **Imports are hoisted** because phase 1 sees them all before phase 3 runs.
- **Live bindings** exist because instantiation connects importer and exporter to
  the same slot, not to a copied value.
- **Top-level await** works because evaluation is asynchronous.
- **Tree shaking** is possible because phase 1 knows the graph without executing.

Dependency-first evaluation:

```js
// a.js
import './b.js';
console.log('a body');

// b.js
console.log('b body');

// → b body, then a body
```

## 4. Caching, and why "singleton" can be a lie

Both systems cache per **resolved file**, so a module executes once:

```js
require('./config') === require('./config');      // true
```

A file can still be loaded twice if it's addressed by **different URLs**, and in
ESM the URL *is* the cache key:

```js
require('./config')            // /srv/app/config.js
require('./config.js')         // same file → same cache entry (verified: true)
import './config.js?v=2'       // different URL → re-executed (query-string busting)
```

Verified: `import './q.mjs'` and `import './q.mjs?v=2'` both execute the module
body — the query string makes it a distinct cache entry.

**What does *not* create a second instance:** `require()` of an ES module. On
Node 22, `require('./shared.mjs')` and `await import('./shared.mjs')` yield the
**same object**:

```
require() id : 0.5329215500172992
import  id   : 0.5329215500172992
same object? : true
```

`require(esm)` hands the module to the ESM loader, so both paths share one ESM
cache. Earlier Node versions threw `ERR_REQUIRE_ESM` instead.

### The dual-package hazard

The real hazard is not two loaders over one file — it's a package that **ships two
different files** and lets the loader pick:

```
app → dep-a (CJS) → require('lib') → lib.cjs  ─┐  two files, two instances,
app → dep-b (ESM) → import('lib')  → lib.mjs  ─┘  two sets of state
```

Verified with a `.cjs` build and an `.mjs` build exporting the same shape:

```
CJS instance id : 0.8898736939471836
ESM instance id : 0.00026849375768378536
same value?     : false          ← two independent modules
```

Symptoms:

- A shared cache/registry appears empty from one side.
- `instanceof` checks across the boundary return `false`.
- A connection pool gets created twice, doubling your database connections.
- "I set the config in one place and the other module doesn't see it."

Mitigations: publish a **single format** where possible; use the `exports`
conditions above so both paths resolve to one file; or accept it and make module
state explicit (inject dependencies instead of relying on singletons).

## 5. Circular dependencies, both systems

**CJS**: the module is cached before executing, so the cycle completes and the
early module gets a partially filled `exports` object — silent, and usually a
`TypeError: x is not a function` later.

```js
// c1 requires b, b requires c1
{ loaded: true, sawB: false }     // b saw c1 before c1 finished
```

**ESM**: bindings are created in phase 2, so a cycle can work — but if the
accessing code runs *before* the binding is initialised, you get the temporal dead
zone:

```
file:///tmp/modtest/e2.mjs:2
export const b = "B" + a;
                       ^
ReferenceError: Cannot access 'a' before initialization
```

Both behaviours are verified in this repo's notes. Either way the fix is the same:
**break the cycle.** Extract the shared piece into a third module, or move the
import inside the function that needs it.

## 6. Why `require` can't always load ESM

CJS is synchronous: `require` must return a value *now*. ESM evaluation can be
asynchronous (top-level `await`) and the graph must be constructed first. That's a
fundamental impedance mismatch, hence the historical `ERR_REQUIRE_ESM`.

Modern Node narrows the gap — `require()` of an ESM whose graph has no
top-level await works, returning the namespace:

```
$ node -e 'console.log(require("./esm.mjs"))'
{ __esModule: true, default: 'd', x: 42 }
```

If the ESM graph *does* contain TLA, you'll get `ERR_REQUIRE_ASYNC_MODULE`; use
`await import()` instead. The reverse direction (ESM importing CJS) has always
worked via default-export interop.

## 7. Practical consequences

### Startup time

Every `require` at module scope is synchronous I/O + compile, done before your
server listens. A 500-module graph is measurable. Techniques:

```js
// Lazy-load heavy things that aren't needed on every request
let sharp;
async function resize(buf) {
  sharp ??= (await import('sharp')).default;    // loaded once, on demand
  return sharp(buf).resize(200).toBuffer();
}
```

### Module-level side effects are load-order dependent

```js
// bad: this RUNS when the module is first required, wherever that happens
config.validate();
```

Prefer an explicit `init()` called from one place. Module-scope side effects make
execution order implicit and tests order-dependent.

### `require` inside a function

Legal, and sometimes right (lazy load, optional dependency, cycle-breaking) — but
it moves the I/O cost into the request path:

```js
function handler(req, res) {
  const parser = require('./heavy-parser');   // first call pays the compile cost
}
```

### Inspecting the graph

```js
Object.keys(require.cache).length            // CJS modules loaded
require('node:module').builtinModules        // what's built in
node --cpu-prof app.js                       // where startup time goes
node -p "process.moduleLoadList.length"      // internal bindings loaded
```

## 8. Cheat sheet

```js
// CJS internals
require('node:module').wrapper       // the wrapper function text
require.cache                        // load cache (keyed by absolute path)
require.resolve('./x')               // resolve without loading
if (require.main === module) {}      // entry-point check

// ESM internals
import.meta.url / .dirname / .filename
import.meta.resolve('./x.js')
await import('./x.js')               // async, conditional, computed paths
import d from './d.json' with { type: 'json' }

// Resolution order (CJS relative)
X → X.js → X.json → X.node → X/package.json main → X/index.js

// Bare specifier
walk up node_modules… → package.json "exports" conditions
```

## 9. The five facts worth remembering

1. CJS wraps your file in `function (exports, require, module, __filename, __dirname)` — that's where those names come from.
2. CJS caches **before** executing, which is why cycles yield partial objects instead of errors.
3. ESM resolves and links the **whole graph** before running anything, which is why named-import errors are early and tree shaking works.
4. The dual-package hazard comes from a library shipping **two builds** (`.cjs` + `.mjs`), not from the loader: `require(esm)` of one file shares the ESM cache.
5. `require` is synchronous by design, so it blocks; `import` is static and async, so it doesn't.
