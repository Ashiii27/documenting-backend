# `npx`

`npx` runs a package binary **without a global install**. It's the answer to "I
need to run this tool once" — and it's `npm exec` with a friendlier name.

```bash
npx cowsay "hello"
```

What it does:

1. Looks for the binary in **`./node_modules/.bin`** (and parent directories).
2. If not found, prompts to download the package into a cache.
3. Runs it, with that package's `bin` on `PATH`.
4. Leaves your global prefix untouched.

## 1. Local first — always

```bash
npm install -D cowsay
npx cowsay -f tux "local first"
```

Verified: with `cowsay` installed locally, `npx cowsay` ran the **local** version
(`node_modules/.bin/cowsay` appeared in `.bin` after install). The remote registry
is never contacted.

This matters for reproducibility:

```json
{ "devDependencies": { "typescript": "5.6.3" } }
```

```bash
npx tsc --version     # uses 5.6.3 — the version in package.json
tsc --version         # may fail entirely (not on PATH)
```

If the tool is in `devDependencies`, `npx` gives you project-correct versions for
free. That's the main reason to prefer it over `npm i -g` for project tooling.

## 2. Remote execution

```bash
npx create-vite@latest my-app       # scaffolding
npx cowsay@1.6.0 "one-off"          # a tool you don't want to keep
npx --yes some-cli                  # skip the install prompt (CI)
npx -p typescript -p eslint tsc     # multiple packages into one PATH
```

- **Pin the version** (`@1.6.0`) whenever the command matters. `npx foo` with no
  version means "whatever is latest today" — an unpinned dependency you didn't
  declare.
- **`--yes`** is required for non-interactive contexts (CI, Docker). Without it,
  npm asks "Need to install the following packages… Ok to proceed?" and a
  pipeline will hang or fail.
- Downloads go to `~/.npm/_npx/<hash>` (verified present after use) and are
  reused for the same spec, so repeat runs are fast.

## 3. Scaffolding is the killer use case

```bash
npm create vite@latest app          # = npm init vite@latest = npx create-vite@latest
npx create-next-app@latest app
npx degit user/repo my-project
```

`npm create <x>` is literally sugar for `npx create-<x>`. This is why you almost
never need to install a scaffolding tool.

## 4. When it should not be used

| Situation | Better |
|---|---|
| Tool the project needs on every build | **`devDependencies` + `npm run`** |
| Tool used in CI | `devDependencies` + `npm ci` + `npm run` |
| Tool you use across many projects | global install (or `npx` each time) |
| Anything in a Dockerfile | `devDependencies` — no surprise downloads at build time |

Inside a pipeline, an unversioned `npx` is a hidden dependency: it fetches code
from the internet at run time, at whatever version exists then, with scripts
enabled. Prefer:

```json
"scripts": { "lint": "eslint ." }
```

```bash
npm ci && npm run lint        # pinned, cached, auditable
```

If you must use `npx` in CI, pin it: `npx --yes eslint@9.12.0 .`

## 5. `npx` vs `npm exec`

```bash
npx cowsay hi
npm exec -- cowsay hi
```

Equivalent. The differences:

- `npx` implies `--` for argument passing in most cases; `npm exec` wants it
  explicitly.
- `npm exec --package=foo -- cmd` installs `foo` but runs `cmd` — that's how you
  get a tool onto `PATH` without invoking its bin name.
- `npx` recognises a few legacy flags that `npm exec` doesn't; behaviour varies by
  npm version, so don't build scripts on `--no-install`-style flags. If you
  genuinely need "never download", call the binary directly
  (`./node_modules/.bin/tool`) or go through an npm script.

## 6. How it relates to `node_modules/.bin`

All three paths lead to the same place:

```bash
./node_modules/.bin/cowsay "direct"
npx cowsay "via npx"
npm run something-that-calls-cowsay
```

`node_modules/.bin` holds symlinks (shims on Windows) to each package's declared
`bin` entries. `npx` and `npm run` both prepend it to `PATH`. That is why local
tools "just work" inside scripts but not in your shell.

```bash
ls node_modules/.bin          # cowsay, cowthink, tsc, eslint, …
node_modules/.bin/cowsay hi   # works without npx or a script
```

## 7. Practical examples

```bash
# Run a generator once, pinned
npx --yes create-vite@6.0.0 my-app

# Format a file with a tool you don't want as a dependency
npx prettier@3.3.3 --write README.md

# Check what a package would install (dry run) — note this one needs the package
npx --yes npm-check-updates --dryRun

# Inspect a published package's tarball contents
npx --yes pacote extract vue@3 /tmp/vue-inspect

# Run with a specific Node version (via npx-installed tools like volta/n/wt)
npx --yes node@20 --version
```

The last one is a genuinely useful trick: several tools publish themselves with a
`node` bin, so `npx node@20` gives you a one-off alternate runtime.

## 8. Security notes

`npx` runs code straight from the registry, with your user's permissions. So:

- **`postinstall` scripts execute.** There is no sandbox.
- **Typosquatting is the real risk**: `npx crоss-env` (with a Cyrillic "о") or
  `npx lodahs` will happily fetch and run *something*.
- **Pin versions** for anything repeatable, and read the name before pressing
  Enter.
- In CI, prefer `npm ci` + declared `devDependencies`. `npx --yes some-tool` in a
  build step is a supply-chain hole with a friendly name.
- If you want to forbid install scripts entirely:
  `npm ci --ignore-scripts` for installs, and audit what `npx` would fetch.

## 9. Reference

```bash
npx <bin> [args]                  # local bin first, else download+run
npx --yes <pkg>@<version>         # non-interactive, pinned
npx -p <pkg> <other-bin>          # put pkg on PATH, run a different command
npx -c '<shell command>'          # run a shell string with bins on PATH
npm exec -- <cmd>                 # the long form
npm exec --package=foo -- <cmd>   # install a provider, run something else

npm create <x>@latest             # = npx create-<x>@latest

# cache
~/.npm/_npx/                      # downloaded one-off packages
```
