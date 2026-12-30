# ESLint (code quality)

> `return ordr`. A missing letter. Node doesn't notice until a customer reaches exactly this line, on Friday evening. A linter notices while you're typing.

> **Verification:** all outputs come from ESLint 10.17, typescript-eslint 8.79, Ruff 0.17.8 and Go 1.27.

**New to this?** Read sections 1 to 3.

## 1. What a linter does

It **reads** your code without running it, and looks for things that are probably a mistake. Here's a file with some problems. How many can you find?

```js
import { readFile } from 'node:fs/promises'

const cache = {}

export async function findOrder(id, user) {
  if (id = null) {
    return
  }
  const order = await load(id)
  if (user.role == 'admin') return order
  return ordr
}

export function done(id) {
  saveLog(`done ${id}`)
  return true
  console.log('finished')
}
```

```console
$ npx eslint src/order.js
   3:7   error  'cache' is assigned a value but never used                       no-unused-vars
   6:7   error  Expected a conditional expression and instead saw an assignment  no-cond-assign
  13:17  error  Expected '===' and instead saw '=='                              eqeqeq
  14:10  error  'ordr' is not defined                                            no-undef
  28:3   error  Unreachable code                                                 no-unreachable

✖ 6 problems (6 errors, 0 warnings)
```

(I've left out some lines of the file and the sixth message, which is about the same `if`. The line numbers belong to the complete file.)

`if (id = null)` with one `=` is the worst of them. It **sets** `id` to `null`, for everybody, always. It's valid JavaScript, so nobody complains. Except ESLint.

Each line has the place, the message, and the **name of the rule**. Search for this name if you don't understand the message.

## 2. Setting it up

```console
$ npm install --save-dev eslint @eslint/js globals
```

```js
// eslint.config.js
import js from '@eslint/js';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist/', 'coverage/']),
  js.configs.recommended,
  {
    languageOptions: { globals: globals.node },           // process, Buffer and so on exist
    rules: { eqeqeq: ['error', 'always', { null: 'ignore' }] },
  },
]);
```

Then `npx eslint .`, and an extension for your editor, so that you see it in red while typing.

**If you find instructions with `.eslintrc.json`: they're old.** Since version 9 the file is called `eslint.config.js`, and version 10 doesn't read the old one at all. Many articles haven't been changed.

Start with `recommended` and nothing else. It only has rules that find real mistakes. If you switch on 200 rules, people will learn to ignore them.

## 3. It must be able to say no

A linter that nobody listens to is useless. Programs report success with a number, the [exit code](../02-terminal-command-line-basics/): 0 is fine, everything else isn't. GitHub looks at this number.

| Situation | Exit code |
|---|---|
| nothing found | 0 |
| only **warnings** | **0** |
| only warnings, with `--max-warnings 0` | 1 |
| errors | 1 |
| ESLint itself has a problem (settings) | 2 |

So warnings stop nobody. In a few months you have 400 of them, and don't see the new one that matters. My advice: **`error` or `off`**, and nothing in between.

## 4. The mistake that it doesn't see (For later)

Look at the example again. `done` calls `saveLog`, which is `async`. The `await` is missing. If it fails, [the whole server can end](../../JavaScript/06-async-javascript/). ESLint didn't say anything about it!

It can't know. To see that `saveLog` gives you a promise, you need the **types**. TypeScript knows them, and there's an extension that asks it. It works for plain JavaScript too:

```console
$ npm install --save-dev typescript typescript-eslint
```

```js
import tseslint from 'typescript-eslint';

// one more entry in the list
{
  files: ['src/**/*.js'],
  plugins: { '@typescript-eslint': tseslint.plugin },
  languageOptions: { parser: tseslint.parser, parserOptions: { projectService: true } },
  rules: {
    '@typescript-eslint/no-floating-promises': 'error',
    '@typescript-eslint/no-misused-promises': 'error',
  },
}
```

It needs a `tsconfig.json` with `"allowJs": true`. And now:

```console
  26:3  error  Promises must be awaited, end with a call to .catch, …  @typescript-eslint/no-floating-promises
```

For a backend, this is the most valuable rule of all. If you use TypeScript, switch it on today.

## 5. An old project with 3,000 errors (For later)

You can't repair everything in one week. But you can stop it from getting worse:

```console
$ npx eslint --suppress-all .
$ npx eslint .            # exit code 0
```

ESLint counts all existing problems and writes them into `eslint-suppressions.json`, which you commit. From then on, only **new** ones are reported. You repair the old ones bit by bit.

For a single exception, write down **why**:

```js
// eslint-disable-next-line no-unused-vars -- the old report still imports it
const legacy = 1;
```

If the exception isn't needed any more, ESLint tells you that too ("Unused eslint-disable directive").

## 6. In other languages

I planted similar mistakes in Python and Go:

```console
$ uvx ruff check --select E,F,B order.py
order.py:1:8: F401 [*] `os` imported but unused
order.py:2:25: B006 Do not use mutable data structures for parameter defaults
order.py:4:16: F821 Undefined name `ordr`
order.py:5:5: E722 Do not use bare `except`

$ go vet main.go
main.go:7:20: fmt.Printf format %d has arg name of wrong type string
```

`B006` is Python's most famous trap: `def find(orders, wanted=[])` uses the **same** list for every call. Ruff doesn't check it by default, so switch on the `B` rules.

In Go and Java, the compiler already refuses the typo `ordr`. JavaScript and Python need a linter for that. That's why it's more important there.

## 7. What a linter can't do

It doesn't know whether your discount is calculated correctly. It doesn't know that everybody can see everybody's orders. That's what [tests](../../Testing/21-testing/) and [another pair of eyes](../17-git-and-github/) are for.

## Cheat sheet

```
npm install -D eslint @eslint/js globals
eslint.config.js                 the old .eslintrc is no longer read
npx eslint . --max-warnings 0    otherwise warnings are "fine"
npx eslint . --fix               repairs the simple ones
exit 1 = problems   exit 2 = ESLint itself has one
no-floating-promises             finds a missing await. Needs typescript-eslint
--suppress-all                   for old projects: only new problems count
```

---

[← 02. dotenv](./02-dotenv.md) · [09 index](./README.md) · **Next:** [04. Prettier](./04-prettier.md) →
