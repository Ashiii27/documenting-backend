# ES6+ Features: Spread, Rest, Modules

"ES6" (ES2015) was the biggest change to the language since it shipped. This note
covers what you'll use daily: spread, rest, and modules — plus the smaller
features that replaced common boilerplate.

Already covered elsewhere: `let`/`const` ([variables](./01-variables-data-types-operators.md)),
arrow functions and closures ([functions](./02-functions.md)), destructuring
([objects & arrays](./03-objects-and-arrays.md)), template literals
([template literals](./05-template-literals.md)).

## 1. Spread `...` — expand

Spread takes an iterable (or object) and expands it into a list of values.

### Arrays

```js
const a = [1, 2];
const b = [3, 4];

const combined = [...a, ...b];        // [1, 2, 3, 4]
const copy = [...a];                  // shallow copy
const withExtra = [0, ...a, 99];      // [0, 1, 2, 99]
const chars = [...'abc'];             // ['a', 'b', 'c']  — strings are iterable
const fromSet = [...new Set([1, 1, 2])];   // [1, 2]  — dedupe
const fromMap = [...map.entries()];        // [[k, v], ...]

// Function arguments
Math.max(...[3, 1, 4]);               // 4  (better than apply)
fn(...args);
```

### Objects

```js
const defaults = { retries: 3, timeout: 1000, verbose: false };
const overrides = { timeout: 5000 };

const config = { ...defaults, ...overrides };
// { retries: 3, timeout: 5000, verbose: false }   ← later wins

const updated = { ...user, name: 'Grace' };      // immutable-style update
const { password, ...safeUser } = user;          // omit a field (rest in destructuring)
```

Rules that matter:

- **Shallow.** Nested objects/arrays are shared, not copied:
  ```js
  const a = { nested: { x: 1 } };
  const b = { ...a };
  b.nested.x = 2;         // a.nested.x === 2 — same object!
  const deep = structuredClone(a);   // real deep copy
  ```
- **Only own, enumerable properties.** Inherited props and symbol-keyed... actually
  symbols **are** copied if enumerable, but non-enumerable properties are not.
  Getters are **invoked** and converted to plain data properties.
- **Insertion order is preserved**, except integer-like keys, which sort first.
- Spreading `undefined`/`null` is safe in objects (`{...null}` → `{}`) but throws
  in arrays (`[...null]` → TypeError: null is not iterable). This asymmetry is
  worth remembering.

### Spread doesn't deep-merge

```js
const a = { db: { host: 'x', port: 1 } };
const b = { db: { port: 2 } };
{ ...a, ...b };     // { db: { port: 2 } }  ← host is GONE

// For nested config, merge explicitly
{ ...a, db: { ...a.db, ...b.db } };   // { db: { host: 'x', port: 2 } }
```

That three-dot version is the "deep merge" people think they're getting from a
library, written by hand. It's usually better than adding `lodash.merge`.

## 2. Rest `...` — collect

Rest is the mirror image: it **gathers** remaining values into an array (or
object). Same syntax, opposite direction — the position tells you which.

### Rest parameters

```js
function log(level, ...messages) {         // must be last parameter
  console.log(`[${level}]`, ...messages);
}
log('info', 'a', 'b');                     // messages = ['a', 'b']

const sum = (...nums) => nums.reduce((a, b) => a + b, 0);
sum(1, 2, 3);                              // 6
```

Rest gives a **real array** (unlike `arguments`, which is array-like and absent
from arrows).

### Rest in destructuring

```js
const [first, ...others] = [1, 2, 3, 4];         // first 1, others [2,3,4]
const { id, ...fields } = user;                  // omit keys
const [, ...withoutFirst] = arr;
```

### Spread vs rest, in one table

| Where it appears | Name | Direction |
|---|---|---|
| Function **call**: `fn(...args)` | spread | expands into arguments |
| Array literal: `[...arr]` | spread | expands into elements |
| Object literal: `{...obj}` | spread | expands into properties |
| Function **definition**: `(...args) =>` | rest | collects arguments |
| Destructuring: `const [a, ...b] =` | rest | collects leftovers |

Mental rule: **left of `=` or in a parameter list → rest; right of `=` or in a
call/literal → spread.**

## 3. Modules

Two module systems exist in JS. Modern code uses **ESM**; you'll still meet
**CommonJS** in Node codebases and npm packages.

### ESM (ES modules) — the standard

```js
// math.js
export const PI = 3.14159;                     // named export
export function add(a, b) { return a + b; }    // named export
const internal = 1;                             // not exported
export default function multiply(a, b) {        // default export (one per module)
  return a * b;
}
```

