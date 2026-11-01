# npm scripts

`npm run <name>` executes the command stored in `package.json`'s `scripts` object.
It's a tiny task runner with one huge advantage: **it puts
`node_modules/.bin` on `PATH`**, so local tools work without a global install or a
path prefix.

```json
{
  "scripts": {
    "start": "node src/index.js",
    "dev": "node --watch --env-file=.env src/index.js",
    "build": "tsc -p tsconfig.json",
    "test": "node --test",
    "lint": "eslint .",
    "format": "prettier --write ."
  }
}
```

```bash
npm run dev
npm run build
npm test          # shorthand for npm run test
npm start         # shorthand for npm run start
```

## 1. Why `node_modules/.bin` matters

```json
"scripts": { "lint": "eslint ." }
```

`eslint` is not on your `PATH` globally — but `npm run` prepends
`node_modules/.bin`, so the locally installed binary is found. Verified:

```bash
npm run pathcheck
# script: echo $PATH | tr ':' '\n' | grep -c node_modules/.bin
# → 3        (multiple .bin dirs, from workspaces/hoisting)
```

This is why the pattern is:

```bash
npm install -D eslint        # once, recorded in package.json
npm run lint                 # works for everyone, on every machine, in CI
```

…instead of `npm install -g eslint` and hoping the versions match.

## 2. Built-in defaults

| Command | If the script is missing |
|---|---|
| `npm start` | npm falls back to **`node server.js`** — but only if that file exists |
| `npm test` | errors out (`npm error … To see a list of scripts, run: npm run`) |
| everything else | errors out |

Verified: with `server.js` present and no `start` script, `npm start` ran it
(`> node server.js` in the output). With `server.js` deleted, `npm start` failed.

That default is a historical quirk. **Define `start` explicitly** so nobody has to
know it.

## 3. Listing and discovering scripts

```bash
npm run                # list available scripts — verified output below
```

```
Scripts available in npmtest@1.0.0 via `npm run-script`:
  dev
    echo dev script
  build
    echo build
  build:watch
    echo watching
```

Useful conventions (not enforced, but widely understood):

| Name | Meaning |
|---|---|
| `start` | run the service in production mode |
| `dev` | run with watch/reload |
| `build` | compile TS/bundle |
| `test` / `test:watch` | run tests / in watch mode |
| `lint` / `format` | static checks |
| `prepare` | runs after `npm install` (husky, build hooks) |
| `prepublishOnly` | runs before `npm publish` (use for tests/build) |

`:` as a namespace separator is the convention for variants
(`test:unit`, `test:e2e`, `db:migrate`).

## 4. Pre and post hooks

Any script can have `pre`/`post` companions, which npm runs automatically:

```json
"scripts": {
  "pretest": "echo PRE-TEST",
  "test": "node -e \"console.log('event:', process.env.npm_lifecycle_event)\"",
  "posttest": "echo POST-TEST"
}
```

Verified: `npm test` ran `pretest` → `test` → `posttest`, and inside the script
`process.env.npm_lifecycle_event === 'test'`.

Lifecycle events that matter most:

| Event | When |
|---|---|
| `preinstall`, `install`, `postinstall` | during `npm install` (including for **dependencies**) |
| `prepare` | after install, and before publish/pack |
| `prepublishOnly` | only on `npm publish` — the right place for build+test |
| `prepack` / `postpack` | around tarball creation |
| `prerun`/`postrun` per script | `prebuild`, `postbuild`, … |

Two cautions:

