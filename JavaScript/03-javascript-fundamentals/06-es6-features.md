# ES6+ Features: Spread, Rest, Modules

> A list of visited pages, kept in an object. A visitor calls their page `constructor`, and the counter shows `function Object() { [native code] }1`.

> **Verification:** all results were printed by Node.js 26.15.

"ES6" is the version of JavaScript from 2015, and everything after it is called "ES6+". Today it's simply JavaScript. Part of it you've seen already: [`const`](./01-variables-data-types-operators.md), [arrows](./02-functions.md), [destructuring](./03-objects-and-arrays.md). Here's the rest that you need for a backend.

## 1. Three dots, two meanings

**Spread** unpacks things:

```js
const all = [...morning, ...evening];
const settings = { ...defaults, ...fromUser };       // the later one wins
```

**Rest** collects what's left:

```js
const { password, ...others } = user;
function log(level, ...messages) { … }
```

On the right side of a `=` or in a call, it unpacks. On the left side or in a list of parameters, it collects.

⚠️ `{ ...defaults, ...fromUser }` has two traps:

```js
{ ...{ limit: 20 }, ...{ limit: undefined } }       // { limit: undefined }
```

An `undefined` wins as well! And it only merges the first level: if both have `database: { … }`, the second one replaces the **whole** first one.

## 2. Modules: one file, one job

```js
// money.js
export function toCents(text) { … }

// cart.js
import { toCents } from './money.js';
```

What you don't export stays private. How it works in detail (`import` or `require`, and why the `.js` at the end) is in [topic 05](../../Foundations/05-nodejs-essentials/05-es-modules.md).

What often gets forgotten: a module runs **only once**, no matter how many files import it. So a variable at the top of a file exists once for the entire program:

```js
// db.js
export const pool = new Pool();        // ✅ one pool for all. That's what you want

// cart.js
const cart = [];                       // ❌ one cart for all visitors!
```

## 3. `Map`: when names come from outside

An object isn't empty, even if it looks like it:

```js
const visits = {};
visits['constructor']         // [Function: Object]
'toString' in visits          // true
```

If the names come from visitors (pages, usernames, search words), take a `Map`:

```js
const visits = new Map();
visits.set(page, (visits.get(page) ?? 0) + 1);
visits.get('constructor')     // undefined ✅
visits.size
```

| | Object `{}` | `Map` |
|---|---|---|
| Good for | things with fixed fields: an order, a user | a table that grows: looking up by id |
| Names | only text | anything |
| Order | numbers first | as you've put them in |
| JSON | works | **becomes `{}`!** Convert it with `Object.fromEntries(map)` |

⚠️ A `Map` at the top of a file that only grows is a memory leak. If you use it as a [cache](../../Production/23-caching/), it needs a limit.

## 4. `Set`: each one only once

```js
const unique = [...new Set(emails)];
const mayEdit = new Set(['admin', 'editor']);
mayEdit.has(user.role)

new Set([1, 2]).intersection(new Set([2, 3]))      // Set { 2 }     (Node 22+)
```

Good for "is it in there?", because it stays [fast even with many entries](./04-array-methods.md). It compares like `===`, so two objects that look the same are two entries.

## 5. Classes

```js
class Account {
  #cents = 0;                                 // private: nobody outside can reach it

  deposit(cents) {
    if (!Number.isSafeInteger(cents) || cents <= 0) throw new RangeError('not a valid amount');
    this.#cents += cents;
  }

  get cents() { return this.#cents; }
}

const account = new Account();
account.deposit(500);
account.cents                                 // 500
account.cents = 9999                          // TypeError: … which has only a getter
JSON.stringify(account)                       // {}
```

When is a class worth it? When data and **rules** belong together, like here: the balance can't become wrong, because there's only one way to change it. For everything else, plain functions and objects are simpler, and there's no [`this`](./02-functions.md) to lose.

Notice the last line. Private fields don't show up in JSON. That protects you from sending secrets by accident, and it surprises you if you wanted to send them.

## 6. How new is too new?

New things come every year. Whether you can use one depends on your Node version, and not on a browser:

| | From Node |
|---|---|
| `?.`, `??` | 14 |
| `structuredClone` | 17 |
| `toSorted`, `with` | 20 |
| `Map.groupBy` | 21 |
| `Set` methods, `list.values().map(…)` | 22 |
| `Temporal` | 26 |

(The versions are from [node.green](https://node.green) and the Node documentation. I ran everything in version 26.)

Write the version that you need into `package.json`, and use the same one in production:

```json
"engines": { "node": ">=24" }
```

Otherwise it works on your computer, and `toSorted is not a function` greets you from the server.

## Cheat sheet

```
{ ...a, ...b }            b wins, even with undefined. One level only
[a, ...rest]              collects
export / import           a module runs once. Its variables are shared by all visitors
Map                       names from outside, looking up. JSON makes {} out of it
Set                       unique, and "is it in there?"
#field                    private, and not in JSON
"engines"                 which Node do you need?
```

## Practice

A program merges settings: `const config = { ...defaults, ...JSON.parse(text) }`, with `defaults = { db: { host: 'localhost', port: 5432 } }` and the text `{"db": {"host": "db.example.com"}}`. Which port does it use?

<details>
<summary>Answer</summary>

None: `config.db.port` is `undefined`. The new `db` replaces the old one completely. You have to merge it one level deeper: `db: { ...defaults.db, ...given.db }`.

</details>

---

[← 05. Template literals](./05-template-literals.md) · [03 index](./README.md) · **Next:** [07. Error handling](./07-error-handling.md) →
