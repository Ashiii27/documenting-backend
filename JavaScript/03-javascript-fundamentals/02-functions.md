# Functions: Regular, Arrow, Callbacks

> `TypeError: Cannot read properties of undefined (reading 'name')`. You've only passed a function on to somebody else. Since then it doesn't know who it belongs to.

> **Verification:** all results were printed by Node.js 26.15.

**New to this?** Read sections 1 to 4.

## 1. Two ways to write one

```js
function add(a, b) {
  return a + b;
}

const add = (a, b) => a + b;      // an arrow function
```

For most things, it doesn't matter which one you take. A good habit: `function` for the large ones with a name, arrows for the small ones that you pass on.

One trap with arrows. If you want to give back an object, it needs round brackets:

```js
const wrong = () => { name: 'Ada' };       // undefined. The braces are a block
const right = () => ({ name: 'Ada' });
```

## 2. What goes in

```js
function search(text, limit = 20) { … }

search('tea');            // limit is 20
search('tea', undefined); // 20
search('tea', null);      // null! The default is only for undefined
```

From JSON and databases you often get `null`. So a default doesn't help you there. Use `limit ?? 20` inside.

With more than two values, take an object. Then nobody has to count:

```js
createUser('Ada', true, false, null, 3);                    // ?
createUser({ name: 'Ada', admin: true, newsletter: false }); // ✅
```

## 3. Functions are values

You can put them into a variable, a list, or hand them to another function. A function that you hand over is called a **callback**: "call this when it's time".

```js
app.get('/teas', (req, res) => { … });        // when somebody asks for /teas
teas.filter((tea) => tea.inStock);            // for each tea
setTimeout(() => { … }, 1000);                // in a second
```

The most common mistake with it is one pair of brackets too many:

```js
setTimeout(sendMail(), 1000);     // ❌ sends it NOW, and passes on the result
setTimeout(sendMail, 1000);       // ✅
```

And be careful when you pass on a function that you haven't written yourself:

```js
['1', '2', '3'].map(parseInt)         // [1, NaN, NaN]
['1', '2', '3'].map((x) => parseInt(x, 10))   // [1, 2, 3]
```

`map` gives your function **three** things: the value, its position, and the whole list. `parseInt` takes the position for something else.

## 4. A function remembers where it comes from

```js
function limiter(max) {
  let count = 0;
  return () => ++count <= max;
}

const allowed = limiter(2);
allowed();   // true
allowed();   // true
allowed();   // false
```

`limiter` has finished long ago, but `count` is still there. The inner function has **taken it along**. This is called a **closure**.

```mermaid
flowchart LR
  a["allowed()"] --> b["count = 2<br/>max = 2"]
  c["another limiter()"] --> d["count = 0<br/>max = 5"]
  class b,d good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

Each call of `limiter` packs its own backpack. In a backend, you use this all the time: middleware with settings (`express.json({ limit: '100kb' })`) works exactly like this.

**The other side of it:** as long as somebody still has the function, everything in the backpack stays in memory. A list of functions that only grows is a typical [memory leak](../../Foundations/04-nodejs-core/04-event-driven-architecture.md).

The famous puzzle with loops belongs here as well:

```js
for (var i = 0; i < 3; i++) setTimeout(() => console.log(i));   // 3 3 3
for (let i = 0; i < 3; i++) setTimeout(() => console.log(i));   // 0 1 2
```

With `var` there's one `i` for all. With `let`, each round has its own.

## 5. ⚠️ `this`

`this` means "the object that I'm being called on". It's decided **when you call it**, by what stands before the dot:

```js
class Shop {
  name = 'Tea House';
  hello() { return `Welcome to ${this.name}`; }
}
const shop = new Shop();

shop.hello();                  // Welcome to Tea House
const hello = shop.hello;
hello();                       // TypeError: … undefined (reading 'name')
```

In the last line, there's nothing before the dot. So there's no `this`. In a backend, it looks like this:

```js
app.get('/', controller.list);                         // ❌ this is gone
app.get('/', (req, res) => controller.list(req, res)); // ✅
```

```mermaid
flowchart TB
  q{{"How is it called?"}}
  q -->|"shop.hello()"| a["this = shop"]
  q -->|"hello()"| b["this = undefined"]
  q -->|"new Shop()"| c["this = the new object"]
  q -->|"it's an arrow"| d["the this from outside,<br/>where it was written"]
  class b bad
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

Arrow functions have no `this` of their own. They take the one from outside. So they're perfect **inside** a method, and wrong **as** a method of an object.

You can avoid the whole topic: write plain functions and [modules](./06-es6-features.md) instead of classes. Many good backends have hardly any `this`.

| Language | The same thing |
|---|---|
| Python | `self` is a normal parameter, and `shop.hello` remembers the shop |
| Go | `shop.Hello` remembers the shop, too |
| Java, C# | `shop::hello`, `shop.Hello`. No problem either |

So only JavaScript forgets it. If you come from another language, this is the point where you'll stumble.

## 6. Functions that are easy to test (For later)

```js
// ❌ needs a database and today's date
async function isOverdue(id) {
  const order = await db.find(id);
  return order.due < new Date();
}

// ✅ only calculates
function isOverdue(order, now) {
  return order.due < now;
}
```

The second one is called **pure**: the same input always gives the same result, and it doesn't change anything outside. You can test it in one line. A good backend has a thin shell that talks to the world, and a core that only calculates. [Topic 21](../../Testing/21-testing/) builds on this.

## 7. When a function calls itself (For later)

```js
const countReplies = (comment) => 1 + comment.replies.reduce((n, reply) => n + countReplies(reply), 0);
```

This is called **recursion**, and it's practical for things inside of things: comments, folders, categories. But each call needs a bit of space. After roughly ten thousand levels: `RangeError: Maximum call stack size exceeded`. If strangers can decide how deep it goes, set a limit.

## Things people get wrong

| Mistake | Better |
|---|---|
| `onClick(save())` | without the brackets |
| Forgetting `return` in an arrow with `{ }` | the result is `undefined` |
| `async` function in `forEach` | [nobody waits for it](../06-async-javascript/03-async-await.md) |
| A function called `process` with 200 lines | several small ones, with names that say what they do |

## Cheat sheet

```
(x) => ({ a: x })             object in round brackets
default values                only for undefined, not for null
pass on f, not f()
closure                       a function takes its surroundings along
obj.method                    without a call: this is lost
(…args) => obj.method(…args)  keeps it
pure functions                easy to test
```

## Practice

What does this print, and how do you repair it?

```js
const cart = {
  items: ['tea', 'cup'],
  owner: 'Ada',
  list() {
    return this.items.map(function (item) { return `${this.owner}: ${item}`; });
  },
};
cart.list();
```

<details>
<summary>Answer</summary>

In a module: `TypeError: Cannot read properties of undefined (reading 'owner')`. `list` has the right `this`, but the inner `function` gets its own, and `map` calls it without anything before the dot.

With an arrow it works, because an arrow takes the `this` of `list`: `this.items.map((item) => …)`.

</details>

---

[← 01. Variables](./01-variables-data-types-operators.md) · [03 index](./README.md) · **Next:** [03. Objects and arrays](./03-objects-and-arrays.md) →
