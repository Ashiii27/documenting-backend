# Running `.js` Files with Node

> `node app.js`. You'll type this thousands of times. There are a few things around it that nobody tells you: how to give it settings, how to restart it by itself, and why the last line of
> your log is sometimes missing.

> **Verification:** all outputs were captured with Node.js 26.15. The greeting command was run in Node, Python and Go.

**New to this?** Read sections 1 to 4. The rest is **for later**.

## 1. Start, and start again

```bash
node app.js                          # run it once
node --watch app.js                  # run it again after every change you save
node --env-file=.env --watch app.js  # with your settings
node --check app.js                  # only look for typing mistakes, don't run it
```

`--watch` is built in. Many tutorials install `nodemon` for this, which you [often don't need any more](../09-essential-dev-tools/01-nodemon.md).

Put the long ones in your `package.json`, so that nobody has to remember them:

```json
"scripts": {
  "dev": "node --env-file=.env --watch src/app.js",
  "start": "node src/app.js"
}
```

Then it's `npm run dev`, in every project.

## 2. Giving it something: arguments

What you type after the file name arrives in `process.argv`:

```console
$ node a.js x y
[ '/usr/bin/node', '/home/ada/a.js', 'x', 'y' ]
```

The first two are Node and your file. So take `process.argv.slice(2)`.

For real options such as `--name Ada`, there's a tool built in. The full file is [`greet.mjs`](./examples/greet.mjs):

```js
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    name: { type: 'string', short: 'n', default: 'world' },
    times: { type: 'string', short: 't', default: '1' },
  },
});
```

```console
$ node greet.mjs --name Ada --times 2
Hello, Ada!
Hello, Ada!
$ node greet.mjs --nme Ada
TypeError [ERR_PARSE_ARGS_UNKNOWN_OPTION]: Unknown option '--nme'
```

It notices typing mistakes. A hand-made `if (args[0] === '--name')` doesn't.

| Language | Built in | Example |
|---|---|---|
| Node.js | `util.parseArgs` | [`greet.mjs`](./examples/greet.mjs) |
| Python | `argparse`. Also writes the `--help` for you | [`greet.py`](./examples/greet.py) |
| Go | `flag` | [`greet.go`](./examples/greet.go) |
| Java | nothing. People use `picocli` | |
| C# | nothing in the base library. `System.CommandLine` | |

**When to use what?** Arguments for things that change each time (`--file march.csv`). [Environment variables](../02-terminal-command-line-basics/04-environment-variables.md) for things that belong to the
place (database, passwords). Never put a password in an argument, because other users of the computer can see it.

## 3. How it ends

Your program tells the outside world whether it worked, with a number. 0 is good.

| What happens | Code |
|---|---|
| it reaches the end | 0 |
| an error that nobody catches | 1 |
| a rejected promise that nobody catches | 1 |
| `process.exitCode = 2` | 2 |

### `process.exit()` cuts off your output

This is a nasty one. I wrote one million characters and then ended the program, in two ways:

```js
process.stdout.write('x'.repeat(1e6)); process.exit(0);       // A
process.stdout.write('x'.repeat(1e6)); process.exitCode = 0;  // B
```

How many arrive at the next program (`| wc -c`)?

```
A     65536
B   1000000
```

**With `process.exit()`, over 90 % of it was lost.** It doesn't wait until everything has been written. That's how the last, most important line of a log disappears. So set `process.exitCode` and let the program end by itself.

### "Please stop"

When you deploy a new version, your server gets a signal called `SIGTERM`. Then it has a few seconds to finish what it's doing:

```js
process.on('SIGTERM', () => {
  server.close(() => { process.exitCode = 0; });     // no new visitors, finish the others
});
```

The complete version, with the database, is in [topic 28](../../Operations/28-docker-cicd-deployment/).

## 4. Looking inside while it runs

`console.log` is fine. But sometimes you'd need twenty of them. Then stop the program in the middle and look around:

```bash
node --inspect-brk app.js
```

Open `chrome://inspect` in Chrome and click on *inspect*. You can go through it line by line and see every variable. In VS Code it's even easier: open a *JavaScript Debug Terminal* and start your program in it. Then click next to a line number, and it stops there.

It takes ten minutes to learn, and it's the skill that beginners put off for the longest time.

## 5. Is my file CommonJS or a module? (For later)

```mermaid
flowchart TD
  a{{"ending?"}} -->|".mjs"| m["ES module: import"]
  a -->|".cjs"| c["CommonJS: require"]
  a -->|".js"| p{{"type in the nearest package.json?"}}
  p -->|"module"| m
  p -->|"commonjs"| c
  p -->|"nothing there"| g["Node looks at the code<br/>and decides"]
```

The last way works surprisingly well, but say it clearly anyway. Here's what happens if you mix both in one file:

```console
$ node mix.js
const fs=require("fs"); const v=await 1;
         ^
ReferenceError: require is not defined
```

It saw the `await`, decided "this must be a module", and modules have no `require`. The message sends you in the wrong direction. The solution is to use `import` everywhere.

## 6. TypeScript without a build step (For later)

```console
$ node ty.ts
no check: text
```

Node can run `.ts` files directly. It simply **removes the types**. It doesn't check them! My file said `const n: number = "text"`, and Node didn't mind. So still run `tsc --noEmit`, in your editor and in CI. Things that need to be turned into real code, such as `enum`, don't work:

```
SyntaxError [ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX]: TypeScript enum is not supported in strip-only mode
```

## 7. Options worth knowing (For later)

| Option | For |
|---|---|
| `--max-old-space-size=4096` | more memory, in MB |
| `--enable-source-maps` | correct line numbers in errors, if your code was built |
| `--cpu-prof` | write down where the time goes |
| `--trace-warnings` | where does this warning come from? |
| `--import ./setup.mjs` | run this first (monitoring tools ask for it) |

If you can't change the command, for example on a hosting website, use the variable `NODE_OPTIONS="--max-old-space-size=4096"`. It counts for **every** Node program that starts from there, including `npm`.

## Cheat sheet

```
node --watch --env-file=.env app.js     while developing
process.argv.slice(2)                   what was typed     util.parseArgs  for real options
process.exitCode = 1                    instead of process.exit(1)
node --inspect-brk app.js               go through it step by step
.mjs  import     .cjs  require     .js  "type" in package.json decides
.ts                                     runs, but isn't checked
```

## Practice

Your script imports customers from a file. In CI, the step is green, but half of the customers are missing. The code ends with:

```js
importAll().catch((error) => console.log(error));
```

What's wrong?

<details>
<summary>Answer</summary>

The error is caught and printed, and then the program ends normally, with **0**. CI only looks at the number. Write `console.error(error); process.exitCode = 1;`. Or leave out the `.catch`: an uncaught rejection ends with 1 by itself.

</details>

---

[← 01. REPL](./01-repl.md) · [05 index](./README.md) · **Next:** [03. Global objects](./03-global-objects.md) →
