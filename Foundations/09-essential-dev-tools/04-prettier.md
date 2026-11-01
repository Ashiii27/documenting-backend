# Prettier (code formatting)

Prettier answers: *"does this code **look** the same as the rest of the code?"* It
throws away your source formatting, parses it, and prints it again from scratch
using its own rules.

```bash
prettier --write src/       # rewrite files in place
prettier --check .          # verify in CI, change nothing
```

Its defining feature is that it has almost no options. That's the point: formatting
stops being a discussion. Nobody reviews it, nobody argues tabs, and diffs stop
containing whitespace.

> Verified on **Prettier 3.9.10**, Node v22.22.3.

## 1. Install and run

```bash
npm install -D prettier
```

```json
{
  "scripts": {
    "format": "prettier --write .",
    "format:check": "prettier --check ."
  }
}
```

```bash
npm run format
```

No plugin, no config file required — Prettier has meaningful defaults out of the
box (2 spaces, double quotes, semicolons, 80 columns).

`--check` is the CI mode: it prints a list of files that *would* change and exits
non-zero. It never writes.

## 2. What it does to ugly code

Input:

```js
const x={a:1,b:2,c:[1,2,3]}
function   greet( name ){return `hello ${name}`}
const long = "a very long string that goes past the eighty character print width limit for sure yes"
if(x.a==1){console.log(greet('world'))}
module.exports={x,greet,long}
```

```console
$ prettier ugly.js
const x = { a: 1, b: 2, c: [1, 2, 3] };
function greet(name) {
  return `hello ${name}`;
}
const long =
  "a very long string that goes past the eighty character print width limit for sure yes";
if (x.a == 1) {
  console.log(greet("world"));
}
module.exports = { x, greet, long };
```

Note what it did **and didn't** do:

- ✅ normalised spacing, braces, quotes, statement breaks
- ✅ wrapped the over-long line
- ❌ **did not** change `==` to `===` — that's a semantic change, ESLint's job
- ❌ **did not** shorten the variable names, remove the unused import, or reorder
  anything

Prettier is deliberately not a linter. "Formatting" means only whitespace, quotes,
and line breaks — never meaning.

## 3. `--check` and exit codes

```console
$ prettier --check ugly.js
Checking formatting...
[warn] ugly.js
[warn] Code style issues found in the above file. Run Prettier with --write to fix.
$ echo $?
1
```

```console
$ prettier --write ugly.js
ugly.js 33ms

$ prettier --check ugly.js
Checking formatting...
All matched files use Prettier code style!
$ echo $?
0
```

| Exit | Meaning | Where it shows up |
|---|---|---|
| `0` | everything formatted | CI green |
| `1` | files would change | CI red: "run `npm run format`" |
| `2` | Prettier failed (syntax error, bad option, missing file) | your code doesn't parse |

The `2` case is the one people misread — a syntax error looks like a formatting
failure:

```console
$ prettier --check broken.js
Checking formatting...
[error] broken.js: SyntaxError: Unexpected token (2:1)
[error]   1 | const broken = {
[error] > 2 |
[error]     | ^
Error occurred when checking code style in the above file.
$ echo $?
2
```

`[warn]` = unformatted. `[error]` = couldn't parse. Fix the syntax error first;
formatting is a later problem.

Also notice `--write` prints `<file> <n>ms` and says nothing else. Silence means
success.

## 4. Configuring it

Prettier looks for the **nearest** config to each file, walking up from the file's
directory. Verified:

```console
$ prettier --find-config-path src/math.js
.prettierrc.json
```

Accepted filenames: `.prettierrc` (JSON or YAML), `.prettierrc.json`,
`.prettierrc.yml`, `.prettierrc.js`/`.cjs`/`.mjs`, `prettier.config.js`, or a
`"prettier"` key in `package.json`.

```json
// .prettierrc.json
{
  "singleQuote": true,
  "semi": true,
  "printWidth": 100,
  "tabWidth": 2,
  "trailingComma": "all",
  "arrowParens": "always"
}
```

Effect, immediately visible:

```console
$ prettier ugly.js          # with singleQuote + printWidth 100
const long =
  'a very long string that goes past the eighty character print width limit for sure yes';
```

Double quotes became single, and the wrap point moved because the limit is now 100.

### The options worth setting

| Option | Default | Notes |
|---|---|---|
| `printWidth` | `80` | line length; 100 is common on wide monitors |
| `tabWidth` | `2` | spaces per indent |
| `useTabs` | `false` | set `true` for tab-indented teams |
| `semi` | `true` | `false` for semicolon-free style |
| `singleQuote` | `false` | `true` → `'x'`, but **JSX still uses double quotes** |
| `trailingComma` | `"all"` | since v3.0; `"none"` if you hate the noise |
| `arrowParens` | `"always"` | `(x) => x` vs `x => x` |
| `endOfLine` | `"lf"` | set explicitly on Windows teams to end CRLF churn |
| `bracketSpacing` | `true` | `{ a }` vs `{a}` |

Everything else is intentionally missing: Prettier has no `maxStatementsPerLine`,
no `alignVarDeclarations`, no `blankLinesAroundFunction`. The short list *is* the
contract — adopt whatever it produces and stop thinking about it.

### Per-file overrides

```json
{
  "singleQuote": true,
  "overrides": [
    { "files": "*.json", "options": { "printWidth": 200 } },
    { "files": ["*.md", "*.mdx"], "options": { "proseWrap": "always" } }
  ]
}
```

### Command line, for one-offs

```bash
prettier --single-quote --no-semi --write src/
prettier --use-tabs --print-width 120 --write src/
prettier --check src/ --log-level warn      # quieter CI output
```

