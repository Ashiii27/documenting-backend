# Variables, Data Types, Operators

> An online shop charges a customer 19.98 instead of 19.99. No hacker, no bug in the database. Just a multiplication.

> **Verification:** all results were printed by Node.js 26.15. [`money`](./examples/) was run in Node.js, Python and Go.

## 1. Giving things a name

```js
const price = 1999;        // stays the same
let quantity = 1;          // will change
quantity = quantity + 1;
```

Take `const`, always. Only if you really have to change it, take `let`. Whoever reads your code then knows: this one changes, so I have to be careful.

`const` means "this name always belongs to this thing". It does **not** mean that the thing itself can't change:

```js
const user = { name: 'Ada' };
user.name = 'Grace';       // works!
user = {};                 // TypeError: Assignment to constant variable.
```

In old code you'll see `var`. It ignores the curly braces of a loop or an `if`, which leads to [strange mistakes](./02-functions.md). Don't use it in new code.

## 2. The kinds of values

| Kind | Example | Note |
|---|---|---|
| text (string) | `'tea'` | |
| number | `42`, `3.14` | only one kind, for whole and decimal numbers |
| boolean | `true`, `false` | |
| `undefined` | | "nobody has put anything here yet" |
| `null` | | "it's empty, on purpose" |
| object | `{ name: 'Ada' }`, `[1, 2]` | lists are objects as well |
| bigint | `123n` | whole numbers of any size |
| symbol | `Symbol('x')` | you'll hardly ever need it |

`typeof value` tells you the kind. With two exceptions: `typeof null` is `'object'`, which is a mistake from 1995 that can't be repaired any more. And for lists, use `Array.isArray(value)`.

## 3. ⚠️ Numbers and money

```js
0.1 + 0.2           // 0.30000000000000004
19.99 * 100         // 1998.9999999999998
(1.005).toFixed(2)  // '1.00', not '1.01'
```

This isn't JavaScript's fault. Python and Go give the same results. Computers count with halves, quarters, eighths and so on. 0.1 can't be written exactly that way, just like 1/3 can't be written as a decimal number. So there's a tiny error, and with every calculation it can grow.

