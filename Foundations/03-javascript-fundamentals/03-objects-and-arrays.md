# Objects & Arrays (+ Destructuring)

## Part 1 — Objects

An object is a collection of key/value pairs where keys are strings (or symbols).
Prototypal inheritance means every object also has a hidden `[[Prototype]]`
chain; that's why `({}).toString` works.

## 1. Creating and reading

```js
const user = {
  name: 'Ada',                 // string key
  age: 36,
  'favourite colour': 'blue',  // quoted when not a valid identifier
  email: 'ada@example.com',
  address: { city: 'London' }, // nested
  greet() { return `hi ${this.name}`; },   // method shorthand
  get label() { return `${this.name} (${this.age})`; },  // getter
  [Symbol.iterator]: undefined,            // symbol key
};

user.name                        // 'Ada'          dot notation
user['name']                     // 'Ada'          bracket notation
user['favourite colour']         // 'blue'         required for odd keys
user.address.city                // 'London'
user.greet()                     // 'hi Ada'
user.label                       // 'Ada (36)'     getter: property, no ()
```

**Dot vs bracket**: dot needs a fixed, identifier-safe key. Bracket allows
computed keys and any string:

```js
const key = 'name';
user[key];                       // 'Ada'
user.key;                        // undefined ← looks for a literal "key"
```

Missing properties return `undefined`; they never throw. Accessing a property of
`undefined`/`null` **does** throw (`user.address.zip.code` when `zip` is missing
→ `TypeError`). Optional chaining fixes that: `user.address?.zip?.code`.

## 2. Adding, updating, deleting

```js
const obj = { a: 1 };
obj.b = 2;                       // add
obj.a = 10;                      // update
obj['c'] = 3;                    // computed
delete obj.b;                    // remove (returns true; not always allowed)
```

- `const` prevents rebinding, not mutation. To actually lock an object:
  `Object.freeze(obj)` (shallow — nested objects stay mutable).