- **`postinstall` runs in CI and in production installs**, from code you didn't
  write (your dependencies' scripts). `npm ci --ignore-scripts` is a reasonable
  hardening step in pipelines that don't need native builds.
- **Don't put impure work in `prepare`** — it runs on consumer installs for
  published packages, which surprises people.

## 5. Chaining and passing arguments

```json
"scripts": {
  "check": "npm run lint && npm run test",       // sequential, stops on failure
  "clean": "rimraf dist",
  "build": "npm run clean && tsc",
  "serve": "node src/index.js --port 3000"
}
```

```bash
npm run check                      # runs both, aborts if lint fails
npm run serve -- --port 4000       # args after `--` are appended to the command
```

Everything after `--` is passed through verbatim:

```json
"echoargs": "node -e \"console.log(process.argv.slice(1))\""
```

```bash
npm run echoargs -- --flag value
# → [ '--flag', 'value' ]
```

Without the `--`, npm tries to parse the flags itself — which is why
`npm run serve --port 4000` doesn't reliably do what you meant.

Shell chaining works, but on **Windows** the default shell is `cmd.exe`, where
`&&` works and `&`/single quotes do not:

```json
"bad":  "FOO=1 node app.js"        // ❌ not valid on cmd.exe
"good": "cross-env FOO=1 node app.js"
```

For anything more complex than `&&`, use a cross-platform runner
(`npm-run-all`, `concurrently`, `wireit`) or keep the logic in a `.js` file:

```json
"scripts": { "build": "node scripts/build.js" }
```

## 6. Environment variables inside scripts

npm injects a lot of context:

```
npm_lifecycle_event   the script name ('test', 'build', …)   ← verified
npm_package_name      from package.json                      ← verified
npm_package_version
npm_config_*          npm config values
INIT_CWD              the directory you ran npm from
```

```json
"scripts": {
  "whereami": "echo $npm_lifecycle_event in $INIT_CWD"
}
```

`npm_package_*` flattens nested fields as `_`-joined paths (e.g.
`npm_package_scripts_test`), which is handy and fragile — prefer reading
`package.json` directly in code.

## 7. Scripts and workspaces

```bash
npm run build --workspaces            # run in every workspace
npm run build -w packages/api         # one workspace
npm run test --workspaces --if-present
```

`--if-present` prevents failure when a workspace lacks the script — the standard
way to run "whatever exists".

## 8. Exit codes and CI

The script's exit code becomes `npm run`'s exit code, so CI fails correctly:

```json
"test": "vitest run"         // non-zero on failure → CI red
```

Traps:

```json
"bad": "prettier --check . | tee out.txt"     // ❌ pipe hides the exit code
"good": "set -o pipefail && prettier --check . | tee out.txt"
```

And anything that swallows failures:

```json
"sneaky": "eslint . || true"      // ❌ lint can never fail the build
```

## 9. Common practical sets

**Service**

```json
{
  "scripts": {
    "dev": "node --watch --env-file=.env src/index.js",
    "start": "node src/index.js",
    "test": "node --test",
    "lint": "eslint .",
    "migrate": "node scripts/migrate.js",
    "docker:build": "docker build -t my-service ."
  }
}
```

**Library**

```json
{
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "test": "vitest run",
    "typecheck": "tsc --noEmit",
    "prepublishOnly": "npm run build && npm test",
    "pack:check": "npm pack --dry-run"
  }
}
```

`prepublishOnly` is the one that stops you publishing an untested build.

## 10. When to stop using scripts

Scripts are a great place for one-liners and pipeline wiring. They are a bad place
for logic: no types, no real error handling, no cross-platform guarantees.

```json
"deploy": "node scripts/deploy.js"      // ✅ logic in JS, script is a handle
```

Rule: **if the command needs an `if`, write a `.js` file.** The script stays a
stable entry point that CI, Dockerfiles, and humans can all call.

## 11. Reference

```bash
npm run                  # list scripts
npm run <name>
npm run <name> -- <args> # pass args through
npm test                 # = npm run test
npm start                # = npm run start (defaults to `node server.js`)
npm run <name> --workspaces [--if-present]
npm run <name> -w <workspace>

# hooks
pre<name> / post<name>, prepare, prepublishOnly, prepack, postinstall

# env inside a script
npm_lifecycle_event  npm_package_name  npm_package_version  npm_config_*  INIT_CWD
# PATH already includes node_modules/.bin
```
