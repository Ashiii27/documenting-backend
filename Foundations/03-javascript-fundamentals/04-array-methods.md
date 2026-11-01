# Array Methods: `map`, `filter`, `reduce`, `forEach`

The higher-order array methods replace most `for` loops. The rule that makes them
easy: **decide whether you want a new array, a single value, or a side effect**,
then pick the method for that.

| You want | Method |
|----------|--------|
| A new array, one item per input | `map` |
| A new array, a subset of input | `filter` |
| A new array, flattening mapped results | `flatMap` |
| One value out of many | `reduce` |
| A boolean | `some`, `every`, `includes` |
| One matching element | `find`, `findLast` |
| Its index | `findIndex`, `findLastIndex` |
| A side effect (logging, writing) | `forEach` |
| To chain further | any of the above that returns an array |

## 1. `map` — transform each element

```js
const prices = [10, 20, 30];

const withTax = prices.map(p => p * 1.2);        // [12, 24, 36]
const users = [{ n: 'a' }, { n: 'b' }];
const names = users.map(u => u.n);               // ['a', 'b']
const withIndex = prices.map((p, i) => `${i}: ${p}`);  // ['0: 10', ...]
```

Contract:

- Returns a **new array, always the same length** (missing items stay missing).
- Never mutates the input — *unless* your callback mutates the element objects,
  which it can, because they're shared references.
- The callback receives `(element, index, array)`. That third argument is rarely
  needed and is the cause of a famous bug — see §7.

```js
// Identity is a valid no-op copy
const copy = arr.map(x => x);        // prefer [...arr]

// Mapping to objects: parens required for the implicit return
const objs = prices.map(p => ({ price: p }));   // ✅
const bad  = prices.map(p => { price: p });     // ❌ all undefined
```

## 2. `filter` — keep matching elements

```js
const nums = [1, 2, 3, 4, 5, 6];

nums.filter(n => n % 2 === 0);              // [2, 4, 6]
nums.filter(n => n > 100);                  // []  — empty, never undefined

const users = [{ active: true, name: 'a' }, { active: false, name: 'b' }];
users.filter(u => u.active).map(u => u.name);   // ['a']

// Truthiness gotcha
const values = [0, 1, '', 'x', null, undefined, NaN, [], {}];
values.filter(Boolean);                     // [1, 'x', [], {}] — [] and {} survive!
```

`filter(Boolean)` removes falsy values only — empty arrays and objects stay,
because they're truthy. To drop those as well you need an explicit check.

`filter` + `map` is the most common chain in application code. Combine them into
`flatMap` when you're mapping to zero-or-more values:

```js
// filter + map (two passes)
users.filter(u => u.active).map(u => u.name);

// flatMap (one pass, when the mapper can return [] or [x])
users.flatMap(u => (u.active ? [u.name] : []));
```

## 3. `reduce` — fold to a single value

The signature is `reduce((accumulator, current, index, array) => newAcc, initial)`.

```js
// Sum
[1, 2, 3, 4].reduce((sum, n) => sum + n, 0);        // 10

// Total price of a cart
const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0);

// Group by key — the most useful reduce pattern
const byRole = users.reduce((acc, user) => {
  (acc[user.role] ??= []).push(user.name);
  return acc;
}, {});

// Count occurrences
const counts = words.reduce((acc, w) => {
  acc[w] = (acc[w] ?? 0) + 1;
  return acc;
}, {});

// Build a lookup map (O(1) access instead of O(n) find)
const byId = users.reduce((acc, u) => {
  acc[u.id] = u;
  return acc;
}, {});

// Flatten one level
[[1, 2], [3], []].reduce((acc, cur) => acc.concat(cur), []);   // [1,2,3]

// Maximum without mutating
const max = nums.reduce((a, b) => (b > a ? b : a), -Infinity);
```

### The initial value: not optional, really

```js
[1, 2, 3].reduce((a, b) => a + b);         // 6 — works, first element is the start
[].reduce((a, b) => a + b);                // TypeError: Reduce of empty array with no initial value
['a'].reduce((a, b) => a + b);             // 'a' — callback never called!

[].reduce((a, b) => a + b, 0);             // 0 — safe
```