- `delete` is slow (it can deoptimise the object's internal shape) and fails
  silently on non-configurable properties. Prefer setting to `undefined` if the
  key must remain, or create a new object without the key.

## 3. Shorthand and computed keys

```js
const name = 'Ada', age = 36;

// Property shorthand
const user = { name, age };              // { name: 'Ada', age: 36 }

// Computed keys
const field = 'email';
const form = { [field]: 'a@b.c' };       // { email: 'a@b.c' }
const idx = 0;
const list = { [`item_${idx}`]: true };  // { item_0: true }

// Method shorthand
const api = {
  fetchUser(id) { return db.find(id); },      // not "fetchUser: function (id)"
};
```

## 4. Checking for properties

```js
const o = { a: undefined, b: 1 };

'a' in o                 // true  — key exists, even if value is undefined
'b' in o                 // true
'c' in o                 // false
'toString' in o          // true  ← inherited from Object.prototype!

Object.hasOwn(o, 'a')    // true   ✅ own keys only (ES2022)
Object.hasOwn(o, 'toString') // false
o.hasOwnProperty('a')    // true, but breaks if the key is 'hasOwnProperty'
                          // or the object has no prototype (Object.create(null))
o.a !== undefined        // ❌ wrong test: false for an existing undefined value
```

Use `Object.hasOwn` (or `Object.prototype.hasOwnProperty.call` in older code) for
"does this object have this key".

## 5. Enumerating

```js
const user = { name: 'Ada', age: 36 };

Object.keys(user);                 // ['name', 'age']
Object.values(user);               // ['Ada', 36]
Object.entries(user);              // [['name','Ada'], ['age',36]]
Object.fromEntries([['a',1]]);     // { a: 1 }   (inverse of entries)

for (const key of Object.keys(user)) { }        // keys
for (const [k, v] of Object.entries(user)) { }  // both
for (const k in user) { }                       // ⚠️ includes INHERITED props

Object.getOwnPropertyNames(o);     // includes non-enumerable keys
Reflect.ownKeys(o);                // strings + symbols
```

`for...in` walks the prototype chain — a classic source of bugs (and a security
issue if iterating user input). Guard it, or just use `Object.keys`, which is
own-enumerable-only. Insertion order is preserved for string keys; **integer-like
keys come first in ascending order**:

```js
Object.keys({ b: 1, 2: 'x', a: 2, 1: 'y' });   // ['1','2','b','a']
```

## 6. Copying: shallow vs deep

```js
const original = { a: 1, nested: { b: 2 } };

// Shallow copies — nested objects are SHARED
const s1 = { ...original };
const s2 = Object.assign({}, original);
const s3 = structuredClone(original);   // ✅ deep

s1.a = 99;                 // original.a still 1  (primitive copied)
s1.nested.b = 99;          // original.nested.b is 99 — same object!

const deep = structuredClone(original); // full independent copy
deep.nested.b = 42;        // original untouched
```

`structuredClone` (Node 17+, all modern browsers) is the modern deep-copy and
handles `Date`, `Map`, `Set`, `ArrayBuffer`, and circular references — but
**not** functions or class instances' prototypes. For those, write an explicit
copy (a `toJSON`/`fromJSON` pair is usually better than a generic cloner).

Serialisation round-trip (`JSON.parse(JSON.stringify(o))`) also "deep copies" and
is still everywhere, but it silently mangles `undefined`, `Date` → string,
`Map`/`Set` → `{}`, `NaN` → `null`, and throws on bigint/circular. See
[JSON](./08-json.md).

## 7. Merging and Object statics

```js
const defaults = { retries: 3, timeout: 1000 };
const opts = { timeout: 5000 };

const config = { ...defaults, ...opts };          // later keys win
Object.assign(defaults, opts);                     // ⚠️ MUTATES defaults

// Deep merge is NOT built in — {...a, ...b} only merges one level
Object.freeze(o);          // no adds/updates/deletes (shallow)
Object.isFrozen(o);        // check
Object.seal(o);            // can update existing keys, can't add/delete
Object.preventExtensions(o);
Object.create(null);       // object with NO prototype (safe dictionary)
```

`Object.create(null)` is worth knowing: it has no prototype, so there's no
`toString`, no `hasOwnProperty`, and — importantly — **no `__proto__` setter**,
which makes it immune to prototype-pollution attacks when used as a lookup map
for untrusted keys. Better still, use a `Map` (see [ES6+](./06-es6-features.md)).

A safety note on spreading untrusted data:

```js
const userInput = JSON.parse('{"__proto__": {"isAdmin": true}}');

const spread = { ...userInput };
// own key "__proto__" created as plain data; prototype untouched.
spread.isAdmin                  // undefined ✅

const merged = Object.assign({}, userInput);
// ⚠️ Object.assign uses [[Set]], which invokes the "__proto__" setter —
// so it SWAPS the target's prototype instead of copying the key.
Object.hasOwn(merged, '__proto__')   // false
Object.getPrototypeOf(merged) === Object.prototype   // false
merged.isAdmin                       // true ❗ inherited from the swapped proto
```

This does **not** touch `Object.prototype` itself (so it isn't global pollution),
but the target object now resolves attacker-chosen properties. Spread happens to
be safer here because it *defines* an own data property rather than invoking the
inherited setter — which is a good reason to prefer `{...obj}` over
`Object.assign({}, obj)`. Either way the real lesson holds: **validate keys**
when merging untrusted input into config objects, or use a `Map` / a
`Object.create(null)` dictionary.

## Part 2 — Arrays

An array is an object with integer-like keys plus `length`. It's **not** a
linked list, not typed, and can hold mixed types.

## 8. Creating

```js
const a = [1, 2, 3];
const b = new Array(3);          // ⚠️ [ <3 empty items> ] — length 3, no elements!
const c = Array(1, 2, 3);        // [1, 2, 3]  — different meaning with 2+ args
const d = Array.from('abc');     // ['a','b','c']
const e = Array.from({ length: 3 }, (_, i) => i * 2);   // [0, 2, 4]
const f = Array.of(3);           // [3]  ← the "fix" for new Array(3)
const g = [...d];                // copy
const h = new Array(5).fill(0);  // [0,0,0,0,0]
```

`new Array(3)` is the trap: a single numeric argument sets **length**, not the
contents. Use `Array.of` or a literal.

## 9. Reference semantics

```js
const x = [1, 2, 3];
const y = x;          // SAME array
y.push(4);            // x is now [1,2,3,4]

const z = [...x];     // new array, shallow
z.push(5);            // x unchanged

const nested = [{ n: 1 }];
const shallow = [...nested];
shallow[0].n = 99;    // nested[0].n === 99 — inner object is shared
```

And `===` compares identity, not contents:

```js
[1,2] === [1,2]                  // false
JSON.stringify(a) === JSON.stringify(b)   // quick hack, order-sensitive
```

## 10. Accessing and modifying

```js
const arr = ['a', 'b', 'c'];

arr[0]                  // 'a'
arr.at(-1)              // 'c'    (negative indexing, ES2022 — arr[-1] is undefined)
arr.length              // 3
arr.indexOf('b')        // 1      (-1 if absent)
arr.lastIndexOf('b')    // 1
arr.includes('b')       // true   (NaN-safe, unlike indexOf)

arr.push('d');          // add to end        → new length
arr.pop();              // remove from end   → removed element
arr.unshift('z');       // add to start      → new length (O(n)!)
arr.shift();            // remove from start → removed element (O(n)!)

arr.slice(1, 3);        // ['b','c']  — copy, non-mutating
arr.splice(1, 1);       // removes 1 at index 1 → MUTATES
arr.join('-');          // 'a-b-c'
arr.concat([1], [2]);   // ['a','b','c',1,2]
arr.reverse();          // MUTATES
arr.fill(0);            // MUTATES
```

Note the `slice`/`splice` distinction: one letter, completely different contract.
`slice` copies; `splice` mutates.

## 11. Iteration

```js
const arr = [10, 20, 30];

// 1. forEach — clean, but no break/continue and returns undefined
arr.forEach((v, i) => console.log(i, v));

// 2. for...of — real iteration, allows break/continue/return
for (const v of arr) { if (v > 15) break; }

// 3. for...of with index — entries() gives [index, value]
for (const [i, v] of arr.entries()) console.log(i, v);

// 4. classic for — when you need the index or to mutate by index
for (let i = 0; i < arr.length; i++) { }

// 5. for...in — ⚠️ DON'T: iterates keys as STRINGS, includes inherited props
for (const k in arr) console.log(typeof k);   // 'string'
```

`for...of` works on anything **iterable** (arrays, strings, `Map`, `Set`,
generators), and `break` works. `forEach` can't be broken out of — `return` only
skips to the next item, which surprises people migrating from `for` loops.

Need early exit with index access? Use `arr.some()`/`arr.find()` rather than
`forEach` + a flag variable.

## 12. Sorting — the classic gotcha

```js
[10, 9, 1].sort();                  // [1, 10, 9]  — default is STRING comparison!
[10, 9, 1].sort((a, b) => a - b);   // [1, 9, 10]  ascending
[10, 9, 1].sort((a, b) => b - a);   // [10, 9, 1]  descending

// Objects
users.sort((a, b) => a.name.localeCompare(b.name));

// sort MUTATES the array (and returns it, so chaining looks safe)
const original = [3, 1, 2];
const sorted = original.sort();     // original is now [1,2,3] too!

// Non-mutating copies (ES2023)
const sortedCopy = original.toSorted((a, b) => a - b);
const reversedCopy = original.toReversed();
```

Extras worth knowing:

- The comparator must return a **number**; returning a boolean silently yields
  wrong order (`(a, b) => a > b` sorts nothing sensibly).
- Sorting is **stable** since ES2019 — equal elements keep their relative order.
- For non-ASCII text use `localeCompare`, not `<`.

## 13. Destructuring

### Objects

```js
const user = { name: 'Ada', age: 36, address: { city: 'London' }, role: 'admin' };

const { name, age } = user;                        // by key
const { name: userName } = user;                   // rename
const { missing = 'guest' } = user;                // default
const { address: { city } } = user;                // nested
const { role: r = 'user' } = user;                 // rename + default
const { ...rest } = user;                          // rest: remaining own props

// In a parameter list — very common
function greet({ name, age = 0 }) {
  return `${name} (${age})`;
}
greet(user);

// With computed keys
const key = 'name';
const { [key]: value } = user;                     // value === 'Ada'
```

Defaults apply only when the value is `undefined` — not `null`, `0`, or `''`. Same
rule as function defaults.

### Arrays

```js
const [first, second] = ['a', 'b', 'c'];           // 'a', 'b'
const [, secondOnly] = ['a', 'b'];                 // skip with a hole
const [x = 1] = [];                                // default → 1
const [head, ...tail] = [1, 2, 3];                 // head 1, tail [2,3]

// Swapping without a temp variable
let p = 1, q = 2;
[p, q] = [q, p];

// Returning multiple values
function minMax(nums) {
  return [Math.min(...nums), Math.max(...nums)];
}
const [lo, hi] = minMax([3, 1, 4, 1, 5]);

// Strings are iterable too
const [initial] = 'Ada';                           // 'A'
```

Destructuring arrays is **positional**; objects are **by key**. So array
destructuring of a `Map` iteration is idiomatic:

```js
for (const [key, value] of map) { }
```

### The two failure modes

```js
// 1. Destructuring null/undefined throws
const { a } = null;                 // TypeError: Cannot destructure property
const { a } = undefined;            // same
const { a } = obj ?? {};            // ✅ guard with a fallback object

// 2. No defaults means undefined, which then throws later
const { data } = response;          // if missing, data is undefined
data.items;                         // TypeError, far from the cause
```

Prefer failing loudly at the destructure site (`= {}` / `= []` defaults) over
crashing later with a stack trace that points somewhere unhelpful.

## 14. Cheat sheet

```js
// Objects
{ ...a, ...b }              // merge (shallow), b wins
Object.keys/values/entries  // enumerate own enumerable
Object.fromEntries(pairs)   // pairs → object
Object.hasOwn(o, 'k')       // own-property check
Object.freeze(o)            // shallow immutability
structuredClone(o)          // deep copy

// Arrays
[...arr]                    // shallow copy
arr.at(-1)                  // last element
arr.includes(x)             // membership
arr.toSorted((a,b)=>a-b)    // non-mutating sort
arr.slice(a, b)             // copy a range
arr.splice(a, n, ...items)  // mutate a range
Array.from(iterable, fn)    // build from anything iterable
[...new Set(arr)]           // dedupe

// Destructuring
const { a, b: renamed, c = 1, ...rest } = obj
const [x, y = 2, ...others] = arr
```
