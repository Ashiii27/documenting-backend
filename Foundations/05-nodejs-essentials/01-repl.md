# REPL

> "What does this function give back again?" You could search the internet. Or you could just ask Node, and have the answer in three seconds.

> **Verification:** typed into Node.js 26.15.

## Try it

Type `node` without a file name:

```console
$ node
Welcome to Node.js v26.15.1.
Type ".help" for more information.
> 1 + 1
2
> _ * 10
20
> new Date('2026-12-31').getDay()
4
```

It **r**eads what you type, **e**valuates it, **p**rints the result, and starts again (**l**oop). Hence the name. `_` is always the last result.

It's a laboratory: nothing you do in there can break your project.

## What makes it useful

| | |
|---|---|
| **Tab**, twice | shows everything an object can do. Type `'abc'.` and press Tab twice. That's quicker than any documentation |
| `await` | works directly: `await fetch('https://example.com')` |
| Node's own modules | already there: `os.cpus().length`, `path.join('a', 'b')` |
| ↑ | brings back earlier lines, even from yesterday |
| `.editor` | for several lines. Ctrl + D runs them |
| `.load file.js` | runs a file and keeps its functions |
| `.exit`, or Ctrl + D | leave |

If you see `...` instead of `>`, a bracket is still open. Close it, or press Ctrl + C.

## Three small traps

**`import` doesn't work there.** But Node tells you what to type instead:

```console
> import os from "node:os"
SyntaxError: Cannot use import statement inside the Node.js REPL, alternatively use
dynamic import: const { default: os } = await import("node:os");
```

**`const` twice is an error:** `Identifier 'q' has already been declared`. Use `let`, or start again with `.clear`.

**"It worked in the REPL!"** Perhaps only because of something you typed ten lines earlier. If it's important, put it in a file.

## Even quicker: one line

```bash
node -p "process.version"
node -p "encodeURIComponent('tea & cake')"
node -p "JSON.stringify({ a: undefined, b: null })"      # {"b":null}
node -p "crypto.randomUUID()"
```

`-p` prints the result. That last one but one is a real surprise, by the way: `undefined` disappears from JSON, and `null` stays.

## In real life

- Check a date, a rounding or a regular expression **before** it goes into the code.
- Decode something from a log: `node -p "Buffer.from('aGk=', 'base64').toString()"`.
- Look at a package that you've just installed.

Don't use it on a live server to "quickly change something in the database". There's no test, no review, and no way back.

## In other languages

| Language | Type | |
|---|---|---|
| Python | `python3` | the best known. `ipython` is nicer |
| Java | `jshell` | since Java 9 |
| C# | `csharprepl` | has to be installed |
| Go | nothing built in | use [go.dev/play](https://go.dev/play/) |
| PostgreSQL | `psql` | the same idea for databases |

## Cheat sheet

```
node                     start          .exit  or Ctrl + D    leave
Tab Tab                  what can this do?
_                        last result
node -p "expression"     one line, straight from the terminal
await import("…")        instead of import
```

---

[← 05 index](./README.md) · **Next:** [02. Running `.js` files](./02-running-js-files.md) →
