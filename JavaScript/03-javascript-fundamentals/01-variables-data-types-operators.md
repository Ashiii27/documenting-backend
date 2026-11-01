# Variables, Data Types, Operators

## 1. Declaring variables: `let`, `const`, `var`

```js
const API_URL = 'https://api.example.com';   // can't be reassigned
let retries = 0;                             // can be reassigned
retries++;

var legacy = 'function-scoped';              // avoid in new code
```

| | `const` | `let` | `var` |
|---|---|---|---|
| Reassignable | ❌ | ✅ | ✅ |
| Scope | block `{}` | block `{}` | **function** (or global) |
| Hoisted | yes, but **TDZ** | yes, but **TDZ** | yes, initialised to `undefined` |
| Redeclarable in same scope | ❌ | ❌ | ✅ (silently) |
| Global object property | ❌ | ❌ | ✅ in scripts |

**Default to `const`.** It isn't "immutable" — it's "can't be *rebound*". Fields
of a `const` object still change:

```js
const user = { name: 'Ada' };
user.name = 'Grace';        // fine — mutating the object
user = {};                  // TypeError: Assignment to constant variable
```

That distinction (binding vs value) is the single most misunderstood thing about
`const`, and it's why `const` is the correct default even for objects you mutate.

### Why `var` is legacy

```js
// 1. var leaks out of blocks
if (true) { var x = 1; }
console.log(x);            // 1
if (true) { let y = 1; }
console.log(y);            // ReferenceError: y is not defined

// 2. var in a loop shares one binding — the classic closure bug
for (var i = 0; i < 3; i++) setTimeout(() => console.log('var', i));   // 3 3 3
for (let j = 0; j < 3; j++) setTimeout(() => console.log('let', j));   // 0 1 2
```

`let` creates a **fresh binding per iteration**, which is why the second loop
works. This used to require an IIFE.

### Hoisting and the Temporal Dead Zone

All declarations are hoisted, but they behave differently:

```js
console.log(typeof notDeclared);   // "undefined" — no error, `typeof` is special
console.log(a);                    // undefined  ← var is hoisted & initialised
var a = 1;

console.log(b);                    // ReferenceError: Cannot access 'b' before initialization
let b = 1;
```

The TDZ is the window between entering a scope and the declaration being
evaluated. Accessing a `let`/`const` binding in that window throws — which is
*better* than silently reading `undefined`. Function *declarations* are hoisted
fully and callable before their line; function *expressions* assigned to `const`
are not.

### Naming

```js
const MAX_RETRIES = 3;        // UPPER_SNAKE for true constants
let userCount = 0;            // camelCase for everything else
class HttpClient {}           // PascalCase for classes/constructors
const isReady = false;        // boolean prefix: is/has/can/should
```

Identifiers: letters, digits, `_`, `$`; can't start with a digit; case-sensitive;
can't be a reserved word. Non-ASCII letters are technically legal (`const café =
1` works) — don't.

Declaring without a keyword (`x = 1`) creates an implicit global in sloppy mode
and throws in strict mode / modules. It's always a bug.

## 2. Data types

Eight types: **seven primitives** plus **objects**.

| Type | Example | `typeof` |
|------|---------|----------|
| `string` | `'hi'`, `"hi"`, `` `hi` `` | `'string'` |
| `number` | `42`, `3.14`, `NaN`, `Infinity` | `'number'` |
| `bigint` | `42n` | `'bigint'` |
| `boolean` | `true`, `false` | `'boolean'` |
| `undefined` | `undefined` | `'undefined'` |
| `null` | `null` | **`'object'`** ← the famous bug |
| `symbol` | `Symbol('id')` | `'symbol'` |
| object | `{}`, `[]`, `function`, `new Date()` | `'object'` / `'function'` |

```js
typeof null            // 'object'  (a bug from 1995, preserved forever)
typeof []              // 'object'  (use Array.isArray)
typeof function(){}    // 'function' (a callable object)
typeof NaN             // 'number'  (yes, really)
typeof undeclaredVar   // 'undefined' — doesn't throw; use for feature detection
```

### Primitives vs objects

Primitives have no methods, but `'abc'.toUpperCase()` works because the engine
temporarily wraps the primitive in a `String` object. This is why:

```js
const s1 = 'abc', s2 = 'abc';
s1 === s2                        // true — primitives compare by value

