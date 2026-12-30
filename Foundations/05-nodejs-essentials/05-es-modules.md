# ES Modules (`import` / `export`)

> The official way to split JavaScript into files. It's the same in Node, in the browser, and in every new project. And it finds your typing mistakes **before** the program starts.

> **Verification:** run with Node.js 26.15.

**New to this?** Read sections 1 to 3.

## 1. Give and take

```js
// price.js
const TAX = 0.2;                                             // stays in here
export function withTax(price) { return price * (1 + TAX); }
export const currency = 'EUR';
```

```js
// app.js
import { withTax, currency } from './price.js';
console.log(withTax(10), currency);                          // 12 EUR
```

To switch it on, put `"type": "module"` in your `package.json`. Or call the file `price.mjs`.

There are several ways of writing it, and you'll see them all:

| Write | Means |
|---|---|
| `import { withTax } from './price.js'` | this one thing |
| `import { withTax as add } from './price.js'` | but call it `add` here |
| `import * as price from './price.js'` | everything, as `price.withTax` |
| `import express from 'express'` | the **main thing** of that file (`export default`) |
| `import './setup.js'` | just run it |

**With or without `{ }`?** With: things with a name. Without: the one `default` thing, and you can give it any name.

For your own code, prefer names. Then your editor finds every place, and a typing mistake is noticed:

```console
$ node noname.mjs
SyntaxError: The requested module './esm.mjs' does not provide an export named 'y'
```

That came **before the first line ran**. With `require`, you'd have got `undefined`, and an error much later, in production.

## 2. The ending isn't optional

This is everyone's first error with modules:

```console
$ node noext.mjs
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/home/ada/shop/esm'
```

`import './price'` doesn't work. It has to be `'./price.js'`. A folder doesn't work either: write `'./routes/index.js'`.

"But in my React project it works without!" Yes, because a tool (Vite, webpack) goes over your code there and adds it. Node takes your code as it is.

## 3. What's different from `require`

| | `require` | `import` |
|---|---|---|
| Where | anywhere | only at the top of the file |
| Folder of this file | `__dirname` | `import.meta.dirname` |
| Is this the file that was started? | `require.main === module` | `import.meta.main` |
| `await` outside of a function | no | **yes** |
| Loading JSON | `require('./a.json')` | `import a from './a.json' with { type: 'json' }` |

```console
$ node m.mjs
main: true m.mjs
$ node m2.mjs          (which imports m.mjs)
main: false m.mjs
```

That's practical for a file that others can import, but that also does something when you start it directly.

**`await` at the top** makes starting an app simple:

```js
const db = await connect(process.env.DATABASE_URL);     // no function around it
const app = createApp(db);
app.listen(3000);
```

Only do that in your start file, though. If a small helper file waits ten seconds at the top, everyone who imports it waits as well.

## 4. Loading something only when it's needed

`import` at the top is always loaded. If you only need something sometimes, use it like a function:

```js
app.post('/invoices/:id/pdf', async (req, res) => {
  const { createPdf } = await import('./pdf.js');      // big, and rarely used
  …
});
```

This also works in CommonJS files. The file is loaded the first time, and after that it's there.

## 5. You get the real thing, not a copy (For later)

```js
// c.mjs
export let count = 0;
export const inc = () => { count++; };
```

```js
import { count, inc } from './c.mjs';
inc();
console.log(count);
```

```
import     1       you see the change
require    0       (with const { count, inc } = …) that was a copy
```

You see the change, but you can't make it: `count = 5` gives `Assignment to constant variable`. Only the file that owns it may change it.

## 6. When two files need each other (For later)

CommonJS gives you something half ready, without a word. Modules say it clearly:

```console
$ node ea.mjs
export const b="B"+a;
                   ^
ReferenceError: Cannot access 'a' before initialization
```

If you get this for something that's **imported**, there's a circle. If the thing is only used later, inside a function, it even works. But put what both need into a third file.

## 7. Using older packages

Most of the packages on npm still use `module.exports`. Usually you won't notice:

```js
import express from 'express';           // module.exports becomes the default
```

If a name isn't found (`does not provide an export named …`), take the whole thing and then unpack it:

```js
import pkg from 'old-package';
const { thing } = pkg;
```

## Things people get wrong

| Mistake | Better |
|---|---|
| `Cannot use import statement outside a module` | `"type": "module"` is missing in `package.json` |
| `require is not defined` | you're in a module. Write `import` |
| `__dirname is not defined` | `import.meta.dirname` |
| `assert { type: 'json' }` from an older tutorial | it's called `with` now |
| A file `index.js` that passes on everything from 50 others | importing one small thing loads all 50. Slow tests, and circles |

## Cheat sheet

```
"type": "module"                         in package.json
export function f() {}                   import { f } from './file.js'       with the ending!
export default x                         import anything from './file.js'
await import('./big.js')                 only when it's needed
import.meta.dirname   .main              where am I?   was I started directly?
import a from './a.json' with { type: 'json' }
```

## Practice

You change an old project from `require` to `import`. Put these errors in the order in which you'll meet them, and say what to do: `__dirname is not defined`, `Cannot use import statement outside a module`, `ERR_MODULE_NOT_FOUND './routes'`.

<details>
<summary>Answer</summary>

1. `Cannot use import statement outside a module`: nothing can be read yet. Add `"type": "module"`.
2. `ERR_MODULE_NOT_FOUND './routes'`: now it's looking for the files. Write `'./routes.js'` or `'./routes/index.js'`.
3. `__dirname is not defined`: only appears when the code **runs**, perhaps just in one rarely used route. So search for it in the whole project: `grep -rn "__dirname\|require(" src/`.

</details>

---

[← 04. CommonJS](./04-commonjs-modules.md) · [05 index](./README.md) · **Next:** [06. How modules work](./06-how-module-system-works.md) →
