# The "module" System: How It Works

> Where does `require` come from? Nobody declared it. Why does a package sometimes exist twice? This note opens the box. You can build things without knowing it, but when something is strange, it's here that you'll find out why.

> **Verification:** run with Node.js 26.15.

**For later.** Come back when you've built something, or when an interviewer asks.

## 1. CommonJS is a function around your file

Node doesn't run your file directly. It puts this around it:

```console
$ node -p 'require("node:module").wrapper'
[ '(function (exports, require, module, __filename, __dirname) { ',
  '\n});' ]
```

That's all the magic there is. `require` and `__dirname` are simply **parameters**. It explains a lot at once:

- Why your variables don't get mixed up with those of other files: they're inside a function.
- Why `exports = …` does nothing: you're only changing a parameter.
- Why `__dirname` doesn't exist in ES modules: there's no function around those.

## 2. What `require('./price')` does

```mermaid
flowchart TD
  a["find the file<br/>price, price.js, price.json, price/index.js"] --> b{{"loaded before?"}}
  b -->|"yes"| c["give back the same object"]
  b -->|"no"| d["remember an empty object"] --> e["run the file"] --> f["give back module.exports"]
```

Look at the order: it's **remembered first, and run afterwards**. That's why two files that need each other don't run in circles forever. The second one gets the object that's still being filled. It's also why something can be missing from it.

## 3. What `import` does

ES modules work in three steps, for **all** files together:

```mermaid
flowchart LR
  a["1: read all files,<br/>follow every import"] --> b["2: connect them<br/>does every name exist?"] --> c["3: run them,<br/>the innermost first"]
```

A wrong name is found in step 2, before anything has run. That's the reason `import` has to be at the top: step 1 must see it without running your code. For the same reason, tools can throw away code that nobody imports ("tree shaking"), which makes websites smaller.

## 4. How a package is found

For `import express from 'express'`, Node starts in your folder and goes up:

```
/home/ada/shop/src/node_modules/express
/home/ada/shop/node_modules/express          ← usually here
/home/ada/node_modules/express
/home/node_modules/express
/node_modules/express
```

It takes the first one. This has two consequences:

- `Cannot find package 'express'` means "in none of those". Usually `npm install` hasn't been run, or you're in the wrong folder.
- The same package can be there **twice, in two versions**: one for you, and one inside another package. `npm ls express` shows that.

### `exports`: the front door of a package

Modern packages say what you may use from outside:

```json
{
  "name": "my-lib",
  "exports": {
    ".": "./dist/index.js",
    "./testing": "./dist/testing.js"
  }
}
```

`import 'my-lib/testing'` works. `import 'my-lib/dist/internal.js'` gives `ERR_PACKAGE_PATH_NOT_EXPORTED`. It isn't broken, it's a closed door. The authors want to be able to change that file without breaking your code.

## 5. "Runs only once" has small print

What's remembered is the **full address** of the file:

```js
await import('./q.mjs');
await import('./q.mjs');
await import('./q.mjs?v=2');
```

```console
ran
ran
```

Three imports, and it ran twice: `?v=2` is a different address. Three ways in which this happens by accident:

| How | What you see |
|---|---|
| A package is installed in two versions | `error instanceof MyError` is false, although it's obviously a `MyError` |
| A package has one file for `require` and another for `import`, and your project uses both | settings made in one place are missing in the other |
| Several Node processes (cluster, two containers) | each has its **own** memory. Counters and caches don't agree |

The third is the most common one, and it has nothing to do with modules at all. "Once" always means **once for each process**. If two servers have to share something, it belongs in Redis or a database.

For your own errors, you can avoid the first one by comparing a code and not the class: `error.code === 'OUT_OF_STOCK'`.

## 6. Why does my app take so long to start?

Every import is a file that has to be read and understood. An app with a lot of packages reads thousands of them. On a server that runs for weeks, you don't care. In a serverless function that starts for each visitor, you do.

```bash
node --cpu-prof app.js          # where does the time go?
```

What helps: fewer packages, `await import()` for rarely used big ones, or a tool like `esbuild` that turns everything into one file.

## In other languages

| Language | Looks for packages in | Once per process? |
|---|---|---|
| Node.js | `node_modules`, going upwards | yes, for each address |
| Python | the list `sys.path`, so a virtual environment for each project | yes, in `sys.modules` |
| Go | fixed when building, in `go.mod`. Everything goes into one file | yes |
| Java | the class path. Only **one** version of each library | yes |
| C# | fixed when building, in the `.csproj` file | yes |

Node is unusual in one way: two versions of the same package can live side by side. That avoids many fights over versions, and it's why `node_modules` gets so big.

## Cheat sheet

```
CommonJS     your file inside a function(exports, require, module, __filename, __dirname)
require      find → remembered? → remember empty → run → give back
import       read all → connect all → run all
packages     node_modules here, then one folder up, and up…      npm ls name
exports      what a package lets you use
"once"       per address, and per process
```

## Practice

You keep login attempts in a `Map` in `attempts.js`, to stop people after five wrong passwords. It works on your laptop. In production, attackers get about twenty tries. Why?

<details>
<summary>Answer</summary>

Four processes or containers are running, and each has its own `Map`. The load balancer spreads the attempts, so each one counts to five: 4 × 5 = 20. The number belongs in a shared place, such as Redis. [Limits and abuse](../../Security/20-api-security/04-limits-and-abuse.md) shows how.

</details>

---

[← 05. ES modules](./05-es-modules.md) · [05 index](./README.md) · **Next topic:** [06. Asynchronous JavaScript](../../JavaScript/06-async-javascript/) →