const o1 = {a: 1}, o2 = {a: 1};
o1 === o2                        // false — objects compare by reference
```

**Primitives are immutable.** `s1.toUpperCase()` returns a new string; nothing
can change `s1` itself. Objects/arrays are mutable and shared by reference.

### `undefined` vs `null`

- `undefined` — "not assigned / absent". What you get from a missing property, an
  unpassed parameter, or a function with no `return`.
- `null` — "intentionally empty", set by *you*.

```js
let a;                 // undefined
const b = null;        // null, deliberately
({}).missing           // undefined
undefined === null     // false
undefined == null      // true  ← the one good use of ==
```

Prefer `undefined` for absent values, `null` for explicit emptiness (e.g. a DB
nullable column). Be consistent per project. Note `JSON.stringify` drops
`undefined` properties but keeps `null` — see [JSON](./08-json.md).

### Strings

```js
const s = 'Hello, World';

s.length                 // 12
s[0]                     // 'H'  — read-only-ish indexing
s.at(-1)                 // 'd'  — negative indexing (ES2022; s[-1] is undefined!)
s.toUpperCase()          // 'HELLO, WORLD' (returns a new string)
s.includes('World')      // true
s.startsWith('Hello')    // true
s.split(', ')            // ['Hello', 'World']
s.trim()                 // remove surrounding whitespace
s.replace('World', 'JS') // 'Hello, JS' — first match only
s.replaceAll('l', 'L')   // 'HeLLo, WorLd'
s.padStart(15, '.')      // '...Hello, World'
s.slice(0, 5)            // 'Hello'
'  a  '.trim()           // 'a'

// Iterating is by code point (safe for emoji)
[...'a😀b'].length       // 3  — but 'a😀b'.length is 4
```

Strings are immutable: every method returns a new string. `s[0] = 'X'` silently
does nothing in sloppy mode and throws in strict mode.

### Numbers

JavaScript has **one** number type: IEEE-754 double-precision float. There is no
`int`.

```js
0.1 + 0.2                    // 0.30000000000000004
0.1 + 0.2 === 0.3            // false
    
