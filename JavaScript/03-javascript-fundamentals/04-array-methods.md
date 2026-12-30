# Array Methods: `map`, `filter`, `reduce`, `forEach`

> With 10 test orders, your page takes 2 milliseconds. With 4,000 real ones, it takes 5 seconds. The reason is one line that you found in a tutorial.

> **Verification:** [`report`](./examples/) was run in Node.js, Python and Go. The times come from [`slow-lists.mjs`](./examples/slow-lists.mjs) on a normal laptop.

**New to this?** Read sections 1 to 3.

## 1. Which one do I need?

```mermaid
flowchart TB
  q{{"What do you want?"}}
  q -->|"only some of them"| f["filter"]
  q -->|"something from each"| m["map"]
  q -->|"exactly one"| g["find"]
  q -->|"yes or no"| s["some, every"]
  q -->|"one number"| r["reduce"]
  q -->|"do something with each"| o["for … of"]
```

```js
teas.filter((tea) => tea.inStock)        // a shorter list
teas.map((tea) => tea.name)              // same length, other content
teas.find((tea) => tea.id === 7)         // one tea, or undefined
teas.some((tea) => tea.cents > 1000)     // true or false
teas.reduce((sum, tea) => sum + tea.cents, 0)   // a total
for (const tea of teas) { console.log(tea.name); }
```

Always write `find`, and not `filter(…)[0]`. It stops as soon as it has found one, and it says what you mean.

## 2. A real report

How much has each customer paid? Four steps, and each is one line:

```js
const total = (order) => order.items.reduce((sum, item) => sum + item.cents * item.quantity, 0);

const paid = orders.filter((order) => order.paid);
const perCustomer = Map.groupBy(paid, (order) => order.customer);

const report = [...perCustomer]
  .map(([customer, list]) => ({ customer, orders: list.length, cents: list.reduce((sum, order) => sum + total(order), 0) }))
  .toSorted((a, b) => b.cents - a.cents);
```

```console
$ node report.mjs
Bob  1 orders  30.90
Ada  2 orders  29.70
```

The same in [Python](./examples/report.py) and [Go](./examples/report.go). In Go you'll write loops for this. That's normal there.

**But ask yourself first where the data comes from.** If it's from a database, let the database calculate: `SELECT customer, count(*), sum(cents) … GROUP BY customer`. It's faster, and you don't have to load 100,000 orders into memory to get 20 lines.

## 3. The most common mistakes

| Mistake | What happens |
|---|---|
| `list.map((x) => { x.name })` | a list full of `undefined`. The `return` is missing |
| `reduce` without the last value (`, 0`) | for an empty list: `TypeError: Reduce of empty array with no initial value`. So it breaks for the first customer without orders |
| `list.forEach(async (x) => { await … })` | [nobody waits](../06-async-javascript/03-async-await.md). Take `for … of` |
| `map` only to do something | works, but everybody looks for the result. `for … of` |
| `list.includes({ id: 1 })` | always `false`. It's [another object](./03-objects-and-arrays.md). `some((x) => x.id === 1)` |
| `[].every(…)` | is `true`! "All 0 checks passed" |

The last one is a security hole in disguise. `user.permissions.every(isAllowed)` says **yes** for someone who has no permissions at all.

## 4. ⚠️ Two lines that get slower and slower

**First: searching a list inside of a loop.** Which orders are shipped?

```js
orders.filter((order) => shipped.includes(order.id))     // ❌
```

`includes` looks at one after the other. With 20,000 orders and 20,000 shipped ones, that's up to 400 million comparisons. A `Set` finds it at once:

```js
const known = new Set(shipped);
orders.filter((order) => known.has(order.id))            // ✅
```

**Second: this popular `reduce`.** You'll find it in countless tutorials, because it's so elegant:

```js
orders.reduce((all, order) => ({ ...all, [order.id]: order }), {})     // ❌
```

In each round, `{ ...all }` copies **everything so far**. Then:

```js
new Map(orders.map((order) => [order.id, order]))        // ✅
```

```console
$ node slow-lists.mjs
--- which of 5000 orders are shipped?
list.includes(id)                            52 ms
set.has(id)                                  6 ms
--- which of 20000 orders are shipped?
list.includes(id)                            655 ms
set.has(id)                                  9 ms
--- find 1000 orders by id later
reduce with { ...all, [id]: order }          140 ms
new Map(…)                                   0 ms
--- find 4000 orders by id later
reduce with { ...all, [id]: order }          5085 ms
new Map(…)                                   1 ms
```

Look at how it grows. Four times as many orders, and it doesn't take four times as long, but **thirty-six** times. That's why nobody notices it during development. And in Node, [everybody else waits](../../Foundations/04-nodejs-core/03-blocking-vs-non-blocking.md) during these 5 seconds.

The idea behind it has a name, "Big O". What you need of it: **a loop inside of a loop gets dangerous when both lists grow.** `includes`, `find`, `indexOf` and `{ ...all }` are hidden loops.

## 5. One more with large lists (For later)

```js
Math.max(...numbers)          // RangeError: Maximum call stack size exceeded
all.push(...more)             // the same
```

With 200,000 entries, both of them crashed here. The dots hand over each entry as a separate argument, and there's a limit. Use `reduce` for the largest number, and a loop for `push`. Also, `Math.max()` for an empty list is `-Infinity`.

## 6. Good to know (For later)

```js
Map.groupBy(orders, (o) => o.status)          // Node 21+
list.flatMap((order) => order.items)          // all items of all orders in one list
list.entries()                                // position and value
[...new Set(list)]                            // without duplicates

orders.values().filter(isPaid).map(total).take(10).toArray()   // Node 22+
```

The last one is lazy. It stops after 10 results, and doesn't build a complete list for each step.

## In your language

| | Node.js | Python | Go | Java | C# |
|---|---|---|---|---|---|
| filter, map | `.filter().map()` | `[f(x) for x in xs if ok(x)]` | a loop | `.stream().filter().map()` | `.Where().Select()` |
| add up | `.reduce()` | `sum(…)` | a loop | `.mapToInt().sum()` | `.Sum()` |
| group | `Map.groupBy` | `defaultdict(list)` | a loop with a `map` | `groupingBy` | `.GroupBy()` |
| find quickly | `Set`, `Map` | `set`, `dict` | `map` | `HashSet`, `HashMap` | `HashSet`, `Dictionary` |

## Cheat sheet

```
filter   some of them          find     exactly one, or undefined
map      something from each   some     at least one?     every   all? ([] → true!)
reduce(fn, 0)                  never without the start value
for … of                       to do something. Works with await and break
Set / Map                      if you look something up inside a loop
never { ...all } in a reduce
data from a database?          let the database count and sort
```

## Practice

You have 5,000 orders and 5,000 customers, and want to write the customer's name into each order. Your code: `orders.map((o) => ({ ...o, name: customers.find((c) => c.id === o.customerId).name }))`. Find two problems.

<details>
<summary>Answer</summary>

1. `find` inside of `map` is a loop in a loop: up to 25 million steps. First build `const byId = new Map(customers.map((c) => [c.id, c]))`, then `byId.get(o.customerId)`.
2. If a customer has been deleted, `find` gives `undefined`, and `.name` throws. The whole list fails because of one old order. `byId.get(o.customerId)?.name ?? '(deleted)'`.

(And the `{ ...o }` is fine here. It only copies one small order each time, and not everything so far.)

And if it comes from a database: a `JOIN`.

</details>

---

[← 03. Objects and arrays](./03-objects-and-arrays.md) · [03 index](./README.md) · **Next:** [05. Template literals](./05-template-literals.md) →
