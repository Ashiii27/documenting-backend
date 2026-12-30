# Global Objects: `__dirname`, `__filename`, `process`

> Your app reads `config.json`. On your computer it works. On the server: "no such file". The file is there, you can see it! Where on earth is Node looking?

> **Verification:** run with Node.js 26.15.

**New to this?** Read sections 1 to 3.

## 1. "Here" can mean two things

```mermaid
flowchart LR
  subgraph disk["Your files"]
    direction TB
    a["shop/src/read.mjs<br/>shop/src/config.json"]
  end
  you["you're standing in shop/<br/>and type: node src/read.mjs"] --> disk
  disk --> q1["./config.json<br/>looks in shop/ and fails"]
  disk --> q2["import.meta.dirname<br/>is shop/src, and works"]
  class q1 bad
  class q2 good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

- **Where you stood** when you started the program: `process.cwd()`. All paths like `./config.json` in `readFile` start from there.
- **Where the file with the code is**: `import.meta.dirname`.

I tried both, from the folder above:

```console
$ node src/read.mjs
relative: ENOENT
dirname: { a: 1 }
```

On a server, your program is often started from `/`. So for files that belong to your code, always use the second:

```js
import path from 'node:path';
import { readFile } from 'node:fs/promises';

const file = path.join(import.meta.dirname, 'config.json');
const config = JSON.parse(await readFile(file, 'utf8'));
```

In CommonJS files, the same thing is called `__dirname` (the folder) and `__filename` (the file itself). In modules, those two don't exist. Old answers on the internet show three lines with `fileURLToPath` to get them back. You don't need that any more.

| Language | The folder of this code | Where the program was started |
|---|---|---|
| Node.js | `import.meta.dirname` or `__dirname` | `process.cwd()` |
| Python | `Path(__file__).parent` | `Path.cwd()` |
| Go | there's no source folder when it runs. Pack files into the program with `//go:embed` | `os.Getwd()` |
| Java | `Main.class.getResourceAsStream("/config.json")` | `System.getProperty("user.dir")` |
| C# | `AppContext.BaseDirectory` (where the program is) | `Directory.GetCurrentDirectory()` |

## 2. `process`: your running program

You don't have to import it. The parts you'll use:

| | |
|---|---|
| `process.env.PORT` | settings. [Always text](../02-terminal-command-line-basics/04-environment-variables.md) |
| `process.argv` | what was typed after `node` |
| `process.exitCode = 1` | "it didn't work" |
| `process.on('SIGTERM', …)` | we're being asked to stop |
| `process.memoryUsage()` | how much memory? |
| `process.uptime()` | for how many seconds has it been running? |
| `process.version`, `process.platform` | `v26.15.1`, `linux` |
| `process.stdout.isTTY` | is a person watching, or is it going into a file? |

The last one explains why output is colourful in your terminal and plain in a log file. Programs ask for it.

### The two last chances

```js
process.on('uncaughtException', (error) => {
  console.error(error);
  process.exitCode = 1;
  server.close();          // finish the others, then end. Something else starts it again
});
```

This runs when an error got past everything else. **Write it down and end the program.** Don't carry on as if nothing had happened, because you don't know what's half finished.

## 3. Always there, without importing

| For | Use |
|---|---|
| Waiting | `setTimeout`, `setInterval` |
| The web | `fetch`, `URL`, `Headers`, `FormData` |
| A random id | `crypto.randomUUID()` |
| A real copy of an object | `structuredClone(order)` |
| Measuring time | `performance.now()` |
| Raw bytes | `Buffer.from('hello').toString('base64')` |
| Giving up after a while | `AbortSignal.timeout(3000)` |

**Measure with `performance.now()`, and not with `Date.now()`.** `Date.now()` is the clock on the wall, and clocks get adjusted. If that happens in between, your request took −2 seconds.

**`structuredClone` instead of `JSON.parse(JSON.stringify(x))`.** The old trick turns dates into text and loses `undefined`.

## 4. Don't add your own (For later)

You could write `globalThis.db = connect()`, and use `db` everywhere. It's tempting, and you'd regret it:

- Nobody reading `db.query(…)` can see where it comes from.
- Two files that use the same name overwrite each other, without an error.
- In a test, you can't put anything else in its place.

Use `export` and `import`. A module runs only once, so everybody gets the same one anyway.

Where do `require`, `module` and `__dirname` come from, then, if they aren't global? They're parameters of a function that Node wraps around your file. The [last note](./06-how-module-system-works.md) shows it.

## Things people get wrong

| Mistake | Better |
|---|---|
| `readFile('./templates/mail.html')` | `path.join(import.meta.dirname, 'templates', 'mail.html')` |
| `new URL(import.meta.url).pathname` for a path | breaks with spaces (`%20`) and on Windows. Take `import.meta.dirname` |
| Reading `process.env` in fifty places | one `config.js` that checks everything at the start |
| `process.on('uncaughtException', () => {})` | hides every error. Write it down and stop |

## Cheat sheet

```
import.meta.dirname      folder of this file            (old: __dirname)
process.cwd()            where the program was started
process.env / argv / exitCode / on('SIGTERM')
performance.now()        for measuring
structuredClone(x)       a real copy
crypto.randomUUID()      an id
```

## Practice

A script that sends invoices reads `./template.html`. By hand it works. As a nightly job (`0 2 * * * node /srv/app/jobs/invoices.mjs`) it fails with `ENOENT`. Why? Give two solutions, and say which is better.

<details>
<summary>Answer</summary>

The scheduler starts it from another folder, usually the home folder of the user. So `./template.html` is looked for there.

1. `cd /srv/app/jobs && node invoices.mjs` in the schedule. That works until somebody forgets it.
2. `path.join(import.meta.dirname, 'template.html')` in the code. That's better, because it works no matter who starts it from where.

</details>

---

[← 02. Running `.js` files](./02-running-js-files.md) · [05 index](./README.md) · **Next:** [04. CommonJS](./04-commonjs-modules.md) →
