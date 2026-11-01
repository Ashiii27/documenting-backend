# Running `.js` Files with Node

```bash
node app.js                    # the thing you'll type 10,000 times
```

Simple — but the entry point has more behaviour than it looks, and there are a
dozen flags worth knowing.

## 1. The forms

```bash
node app.js                    # a file
node ./app.js                  # explicit relative path
node /srv/app/app.js           # absolute path
node app                       # ⚠️ extension optional for the ENTRY file
node -e 'console.log(1)'       # eval an expression
node -p '1 + 1'                # eval + PRINT the result (2)
node -p 'process.version'
echo 'console.log("hi")' | node -            # read the program from stdin
node --input-type=module -                   # …and treat stdin as ESM
node .                         # run the package in the cwd (its "main"/exports)
node --check app.js            # syntax check only, don't execute
```

Verified: `node b2` runs `b2.js` — extension resolution applies to the entry point
just like `require` (it tries `b2`, `b2.js`, `b2.json`, `b2.node`). And
`node --check broken.js` prints the `SyntaxError` and exits `1` without running
anything, which makes it a fast CI pre-flight:

```bash
for f in $(git ls-files '*.js'); do node --check "$f" || exit 1; done
```

## 2. How the entry file's module type is decided

This trips people up more than anything else in Node, because the **same
code** can be CJS or ESM depending on its filename and the nearest
`package.json`.

Precedence:

1. **`.mjs`** → always ES module.
2. **`.cjs`** → always CommonJS.
3. **`.js`** → depends on the nearest `package.json` `"type"`:
   - `"type": "module"` → ESM
   - `"type": "commonjs"` or absent → CommonJS…
   - …**except** that modern Node *detects* module syntax and runs it as ESM
     anyway (see below).

Verified on Node 22 — a `.js` file with no `package.json` `type` field:

```js
// esmplain.js
export const x = 1;
console.log('ran as ESM via detection');
```
```
$ node esmplain.js
ran as ESM via detection
```

```js
// cjsplain.js
const y = 2;
console.log('ran as CJS:', typeof module !== 'undefined');
```
```
$ node cjsplain.js
ran as CJS: true
```

Top-level `await` in a plain `.js` also works now:

```js
const v = await Promise.resolve(1);
console.log('TLA in .js:', v);      // TLA in .js: 1
```

**What's happening:** module syntax detection (`--experimental-detect-module`,
on by default since **Node 22.7**, unflagged later). Node tries to parse the file
as CommonJS; if that fails with a syntax error characteristic of ESM, it retries
as an ES module.

