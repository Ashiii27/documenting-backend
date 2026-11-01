# ES Modules (`import` / `export`)

ESM is the standard module system (the same one browsers use). It's **static**,
**asynchronous**, and **strict by default** — three properties that make it
better tooling-wise than CommonJS, and occasionally surprising.

## 1. Syntax

```js
// lib/math.js
export const PI = 3.14159;                 // named export
export function add(a, b) { return a + b; }
export class Vector {}
const hidden = 1;                           // not exported

export default function multiply(a, b) {    // default export — one per module
  return a * b;
}

// You can also group:
// export { add, PI };
```

```js
// app.js
import multiply from './lib/math.js';                 // default
import { add, PI } from './lib/math.js';              // named
import { add as plus } from './lib/math.js';          // rename
import * as math from './lib/math.js';                // namespace object
import multiply, { add } from './lib/math.js';        // both
import 'side-effect-only.js';                          // for side effects
```

Re-exports (a barrel file):

```js
export { add } from './math.js';
export * from './math.js';
export * as math from './math.js';
export { default as multiply } from './math.js';
```

Dynamic import (asynchronous, works anywhere — including CJS):

```js
const { add } = await import('./math.js');
const mod = await import(`./plugins/${name}.js`);      // computed paths OK here

// Conditional loading
if (process.env.NODE_ENV === 'development') {
  const { default: inspector } = await import('./devtools.js');
  inspector();
}
```

## 2. The properties that matter

### Imports are hoisted and static

```js
console.log(add(1, 2));        // works — imports are hoisted
import { add } from './math.js';
```

You cannot do this:

```js
if (condition) {
  import { x } from './x.js';     // ❌ SyntaxError — import is top-level only
}
```

That restriction is the point: the module graph can be computed **without running
any code**, which enables tree shaking, static analysis, and parallel loading. Use
`await import()` when you need it conditional.

### Bindings are live, not copies

```js
// counter.js
export let count = 0;
export const increment = () => { count++; };
```

```js
import { count, increment } from './counter.js';
increment();
console.log(count);            // 1 — sees the live binding
```

The importer sees updates to the exporter's variable. That's genuinely different
from CommonJS, which hands you a snapshot of `module.exports`. This is also how
circular imports sometimes work in ESM where they'd fail in CJS.

Imported bindings are **read-only**:

```js
import { count } from './counter.js';
count = 5;      // ❌ TypeError: Assignment to constant variable
```

### Mandatory file extensions

```js
import { add } from './math.js';      // ✅
import { add } from './math';         // ❌ ERR_MODULE_NOT_FOUND
import { add } from 'math';           // bare specifier → node_modules / built-in
```

Node does **no** extension guessing for ESM relative imports. Bundlers and
TypeScript (with `moduleResolution: bundler`) hide this, so it bites you the first
time you run the same code directly with `node`.

### Strict mode and `this`

ESM is **always strict mode**, no `"use strict"` needed. And:

```js
console.log(typeof this);     // 'undefined' at module top level
```

Verified: `TLA: 7 | this: undefined`. In CJS, top-level `this` is
`module.exports`.

### No `require`, `__dirname`, `__filename`

Verified in a `.mjs` file:

```
typeof __dirname: undefined
typeof require: undefined
```

Replacements:

```js
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';

const __dirname = import.meta.dirname;          // Node 20.11+
const require = createRequire(import.meta.url); // if you really need CJS interop
```

## 3. `import.meta`

Metadata about the current module:

```js
import.meta.url          // 'file:///srv/app/src/index.mjs'
import.meta.filename     // '/srv/app/src/index.mjs'      (Node 20.11+)
import.meta.dirname      // '/srv/app/src'                (Node 20.11+)
import.meta.resolve('./x.js')   // resolve a specifier to a URL
import.meta.main         // (newer Node) true if this file is the entry point
```

Building a path next to your module:

```js
const dataUrl = new URL('./data.json', import.meta.url);   // a URL object
const dataPath = path.join(import.meta.dirname, 'data.json');
```

`import.meta.url` is a **URL**, so `'/a b/c.mjs'` becomes `'.../a%20b/c.mjs'`.
Never do `import.meta.url.replace('file://', '')` — use `fileURLToPath`.

## 4. Top-level await

```js
// db.mjs
const client = await connect(process.env.DATABASE_URL);
export default client;
```

Legal in ESM (Node 14.8+), illegal in CJS. Two consequences:

1. A module with TLA makes its **importers** wait — the graph is evaluated
   asynchronously. That's a real startup ordering property, not just sugar.
2. Such a module can't be `require()`d (CJS is synchronous), which is exactly the
   limitation behind `ERR_REQUIRE_ESM` / `ERR_REQUIRE_ASYNC_MODULE`.

