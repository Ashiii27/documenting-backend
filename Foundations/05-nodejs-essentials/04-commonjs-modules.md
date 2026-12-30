# CommonJS Modules (`require` / `module.exports`)

> A single file with 3,000 lines works. But nobody finds anything in it, and two people can't work on it at the same time. So you split it. This is the older way of doing that, and you'll find it in most existing projects.

> **Verification:** run with Node.js 26.15.

**Starting a new project?** Use [ES modules](./05-es-modules.md). Read this one so that you understand the others.

## 1. Give and take

```js
// price.js
const TAX = 0.2;                                  // stays in here
function withTax(price) { return price * (1 + TAX); }

module.exports = { withTax };                     // this is what others get
```

```js
// app.js
const { withTax } = require('./price');
console.log(withTax(10));                         // 12
```

`require` runs the other file and gives you its `module.exports`. Nothing else gets out. `TAX` stays private.

## 2. What you may write in the brackets

| Written like this | Means |
|---|---|
| `require('node:fs')` | built into Node |
| `require('express')` | a package in `node_modules` |
| `require('./price')` | **my own file**, next to this one |
| `require('../config')` | my own file, one folder up |
| `require('./data.json')` | a JSON file, already turned into an object |

The most common mistake: `require('price')` without `./`. Node then looks for a **package** called "price", and says `Cannot find module 'price'`.

## 3. The trap with `exports`

There's a short form, `exports.withTax = …`. It works, but this doesn't:

```js
exports = { replaced: true };       // ❌
```

```console
$ node -p 'require("./bad.cjs")'
{}
```

Empty, and no error message! `exports` is only a second name for the same object. If you put something else into it, only your local name changes, and `module.exports` stays as it was. Always write `module.exports = …`, and you'll never have this problem.

## 4. It runs only once

```js
// db.js
console.log('connecting…');
module.exports = createPool();
```

If five files `require('./db')`, it says "connecting…" **once**, and all five get the same pool. That's exactly what you want for a database.

It also means that a variable in a module is shared by the whole program, and by all visitors. For a database pool, that's good. For "the current user", it's a [serious bug](../04-nodejs-core/02-node-vs-browser-js.md).

## 5. When two files need each other (For later)

`a` needs `b`, and `b` needs `a`. Node can't finish either one first. So it gives `b` an `a` that's **only half ready**:

```mermaid
sequenceDiagram
  participant A as ca.cjs
  participant B as cb.cjs
  Note over A: loaded = false
  A->>B: require
  B->>A: require
  A-->>B: here's what I have so far
  Note over B: sees loaded = false
  B-->>A: finished
  Note over A: loaded = true
```

```console
$ node -p 'require("./ca.cjs")'
{ loaded: true, sawB: false }
```

No error, just something missing. Later you'll read `TypeError: sendMail is not a function`, although you can see the function in the file. **If you ever get this message for a function that clearly exists, look for a circle.**

The solution: move what both need into a third file. A circle nearly always says that two files are really doing one job.

| Language | What happens in a circle |
|---|---|
| Node, CommonJS | silently half ready |
| Node, ES modules | an error, if it's used too early |
| Python | `ImportError: cannot import name …` |
| Go | isn't even built: `import cycle not allowed` |
| Java, C# | allowed within one project |

(The first four were run.)

## 6. Old and new together

**You have `require` and want a new package that only knows `import`.** Since Node 22.12, that simply works:

```console
$ node -p 'require("./esm.mjs")'
[Module: null prototype] { __esModule: true, default: 'd', x: 42 }
```

Look at `default`: with `export default`, you need `require('…').default`. In older versions of Node you got `ERR_REQUIRE_ESM`, and many answers on the internet are still about that.

There's one exception. If the other file has an `await` at the top, you get `ERR_REQUIRE_ASYNC_MODULE`. Then write `const x = await import('…')` inside an async function.

## Things people get wrong

| Mistake | Better |
|---|---|
| `require('price')` for your own file | `require('./price')` |
| `exports = …` | `module.exports = …` |
| `` require(`./plugins/${name}`) `` with a name from a user | they could load any file. Use a fixed list |
| `require` in the middle of a function that runs for every request | at the top. The first call reads from the disk and blocks everybody |

## Cheat sheet

```
module.exports = { a, b }              give
const { a } = require('./file')        take. "./" for your own files!
runs once                              everybody shares it
"x is not a function", but it exists   look for a circle
.cjs                                   always CommonJS
```

---

[← 03. Global objects](./03-global-objects.md) · [05 index](./README.md) · **Next:** [05. ES modules](./05-es-modules.md) →
