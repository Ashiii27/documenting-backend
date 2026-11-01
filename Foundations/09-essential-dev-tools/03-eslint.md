# ESLint (code quality)

ESLint answers: *"is this code correct and consistent?"* It parses your source into
an AST and runs **rules** against it — catching unused variables, `==` where `===`
was meant, unreachable code, forgotten `await`, and project-specific conventions
like "never import from `../`".

It's not a formatter (that's Prettier) and it's not a type checker (that's
TypeScript / `tsc --checkJs`). It catches the mistakes that a compiler would
happily accept because they're syntactically fine.

> Verified on **ESLint 10.14.0** with `@eslint/js` 10.0.1 and `globals` 17.14.0,
> Node v22.22.3.

## 1. The single most important thing: flat config, not `.eslintrc`

ESLint 9 made `eslint.config.*` the default; **ESLint 10 removed the old format
entirely.** Every `.eslintrc` tutorial you find is for v8. Verified — a project with
only `.eslintrc.json`:

```console
$ eslint bad.js

Oops! Something went wrong! :(

ESLint: 10.14.0

ESLint couldn't find an eslint.config.* file.

From ESLint v9.0.0, the default configuration file is now eslint.config.*.
If you are using a .eslintrc.* file, please follow the migration guide
to update your configuration file to the new format:

https://eslint.org/docs/latest/use/configure/migration-guide
```

Exit code **2**. The old escape hatch is gone too — `ESLINT_USE_FLAT_CONFIG=false`
gives the same error on v10.

Recognised filenames: `eslint.config.js`, `.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`.

## 2. Install and a minimal working config

```bash
npm install -D eslint @eslint/js globals
```

```js
// eslint.config.mjs
import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': 'warn',
      eqeqeq: 'error',
      'no-console': 'off',
    },
  },
];
```

That's the whole configuration language: **an array of objects**. Each object is
merged left-to-right; later entries win. There is no `extends`, no `env`, no
`.eslintignore`.

Why each piece exists:

| Piece | Why you need it |
|---|---|
| `js.configs.recommended` | the ~60 rules the core team considers always-on |
| `languageOptions.globals` | without `globals.node`, `process` and `console` are `no-undef` errors |
| `files` | which files this block applies to |
| `sourceType` | `commonjs` for `require`, `module` for `import`/`export` |
| `rules` | your opinions; `off`/`warn`/`error` (or `0`/`1`/`2`) |

Writing it by hand is 15 lines and you understand every one. The official
generator (`@eslint/create-config`, run via `npm init @eslint/config`) asks
questions and covers React/TypeScript/Vue if you'd rather not.

## 3. What the output means

Given `src/math.js`:

```js
var unusedVariable = 1;

function add(a, b) {
  if (a == b) {
    return a + b;
  }
  return a + b;
}

function neverCalled() {
  return 42;
}

module.exports = { add };
```

```console
$ eslint src/math.js

/tmp/devtools/src/math.js
  1:5   warning  'unusedVariable' is assigned a value but never used  no-unused-vars
  4:9   error    Expected '===' and instead saw '=='                  eqeqeq
  10:10 warning  'neverCalled' is defined but never used              no-unused-vars

✖ 3 problems (1 error, 2 warnings)
```

```
1:5    → line 1, column 5
error  → severity
...    → the message
rule   → the rule id, which is what you look up and what you configure
```

## 4. Severity and exit codes

| Level | Value | Fails the run? | Use for |
|---|---|---|---|
| `off` | `0` | no | turning a recommended rule off for a file |
| `warn` | `1` | **no** | migrations — real but not blocking |
| `error` | `2` | **yes** | anything you'd block a PR over |

Verified:

```console
$ eslint warnonly.js                 # one warning only
✖ 1 problem (0 errors, 1 warning)
$ echo $?
0

$ eslint --max-warnings 0 warnonly.js
$ echo $?
1

$ eslint --quiet warnonly.js         # errors only, warnings hidden
$ echo $?
0
```

So **warnings pass CI silently** unless you add `--max-warnings 0`. For a new
project, use `error` everywhere and skip the amber; for an existing codebase,
`warn` lets you turn rules on without fixing 4,000 lines first, then ratchet with
`--max-warnings N` and lower `N` over time.

## 5. `--fix`: the rules that can repair themselves

Some rules are mechanical. ESLint reports they're fixable:

```console
$ eslint --rule '{"prefer-const":"error"}' letme.js
  1:5  error  'unchanged' is never reassigned. Use 'const' instead  prefer-const

✖ 1 problem (1 error, 0 warnings)
  1 error and 0 warnings potentially fixable with the `--fix` option.
```

```console
$ eslint --fix --rule '{"prefer-const":"error"}' letme.js
$ head -1 letme.js
const unchanged = 0;
```

`--fix` is safe to run in a commit hook: it applies only fixes the rule marks as
safe, and anything unfixable still fails the run. Rules like `no-unused-vars` and
`eqeqeq` are **not** auto-fixable — deciding which branch a deleted variable was
for is not a mechanical decision.

## 6. Suppressing rules — precisely, and with a reason

```js
// eslint-disable-next-line no-unused-vars
const unusedOne = 'allowed';

const unusedTwo = 'reported'; // eslint-disable-line no-unused-vars

/* eslint-disable no-unused-vars */
const unusedThree = 'allowed';
/* eslint-enable no-unused-vars */

const unusedFour = 'reported';
```

```console
$ eslint disable.js
  1:7   warning  'a' is assigned a value but never used           no-unused-vars
  2:7   warning  'b' is assigned a value but never used           no-unused-vars
  13:7  warning  'unusedFour' is assigned a value but never used  no-unused-vars
```