**Why you should still be explicit:** detection costs a double parse, has edge
cases (a file that's *valid* as both), and doesn't help tooling. Put
`"type": "module"` in `package.json` and be unambiguous. For a single file that
must be ESM regardless of package context, name it `.mjs`.

One detection edge case, hit while writing these notes — a file containing **both**
`require()` and top-level `await` can't be classified:

```
ReferenceError: Cannot determine intended module format because both require()
and top-level await are present. If the code is intended to be CommonJS, wrap
await in an async function. If the code is intended to be an ES module, replace
require() with import.
  code: 'ERR_AMBIGUOUS_MODULE_SYNTAX'
```

Pick one system per file. In ESM, get `require` explicitly with
`createRequire(import.meta.url)` — which is unambiguous and always correct.

## 3. Arguments

```bash
node app.js --port 3000 --verbose
```

```js
process.argv
// ['/usr/local/bin/node', '/srv/app/app.js', '--port', '3000', '--verbose']
//   [0] executable        [1] script path        [2..] your args
```

Always slice:

```js
const args = process.argv.slice(2);        // ['--port', '3000', '--verbose']
```

Notes verified on this machine:

- With `-e`/`-p` there is no script path, so `node -p 'process.argv' -- a b` gives
  `[node, 'a', 'b']` — index 1 is already your first argument. Don't assume the
  script sits at `[1]`; that's only true for `node file.js`.
- Args after `--` are passed through untouched (`node app.js -- --not-a-node-flag`),
  which is how you forward flags to a child process.
- For real CLIs use a parser (`util.parseArgs` in Node core, or `commander`,
  `yargs`). Hand-rolled `if (args[i] === '--port')` breaks on `--port=3000`,
  `-p3000`, and combined short flags.

```js
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    port: { type: 'string', short: 'p', default: '3000' },
    verbose: { type: 'boolean', short: 'v', default: false },
  },
});
console.log(values);          // { port: '3000', verbose: false }
```

## 4. Exit codes

```js
process.exit(0);              // immediately — may truncate pending I/O
process.exitCode = 1;         // set, then let the event loop finish (preferred)
process.exit(1);              // on error
```

- Default exit code is `0`.
- An uncaught exception exits **1**.
- A rejected promise nobody handled exits **1** (Node ≥15).
- `128 + signal` for signalled processes (`SIGTERM` → 143, `SIGKILL` → 137).
- `process.exit()` does **not** flush `stdout`/`stderr` reliably when they're
  piped, which is how you lose the last log line of a crashed container. Prefer
  setting `exitCode` and returning, or `await` the flush.

```bash
node app.js; echo "exit: $?"
```

## 5. The flags worth memorising

| Flag | Use |
|---|---|
| `--check` | parse only, no execution |
| `-e` / `-p` | evaluate an expression / evaluate and print |
| `--watch` | restart on file change (Node 18.11+) |
| `--watch-path=./src` | watch specific paths |
| `--env-file=.env` | load env vars from a file (Node 20.6+) |
| `-r ./register.js` | preload a CommonJS module |
| `--import ./register.mjs` | preload an ES module |
| `--enable-source-maps` | real line numbers from stack traces in built code |
| `--inspect` / `--inspect-brk` | attach a debugger (break at start) |
| `--max-old-space-size=4096` | raise the V8 heap cap (MB) |
| `--trace-warnings` | show where warnings originate |
| `--throw-deprecation` | turn deprecations into errors (CI hygiene) |
| `--experimental-strip-types` | run `.ts` files by stripping types (Node 22.6+) |
| `--cpu-prof`, `--heap-prof` | write profiling output |
| `-v` / `--version`, `-h` | version / help |

Verified: `--env-file` works as advertised —

```bash
echo 'FOO=bar' > .env.test
node --env-file=.env.test -p 'process.env.FOO'      # bar
```

And on Node 22.22, TypeScript type-stripping ran without a flag:

```bash
echo 'const n: number = 5; console.log("ts stripped:", n);' > t.ts
node t.ts        # ts stripped: 5
```

That's **type stripping only** — no type checking, and features needing codegen
(enums, `namespace`, decorators) are unsupported. It's for scripts, not a TS
build pipeline.

## 6. `NODE_OPTIONS` and `process.execArgv`

```bash
NODE_OPTIONS='--max-old-space-size=4096 --enable-source-maps' node app.js
```

`NODE_OPTIONS` injects flags without changing the command line — useful in
Dockerfiles and CI. Restrictions apply: some flags are disallowed there for
security (you can't inject `--require` into an arbitrary process).

Inside the process:

```js
process.execArgv        // node flags only: ['--enable-source-maps']
process.argv            // executable + script + script args
```

Note the split: `--max-old-space-size` is a **V8** option and does *not* appear in
`process.execArgv`; node-level flags do.

## 7. Running with a shebang (an executable script)

```bash
#!/usr/bin/env node
console.log('run me directly');

chmod +x app.js
./app.js                # now works
```

Guard against being `require`d, if the file is both a library and a script:

```js
if (require.main === module) {        // CJS
  main();
}
```

```js
// ESM equivalent
import { pathToFileURL } from 'node:url';
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
```

## 8. Watch mode instead of nodemon

```bash
node --watch app.js
node --watch-path=./src --watch app.js
```

Restarts on change, no dependency needed. It's not a full replacement for
`nodemon`/`tsx watch` (no debounce config, no arbitrary extensions in older
versions), but it removes a devDependency for simple cases.

## 9. Debugging instead of `console.log`

```bash
node --inspect-brk app.js
# then open chrome://inspect → "Open dedicated DevTools for Node"
```

You get breakpoints, the call stack, and live object inspection. For a quick look
at what's happening without opening a browser:

```bash
node --trace-warnings app.js
node --trace-uncaught app.js
kill -SIGUSR1 <pid>        # open the inspector on a RUNNING process
```

## 10. Checklist

- [ ] Entry point is explicit: `.mjs`/`.cjs`, or `"type"` set in `package.json`
- [ ] Args read from `process.argv.slice(2)` (or `util.parseArgs`)
- [ ] Exit codes set on failure (`process.exitCode`, not `process.exit` mid-flight)
- [ ] `--enable-source-maps` in production if you build/transpile
- [ ] `--env-file` (or real env vars) rather than reading `.env` by hand
- [ ] `node --check` in CI to catch syntax errors before deploy
- [ ] Graceful shutdown on `SIGTERM` (`server.close()`, drain, then exit)
