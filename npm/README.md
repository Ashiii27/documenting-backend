# npm (Node Package Manager)

Everything about getting code *into* a Node project: the registry, `package.json`,
installing, version ranges, scripts, the lockfile, and `npx`.

> Curriculum topic 8. The folder holds the notes directly (this whole folder *is*
> the topic), rather than nesting a numbered topic folder inside it.

## Contents

1. [What is npm / yarn / pnpm](./01-what-is-npm-yarn-pnpm.md) — the registry, the
   CLI, and which package manager to pick.
2. [`npm init` → `package.json`](./02-npm-init-package-json.md) — every field that
   matters, including `type`, `exports`, `files`, `engines`.
3. [Installing packages](./03-installing-packages.md) — local vs global, install
   sources, and the commands you'll use weekly.
4. [dependencies vs devDependencies](./04-dependencies-vs-devdependencies.md) —
   plus peer/optional deps and how production installs break.
5. [Semantic versioning](./05-semantic-versioning.md) — `^`, `~`, and the 0.x
   trap.
6. [npm scripts](./06-npm-scripts.md) — `start`, `dev`, lifecycle hooks, passing
   args.
7. [`package-lock.json`](./07-package-lock-json.md) — why it matters and how
   `npm ci` differs.
8. [`npx`](./08-npx.md) — running binaries without a global install.

## The mental model

```
package.json     "what I want"        human-edited, loose version RANGES
package-lock.json "what I got"        machine-generated, EXACT versions + hashes
node_modules/    "the actual files"   disposable, never committed
```

Three files, three audiences:

| File | Commit it? | Edited by | Contains |
|---|---|---|---|
| `package.json` | ✅ | you | deps as **ranges** (`^1.2.3`), scripts, metadata |
| `package-lock.json` | ✅ (apps) | npm | every transitive dep at an **exact** version + integrity hash |
| `node_modules/` | ❌ | npm | the unpacked packages |

The single most useful habit: **`package.json` says "any 1.x", the lockfile says
"exactly 1.4.2, sha512-…".** That's how two developers and CI end up with
identical trees.

## The commands worth memorising

```bash
npm init -y                     # create package.json
npm install                     # install everything from package.json (+ lock)
npm ci                          # clean, exact, reproducible install (CI)
npm install express             # add a runtime dependency
npm install -D vitest           # add a dev dependency
npm uninstall express           # remove it
npm ls                          # what's installed (top level)
npm outdated                    # what's behind
npm update                      # bump within the allowed ranges
npm run build                   # run a script
npm run                         # list available scripts
npx some-cli                    # run a binary without installing globally
```

## The five things that cause the most pain

1. **`node_modules` in git.** It's regenerable, huge, and platform-specific. Commit the lockfile instead.
2. **No lockfile in CI.** `npm install` in CI resolves ranges fresh, so the build isn't reproducible. Use `npm ci`.
3. **Runtime deps in `devDependencies`.** `npm ci --omit=dev` in production then fails at startup with `MODULE_NOT_FOUND`.
4. **`^` on a 0.x package.** `^0.2.3` allows only `0.2.x` — not `0.3.0`. See [semver](./05-semantic-versioning.md).
5. **`sudo npm install -g`.** It breaks file ownership and hides the real problem. Use a version manager, or `npx`.

## Glossary, quickly

| Term | Meaning |
|---|---|
| **registry** | the server holding packages (default `https://registry.npmjs.org`) |
| **package** | a folder with a `package.json`, published as a tarball |
| **module** | any file you can `require`/`import` — not necessarily a package |
| **dependency** | a package your code needs at runtime |
| **devDependency** | a package needed only to build/test |
| **transitive dependency** | a dependency of a dependency |
| **lockfile** | the exact resolved tree |
| **dist-tag** | a named pointer like `latest`, `next`, `beta` |
| **semver** | the version scheme (`major.minor.patch`) |
| **workspace** | a local package inside a monorepo |

## Environment used

`npm 10.9.8` / `Node v22.22.3`. Quoted command output is real, including the
`npm ci` failure when `package.json` is ahead of the lockfile.
