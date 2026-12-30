# Objects & Arrays (+ Destructuring)

> You change the price for one customer. The next morning, it has changed for everybody. You had made a copy. At least you thought so.

> **Verification:** all results were printed by Node.js 26.15.

**New to this?** Read sections 1 to 4.

## 1. The two of them

```js
const tea = { name: 'Assam', cents: 450 };     // an object: things with names
const teas = ['Assam', 'Sencha', 'Rooibos'];   // an array: things in a row

tea.name            // 'Assam'
tea['name']         // the same. For names that are only known later
teas[0]             // 'Assam'. Counting starts at 0
teas.at(-1)         // 'Rooibos', the last one
teas.length         // 3
```

Ask for something that doesn't exist, and you get `undefined`, not an error. The error comes one step later:

```js
tea.origin                 // undefined
tea.origin.country         // TypeError: Cannot read properties of undefined (reading 'country')
```

This is the most common error message in JavaScript. Read it like this: **what's before `.country` doesn't exist.** So don't look at `country`, look at `origin`.

## 2. Taking things out

```js
const { name, cents } = tea;                   // two variables at once
const { name: title } = tea;                   // under another name
const { stock = 0 } = tea;                     // with a replacement
const [first, second] = teas;
const { password, ...safe } = user;            // everything except the password
```

It has a fancy name, **destructuring**. The last line is practical in backends. But it's dangerous too: if somebody later adds `resetToken` to the user, it's in `safe`, and you send it to everybody. Rather list what may go out:

```js
const { id, name, picture } = user;
return { id, name, picture };                  // ✅ new fields stay inside
```

## 3. ⚠️ Shared, not copied

```js
const a = { cents: 450 };
const b = a;
b.cents = 1;
a.cents                    // 1
```

`b = a` doesn't make a second tea. It's a second **name** for the same one.

```mermaid
flowchart LR
  a["a"] --> o["{ cents: 1 }"]
  b["b"] --> o
```

The same thing happens when you hand an object to a function: the function can change yours. (Numbers and text are different. They really are copied.)

For this reason, `{ a: 1 } === { a: 1 }` is `false`. It asks "is it the same thing?", and not "does it look the same?".

## 4. ⚠️ Copies that are only half a copy

```js
const copy = { ...order };         // objects
const copy = [...list];            // arrays
```

This copies the **first level**. What's inside of it is still shared:

```mermaid
flowchart LR
  o["order"] --> f1["id: 1"]
  o --> i["items: [ … ]"]
  c["copy"] --> f2["id: 1"]
  c --> i
  class i bad
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

`copy.items.push(…)` changes the order as well. For a complete copy, there's a built-in function:

```js
const copy = structuredClone(order);
```

It can also handle dates and `Map`. It can't handle functions (`DataCloneError`), and an object of your own class comes back as a plain object.

A related mistake that looks harmless:

```js
const table = Array(3).fill([]);
table[0].push('x');                // [['x'], ['x'], ['x']]   three times the same list!
const table = Array.from({ length: 3 }, () => []);     // ✅ three lists
```

### Why is this so important in a backend?

Because your server serves **many people with the same memory**. An object at the top of a file is shared by all requests:

```js
const defaults = { currency: 'EUR', discount: 0 };

app.get('/price', (req, res) => {
  const options = defaults;                   // ❌ not a copy
  if (req.user?.vip) options.discount = 20;   // from now on, for everybody
```

The first VIP comes at 10 o'clock, and from then on everybody gets 20 %. In your tests, everything was fine. With `{ ...defaults }` it's repaired.

`Object.freeze(defaults)` protects you: then the change fails with an error, right where the mistake is. (But again only on the first level.)

## 5. Changing without breaking

These methods **change the list itself**: `push`, `pop`, `shift`, `unshift`, `splice`, `sort`, `reverse`. The newer ones give you a new list:

| Changes the list | Gives you a new one |
|---|---|
| `list.sort()` | `list.toSorted()` |
| `list.reverse()` | `list.toReversed()` |
| `list.splice(…)` | `list.toSpliced(…)` |
| `list[2] = x` | `list.with(2, x)` |
| `list.push(x)` | `[...list, x]` |

If you've created the list yourself two lines above, change it, that's fine. If you've **received** it from somewhere, make a new one.

## 6. ⚠️ Sorting

```js
[10, 9, 1].sort()                    // [1, 10, 9]   as text!
[10, 9, 1].toSorted((a, b) => a - b) // [1, 9, 10]
```

Without your help, everything is sorted as **text**. Your function has to give back a number: negative means "a first". With `(a, b) => a > b`, nothing gets sorted at all, and you don't get an error either.

For words, there's more to it:

```js
['z', 'ä', 'a'].sort()                                    // a, z, ä
['z', 'ä', 'a'].sort(new Intl.Collator('de').compare)     // a, ä, z
['a10', 'a9'].sort(new Intl.Collator('en', { numeric: true }).compare)   // a9, a10
```

And if the data comes from a database, let the **database** sort. It can do it with an index, and you only need to fetch the first 20.

## 7. ⚠️ Names that come from strangers (For later)

If a visitor decides what a field is called, `{}` has a few surprises:

```js
const counts = {};
counts['constructor']              // a function! Every object has it already

const data = JSON.parse('{"__proto__": {"isAdmin": true}}');
Object.assign({}, data).isAdmin    // true ⚠️
({ ...data }).isAdmin              // undefined
```

The second one is an attack, called **prototype pollution**. Popular packages have had this hole. What helps:

- Take a [`Map`](./06-es6-features.md) if the names come from outside.
- Ask with `Object.hasOwn(obj, name)`, and not with `if (obj[name])`.
- Only take the fields that you know from a request. [Topic 20](../../Security/20-api-security/) goes deeper.

By the way, names that look like whole numbers come first, in order: `Object.keys({ b: 1, 2: 'x', a: 2, 1: 'y' })` gives `1, 2, b, a`. If the order matters, use an array or a `Map`.

## In your language

| | Node.js | Python | Go | Java | C# |
|---|---|---|---|---|---|
| Names and values | object, `Map` | `dict` | `map`, `struct` | `Map`, `record` | `Dictionary`, `record` |
| A row | array | `list` | slice | `List` | `List` |
| `b = a` shares? | yes | yes | maps and slices: yes. Structs: **no** | yes | classes: yes. Structs: no |
| Complete copy | `structuredClone` | `copy.deepcopy` | by hand | by hand | by hand, or `with` for records (one level) |

Python has the shared list even in its default values: `def add(item, cart=[])` uses **one** cart for all customers. JavaScript doesn't do that. There, a default is created anew for each call.

## Cheat sheet

```
"Cannot read properties of undefined (reading 'x')"   what's before .x is missing
b = a                    two names, one object
{ ...a }  [...a]         copies one level
structuredClone(a)       copies everything
toSorted, toReversed     don't change the list
sort((a, b) => a - b)    or it sorts as text
Object.hasOwn(o, key)    for names from outside. Or a Map
```

## Practice

```js
const cache = new Map();
function getUser(id) {
  if (!cache.has(id)) cache.set(id, loadUser(id));
  return cache.get(id);
}
const user = getUser(1);
user.name = user.name.toUpperCase();
```

What do the next visitors see?

<details>
<summary>Answer</summary>

The name in capital letters. `getUser` gives out the object **from the cache**, and the last line changes it there. Either copy it (`{ ...user, name: … }`), or freeze it before you put it into the cache.

</details>

---

[← 02. Functions](./02-functions.md) · [03 index](./README.md) · **Next:** [04. Array methods](./04-array-methods.md) →