**Store money in whole cents.** 1999, and not 19.99. Every payment company does it (Stripe's API expects `amount: 1999`).

But how do you get from the text `"19.99"` to 1999? Not with `Number(text) * 100`, as you've just seen. Take the text apart:

```js
export function toCents(text) {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new TypeError(`not an amount: "${text}"`);
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}
```

And how do you share 10.00 between three people? 3.33 for each leaves a cent over:

```console
$ node money.mjs
toCents(19.99) = 1999
10.00 for 3    = 3.34 + 3.33 + 3.33
```

[`money.mjs`](./examples/money.mjs) shows how, and there are versions in [Python](./examples/money.py) and [Go](./examples/money.go).

| Language | For exact amounts |
|---|---|
| Node.js | whole cents, or a package like `decimal.js` |
| Python | whole cents, or `Decimal("19.99")` (with quotes!) |
| Go | whole cents in an `int64` |
| Java | `new BigDecimal("19.99")` (with quotes!) |
| C# | `decimal`, for example `19.99m` |
| Database | `integer` for cents, or `numeric(12,2)`. [Never `float`](../../Database/22-databases-in-depth/06-column-types-that-bite.md) |

### Very large numbers

```js
9007199254740993    // becomes 9007199254740992
```

Above 9,007,199,254,740,991 (`Number.MAX_SAFE_INTEGER`), whole numbers aren't exact any more. You don't have so many orders, of course. But the **ids** of some systems are that long. What happens then is in [note 8](./08-json.md).

## 4. ⚠️ Text that looks like a number

Everything that comes from outside is text: addresses, forms, settings. And `+` has two meanings:

```js
'5' + 1             // '51'
'5' - 1             // 4
'10' < '9'          // true, because it compares letter by letter
```

So turn it into a number first. But be careful:

| | `Number(x)` | `parseInt(x, 10)` |
|---|---|---|
| `'42'` | 42 | 42 |
| `'42abc'` | `NaN` ✅ | 42 ⚠️ |
| `''` | **0** ⚠️ | `NaN` |
| `null` | **0** ⚠️ | `NaN` |
| `'1e3'` | 1000 | 1 |

`NaN` means "not a number". It has a strange property: `NaN === NaN` is `false`. So ask with `Number.isNaN(x)`, or better, say what you want: `Number.isInteger(x) && x > 0`.

An empty field that turns into 0 is a real danger. "Quantity: (empty)" becomes an order for 0 pieces, or a price of 0. For real projects, let a [library check it](../../Express/10-routing/).

## 5. Comparing: `===`

```js
1 === '1'      // false. That's what you want
1 == '1'       // true.  It converts first, with rules that nobody remembers
```

Always `===` and `!==`. The only exception that's worth it: `x == null` is true for `null` **and** `undefined`.

## 6. ⚠️ What counts as "no"?

In an `if`, these are false: `false`, `0`, `''`, `null`, `undefined`, `NaN` (and `0n`, `-0`). **Everything else** is true. Including:

```js
if ([])      // true. The list is there, it's only empty
if ('false') // true. It's a text with five letters
if ('0')     // true
```

So ask for what you mean: `if (list.length > 0)`.

### `??` or `||`?

Both give a replacement. But not in the same cases:

```js
const quantity = 0;
quantity || 10      // 10  ⚠️ because 0 counts as "no"
quantity ?? 10      // 0   ✅ only for null and undefined
```

A customer sets the discount to 0, and your code makes 10 out of it. This happens a lot, because `||` is in all the older tutorials. **Take `??`.**

### `?.`: only if it's there

```js
order.customer?.address?.city      // undefined, instead of an error
```

Don't put it everywhere, though. If an order **must** have a customer, an error is better than an order without a name.

## 7. ⚠️ Text is more than letters

```js
'👍🏽'.length                 // 4
Buffer.byteLength('👍🏽')     // 8
'é' === 'é'                 // can be false!
```

There are two ways to write `é`: as one character, or as `e` plus an accent. They look the same. So somebody registers as `José`, and can't log in from their phone. `text.normalize('NFC')` before saving makes them equal.

And databases that count bytes will cut your text earlier than you think.

## 8. ⚠️ Dates (For later)

```js
new Date('2026-01-31')          // midnight in London
new Date('2026-01-31T00:00')    // midnight where the server is
```

In New York, the first one is still **January 30**, at 19:00. That's how birthdays move by one day. And:

```js
const d = new Date(2026, 0, 31);   // month 0 is January!
d.setMonth(1);                     // February 31? → March 3
```

Newer versions of Node (26) have `Temporal`, which does it right:

```js
Temporal.PlainDate.from('2026-01-31').add({ months: 1 }).toString();   // '2026-02-28'
```

Three rules for your backend: save moments in UTC (`toISOString()`), save birthdays as plain text (`'2026-01-31'`), and let your servers run in UTC.

## Cheat sheet

```
const, then let, never var
===                      never ==
??                       for missing values. || also replaces 0 and ''
?.                       only if it may be missing
money                    whole cents
Number('') is 0          check before you use it
Array.isArray(x)         typeof says 'object'
Number.isInteger(x)      also says no to NaN and text
toISOString()            for moments in time
```

## Practice

A discount in percent comes from a form: `const discount = Number(req.body.discount) || 10;`. Which three cases go wrong?

<details>
<summary>Answer</summary>

1. `0`: the customer gets 10 %, though 0 was meant.
2. `'abc'`: `NaN`, so 10 % as well. That should be an error (422), and not a present.
3. `'-50'` or `'200'`: is accepted. The price goes up, or becomes negative.

Better: check that it's a whole number from 0 to 100, and answer with an error if it isn't.

</details>

---

[← 03 index](./README.md) · **Next:** [02. Functions](./02-functions.md) →
