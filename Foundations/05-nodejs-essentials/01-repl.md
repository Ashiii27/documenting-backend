# REPL

**R**ead–**E**val–**P**rint **L**oop: an interactive Node prompt where each line
you type is evaluated immediately. It's the fastest way to answer "what does this
API actually return?" without creating a file.

## 1. Starting it

```bash
node                       # no arguments → REPL
node -i                    # force REPL even when stdin is a pipe
node --inspect             # REPL + Chrome DevTools debugging
```

```
$ node
Welcome to Node.js v22.22.3.
Type ".help" for more information.
> 1 + 1
2
> _
2
> 'abc'.toUpperCase()
'ABC'
```

The prompt is `>`; a continuation prompt of `...` means it's still waiting for
syntax to complete.

## 2. What it gives you that a file doesn't

```js
> _                                  // the last evaluated value
> const os = require('node:os')      // require works
undefined
> os.availableParallelism()
2
> await Promise.resolve('tla works') // top-level await, no wrapper needed
'tla works'
> typeof require
'function'
> typeof module
'object'
> typeof __dirname                   // not defined in the REPL — see §6
'undefined'
```

Features worth using:

| Feature | Behaviour |
|---|---|
| Last value | `_` holds it, so you can keep computing from the previous result |
| Full inspection | objects print nested; for unlimited depth use `util.inspect(obj, { depth: null })` |
| Top-level `await` | works directly — no wrapper, no flag |
| Auto-completion | Tab completes properties and paths |
| Multi-line | opening `{`/`(`/`[` continues the line until the brackets balance |
| History | persisted in `~/.node_repl_history` (TTY sessions only) |

## 3. REPL dot-commands

They're commands, not JavaScript. Verified `.help` output on Node 22:

```
> .help
.break   Sometimes you get stuck, this gets you out
.clear   Alias for .break
.exit    Exit the REPL
.help    Print this help message
.load    Load JS from a file into the REPL session
.save    Save all evaluated commands in this REPL session to a file

Press Ctrl+C to abort current expression, Ctrl+D to exit the REPL
```

Practical usage:

```bash
> .load ./scratch.js          # run a file's contents in this session
> .save session.txt           # write every command you typed to a file
```

Verified:

```
> .load snip.js
> loaded
99
> .save saved.txt
Session saved to: saved.txt
```

So `.load` is a way to pull in helper functions, and `.save` is a way to turn a
successful experiment into a file you can edit — both cheap and underused.

## 4. Keys

| Key | Effect |
|---|---|
| `Ctrl+C` (once) | abort the current line/expression |
| `Ctrl+C` (twice at empty prompt) | exit |
| `Ctrl+D` | exit |
| `Ctrl+L` | clear screen (shell-dependent) |
| `Tab` | autocomplete |
| `↑` / `↓` | history |

A common trap: `Ctrl+C` during a **hung synchronous operation** (an infinite
loop, a blocking syscall) does not return you to the prompt until the operation
yields. Kill the process instead.

## 5. REPL vs "just run a file"

| | REPL | `node file.js` |
|---|---|---|
| State | persists between lines | fresh per run |
| Startup | interactive, no argv | `process.argv` available |
| Redeclaration | `const a` twice → **SyntaxError** | normal module scoping |
| Output | printed automatically | only what you `console.log` |
| Repeatability | none (not saved unless you `.save`) | reproducible |
| Good for | exploring APIs, checking a value | anything real |

Verified redeclaration behaviour (differs from a browser console, which allows it):

```
> const a = 1
undefined
> const a = 2
Uncaught SyntaxError: Identifier 'a' has already been declared
```

Notably the REPL is closer to a module than to a script: `const`/`let` persist
across lines, and redeclaring is an error. To start over, `.clear` or restart.

## 6. REPL gotchas

1. **No `__dirname`/`__filename`.** They don't exist in the REPL (there's no
   module file). Use `process.cwd()` and `path.resolve()`.

   ```js
   > require('node:path').resolve('data.json')
   '/current/working/dir/data.json'
   ```

2. **Relative requires resolve from the current working directory**, not from any
   file — verified: with `a.js` in cwd, `require('./a')` returns `1`. In a script,
   `'./a'` is relative to *the script*.

3. **State you forget is state you'll miss.** A REPL experiment that "worked"
   often depended on something you typed ten lines earlier. Re-run it as a file
   before believing it.

4. **The REPL is not a benchmarking tool.** Single runs are dominated by JIT warmup;
   use `node --cpu-prof` or `benchmark`-style loops for numbers.

5. **It evaluates as you type.** Pasting multi-line code containing blank lines can
   execute half of it before you finish. Use `.editor` for multi-line input:

   ```
   > .editor
   // Entering editor mode (Ctrl+D to finish)
   function f(a) {
     return a * 2;
   }
   ^D
   ```

6. **`require` vs `import`.** The REPL is CommonJS-flavoured, so `import` at the
   prompt is a syntax error — use `await import('./x.mjs')` or `require()`.

## 7. When to use the REPL (and when not to)

**Good uses**

```js
> new Date('2026-11-01T00:00:00Z').toISOString()   // quick sanity checks
> JSON.stringify({a:1, b:undefined})               // "what does this do, really?"
> require('node:crypto').randomUUID()
> [1,2,3].reduce((a,b)=>a+b)                       // verify a one-liner
> Object.keys(require('node:os')).length
```

**Better tools for the job**

| Task | Tool |
|---|---|
| Debugging a running app | `node --inspect-brk app.js` + Chrome DevTools |
| A repeatable experiment | a scratch file (`node scratch.js`) |
| Testing behaviour | `node:test` (see below) |
| Exploring a module's API | `node -p "Object.keys(require('x'))"` |
| Long multi-line work | a file, with your editor's tooling |

The REPL and `node -p` are the same idea; `-p` is better when you only need one
expression and want it in your shell history:

```bash
node -p "'abc'.split('').length"
node -p "process.version"
node -p "require('./package.json').version"
```

## 8. A realistic 30-second session

```bash
$ node
> const { parse } = require('node:path')
undefined
> parse('/srv/app/dist/app.js')
{
  root: '/',
  dir: '/srv/app/dist',
  base: 'app.js',
  ext: '.js',
  name: 'app'
}
> parse('/srv/app/dist/app.js').name
'app'
> .exit
```

Three questions answered, nothing left behind. That's the REPL doing its job —
**exploration, not production**.