Prefer `await` at the module top level for one-time initialisation, and be aware
that every consumer now depends on your async timing.

## 5. Turning on ESM in Node

| Mechanism | Effect |
|---|---|
| `"type": "module"` in `package.json` | `.js` files in that package are ESM |
| `.mjs` extension | always ESM, regardless of `package.json` |
| `.cjs` extension | always CommonJS |
| `node --input-type=module -e '…'` | eval stdin/`-e` as ESM |
| Syntax detection | Node 22.7+ runs a `.js` with ESM syntax as ESM even without `"type"` |

**Be explicit.** Rely on `"type": "module"` or the extension; detection is a
convenience with a double-parse cost and ambiguous edge cases (see
[Running .js files](./02-running-js-files.md) §2).

```json
{
  "name": "app",
  "type": "module",
  "exports": {
    ".": {
      "import": "./dist/index.mjs",
      "require": "./dist/index.cjs"
    }
  }
}
```

## 6. Importing JSON and other non-JS

JSON imports need an **import attribute** (the `assert` syntax is deprecated and
removed):

```js
import data from './package.json' with { type: 'json' };
console.log(data.version);          // verified working
```

Alternatives that avoid the syntax entirely and are often better:

```js
import { readFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// or Node 20.10+ / 22
const pkg2 = JSON.parse(await readFile(new URL('./package.json', import.meta.url)));
```

Runtime import attributes are supported in Node 22; older toolchains need
`assert { type: 'json' }`. Check your target before copy-pasting either.

## 7. Interop

### ESM importing CommonJS

```js
import express from 'express';              // module.exports → the default export
import { Router } from 'express';           // named exports via static analysis
```

Node's cjs-module-lexer inspects `module.exports` assignments to synthesise named
exports. It's best-effort: dynamically built exports
(`module.exports[dynamic] = …`) won't be detected, and you'll get
`SyntaxError: The requested module does not provide an export named 'X'`. The
safe form is always the default import:

```js
import pkg from 'cjs-package';
const { thing } = pkg;
```

### CommonJS importing ESM

Historically impossible; now allowed for synchronous graphs (no top-level await),
returning a namespace object:

```js
const { default: d, x } = require('./esm.mjs');
```

Verified on Node 22: `require('./esm.mjs')` → `{ __esModule: true, default: 'd', x: 42 }`.

## 8. Pitfalls

```js
// 1. Missing extension — the #1 ESM error
import { add } from './math';         // ERR_MODULE_NOT_FOUND → './math.js'

// 2. Importing a named export that doesn't exist — caught at LINK time, not runtime
import { ad } from './math.js';       // SyntaxError: does not provide an export named 'ad'

// 3. __dirname in ESM
fs.readFileSync('./x.json');          // relative to cwd, not the file
fs.readFileSync(path.join(import.meta.dirname, 'x.json'));   // ✅

// 4. Mutating the default export's binding
import config from './config.js';
config = {};                          // ❌ TypeError

// 5. Expecting require's snapshot semantics
// ESM gives live bindings; a destructured copy is still a snapshot
import { count } from './counter.js';
const copy = count;                   // snapshot from here on

// 6. Circular imports → TDZ
// "Cannot access 'x' before initialization" — the ESM equivalent of CJS's {} surprise
```

## 9. CJS vs ESM, side by side

| | CommonJS | ESM |
|---|---|---|
| Syntax | `require` / `module.exports` | `import` / `export` |
| Loading | synchronous, at call site | async, graph resolved up front |
| Static analysis | limited | full (tree shaking works) |
| Bindings | snapshot of exports | **live** |
| Hoisting | no | imports hoisted |
| Strict mode | opt-in | always |
| Top-level `this` | `module.exports` | `undefined` |
| Top-level `await` | ❌ | ✅ |
| `__dirname` | ✅ | ❌ (`import.meta.dirname`) |
| Extensions | optional | **required** |
| Conditional load | `require` anywhere | `await import()` |
| Caching | `require.cache` | module map (not user-accessible) |
| Cycles | partial exports (silent) | TDZ error or live binding |

## 10. Cheat sheet

```js
export const a = 1;
export default fn;
export { a, b as c };
export * from './x.js';

import def from './m.js';
import { a, b as c } from './m.js';
import * as ns from './m.js';
import './side-effect.js';
const m = await import('./m.js');

import.meta.url
import.meta.dirname      // Node 20.11+
import.meta.filename
import data from './d.json' with { type: 'json' };

// ESM replacements for CJS specifics
const require = createRequire(import.meta.url);
if (import.meta.main) main();          // newer Node
```
