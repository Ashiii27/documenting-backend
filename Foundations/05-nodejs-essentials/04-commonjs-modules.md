# CommonJS Modules (`require` / `module.exports`)

CommonJS is Node's original module system, and despite ESM being the standard,
a huge share of the npm ecosystem — and most existing Node code — is CJS. You
need both.

## 1. Exporting

Every CJS file has a `module` object and an `exports` alias. Whatever
`module.exports` refers to at the end of the file is what `require()` returns.

```js
// math.js
function add(a, b) { return a + b; }
const PI = 3.14159;

module.exports = { add, PI };          // ✅ the explicit, always-correct form
```

The three styles you'll meet:

```js
// 1. Object of members (most common)
module.exports = { add, PI };

// 2. Attaching to the exports alias (equivalent, while the alias still points
//    at module.exports)
exports.add = add;
exports.PI = PI;

// 3. Single value / function / class (a "default" export in effect)
module.exports = function parse(x) { /* ... */ };
module.exports = class Client { /* ... */ };
```

## 2. The `exports` alias trap

`exports` is just a local variable initialised to `module.exports`. Reassigning it
**breaks the link**, and the module exports an empty object:

```js
// bad.js
exports = { replaced: true };          // ❌ reassigns the local, not module.exports
```

```
$ node -e 'console.log(require("./bad"))'
{}
$ node -e 'console.log(require("./good"))'   // good.js: module.exports = { proper: true }
{ proper: true }
```

Both verified just now. The rule:

- `exports.foo = …` ✅ (mutating the object that `module.exports` points to)
- `module.exports = …` ✅ (rebinding the export)
- `exports = …` ❌ (rebinding a local variable and losing the object)

Never mix the two styles in one file — pick `module.exports` and be done.

## 3. Requiring

```js
const path = require('node:path');          // built-in (prefer the node: prefix)
const express = require('express');         // from node_modules
const { add } = require('./math');          // relative — './' REQUIRED
const config = require('../config/app.js');
const pkg = require('./package.json');      // JSON is supported natively
const mod = require('/abs/path/mod');       // absolute
```

`require` returns a **value synchronously**. It is not a promise and never
returns `undefined` unless the module exports `undefined`.

### Relative paths are mandatory

```js
require('math')        // ❌ looks in node_modules / built-ins, NOT './math'
require('./math')      // ✅
```

That's why `require('lodash')` and `require('./lodash')` are completely different
lookups. Bare specifiers (`'math'`) go through `node_modules`; anything starting
with `./`, `../`, or `/` is a path.

### Extensions are optional

```js
require('./math')        // tries ./math, ./math.js, ./math.json, ./math.node
require('./math.js')     // explicit (required in ESM!)
require('./data.json')
require('./some-dir')    // → package.json "main", else index.js / index.json / index.node
```

Verified directory behaviour with `dir/package.json = {"main":"main.js"}`:

```
require('./dir') → from dir package main
```

and with only `dir2/index.js`:

```
require('./dir2') → index.js
```

## 4. Caching — modules are singletons

`require` caches by **resolved absolute filename**. The second `require` of the
same file returns the *same object*, without re-executing it.

```js
require('./a.js') === require('./a.js')     // true
```

That is the mechanism behind module-level state:

```js
// db.js — one shared connection pool for the whole process
const pool = createPool(...);
module.exports = pool;      // every importer shares this instance
```

It's also how tests leak state into each other: a module that remembers something
keeps remembering it across test files in the same process.

### Inspecting and busting the cache

```js
require.cache                       // { '/abs/path.js': Module { … }, … }
Object.keys(require.cache)
require.resolve('./math')           // '/srv/app/math.js' — path without loading
delete require.cache[require.resolve('./math')];   // force re-execution
```

Cache-busting caveats: deleting one entry doesn't delete **its** dependencies, and
anything already holding a reference to the old exports keeps it. Cold-reload
scenarios (config reload, test isolation) are exactly why tools like `nodemon` and
Jest restart or sandbox the whole process instead.

## 5. Circular dependencies: partial exports

Two modules requiring each other is resolved by handing out whatever has been
exported **so far**.

```js
// c1.js
exports.loaded = false;
const b = require('./b');
exports.loaded = true;
exports.sawB = b.seenA;
```

```js
// b.js
const a = require('./c1');
exports.seenA = a.loaded;
```

```
$ node -e 'console.log(require("./c1"))'
{ loaded: true, sawB: false }
```

`b` saw `loaded === false`, because `c1` hadn't finished executing when `b` ran.
This is **not an error** — it silently produces a partially-initialised value,
which is the worst kind of failure:

```js
// The classic symptom
TypeError: someModule.doThing is not a function
// …because someModule was an empty object at the time it was captured
```

Fix the design (extract the shared piece into a third module), or defer the
require into the function body instead of the top level. ESM handles cycles
differently (live bindings + TDZ errors) — see
[How the module system works](./06-how-module-system-works.md).

## 6. `require.main === module` — is this the entry point?

```js
if (require.main === module) {
  main();                 // run directly: node script.js
} else {
  // required as a library: don't execute
}
module.exports = { main };
```

Verified:

```
$ node entry.js     → run directly
$ node -e 'require("./entry")' → imported
```

ESM equivalent:

```js
import { pathToFileURL } from 'node:url';
if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
```

## 7. What CJS is bad at

- **Static analysis.** `require(expr)` with a computed path can't be resolved by
  bundlers, linters, or `node --experimental-*` tooling:

  ```js
  const plugin = require(`./plugins/${name}`);   // bundlers can't see this
  ```

- **Tree shaking.** Exports are a mutable object determined at runtime, so a
  bundler can't prove which properties are unused.
- **Async loading.** `require` is synchronous, so it blocks the event loop while
  it reads and compiles the file. That's fine at startup, bad in a hot path.
- **Top-level await.** Not possible — the module body must complete synchronously.
- **Interop friction with modern packages** that ship ESM-only.

## 8. `require()` of an ES module (newer Node)

Historically `require` of ESM threw `ERR_REQUIRE_ESM`. Newer Node versions allow
it when the ESM graph is synchronous (no top-level `await`):

```js
// esm.mjs
export const x = 42;
export default 'd';
```

```
$ node -e 'console.log(require("./esm.mjs"))'
{ __esModule: true, default: 'd', x: 42 }
```

Verified on Node 22. Note the namespace object shape: `default` plus the named
exports. This helps CJS packages consume ESM dependencies, but it's recent
behaviour — if you must support older Node, don't rely on it.

## 9. Summary

```js
// Export
module.exports = { a, b };      // preferred
exports.a = a;                  // fine, until you reassign exports

// Import
const { a } = require('./x');   // relative REQUIRED
require('node:fs')              // built-in
require('lodash')               // node_modules
```

Facts to carry forward:

- **Synchronous and blocking** — the file is read and executed before `require`
  returns.
- **Cached by resolved filename** — every importer shares one instance, which is
  why module-level state acts as a singleton.
- **Cycles produce partial exports** silently, not errors.
- `__dirname` / `__filename` / `require` / `module` all exist here, and none of
  them exist in ESM.
- `.cjs` forces CommonJS even inside a `"type": "module"` package.
- Resolution: `./`/`../` are paths, bare specifiers go to `node_modules`, and
  extensions are optional.
