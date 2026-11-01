# JavaScript Fundamentals

JavaScript is the language of the backend only because of Node — but the parts
that trip people up are the same in a browser: coercion, `this`, reference
semantics, and asynchronous errors. This topic is the honest baseline: if you
can read every section here without surprises, you can skip it.

## Contents

1. [Variables, Data Types, Operators](./01-variables-data-types-operators.md) —
   `let`/`const`/`var`, primitives vs objects, coercion, `==` vs `===`.
2. [Functions](./02-functions.md) — declarations, expressions, arrows, callbacks,
   closures, `this`.
3. [Objects & Arrays (+ destructuring)](./03-objects-and-arrays.md) — reference
   semantics, copying, destructuring, iteration.
4. [Array methods](./04-array-methods.md) — `map`, `filter`, `reduce`, `forEach`
   and the mutating/non-mutating split.
5. [Template literals](./05-template-literals.md) — interpolation, multi-line,
   tagged templates.
6. [ES6+ features](./06-es6-features.md) — spread, rest, modules, optional
   chaining, `Map`/`Set`.
7. [Error handling](./07-error-handling.md) — `try`/`catch`, custom errors,
   async failures, `AggregateError`.
8. [JSON](./08-json.md) — `parse`, `stringify`, and the value-loss table.

## The five ideas that explain most JS bugs

### 1. Primitives are copied, objects are shared

```js
let a = 1;         let b = a;   b++;        // a is still 1
let o = {n: 1};    let p = o;   p.n++;     // o.n is now 2 — same object!
```

There is no implicit copy of an object anywhere: not on assignment, not on
argument passing, not on `{...obj}` (that's a *shallow* copy of one level).

### 2. Values are truthy unless they're one of eight falsy ones

```js
// falsy: false, 0, -0, 0n, "", null, undefined, NaN
// everything else is truthy — including [], {}, "0", "false", -1
```

`if ([])` is **true**. `[] == false` is **true** (coercion). Both facts are real
and both are why you should prefer explicit checks.

### 3. `this` is decided at call time, not at definition time

Except for arrow functions, which capture `this` from the enclosing scope. This
one rule explains callbacks losing `this`, event handlers, and 90% of
`bind`/arrow confusion.

### 4. Equality has two flavours, and one is a trap

`===` compares types first (no coercion). `==` coerces using rules nobody
remembers. Use `===` everywhere; the one sanctioned exception is
`x == null`, which is true for both `null` and `undefined`.

### 5. Async failures don't come out of `try/catch` unless you `await`

A rejected promise that nobody handles becomes an `unhandledRejection` — a crash
in Node, a silent console error in the browser. Synchronous `try/catch` only
catches synchronous throws.

```js
try { fetchData(); } catch (e) { /* never runs for a rejection */ }
try { await fetchData(); } catch (e) { /* this works */ }
```

## How to run the examples

Every snippet here is plain modern JS with no DOM dependency. Two options:

```bash
node --version          # v18+ is a reasonable baseline; these notes assume v20+
node -e 'console.log(1 + 1)'
# or save a file and run it
node scratch.js

# browser: open DevTools → Console, or run node in a terminal
```

A note on `"use strict"`: ES modules (`.mjs`, or `"type": "module"` in
`package.json`) and class bodies are **always** strict. Strict mode turns silent
mistakes into errors — assigning to an undeclared variable, writing to a frozen
object, `this` being `undefined` instead of `globalThis` in plain calls. Prefer
modules so you get it for free.

## What's deliberately out of scope

- The DOM, browser events, `fetch` details — not needed for backend fundamentals.
- Classes and prototypes in depth — covered where `this` requires it
  ([Functions](./02-functions.md)), not as a design pattern.
- TypeScript — worth learning, but it's a superset sitting on top of exactly the
  material here. Learn this first, or TS will be cargo-culted.

## Version note

The "ES6+" label is a decade old now. Things you can rely on in any maintained
runtime (Node 18+, all evergreen browsers): `let`/`const`, arrows, classes,
modules, template literals, destructuring, spread/rest, `Promise`, `async`/
`await`, `Map`/`Set`, optional chaining `?.`, nullish coalescing `??`,
`Array.prototype.flat`, `Object.entries`.

Newer and worth knowing (ES2022–ES2024, Node 20+): `Array.prototype.at`,
`Object.hasOwn`, class fields and `#private`, top-level `await`, `toSorted`/
`toReversed`/`with`, `structuredClone`, `Array.prototype.group` (as
`Object.groupBy`), `Error.cause`.