## 5. Ignoring files

Prettier **ignores `node_modules` and VCS directories by default** — verified with
`prettier --check .` in a project with a large `node_modules`: not one entry from it
appeared. Everything else is fair game, including `dist/`, lockfiles, and generated
code.

```ini
# .prettierignore
dist/
build/
coverage/
package-lock.json
*.min.js
```

Verified: with `dist/` listed, `prettier --check .` stops reporting
`dist/bundle.js`.

Custom ignore file:

```bash
prettier --check . --ignore-path .gitignore    # reuse git's ignore rules
```

### Skipping a single block or file

```js
/** @format */
// the pragma above opts this FILE in when the rest is excluded
```

```js
const matrix = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];                       // Prettier keeps this, it's already canonical

// prettier-ignore
const grid = {
  a:   1,
  b:   2,
};
```

`// prettier-ignore` applies to the **next** node. For whole files there's a
pragma-based skip (verified):

```console
$ prettier --check pragma.js
[warn] pragma.js

$ prettier --check --check-ignore-pragma pragma.js
Checking formatting...
All matched files use Prettier code style!
```

(`--check-ignore-pragma` makes Prettier honour `@noformat` / `@noprettier` in the
file's first docblock.)

## 6. Languages it formats

JavaScript, TypeScript, JSX/TSX, JSON, CSS/SCSS/Less, HTML, Vue, Angular, Markdown,
YAML, GraphQL, and more. Which parser is used for a path is discoverable:

```console
$ prettier --file-info src/math.js
{ "ignored": false, "inferredParser": "babel" }
```

`--file-info` is also the fastest way to answer "why is this file being
skipped?" — if `"ignored": true`, you're looking at ignore rules, not a bug.

## 7. Editor integration (where it earns its keep)

The command line matters for CI; the *value* is format-on-save:

- VS Code: install the Prettier extension, then

  ```json
  {
    "editor.defaultFormatter": "esbenp.prettier-vscode",
    "editor.formatOnSave": true
  }
  ```

- Other editors have equivalents. The important part: **the editor must use the
  project's Prettier version**, or two people produce different output from the
  same config.

Add it to a pre-commit hook so nothing unformatted reaches CI:

```bash
npx husky init
echo 'npx lint-staged' > .husky/pre-commit
```

```json
{
  "lint-staged": {
    "*.{js,json,md}": "prettier --write",
    "*.js": "eslint --fix"
  }
}
```

Format first, then lint — ESLint's fixes assume already-formatted input.

## 8. Prettier vs ESLint

| | Prettier | ESLint |
|---|---|---|
| Question | does it *look* consistent? | is it *correct*? |
| Rebuilds the file | yes, from the AST | no, patches spans |
| Rules | ~15 options | thousands |
| Fixes | everything it touches | only rules marked fixable |
| Semantic changes | **never** | yes (`==` → `===`, unused vars) |
| Speed | very fast | slower (rule graph) |
| Typical command | `prettier --write .` | `eslint . --fix` |

The conflict: ESLint's older stylistic rules (`quotes`, `semi`, `indent`,
`comma-dangle`) disagree with Prettier's output. Verified — ESLint configured for
double quotes over Prettier's single quotes:

```console
$ eslint --config conflict.config.mjs ugly.js
  6:3   error  Strings must use doublequote  quotes
  8:21  error  Strings must use doublequote  quotes
```

Fix it once, at the end of the flat config:

```js
import prettier from 'eslint-config-prettier';

export default [
  js.configs.recommended,
  { rules: { /* ...your rules... */ } },
  prettier,        // must be LAST — it only turns rules off
];
```

```console
$ eslint --config conflict.config.mjs ugly.js
$ echo $?
0
```

Three rules of the arrangement:

1. **Prettier owns formatting**; ESLint owns correctness.
2. **`eslint-config-prettier` goes last** in the array.
3. **Run Prettier before ESLint** in hooks and scripts.

## 9. Pitfalls

- **"Prettier reformatted my whole repo in one commit"** → format the codebase in
  its own commit, add `git blame`-ignore
  (`.git-blame-ignore-revs`), and only then start enforcing `--check`.
- **`--check` in CI before the codebase is formatted** → either format everything
  once, or enforce only on changed files.
- **ESLint `--fix` and Prettier fighting** → no `eslint-config-prettier`.
- **Different output on different machines** → different Prettier versions, or
  `endOfLine` unset on Windows. Pin the devDependency and set `endOfLine: "lf"`.
- **Exit code 2 treated as a lint failure** → it means a parse error; look at the
  file, not the config.
- **Prettier configured to format `dist/`** → add `.prettierignore`.
- **Expecting Prettier to fix bugs** → it will happily format broken logic
  beautifully.
- **Arguing about options** → pick defaults, move on. This is the entire premise.

## 10. Cheat sheet

```bash
npm i -D prettier

prettier --write .              # format everything
prettier --check .              # verify (CI)
prettier file.js                # print result to stdout
prettier --find-config-path x   # which config applies?
prettier --file-info x          # parser + ignored?
prettier --check . --log-level warn
prettier --cache --write .      # only changed files
prettier --check . --ignore-path .gitignore

# exit codes: 0 clean · 1 unformatted · 2 error
```

```json
// .prettierrc.json — the common team setup
{ "singleQuote": true, "printWidth": 100, "trailingComma": "all", "endOfLine": "lf" }
```

```
prettier  → formatting            → prettier --write
eslint    → correctness           → eslint --fix
eslint-config-prettier → last in the flat config, turns conflicts off
```