All four forms work; the disabled declarations are silent. Discipline:

- **Always name the rule.** A bare `// eslint-disable-next-line` hides every
  future rule violation on that line, which is how bugs get blessed.
- **Say why**, on the same or previous line. Flat config reports stale disables by
  default (`linterOptions.reportUnusedDisableDirectives` defaults to `"warn"` —
  `--print-config` shows it as `1`):

  ```console
    3:1  warning  Unused eslint-disable directive (no problems were reported from 'no-unused-vars')
  ```

  Set it to `"error"` in `linterOptions` if you want disables to be cleaned up.
- **Block disables are a smell.** The `/* eslint-disable */ … /* enable */` pair at
  the top of a file usually means "this file is legacy". Prefer a config-level
  `ignores` entry so the exclusion is visible in one place.

## 7. Scoping rules to files

```js
export default [
  { ignores: ['dist/**', 'coverage/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    // tests get looser rules
    files: ['**/*.test.js', 'test/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.mocha } },
    rules: { 'no-unused-expressions': 'off' },
  },
  {
    // scripts may log freely
    files: ['scripts/**/*.js'],
    rules: { 'no-console': 'off' },
  },
];
```

Verified: with `{ ignores: ['dist/**', ...] }`, a file `dist/bundle.js` containing
`var zz = 1 == 2;` produces **no** output at all — ignored files aren't parsed.

Notes:

- A config object with **only** `ignores` is global; an object with files *and*
  ignores applies them locally.
- `node_modules` is ignored by default; `dist`/`build` are **not**. Add them.
- `.ts` files need `typescript-eslint` (a separate project) — plain ESLint can only
  parse what its default parser understands.

## 8. Scripts that fit the rest of the toolchain

```json
{
  "scripts": {
    "lint": "eslint .",
    "lint:fix": "eslint . --fix",
    "lint:strict": "eslint . --max-warnings 0"
  }
}
```

```bash
npm run lint                 # what CI runs
npm run lint:fix             # what a human runs
```

Two CI details:

- `eslint .` recurses from the config's location, so run it from the project root.
- Exit code 2 means *ESLint itself* failed (bad config, unparsable file) — distinct
  from exit 1 (lint errors found). Don't collapse them in your pipeline.

## 9. ESLint vs Prettier — the conflict you will hit

ESLint historically shipped stylistic rules (`quotes`, `semi`, `indent`,
`comma-dangle`). Prettier owns formatting. If both are enabled, they fight and
`--fix` ping-pongs the same code forever.

Verified — ESLint configured with `quotes: ['error','double']` run over a
Prettier-formatted (single-quote) file:

```console
$ eslint --config conflict.config.mjs ugly.js

/tmp/devtools/ugly.js
  6:3   error  Strings must use doublequote  quotes
  8:21  error  Strings must use doublequote  quotes

✖ 2 problems (2 errors, 0 warnings)
  2 errors and 0 warnings potentially fixable with the `--fix` option.
```

Append `eslint-config-prettier` to the **end** of the config array:

```js
import prettier from 'eslint-config-prettier';

export default [
  js.configs.recommended,
  { files: ['**/*.js'], rules: { quotes: ['error', 'double'] } },
  prettier,          // last: turns off every rule that fights Prettier
];
```

```console
$ eslint --config conflict.config.mjs ugly.js
$ echo $?
0
```

It ships **off** for every stylistic rule; it doesn't add formatting. Order matters
— anything after `prettier` in the array can re-enable a conflicting rule.

(The alternative, `eslint-plugin-prettier`, runs Prettier *as* an ESLint rule —
"formatting problems appear in lint output". It's slower and duplicates the thing
Prettier already does; `eslint-config-prettier` + a separate `prettier --check` is
the simpler arrangement and what most projects now use.)

## 10. Pitfalls

- **Following a v8 tutorial** → `.eslintrc` is dead in v10; start from
  `eslint.config.mjs`.
- **`no-undef` on `process`/`__dirname`** → add `globals.node`.
- **`'import' is only available in ES module scope`** → wrong `sourceType`.
- **Linting `dist/`, `.next/`, generated files** → add `ignores`; parsing thousands
  of build artifacts is slow and noisy.
- **Configuring `indent`/`quotes`/`semi`** → let Prettier do it; enable
  `eslint-config-prettier`.
- **Warnings in CI that nobody fixed** → `--max-warnings 0`.
- **ESLint slower than your build** → it caches with `--cache`; and keep
  `node_modules`/build output out of the file set.
- **Zero config, zero value** → `js.configs.recommended` catches real bugs; a
  hand-rolled 200-rule config that nobody can explain gets disabled line by line.

## 11. Cheat sheet

```bash
npm i -D eslint @eslint/js globals

eslint .                       # lint the project
eslint . --fix                 # apply safe fixes
eslint . --max-warnings 0      # warnings fail too
eslint . --quiet               # errors only
eslint . --cache               # faster repeat runs
eslint file.js -f json         # machine-readable (for editors/CI)
eslint --print-config file.js  # resolved config for a file

# exit codes
0 = clean        1 = lint errors found        2 = ESLint/config failure
```

```js
// eslint.config.mjs — the shape to remember
export default [
  { ignores: ['dist/**'] },
  js.configs.recommended,
  { files: ['**/*.js'], languageOptions: { globals: { ...globals.node } },
    rules: { 'no-unused-vars': 'warn', eqeqeq: 'error' } },
  prettier,            // last
];
```