**Always pass an initial value.** Without it:

- an empty array throws,
- a single-element array returns that element *without running your callback*
  (so any setup in the callback silently doesn't happen),
- the accumulate type is the element type, so `reduce((a, b) => a + b)` over
  objects gives you nonsense instead of an error.

The initial value also declares your accumulator's type, which is the difference
between a working reduce and a `undefined` epidemic.

### When not to use `reduce`

`reduce` is powerful and it makes code unreadable when it does too much. Two
checks:

1. If the callback needs a comment to explain, write a loop or `.forEach` with a
   named accumulator — or extract a named reducer function.
2. If you're using it only for a side effect (`reduce((_, x) => { log(x) })`),
   you want `forEach`.

Also: `reduce` has no early exit. For "sum until we exceed the limit", a `for`
loop with `break` is correct and faster. (`some`/`every` are the early-exit
booleans.)

## 4. `forEach` — side effects only

```js
[1, 2, 3].forEach((n, i) => console.log(i, n));

// It ALWAYS returns undefined — this is the #1 misuse
const doubled = [1,2].forEach(n => n * 2);   // undefined, not [2,4]
```

Contract and limits:

- Returns `undefined`. Never chain it, never assign it.
- **No `break`, no `continue`.** `return` inside the callback is `continue`.
- Skips holes in sparse arrays (unlike `for...of`, which yields `undefined`).
- **It does not await.** An `async` callback is fire-and-forget.

```js
// ❌ silently broken: nothing is awaited, order is not guaranteed
items.forEach(async item => {
  await save(item);
});
console.log('done early');       // runs before saves finish

// ✅ sequential
for (const item of items) {
  await save(item);
}

// ✅ concurrent, then wait for all
await Promise.all(items.map(item => save(item)));
```

That last pattern — `map` + `Promise.all` — is the correct way to do concurrent
async work over an array. It's also a footgun if `items` is huge: thousands of
simultaneous requests will exhaust sockets or hit rate limits. Batch it, or use a
concurrency-limited helper.

## 5. Boolean and search methods

```js
const users = [{ id: 1, active: true }, { id: 2, active: false }];

users.some(u => u.active);            // true   — at least one
users.every(u => u.active);           // false  — all
users.find(u => u.id === 2);          // { id: 2, ... }  |  undefined
users.findIndex(u => u.id === 2);     // 1                |  -1
users.findLast(u => u.active);        // ES2023
users.findLastIndex(u => u.active);   // ES2023

[1, 2, NaN].includes(NaN);            // true   (SameValueZero)
[1, 2, NaN].indexOf(NaN);             // -1     (=== won't match NaN)
[1, 2, 3].includes(2);                // true
[{a:1}].includes({a:1});              // false! — identity, not deep equality
```

Two vacuous-truth facts that interviews love:

```js
[].some(x => true);                   // false — nothing to satisfy it
[].every(x => false);                 // true  — vacuously all satisfy it
```

`every` on an empty array returning `true` is the reason a badly written
validation ("all fields valid") passes for zero fields.

And a real trap: `includes`/`indexOf` are **reference** comparisons for objects.
To find an object by value, use `find` with a predicate, or compare a key.

## 6. Flattening, grouping, and newer helpers

```js
[[1, 2], [3, [4]]].flat();            // [1, 2, 3, [4]]  — one level
[[1, [2, [3]]]].flat(Infinity);       // [1, 2, 3]

[1, 2].flatMap(n => [n, n * 10]);     // [1, 10, 2, 20]
[1, 2].flatMap(n => (n > 1 ? [n] : []));   // [2]  — filter+map in one pass

// Grouping (ES2024 / Node 21+)
Object.groupBy(users, u => u.active);      // { true: [...], false: [...] }
const m = Map.groupBy(users, u => u.role); // Map keyed by any value

// Non-mutating sort/reverse/splice (ES2023)
arr.toSorted((a, b) => a - b);
arr.toReversed();
arr.toSpliced(1, 2, 'x');
arr.with(0, 'new');                        // copy with index 0 replaced

// Iterator helpers (very new; check your runtime)
// arr.values().map(fn).toArray()
```

## 7. Mutating vs non-mutating — the table to memorise

**Returns a new array (safe to chain):**

| Method | Result |
|--------|--------|
| `map` | same length, transformed |
| `filter` | subset |
| `slice` | subarray |
| `concat` | joined arrays |
| `flat`, `flatMap` | flattened |
| `toSorted`, `toReversed`, `toSpliced`, `with` | copies (ES2023) |
| `keys`, `values`, `entries` | iterators (not arrays) |

**Mutates the original (dangerous in chains):**

| Method | Effect |
|--------|--------|
| `push`, `pop` | end |
| `shift`, `unshift` | start — **O(n)** |
| `splice` | insert/remove anywhere |
| `sort`, `reverse` | in-place reorder |
| `fill`, `copyWithin` | in-place writes |

The single most common production bug from this table:

```js
const original = [3, 1, 2];
const sorted = original.sort((a, b) => a - b);
// `original` is now [1, 2, 3] too — sort returned the same array
```

If the array came from state (React, Redux, a shared module constant), mutating it
silently breaks change detection. Use `toSorted`, or `[...arr].sort(...)` on older
runtimes.

## 8. The classic bugs

### `map(parseInt)`

```js
['1', '2', '3'].map(parseInt);        // [1, NaN, NaN]
```

Because `map` passes `(element, index, array)`, and `parseInt(string, radix)`
treats the index as the radix: `parseInt('2', 1)` and `parseInt('3', 2)` are
invalid. Fix:

```js
['1', '2', '3'].map(s => parseInt(s, 10));    // [1, 2, 3]
['1', '2', '3'].map(Number);                  // [1, 2, 3]
```

Same class of bug hits any callback whose second parameter is meaningful:
`['1','2'].map(parseFloat)` is fine (parseFloat takes one arg), but
`.map(String)` and `.map(Math.max)` are also surprising.

### Sorting numbers as strings

```js
[10, 9, 1].sort();                    // [1, 10, 9]
[10, 9, 1].sort((a, b) => a - b);     // [1, 9, 10]
```

### Mutating while iterating

```js
const arr = [1, 2, 3, 4];
// ❌ skipping elements because indices shift
for (let i = 0; i < arr.length; i++) {
  if (arr[i] % 2 === 0) arr.splice(i, 1);
}
// ✅ filter returns a new array
const evensRemoved = arr.filter(n => n % 2 !== 0);
```

### `forEach` for building a result

```js
// ❌
const out = [];
arr.forEach(x => out.push(x * 2));

// ✅
const out2 = arr.map(x => x * 2);
```

### Chaining without thinking about cost

Each method is a full pass and allocates an intermediate array. For three chained
methods over 10 items that's irrelevant. Over 100k items in a hot path, a single
`for` loop wins. Profile before optimising; readability first, but know the cost.

```js
// 3 passes, 2 intermediate arrays
users.filter(u => u.active).map(u => u.name).filter(Boolean);

// 1 pass
const names = [];
for (const u of users) if (u.active && u.name) names.push(u.name);
```

## 9. Cheat sheet

```js
arr.map(fn)                  // transform → new array, same length
arr.filter(fn)               // subset → new array
arr.reduce(fn, init)         // fold → single value (ALWAYS pass init)
arr.flatMap(fn)              // map + flatten one level
arr.forEach(fn)              // side effects, returns undefined, no break
arr.some(fn) / every(fn)     // booleans
arr.find(fn) / findIndex(fn) // first match / index
arr.includes(x)              // value membership (NaN-safe)
arr.slice(a, b)              // copy range (non-mutating)
arr.splice(a, n, ...items)   // mutate range (mutating)
arr.toSorted(cmp)            // non-mutating sort (ES2023)
arr.join(sep)                // string
arr.at(-1)                   // last
[...new Set(arr)]            // dedupe
```