Number.MAX_SAFE_INTEGER      // 9007199254740991 (2^53 - 1)
Number.isInteger(5.0)        // true  (5.0 IS 5)
Number.isInteger(5.5)        // false
Number.isInteger('5')        // false (no coercion — good)
Number.parseInt('42px', 10)  // 42
Number.parseFloat('3.14x')   // 3.14
Number('42')                 // 42   (strict-ish coercion)
Number('42px')               // NaN  (unlike parseInt)
(255).toString(16)           // 'ff'
(0.1 + 0.2).toFixed(2)       // '0.30'  → string!
Number.isNaN(NaN)            // true
Number.isNaN('abc')          // false (global isNaN('abc') is true — avoid it)
```

Money and anything needing exact decimal precision must **not** use floats —
store integer cents, or use a decimal library (`decimal.js`, `big.js`). Same for
IDs beyond `2^53`: use `bigint` or keep them as strings (all JSON APIs should
send large ints as strings).

`NaN` is the only value not equal to itself:

```js
NaN === NaN                       // false
Number.isNaN(NaN)                 // true  ← use this
Object.is(NaN, NaN)               // true
Object.is(0, -0)                  // false (=== says true)
```

`Object.is` is the "SameValue" algorithm: like `===` except `NaN` equals itself
and `+0`/`-0` differ. React's `useState` uses it for change detection.

### BigInt

```js
const big = 9007199254740993n;    // the 'n' suffix makes it a bigint
big + 1n                          // 9007199254740994n
big + 1                           // TypeError: Cannot mix BigInt and other types
JSON.stringify(big)               // TypeError: Do not know how to serialize a BigInt
```

Exact integers of arbitrary size. No decimals. Can't mix with `number` without
explicit conversion (`BigInt(1)` / `Number(big)`, the latter may lose precision).

### Symbols

```js
const id = Symbol('id');
const obj = { [id]: 123 };        // hidden-ish property, no name collisions
Symbol('id') === Symbol('id')     // false — every symbol is unique
Object.keys(obj)                  // []  (symbol keys are skipped)
```

Used for protocol hooks (`Symbol.iterator`, `Symbol.asyncIterator`) and library
internals. You rarely create them deliberately in application code.

## 3. Truthiness — the complete list

**Falsy** (8 values, memorize):

```js
false, 0, -0, 0n, '', null, undefined, NaN
```

**Everything else is truthy**, including:

```js
Boolean([])      // true    ← empty array is truthy
Boolean({})      // true    ← empty object is truthy
Boolean('0')     // true    ← non-empty string
Boolean('false') // true    ← the string "false"
Boolean(-1)      // true
Boolean(new Date(0)) // true
```

So `if (arr)` does **not** test emptiness — use `arr.length > 0`. This bug is
responsible for countless "empty cart" incidents.

Common conversions:

```js
Boolean('')            // false
Boolean(' ')           // true  ← whitespace!
!!value                // idiomatic to-boolean
Number('')             // 0     ← not NaN
Number('  12  ')       // 12
Number(null)           // 0
Number(undefined)      // NaN
String(null)           // 'null'
String(undefined)      // 'undefined'
[] + []                // ''    (both convert to '')
[] + {}                // '[object Object]'
null + 1               // 1     (null → 0)
undefined + 1          // NaN
```

## 4. `==` vs `===`

```js
1 === 1           // true
1 === '1'         // false  ← no coercion, different types
1 == '1'          // true   ← string coerced to number
0 == false        // true
'' == false       // true
null == undefined // true
null == 0         // false  ← special-cased
NaN == NaN        // false
[] == false       // true   ← [] → '' → 0; false → 0
[] == ![]         // true   (buckle up)
```

**Rule: always use `===` / `!==`.** One exception, and it's genuinely useful:

```js
if (x == null) { }   // true for BOTH null and undefined — concise nullish check
// equivalent to: if (x === null || x === undefined)
```

Because `==` follows an 11-step abstract equality algorithm, code that relies on
it is code that requires a spec open to review. Lint rules (`eqeqeq`) exist for
this reason.

## 5. Operators

### Arithmetic

```js
5 + 2     // 7
5 - 2     // 3
5 * 2     // 10
5 / 2     // 2.5    ← no integer division!
5 % 2     // 1      modulo/remainder
5 ** 2    // 25     exponent (ES2016)
-5 % 2    // -1     sign follows the dividend
2 ** -1   // 0.5
1 / 0     // Infinity
-1 / 0    // -Infinity
0 / 0     // NaN
```

`+` is overloaded: if **either** side is a string, the result is a string
concatenation. This is the source of `'1' + 1 === '11'`.

```js
'5' + 1      // '51'
'5' - 1      // 4     ( - only does maths, so it coerces)
1 + 2 + '3'  // '33'  (left to right: 3 then '3')
'1' + 2 + 3  // '123'
```

### Assignment

```js
let x = 5;
x += 2;   // 7
x -= 1;   // 6
x *= 3;   // 18
x /= 2;   // 9
x %= 4;   // 1
x **= 3;  // 1

