# Node.js Essentials

> You can write JavaScript. Now, how do you start it, give it settings, and split it into several files without everything falling apart?

> **Verification:** every output in this topic was captured with Node.js 26.15. The Python and Go examples were run with Python 3.14 and Go 1.27.

## The picture to keep in mind

A program is **one file that you start**, and the files that it asks for, and the files that those ask for:

```mermaid
flowchart LR
  you["node app.js"] --> app["app.js"]
  app --> routes["routes.js"] --> db["db.js"]
  app --> db
  app --> ex["express<br/>from node_modules"]
```

Three rules explain most surprises:

1. **Every file runs only once**, even if ten others ask for it. Here, `routes.js` and `app.js` share the same `db.js`, with the same single database connection. That's very practical.
2. **What's in a file stays in that file.** Others only see what you `export`.
3. **The program ends when there's nothing left to wait for.** A server waits for visitors, so it stays.

## Notes

| # | Note | Answers |
|---|---|---|
| 1 | [REPL](./01-repl.md) | How can I quickly try something? |
| 2 | [Running `.js` files](./02-running-js-files.md) | Options, arguments, exit codes, debugging |
| 3 | [Global objects](./03-global-objects.md) | What can I use without importing it? Where am I? |
| 4 | [CommonJS](./04-commonjs-modules.md) | the old way: `require` |
| 5 | [ES modules](./05-es-modules.md) | the new way: `import` |
| 6 | [How modules work](./06-how-module-system-works.md) | For later: what happens behind the scenes |

## Why are there two ways?

When Node was made in 2009, JavaScript had no way to split code into files. So Node invented one: `require`. In 2015, the language got its own: `import`. Both work, and you'll meet both.

| | CommonJS (old) | ES modules (new) |
|---|---|---|
| Get something | `const fs = require('node:fs')` | `import fs from 'node:fs'` |
| Give something | `module.exports = { add }` | `export { add }` |
| Also works in the browser | no | yes |
| `await` at the top of a file | no | yes |
| Ending needed: `./math.js` | no | **yes** |

**For new projects, use `import`.** Put this in your `package.json`:

```json
{ "type": "module" }
```

Learn to read `require` as well. Most older projects, tutorials and answers on the internet use it.

## In other languages

| Language | Splitting code | Runs once? |
|---|---|---|
| Node.js | a file is a module | yes |
| Python | a file is a module: `from shop import price` | yes |
| Go | a **folder** is a package. Names with a capital letter are visible outside | yes |
| Java | a class for each file, in packages | a class is loaded once |
| C# | classes in namespaces, in projects | a class is loaded once |

---

[← 04. Node.js core](../04-nodejs-core/) · [Foundations](../README.md) · **Next:** [01. REPL](./01-repl.md) →