```js
// app.js
import multiply from './math.js';                    // default
import { add, PI } from './math.js';                 // named
import { add as sum } from './math.js';              // rename
import * as math from './math.js';                   // namespace object
import multiply, { add } from './math.js';           // both

// Re-export
export { add } from './math.js';
export * from './math.js';
export { default as multiply } from './math.js';
```

Facts that matter in practice:

1. **Imports are hoisted and read-only.** `import` statements are evaluated
   before the module body — you can't conditionally import at the top level, and
   assigning to an imported binding is a compile-time error.
2. **Bindings are live, not copies.** If the exporting module changes the value,
   importers see the change. This is genuinely different from CommonJS.
3. **File extensions are required** for relative paths in Node ESM:
   `import './util.js'` — `'./util'` fails. (Bundlers often relax this; Node
   does not.)
4. **Top-level `this` is `undefined`** in ESM (it's `module.exports` in CJS).
5. **Modules are evaluated once**, in a deterministic graph order, and are
   cached. That's why module-level singletons work.
6. **ESM is always strict mode** — no opt-in needed.
7. `__dirname`, `__filename`, `require` and `module` **don't exist** in ESM:

```js
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Or, in Node 20.11+
const here = import.meta.dirname;
```

### CommonJS — the older Node system

```js
// math.cjs
const PI = 3.14159;
function add(a, b) { return a + b; }
module.exports = { PI, add };
// or: exports.PI = PI; exports.add = add;
```

```js
// app.cjs
const { add, PI } = require('./math.cjs');
const math = require('./math.cjs');
```

Differences worth knowing:

| | ESM | CommonJS |
|---|---|---|
| Syntax | `import`/`export` | `require`/`module.exports` |
| Loading | asynchronous, static analysis | synchronous, runtime |
| Bindings | live, read-only | a copied snapshot of `module.exports` |
| Conditional loading | `await import()` only | `require()` anywhere |
| Bundler tree-shaking | ✅ (static shape) | ❌ hard |
| File extension | `.mjs` or `.js` with `type: module` | `.cjs` or `.js` by default |
| Top-level `await` | ✅ | ❌ |

### Turning on ESM in Node

```json
// package.json
{ "type": "module" }
```

Now `.js` files in that package are ESM. Without it, `.js` is CommonJS and you
need `.mjs` for ESM. (Node 22+ can also auto-detect in some cases, and
`require()` of an ESM module landed recently — but don't design around that.)

Importing a CommonJS package from ESM works: `module.exports` becomes the
**default** export, and Node also provides best-effort named exports via static
analysis.

```js
import express from 'express';        // CJS default interop
```

### Dynamic import

```js
const { default: chalk } = await import('chalk');   // async, anywhere
if (needsYaml) {
  const yaml = await import('yaml');
  return yaml.parse(text);
}
```

Returns a promise. Use it for optional dependencies, plugins, startup cost
reduction, or ESM-only packages from CJS code.

### Circular imports

ESM handles cycles by hoisting declarations, but you can still hit TDZ errors
(`Cannot access 'x' before initialization`) if module A uses a binding from B
before B has evaluated it. CJS cycles give you a partially-populated
`module.exports` instead — often silently `undefined`. Either way, **cycles are a
design smell**: extract the shared thing into a third module.

## 4. Classes (ES6 syntax)

```js
class Animal {
  #secret = 42;                    // truly private field (ES2022)
  static kingdom = 'Animalia';     // static field
  legs = 4;                        // instance field

  constructor(name) {
    this.name = name;
  }

  speak() {                        // prototype method, non-enumerable
    return `${this.name} makes a sound`;
  }

  get info() { return `${this.name} (${this.legs} legs)`; }
  set nickname(v) { this._nick = v; }

  static create(name) { return new Animal(name); }
}

class Dog extends Animal {
  constructor(name, breed) {
    super(name);                   // must call before using `this`
    this.breed = breed;
  }
  speak() { return `${super.speak()} — woof`; }
}

const d = new Dog('Rex', 'lab');
d.speak();                          // 'Rex makes a sound — woof'
d instanceof Animal;                // true
```

Notes:

- Classes are **not hoisted** (TDZ), unlike function declarations.
- The body is always strict mode.
- Methods are on `Animal.prototype`, not on the instance.
- Unbound methods lose `this` when passed around — `const s = d.speak; s()` throws.
  Use an arrow field (`speak = () => {}`) if you need a bound method for a
  callback, at the cost of one function per instance.
- Classes are sugar over prototypes, not a different object model. `instanceof`
  follows the prototype chain, which is why it fails across realms and why
  `Object.create(null)` objects have no methods.

## 5. `Map` and `Set`

`Object` and `Array` are the wrong tool for some jobs.

### `Map` — a real key/value map

```js
const cache = new Map();
cache.set('key', 1);
cache.set({ id: 1 }, 'object keys work');    // any value as key, by reference
cache.get('key');                             // 1
cache.has('key');                             // true
cache.delete('key');
cache.size;                                   // 0
cache.clear();

for (const [k, v] of map) { }                 // insertion order
[...map.keys()], [...map.values()], [...map.entries()]
const obj = Object.fromEntries(map);          // Map → plain object
```

Why `Map` beats an object as a dictionary:

| | `Object` | `Map` |
|---|---|---|
| Key types | string/symbol only (numbers coerce) | **any** |
| Key order | integer keys first, then insertion | pure insertion order |
| Size | `Object.keys(o).length` | `map.size` (O(1)) |
| Prototype keys | inherits `toString`, etc. | none — `map.get('toString')` is clean |
| Frequent add/delete | poorer performance | designed for it |
| Prototype pollution | risk with `__proto__` | immune |

That "prototype keys" row is the practical one: `if (obj[key])` on a plain object
returns truthy for `'constructor'` and `'toString'` even when never set. Use
`Map`, or `Object.create(null)`, or `Object.hasOwn`.

### `Set` — unique values

```js
const s = new Set([1, 2, 2, 3]);
s.size;                 // 3
s.has(2);               // true — O(1)
s.add(4); s.delete(1);

const unique = [...new Set(arr)];              // dedupe idiom
[...new Set('mississippi')].join('');          // 'misp' 
const both = [...new Set(a)].filter(x => b.has(x));   // intersection
const union = new Set([...a, ...b]);
```

`Set` uses **SameValueZero** for equality: objects are compared by reference,
`NaN` equals `NaN`, and `+0`/`-0` are the same. So `new Set([{a:1},{a:1}]).size`
is 2.

### `WeakMap` / `WeakSet`

Keys are objects and are **weakly held**: if nothing else references the key, the
entry is garbage-collected. Not enumerable, no `size`. Used for attaching private
data to objects without leaking (this is how `#private` semantics were emulated
before the `#` syntax).

## 6. Smaller features that replaced boilerplate

```js
// Optional chaining + nullish coalescing (ES2020)
const city = user?.address?.city ?? 'unknown';
user.update?.();

// Logical assignment (ES2021)
opts.timeout ??= 1000;        // only if null/undefined
cache[key] ||= expensive();   // only if falsy
flags.debug &&= isDev;

// Object.fromEntries (ES2019) — inverse of entries()
Object.fromEntries(new Map([['a', 1]]));            // { a: 1 }
Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v * 2]));

// Array.prototype.flat / flatMap (ES2019)
[[1], [2]].flat();                                   // [1, 2]

// at() — negative indexing (ES2022)
[1, 2, 3].at(-1);                                    // 3
'abc'.at(-1);                                        // 'c'

// Object.hasOwn (ES2022)
Object.hasOwn(obj, 'key');

// Non-mutating array copies (ES2023)
arr.toSorted(cmp); arr.toReversed(); arr.with(0, 'x');

// Numeric separators (ES2021)
const billion = 1_000_000_000;

// Optional catch binding (ES2019)
try { risky(); } catch { /* don't need the error */ }

// String padding, trimming
'5'.padStart(3, '0');          // '005'
'  x'.trimStart();             // 'x'

// globalThis (ES2020) — works in browsers, Node, workers
globalThis.myGlobal = 1;

// Trailing commas in calls/params (ES2017) — better diffs
fn(a, b,);
```

## 7. Version reality check

Anything in this note from ES2015–ES2020 is safe in every maintained runtime.
Newer features depend on your Node version — check with
`node --version` and confirm the feature:

| Feature | Needs |
|---|---|
| `?.`, `??` | Node 14+ |
| `Object.hasOwn`, `.at()` | Node 16.9+ / 16.6+ |
| `structuredClone` | Node 17+ |
| `toSorted`, `with`, `findLast` | Node 20+ |
| `Object.groupBy`, `Map.groupBy` | Node 21+ |
| Top-level `await` (ESM) | Node 14.8+ |

Browser support for the older ones is universal; for the newer ones, check
[MDN](https://developer.mozilla.org/) or `caniuse`. Don't guess.

## 8. Cheat sheet

```js
// Spread
[...arr]                     // copy
[...a, ...b]                 // concat
{...a, ...b}                 // shallow merge, b wins
fn(...args)                  // call with expanded args
[...new Set(arr)]            // dedupe
{...obj, key: newVal}        // immutable update

// Rest
(...args) => {}              // collect args
const [a, ...rest] = arr     // collect tail
const { a, ...others } = obj // omit key

// Modules
export const x = 1;
export default fn;
import fn, { x } from './m.js';
import * as ns from './m.js';
const m = await import('./m.js');
export * from './other.js';

// Containers
new Map([[k, v]]); map.get(k); map.has(k); map.size
new Set([1, 2]); [...set]; set.has(x)
```