// ES2021 logical assignment
a ||= b;   // a = a || b   (assign if a is falsy)
a &&= b;   // a = a && b   (assign if a is truthy)
a ??= b;   // a = a ?? b   (assign if a is null/undefined — the safe default)
```

`??=` is the one to reach for when filling in config defaults, because it won't
clobber legitimate falsy values like `0` or `''` the way `||=` would.

### Comparison

```js
5 > 2      // true
5 >= 5     // true
'a' < 'b'  // true  — string comparison is by UTF-16 code unit, so: 
'Z' < 'a'  // true  (uppercase sorts before lowercase)
'10' < '9' // true  ← strings compared lexicographically!
10 < 9     // false
```

That last pair is why you should never compare numeric strings.

### Logical

```js
true && false   // false
true || false   // true
!true           // false

// && and || return an OPERAND, not a boolean
0 || 'fallback'      // 'fallback'
'user' && 'admin'    // 'admin'
null && anything     // null   (short-circuits)

// ?? — nullish coalescing: only null/undefined trigger the fallback
0 || 10              // 10   ← wrong if 0 is valid
0 ?? 10               // 0    ← right
'' || 'default'      // 'default'
'' ?? 'default'      // ''
null ?? 'default'    // 'default'
```

This "returns an operand" behaviour is what makes `const name = user.name ||
'Anonymous'` work — and also what makes the `||` version wrong when `0` or `''`
are legitimate values.

Mixing `??` with `||` or `&&` without parentheses is a **SyntaxError** — you must
parenthesise, because the intent is genuinely ambiguous.

### Optional chaining (ES2020)

```js
const street = user?.address?.street;      // undefined instead of TypeError
obj.method?.();                            // call only if it exists
arr?.[0];                                  // element access
```

Short-circuits the whole chain: if `user` is `null`/`undefined`, nothing after it
is evaluated. It guards against `null`/`undefined` **only** — `user.address` on a
missing `address` key is fine, but calling a non-function still throws.

### Ternary and other odds

```js
const label = count === 1 ? 'item' : 'items';

typeof x            // operator, not a function
x instanceof Array  // prototype-chain check (fails across realms/frames)
'key' in obj        // property existence, includes inherited
void 0              // evaluates to undefined (older idiom)
'abc'.length        // property access
a, b                // comma: evaluates both, returns the last
++i / i++           // prefix returns new value; postfix returns old
```

Prefer `Array.isArray(x)` over `x instanceof Array` (the latter is false for
arrays created in another frame/context), and `Object.hasOwn(obj, 'key')` over
`obj.hasOwnProperty('key')` (works even if the key is `hasOwnProperty`, or the
object has no prototype).

## 6. Common pitfalls

```js
// 1. Floating point money
0.1 + 0.2 === 0.3                 // false → store cents as integers

// 2. Truthiness of empty collections
if ([]) console.log('runs');      // runs! use arr.length

// 3. + is overloaded
'2' + 2                           // '22'

// 4. Array length is mutable
const a = [1, 2, 3];
a.length = 1;                     // [1] — silently truncates!

// 5. sort() compares strings by default
[10, 9, 1].sort()                 // [1, 10, 9]  → use .sort((a, b) => a - b)

// 6. const doesn't freeze
const o = {}; o.x = 1;            // allowed

// 7. parseInt without radix
parseInt('08')                    // 8 in modern engines, but always pass 10
parseInt('0x10', 16)              // 16

// 8. typeof null
typeof null === 'object'          // true → check x === null
```

## 7. Cheat sheet

```js
const x = 1;            // prefer const
let y = 2;              // let when reassigning
// never var

typeof v                // type as a string
Array.isArray(a)        // array check
Number.isInteger(n)     // integer check (no coercion)
Number.isNaN(n)         // NaN check
Object.is(a, b)         // SameValue (NaN-safe, -0-aware)

v === null || v === undefined   // full nullish check
v == null                       // concise equivalent
v ?? fallback                   // default for null/undefined
v || fallback                   // default for any falsy
v?.a?.b                         // safe navigation
```
