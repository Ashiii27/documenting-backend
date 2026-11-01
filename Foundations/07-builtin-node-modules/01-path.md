# `node:path` — File Path Manipulation

The `path` module does one thing: treat paths as data. It knows about separators,
`..` segments, extensions, and platform differences — and nothing else. In
particular it knows **nothing about the filesystem** (no file is touched) and
**nothing about URLs** (`?query=1` is just part of the name as far as `path` is
concerned).

```js
import path from 'node:path';        // the default export
```

## 1. The two functions everyone confuses: `join` vs `resolve`

```js
path.join('a', 'b', 'c')          // 'a/b/c'        — concatenates + normalises
path.join('/a/b', '../c')         // '/a/c'         — resolves `..`
path.join()                       // '.'

path.resolve('a', 'b')            // '/cwd/a/b'     — always ABSOLUTE
path.resolve('/a', 'b')           // '/a/b'         — an absolute later arg wins
path.resolve()                    // '/cwd'         — the cwd
```

(Verified — `resolve('a','b')` returned `/tmp/a/b` when run from `/tmp`.)

| | `join` | `resolve` |
|---|---|---|
| Returns absolute? | only if an input is absolute | **always** |
| Uses `process.cwd()`? | no | yes, when nothing absolute is given |
| Resolves `..`? | yes | yes |
| Typical use | building a path from parts | turning a relative path into a real one |

The classic bug that follows: `join` on user-supplied input keeps an absolute
segment's meaning, while `resolve` will happily climb out of your directory.

```js
// Joining an absolute path does NOT "sandbox" it
path.join('/srv/app/uploads', '/etc/passwd');     // '/srv/app/uploads/etc/passwd'  (safe-ish)
path.resolve('/srv/app/uploads', '/etc/passwd');  // '/etc/passwd'                  ⚠️ absolute wins
```

`resolve` treating a later absolute argument as authoritative is standard
behaviour and a real path-traversal footgun. See §9.

## 2. Reading a path apart

```js
path.basename('/a/b/c.txt')          // 'c.txt'
path.basename('/a/b/c.txt', '.txt')  // 'c'          — strip a suffix
path.dirname('/a/b/c.txt')           // '/a/b'
path.extname('a.tar.gz')             // '.gz'        — only the LAST extension
path.extname('.bashrc')              // ''           — dotfile has no extension
path.extname('a.')                   // '.'          — verified
path.parse('/a/b/c.txt')
// { root: '/', dir: '/a/b', base: 'c.txt', ext: '.txt', name: 'c' }
path.format({ dir: '/a', name: 'b', ext: '.js' })   // '/a/b.js'
path.isAbsolute('/x')                // true
path.isAbsolute('x')                 // false
```

`extname('.bashrc') === ''` is the one that surprises people: a leading dot is
part of the filename, not an extension. And `a.tar.gz` gives `.gz` — use
`basename(name, '.tar.gz')` if you need to strip a compound extension.

Two more verified oddities of `parse`:

```js
path.parse('/a/b/c.txt?q=1')
// { root: '/', dir: '/a/b', base: 'c.txt?q=1', ext: '.txt?q=1', name: 'c' }
```

The query string is **not** parsed — `path` has no concept of URLs. Get the path
out of a URL with `new URL(...).pathname` (see [url](./04-url.md)).

## 3. Normalising and comparing

```js
path.normalize('a//b/../c')            // 'a/c'      — collapses //, ., ..
path.relative('/a/b', '/a/c/d')        // '../c/d'   — how to get from one to the other
path.isAbsolute(p)
path.sep                               // '/' on Linux/macOS, '\\' on Windows
path.delimiter                         // ':' on Linux/macOS, ';' on Windows
```

`relative` is the right tool for "is this file inside that directory?" — combined
with a `..` check:

```js
function isInside(base, target) {
  const rel = path.relative(base, target);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}
```

## 4. Cross-platform paths

`path` is chosen at import time based on the OS:

```js
path.sep          // the native separator
path.posix        // always '/'
path.win32        // always '\\'
```

```js
path.win32.join('a', 'b')          // 'a\\b'
path.win32.parse('C:\\x\\y.txt')   // { root: 'C:\\', dir: 'C:\\x', ... }
path.posix.join('a/b', '../c')     // 'a/c'
```

Use `path.win32`/`path.posix` explicitly when you're **processing** a path that
came from somewhere else (a Windows path in a config file, a POSIX path in a
Docker container) rather than building one for the current machine.

Hard rules for portable code:

- **Never concatenate with `'/'` or `'\\'`.** Use `join`.
- **Never split on `'/'`.** Use `basename`/`dirname`/`parse`.
- `path.sep` matters when you compare strings, not when you build them.

## 5. `__dirname` and building paths next to your code

```js
// CJS
path.join(__dirname, 'templates', 'mail.html');

// ESM (Node 20.11+)
path.join(import.meta.dirname, 'templates', 'mail.html');

// ESM, older Node — a URL, not a path
new URL('./templates/mail.html', import.meta.url);
```

The bug this prevents, restated because it's so common:

```js
fs.readFileSync('./config.json');        // ❌ relative to process.cwd()
fs.readFileSync(path.join(__dirname, 'config.json'));   // ✅ relative to the file
```

Locally you run `node src/index.js` from the project root and it works. Under
systemd, Docker, or cron the working directory is different and it doesn't.

## 6. Security: path traversal

Any path built from user input is a potential escape from your directory.

```js
// ❌ user sends "../../etc/passwd"
const file = path.join(__dirname, 'uploads', req.params.name);
fs.readFile(file, cb);
```

`join` **will** collapse those `..` segments, so the result points outside
`uploads`. Defences, in order of robustness:

```js
// 1. Resolve, then verify containment
const base = path.resolve(__dirname, 'uploads');
const target = path.resolve(base, req.params.name);
if (!target.startsWith(base + path.sep)) throw new Error('forbidden');

// 2. Reject suspicious input up front
if (req.params.name.includes('..') || path.isAbsolute(req.params.name)) {
  throw new Error('forbidden');
}

// 3. Best: don't accept paths at all — map an ID to a path you control
const file = path.join(base, `${validatedUuid}.bin`);
```

Also: `\0` in a path (`ENOENT`/`ERR_INVALID_ARG_VALUE` — Node rejects null bytes),
and URL-encoded traversal (`%2e%2e%2f`) which is why you decode **before**
validating, not after.

## 7. Globs

```js
path.matchesGlob('/a/b/c.txt', '/a/**/*.txt');   // true  (Node 22.5+)
```

Verified available. For walking the filesystem, use `fs.glob` (see
[fs](./02-fs.md)) or `fs.readdir` with `recursive: true`.

## 8. Reference

```js
path.join(...parts)          // build a path
path.resolve(...parts)       // build an ABSOLUTE path
path.normalize(p)            // collapse // . ..
path.relative(from, to)
path.basename(p[, ext])      // last segment
path.dirname(p)              // all but last segment
path.extname(p)              // last extension, with the dot
path.parse(p) / path.format(o)
path.isAbsolute(p)
path.sep / path.delimiter
path.posix / path.win32      // explicit flavour
path.matchesGlob(p, pattern) // Node 22.5+
```
