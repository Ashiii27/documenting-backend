# Callbacks & Callback Hell

> `const text = readFile('order.json');` and in `text` there's nothing. The file does exist. You were just too fast.

> **Verification:** all results come from Node.js 26.15.

You won't write much new code like this any more. But you'll meet it in older projects, and it explains why promises exist.

## 1. "Call me when you're done"

Reading a file takes a while. Node doesn't want to wait, so you hand over a function. It's called when the file is there:

```js
import { readFile } from 'node:fs';

readFile('order.json', 'utf8', (error, text) => {
  console.log('2. the file is here');
});
console.log('1. meanwhile, I go on');
```

The line at the bottom is printed **first**. That's the whole secret, and also the most frequent beginner's mistake:

```js
let result;
readFile('order.json', 'utf8', (error, text) => { result = text; });
console.log(result);              // undefined. The file isn't here yet
```

You can't get the value **out** of there. Everything that needs it has to be inside.

## 2. The rule: errors first

In Node, the first thing you receive is always the error (or `null`), and then the result:

```js
readFile('order.json', 'utf8', (error, text) => {
  if (error) return done(error);        // always ask first, and always return
  done(null, JSON.parse(text));
});
```

If you forget the `return`, it goes on after an error, with `text` being `undefined`. And `done` is called twice.

## 3. ⚠️ Why `try` doesn't help here

```js
try {
  readFile('nope.json', 'utf8', (error, text) => {
    if (error) throw error;
  });
} catch (error) {
  console.log('caught');               // never happens
}
```

The program ends with an error, although there's a `try`. Why? When the file arrives, the `try` has **long been left**. The function is called by Node, and not by you.

```mermaid
sequenceDiagram
  participant Y as your code
  participant N as Node
  Y->>N: try, read this file
  Note over Y: end of try. Everything fine so far
  Y->>Y: … other work …
  N->>Y: here's an error
  Note over Y: no try around it any more
```

## 4. Callback hell

Read the order, then the customer, then send the mail. Each step needs the one before:

```js
readOrder(id, (error, order) => {
  if (error) return done(error);
  readCustomer(order.customerId, (error, customer) => {
    if (error) return done(error);
    sendMail(customer.email, order, (error) => {
      if (error) return done(error);
      done(null, 'sent');
    });
  });
});
```

It moves further and further to the right. But the shape isn't the worst of it. The real problems are:

- Three times the same line for errors. Forget one, and the error disappears.
- "Two at the same time, then the third" is really hard to write.
- No `return`, no `for`, no `try`. All of the language's tools don't work here.

The same with `await`:

```js
const order = await readOrder(id);
const customer = await readCustomer(order.customerId);
await sendMail(customer.email, order);
```

## 5. From old to new

Many older functions can be converted in one line, if they stick to the rule "errors first":

```js
import { promisify } from 'node:util';
const readOrder = promisify(oldReadOrder);
```

For everything else, you wrap it yourself:

```js
function connected(socket) {
  return new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('error', reject);
  });
}
```

That's nearly the only case where you need `new Promise`. If you already have a promise, don't wrap it again.

## 6. ⚠️ Sometimes at once, sometimes later (For later)

```js
function getUser(id, done) {
  if (cache.has(id)) return done(null, cache.get(id));     // at once
  database.find(id, done);                                  // later
}
```

This looks clever, but it's a trap. The caller's code runs in a **different order**, depending on whether something's in the cache. Such mistakes only show up in production, when the cache is full. A function should always answer at once, or always later. `async` functions do this correctly by themselves.

## Where callbacks are still right

A callback is good if something can happen **many times**: a click, a request, a line in a file. A promise only exists once.

```js
app.get('/teas', (req, res) => { … });
server.on('connection', (socket) => { … });
```

## Cheat sheet

```
callback(error, result)       errors first, and always "if (error) return …"
the value stays inside        you can't return it to the outside
try around it                 catches nothing
promisify(fn)                 makes a promise out of it
happens once → await          happens often → callback
```

---

[← 06 index](./README.md) · **Next:** [02. Promises](./02-promises.md) →
