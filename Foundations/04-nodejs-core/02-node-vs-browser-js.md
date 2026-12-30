# Node vs Browser JavaScript

> `ReferenceError: document is not defined`. Everyone who comes from the frontend sees this in their first week. It's the same language, but in a different place.

> **Verification:** the table in section 2 was printed by Node.js 26.15. The browser column follows the web standards.

**New to this?** Read it all. It's short.

## 1. Two places to work

| | In the browser | In Node |
|---|---|---|
| What's there | a page and a visitor | a computer, and no page |
| What the code may do | very little: no files, no other programs | nearly everything |
| Who can read the code | everybody | nobody outside |
| How long it runs | until the visitor leaves | for weeks |

A browser runs code from strangers all day. So it locks that code in. Node runs **your** code, and trusts it completely. That includes every package you install.

## 2. What's there, and what isn't

I asked Node 26 for `typeof` each of these:

| Name | Browser | Node 26 | |
|---|---|---|---|
| `document`, `window`, `alert` | ✅ | ❌ | there's no page |
| `process`, `Buffer` | ❌ | ✅ | settings, exit, raw bytes |
| `require` | ❌ | only in CommonJS files | [modules](../05-nodejs-essentials/04-commonjs-modules.md) |
| `setImmediate` | ❌ | ✅ | |
| `requestAnimationFrame` | ✅ | ❌ | nothing to draw |
| `XMLHttpRequest` | ✅ | ❌ | use `fetch` |
| `EventSource` | ✅ | only with `--experimental-eventsource` | |
| `localStorage` | ✅ | only with `--localstorage-file=…` | not meant for servers |
| **`fetch`**, `URL`, `WebSocket`, `FormData`, `Blob` | ✅ | ✅ | |
| **`crypto`**, `structuredClone`, `AbortController` | ✅ | ✅ | |
| `setTimeout`, `console`, `performance` | ✅ | ✅ | |

The bold ones are why older tutorials look so different. They install `axios`, `node-fetch`, `ws` or `form-data`, because Node didn't have these things then. Today you often need none of them.

`localStorage` on a server would be a bad idea even where it works. Whose storage would it be? There's one server and thousands of visitors. Use a [database](../../Database/14-data-persistence-concepts/).

To write code for both, use `globalThis` for "the global object". `window` and `global` exist only on one side.

## 3. Differences that cause real bugs

### An error is much worse here

In the browser, an error that nobody catches spoils one page for one visitor. In Node it **ends the program**, for everyone who's connected:

```js
setTimeout(() => { throw new Error('oops'); }, 100);      // the server is gone
```

That's why error handling isn't a luxury on a server. And why something should start it again: Docker, systemd, or your hosting company.

### Nothing starts fresh

A browser forgets everything when you reload the page. A server runs for weeks. So a variable at the top of a file is **shared by all visitors**:

```js
let currentUser;                              // ❌ one variable for everybody

app.get('/profile', async (req, res) => {
  currentUser = await loadUser(req);
  const orders = await loadOrders();          // while we wait, somebody else comes in…
  res.json({ name: currentUser.name, orders });    // …and this is their name
});
```

You won't notice it alone on your laptop. With two visitors at the same moment, one sees the other's name. Keep such things in local variables, or on `req`.

### CORS is only in the browser

A classic Monday: "it works in Postman, but the browser says *blocked by CORS policy*". It's a rule that **browsers** follow, to protect their users. Node, curl and Postman don't care. So:

- you can't fix it in the frontend. The server has to say who may read its answers.
- it doesn't protect your API. Anyone can call it with curl.

More in [the browser's rules](../../Security/20-api-security/03-the-browsers-rules.md).

### "Environment variables" in the frontend aren't secret

`process.env.API_KEY` in Node is a value on your server. In a React or Vue project, the same line gets **replaced by the value when you build it**, and then it's in the file that everybody downloads. Never put a secret into the frontend, no matter what the variable is called.

### `this` on the first line

| Where | `this` is |
|---|---|
| Browser, normal script | `window` |
| Browser, module | `undefined` |
| Node, CommonJS | `module.exports` |
| Node, ES module | `undefined` |

Four places, three answers. Don't use it there.

## 4. When code has to run in both places

Validation rules, for example, are useful on both sides. Put them in a file that uses neither `document` nor `fs`, and import it from both.

If you really need to ask where you are, ask about **the thing you need** and not about the place:

```js
if (typeof document !== 'undefined') { /* there's a page */ }
```

If you see `Module not found: Can't resolve 'fs'` while building your frontend, then a file for the server has got into the frontend. Look at who imports it. Don't install a replacement for `fs`.

## 5. What to use instead

| In the browser | On the server |
|---|---|
| `localStorage` | a database, or Redis |
| `document.cookie` | `req.headers.cookie`, or your framework |
| `window.location` | `req.url` |
| `navigator.userAgent` | `req.headers['user-agent']`. Can be faked |
| `alert()` | a log line |
| click, scroll | a request, a message, a timer |

## In other languages

This question only exists for JavaScript, as it's the only one that's at home in both places. If your backend is in Go or Python, the frontend is still JavaScript, and the two only share the **format** of the data. That's why many teams describe their API in one file ([OpenAPI](https://www.openapis.org/)) and generate the types for both sides.

## Cheat sheet

```
browser    page, visitor, locked in, public code
Node       computer, no page, may do everything, private code
both       fetch  URL  WebSocket  crypto  structuredClone  setTimeout  console
top of the file     lives for weeks, shared by ALL visitors
uncaught error      ends the server
CORS                a rule for browsers only
```

## Practice

A colleague stores the logged-in user in a variable at the top of `auth.js`. All tests pass. What will go wrong, when, and how could a test show it?

<details>
<summary>Answer</summary>

As soon as two people use it at the same time, one of them can act as the other. The tests pass because they send one request after another. A test that shows it: two users log in, then both ask for `/me` **at the same time** with `Promise.all`, and each must get their own name.

</details>

---

[← 01. The runtime and V8](./01-javascript-runtime-v8.md) · [04 index](./README.md) · **Next:** [03. Blocking and non-blocking](./03-blocking-vs-non-blocking.md) →
