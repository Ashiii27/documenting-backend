# Essential Dev Tools

Four tools that turn "a script I run" into "a project other people can work on".
None of them ship to production; all of them change how fast you can work.

| # | Tool | Note | One-line purpose |
|---|------|------|------------------|
| 01 | nodemon | [01-nodemon.md](./01-nodemon.md) | restart the server when files change |
| 02 | dotenv | [02-dotenv.md](./02-dotenv.md) | load config/secrets from `.env` |
| 03 | ESLint | [03-eslint.md](./03-eslint.md) | catch bugs and enforce conventions |
| 04 | Prettier | [04-prettier.md](./04-prettier.md) | format code, and end arguments about it |

Verified against: **nodemon 3.1.14**, **dotenv 18.0.9**, **ESLint 10.14.0**
(`@eslint/js` 10.0.1, `globals` 17.14.0, `eslint-config-prettier` 10.1.8),
**Prettier 3.9.10**, Node **v22.22.3**, npm **10.9.8**.

All four are `devDependencies`:

```bash
npm install -D nodemon dotenv eslint @eslint/js globals prettier eslint-config-prettier
```

## The mental model

Two of these tools are conveniences the runtime now provides, and two are not:

```
         ┌─────────────── what you get from Node itself ───────────────┐
         │ node --watch           ≈ nodemon                            │
         │ node --env-file=.env   ≈ dotenv                             │
         └─────────────────────────────────────────────────────────────┘
         ┌─────────────── what Node does NOT do ───────────────────────┐
         │ ESLint    → correctness rules over an AST                   │
         │ Prettier  → deterministic formatting                        │
         └─────────────────────────────────────────────────────────────┘
```

So the honest version of this topic:

- **nodemon / dotenv**: reach for the built-in flags first; keep the packages for
  the cases the flags don't cover (`--exec`, polling, per-file env loading).
- **ESLint / Prettier**: no built-in equivalent, and you want both. They answer
  different questions and only appear to overlap.

## How they fit together

```
  editor ──save──▶ Prettier (format)      ← automatic, no thought
                        │
                        ▼
                 ESLint (correctness)      ← catches the real mistakes
                        │
                        ▼
   npm run dev ──▶ nodemon / node --watch  ← restarts with .env loaded
                        │
                        ▼
              git commit ──▶ lint-staged (format + lint changed files)
                        │
                        ▼
              CI ──▶ prettier --check · eslint . · npm ci
```

Each skill: **format, then lint.** Prettier rewrites whole files from the AST;
ESLint patches spans. Running ESLint's fixes on unformatted code produces churn, and
running Prettier after ESLint can undo an auto-fix's layout.

## A complete `package.json` for a Node service

```json
{
  "scripts": {
    "dev": "node --watch --env-file=.env src/index.js",
    "dev:nodemon": "nodemon --signal SIGTERM src/index.js",
    "start": "node src/index.js",
    "lint": "eslint .",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "check": "npm run format:check && npm run lint"
  },
  "devDependencies": {
    "@eslint/js": "^10.0.1",
    "eslint": "^10.14.0",
    "eslint-config-prettier": "^10.1.8",
    "globals": "^17.14.0",
    "nodemon": "^3.1.14",
    "prettier": "^3.9.10"
  }
}
```

Note there is no `dotenv` — `--env-file` covers the common case. Add it (and drop
the flag) if you need `override`, per-path loading, or `.env.local` layering.

`npm run check` is the one command a pre-commit hook or CI job calls.

## The three traps that account for most lost afternoons

**1. `EADDRINUSE` on every restart.** nodemon kills the old process with
`SIGUSR2` by default, so a `SIGTERM` graceful-shutdown handler never runs and the
port stays bound. Set `"signal": "SIGTERM"` in `nodemonConfig`.

**2. `process.env.DEBUG` is `"false"` — and truthy.** Every value from `.env` or
`--env-file` is a string. `if (process.env.DEBUG)` is always true. Compare
`=== 'true'`, and `Number()` your ports.

**3. ESLint and Prettier fighting over quotes.** ESLint 10 no longer ships
stylistic rules by default, but any tutorial config that mentions `quotes`, `semi`,
or `indent` will conflict with Prettier. Put `eslint-config-prettier` last in
`eslint.config.mjs`.

Bonus trap, because it's new: **`.eslintrc.json` does nothing in ESLint 10.** It
exits with "couldn't find an eslint.config.* file". Every pre-2024 ESLint guide is
for the old format.

## What to read first

1. **[nodemon](./01-nodemon.md)** — the inner dev loop; also the best entry point
   for understanding signals and process lifecycle.
2. **[dotenv](./02-dotenv.md)** — config and secrets, and why "it's just a string"
   breaks booleans.
3. **[ESLint](./03-eslint.md)** — flat config, rule severity, exit codes.
4. **[Prettier](./04-prettier.md)** — exit codes, ignore rules, and settling the
   ESLint overlap once and for all.

## Related

- [npm/](../../npm/) — installing these as `devDependencies`, and the
  `package-lock.json` that pins them.
- [Node.js Essentials](../05-nodejs-essentials/) — `process.env`, CommonJS vs ESM
  (which decides whether `require('dotenv').config()` is hoisted out of order).
- [Built-in Node Modules](../07-builtin-node-modules/) — `fs.watch`, the primitive
  both watchers are built on.
