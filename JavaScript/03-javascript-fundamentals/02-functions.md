# Functions: Regular, Arrow, Callbacks

Functions are values in JavaScript. You can pass them, return them, store them in
objects — which is why "callback" isn't a special language feature, just a
function used as an argument.

## 1. Three ways to write the same function

```js
// 1. Declaration — hoisted, has its own name
function add(a, b) {
  return a + b;
}

// 2. Function expression — a value assigned to a variable
const add2 = function (a, b) {
  return a + b;
};

// 3. Arrow function — expression only, lexical `this`
const add3 = (a, b) => a + b;
```

All three are callable. They differ in hoisting, `this`, `arguments`, and whether
they can be constructors — see the table at the end of §3.

### Hoisting: only declarations float

```js
greet();                       // works — declaration is hoisted entirely

function greet() { console.log('hi'); }

hello();                       // ReferenceError: Cannot access 'hello' before initialization
const hello = () => console.log('hi');
```

Function declarations are fully available before their line. Function
expressions (including every arrow) follow `let`/`const` rules: temporal dead
zone until the assignment executes.

### Returning

```js
function noReturn() {}          // returns undefined
function explicit() { return; } // undefined
const obj = () => ({ a: 1 });   // wrap object literals in parens!
const bad  = () => { a: 1 };    // returns undefined — {} is a block, not an object
```

That parenthesis gotcha is a genuine daily bug: `=> {` is parsed as a function
**body**, not an object literal.

## 2. Parameters

```js
function greet(name) { /* name is undefined if not passed */ }

// Default parameters — evaluated at call time, left to right
function connect(host, port = 5432, timeout = port * 2) {
  return `${host}:${port} (${timeout})`;
}
connect('db');                       // 'db:5432 (10864)'

// Defaults only apply to `undefined`, NOT to null or 0 or ''
function f(x = 'default') { return x; }
f();            // 'default'
f(undefined);   // 'default'
f(null);        // null      ← surprise!
f(0);           // 0
f('');          // ''

// Rest parameters — must be last, gives a real array
function sum(...nums) {
  return nums.reduce((a, b) => a + b, 0);
}
sum(1, 2, 3);                        // 6
sum();                               // 0
```

Two sharp edges with defaults:

```js
// 1. A later default can't reference an earlier-but-uninitialised later param
function f(a = b, b = 2) {}   // ReferenceError when called with no args

// 2. Defaults create a scope that shadows `var` in the body
var v = 'outer';
function g(x = v) { var v = 'inner'; return x; }
g();                          // 'outer' — the default saw the outer v
```

### `arguments` vs rest

```js
function old() {
  console.log(arguments.length);   // works
  // arguments is array-LIKE: no .map/.filter, and not a real array
  const args = [...arguments];     // convert if you need array methods
}

const modern = (...args) => args;  // real array, and works in arrows
```

`arguments` doesn't exist in arrow functions (they take the enclosing function's,
if any). Use rest parameters — they're clearer and give you a real array.

### Function arity

```js
function f(a, b, c = 1) {}
f.length;              // 2 — params before the first default/rest
```

Rarely needed, but useful if you're writing a curry or a dependency-injection
helper.

## 3. Arrow functions — the real differences

```js
const double = n => n * 2;
const obj = () => ({ ok: true });
const multi = (a, b) => {
  const s = a + b;
  return s;
};
```

An arrow is **not** just shorter syntax. It is a different kind of function:

| | Regular function | Arrow function |
|---|---|---|
| Own `this` | ✅ (set at call time) | ❌ (lexical — from where it's *written*) |
| Own `arguments` | ✅ | ❌ |
| Usable with `new` | ✅ | ❌ `TypeError: not a constructor` |
| `prototype` property | ✅ | ❌ |
| Usable as a method (with `this`) | ✅ | ⚠️ works but `this` is wrong |
| Can be a generator (`yield`) | ✅ | ❌ |
| `super` / `new.target` | ✅ | ❌ (inherits) |
| Hoisted | declarations ✅ | ❌ never |

**Use arrows for callbacks and small transforms; use `function` (or a class
method) whenever you need `this`, `arguments`, or `new`.**

The `this` difference is the one that bites:

```js
const counter = {
  count: 0,
  // ✅ regular function: `this` is counter
  increment() { this.count++; },

  // ❌ arrow: `this` is NOT counter — it's the enclosing scope (undefined in a module)
  decrement: () => { this.count--; },   // TypeError: Cannot read properties of undefined
};
```

Same issue with callbacks that need the outer `this`:

```js
class Timer {
  constructor() { this.seconds = 0; }

  startBroken() {
    setInterval(function () {
      this.seconds++;          // ❌ `this` is undefined (strict/module) or globalThis
    }, 1000);
  }

  startFixed() {
    setInterval(() => {
      this.seconds++;          // ✅ arrow captures the constructor's `this`
    }, 1000);
  }
}
```

## 4. `this` in four rules

Resolve `this` by checking these in order — first match wins:

1. **`new` binding** — `new Foo()` → `this` is the new object.
2. **Explicit binding** — `fn.call(obj)`, `fn.apply(obj, args)`, `fn.bind(obj)`.
3. **Implicit (method) binding** — `obj.fn()` → `this` is `obj` (the object left
   of the dot).
4. **Default** — plain `fn()` → `undefined` in strict mode/modules,
   `globalThis` in sloppy mode.

Arrow functions skip all four: their `this` is whatever it was where they were
written.

```js
const user = {
  name: 'Ada',
  greet() { return `hi ${this.name}`; },
};

user.greet();                     // 'hi Ada'          (rule 3)
const g = user.greet;
g();                              // throws or 'hi undefined' — `this` lost! (rule 4)
g.call(user);                     // 'hi Ada'          (rule 2)
const bound = user.greet.bind(user);
bound();                          // 'hi Ada'          (rule 2, permanently)
```

"This lost on a method reference" is *the* classic JavaScript bug. Three fixes:

```js
setTimeout(() => user.greet(), 0);          // wrapper
setTimeout(user.greet.bind(user), 0);       // bind
// or make greet an arrow — but then it can't see its own object's `this`
```

### `call`, `apply`, `bind`

```js
function introduce(greeting, punct) {
  return `${greeting}, ${this.name}${punct}`;
}

introduce.call({ name: 'Ada' }, 'Hello', '!');     // 'Hello, Ada!'   (args spread)
introduce.apply({ name: 'Ada' }, ['Hello', '!']);  // same, args as array
const bound = introduce.bind({ name: 'Ada' }, 'Hi');
bound('?');                                        // 'Hi, Ada?'      (partial application)
bound('.');                                        // 'Hi, Ada.'

// bind cannot be overridden
const b2 = bound.bind({ name: 'Grace' });
b2('!');                                           // still 'Hi, Ada!' — first bind wins
```

`apply`'s array argument is mostly obsolete now that spread exists
(`fn(...args)`), but you'll still see it in `Math.max.apply(null, arr)`-era code.

## 5. Closures

A closure is a function plus the lexical environment it was created in. Functions
"remember" their variables, and keep them alive.

```js
function makeCounter() {
  let count = 0;                 // private state
  return {
    increment: () => ++count,
    decrement: () => --count,
    value: () => count,
  };
}

const c = makeCounter();
c.increment();   // 1
c.increment();   // 2
c.value();       // 2
count;           // ReferenceError — genuinely private
```

This is data privacy in JS without classes, and the mechanism behind module
state, memoization, debouncing, and every "factory function" you've used.

### Closures capture *variables*, not values

```js
const fns = [];
for (var i = 0; i < 3; i++) fns.push(() => i);
fns.map(f => f());              // [3, 3, 3]  ← all share one `i`

const fns2 = [];
for (let j = 0; j < 3; j++) fns2.push(() => j);
fns2.map(f => f());             // [0, 1, 2]  ← fresh binding per iteration
```

The `var` version is why old code is full of `(function (i) { ... })(i)` IIFEs.

### A practical one: `once` and `debounce`

```js
const once = fn => {
  let done = false, result;
  return (...args) => {
    if (!done) { done = true; result = fn(...args); }
    return result;
  };
};
```

Note the bug lurking in the obvious `memoize` version: caching `undefined`
results makes the guard `if (cached)` wrong — use `Object.hasOwn(cache, key)` or
a `Map`.

## 6. Callbacks

A callback is a function you hand to something else to call later.

```js
// Higher-order function: takes and/or returns a function
function map(arr, fn) {
  const out = [];
  for (const item of arr) out.push(fn(item));
  return out;
}
map([1, 2, 3], n => n * 2);      // [2, 4, 6]

// Sync callback
[1, 2, 3].forEach(n => console.log(n));

// Async callback (Node style: error-first)
import { readFile } from 'node:fs';
readFile('a.txt', 'utf8', (err, data) => {
  if (err) return console.error('failed:', err.message);
  console.log(data);
});
```

### Callback rules worth internalising

1. **Error-first signature** `(err, result)` is the Node convention. Always check
   `err` first and `return` on it, or you'll continue with `undefined`.
2. **Don't call a callback twice.** In an async function, an early `return` after
   the error branch is what prevents it.
3. **Don't mix sync and async invocation** ("releasing Zalgo"): a callback that
   sometimes fires immediately and sometimes later makes bugs that appear under
   load only. Always defer (`queueMicrotask`, `process.nextTick`).
4. **Callbacks that never fire** are worse than errors: a forgotten `next()` in
   Express middleware hangs the request until it times out. Nothing logs.
5. **Nested callbacks** ("callback hell") are why promises and `async`/`await`
   exist. The nesting isn't the problem — the error handling and the inability to
   `return` across levels are.

### Inversion of control

Passing a callback means handing control to someone else's code. Modern
alternatives (promises, async iterators) exist largely to make that handoff
composable and cancellable. When you write one, **always call it** on every path,
including the error paths — that's the entire contract.

## 7. IIFEs (still worth recognising)

```js
(function () { /* private scope */ })();
(() => { /* arrow version */ })();

// IIFE with async
(async () => {
  const data = await load();
  console.log(data);
})();
```

Before ES modules, an IIFE was the only way to get a private scope. You'll still
see it for top-level `await` in scripts, and in build output. In modules, prefer
modules; at top level of an ESM file you can just `await` directly.

## 8. Recursion, and one caution

```js
const factorial = n => (n <= 1 ? 1 : n * factorial(n - 1));
factorial(5);       // 120
```

JavaScript engines do **not** reliably implement tail-call optimisation (Safari
is the historical exception; V8 does not). A tail-recursive function that works
in a functional language will blow the stack (`RangeError: Maximum call stack
size exceeded`) around ~10k frames. Convert deep recursion to a loop or an
explicit stack.

## 9. Purity and side effects (backend relevant)

A **pure** function depends only on its arguments and returns the same output
for the same input, with no side effects. Pure functions are trivially testable
and safe to retry/memoize.

```js
// pure
const total = items => items.reduce((a, i) => a + i.price, 0);

// impure: reads outside state, mutates, does I/O
function total2(items) {
  items.forEach(i => { i.counted = true; });   // mutation of the input!
  db.save(Date.now());                          // side effect
  return items.reduce((a, i) => a + i.price, 0);
}
```

For backend code, the useful discipline isn't "be 100% pure", it's **keep I/O at
the edges** and make the logic in the middle pure. That's what makes handlers
testable without a database.

## 10. Summary table

| | Declaration | Expression | Arrow |
|---|---|---|---|
| Hoisted | ✅ fully | ❌ (TDZ) | ❌ (TDZ) |
| Has `this` | ✅ dynamic | ✅ dynamic | ❌ lexical |
| `arguments` | ✅ | ✅ | ❌ |
| `new`-able | ✅ | ✅ | ❌ |
| Can be a method | ✅ | ✅ | ⚠️ wrong `this` |
| Best for | top-level helpers | conditional definitions | callbacks, transforms |

**Rules of thumb**

- Default to `const fn = () => {}` for callbacks and small helpers.
- Use `function` for anything using `this`, needing `new`, or being a method.
- Use function declarations for hoisted helpers where order of definition reads
  worse than order of use.
- Name your functions — anonymous stack traces (`at <anonymous>`) waste hours.
