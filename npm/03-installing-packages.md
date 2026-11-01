# Installing Packages (Local vs Global)

## 1. Local installs — the default, and almost always what you want

```bash
npm install express           # add to dependencies
npm install --save-dev vitest  # add to devDependencies
npm install                   # install everything already declared
```

What happens:

1. `package.json` gets the dependency with a range (`"express": "^4.18.2"` —
   verified: `npm install ms@2.1.3` wrote `"ms": "^2.1.3"`).
2. Packages are unpacked into `./node_modules`.
3. Executables are linked into `./node_modules/.bin`.
4. `package-lock.json` records the exact resolved tree.
5. `postinstall` scripts in the installed packages may run.

The key property: **`node_modules` is resolved relative to your project**, so
`require('express')` works from any file in it, and nothing is shared with other
projects.

### Install forms

```bash
npm install lodash@4.17.21        # exact version
npm install lodash@^4.0.0         # a range
npm install lodash@latest         # a dist-tag
npm install lodash@next           # another dist-tag (prerelease line)
npm install github:user/repo      # git
npm install github:user/repo#v1.2.0
npm install https://example.com/pkg.tgz   # a tarball URL
npm install ./local-folder        # a local path (symlinked with npm 7+? — see npm link)
npm install ../my-lib             # a sibling project
npm install --save-exact lodash   # write "4.17.21" instead of "^4.17.21"
```

Flags worth knowing:

| Flag | Effect |
|---|---|
| `-D` / `--save-dev` | devDependencies |
| `-O` / `--save-optional` | optionalDependencies |
| `-E` / `--save-exact` | exact version, no `^` |
| `-g` / `--global` | global prefix (see §2) |
| `--omit=dev` | skip devDependencies (production installs) |
| `--no-save` | install without touching `package.json` |
| `--ignore-scripts` | don't run lifecycle scripts (supply-chain safety) |
| `--dry-run` | show what would happen |
| `--force` / `--legacy-peer-deps` | escape hatches; understand before using |

## 2. Global installs — the exception

```bash
npm install -g npm-check-updates
npm root -g             # /usr/local/lib/node_modules   (verified)
npm ls -g --depth=0     # what's installed globally
npm uninstall -g <pkg>
```

A global install places a package in a **shared, system-wide** prefix and its
binaries in `.../bin` (already on `PATH`). It is **not** importable from your
project — `require('npm-check-updates')` still fails.

Use a global install only for **long-lived CLI tools you use outside any project**:

```
✅ eslint (arguably), pm2, npm-check-updates, vercel, serve
❌ express, lodash, typescript (use the local version — version drift breaks builds)
```

### Why global installs are a trap

- **Version drift.** Two projects need different `typescript` versions; one global
  one can't serve both. Local devDependencies fix this.
- **Not reproducible.** A new teammate's global toolchain isn't in any file. CI
  certainly won't have it.
- **Permissions.** `sudo npm install -g` writes root-owned files into a shared
  prefix, and later non-root installs fail with `EACCES`. Then people
  `sudo` more, and the mess grows.
- **Not portable to CI.** Anything your build needs must be in `package.json`.

**The modern answer for "I just need to run a tool once" is `npx`**
([notes](./08-npx.md)) — it downloads to a cache, runs it, and leaves your
machine alone. For a tool a project needs, add it as a **devDependency** and run
it via a script (which puts `node_modules/.bin` on `PATH` automatically).

### If you must install globally

```bash
# point the global prefix at a user-writable location, once
npm config set prefix ~/.npm-global
export PATH="$HOME/.npm-global/bin:$PATH"

# check for the classic permissions error
npm install -g pm2
# npm error code EACCES ... mkdir '/usr/local/lib/node_modules/pm2'
```

`EACCES` during `-g` means "you're using a system Node without permission" — the
right fix is a version manager (nvm/fnm/volta), not `sudo`.

## 3. `npm install` vs `npm ci` — pick deliberately

| | `npm install` | `npm ci` |
|---|---|---|
| Reads | `package.json` **and** lockfile | **only** the lockfile |
| `node_modules` | updated in place | **deleted first** (clean) |
| Version ranges | may update the lockfile | must already match, else fails |
| Speed | slower | faster (no resolution) |
| Use in | development | **CI, Docker, production** |

`npm ci` with a stale lockfile is a hard error — verified:

```
npm error code EUSAGE
npm error `npm ci` can only install packages when your package.json and
package-lock.json or npm-shrinkwrap.json are in sync. Please update your lock
file with `npm install` before continuing.
npm error Missing: lodash@4.18.1 from lock file
```

Exit code `1`. That's the behaviour you want in a pipeline: fail loudly instead
of silently installing a different tree than the one you tested.

## 4. Inspecting and maintaining the tree

```bash
npm ls                    # top-level tree
npm ls --all              # full tree (can be huge)
npm ls express            # where is express, which versions
npm explain ms            # WHY is this package here (verified format below)
npm outdated              # declared vs installed vs latest
npm update                # move within ranges, update lockfile
npm dedupe                # collapse duplicate versions where possible
npm prune                 # remove packages not in package.json
npm rebuild               # re-run install for native modules (after Node upgrade)
npm audit                 # vulnerabilities
npm cache verify          # check the local cache
```

Verified `npm why`:

```
is-number@7.0.0 dev
node_modules/is-number
  dev is-number@"^7.0.0" from the root project
```

That output answers the only question that matters when a version looks wrong:
*who asked for it?*

Also useful: `npm outdated` prints `current / wanted / latest` — and "wanted" is
the version your range allows, which is often **not** the latest. That's the
difference between `npm update` (moves to `wanted`) and changing `package.json`
(moves to `latest`).

## 5. Native modules

Packages with C++ code (`sharp`, `better-sqlite3`, `bcrypt`) compile or download a
prebuilt binary for your platform + Node ABI.

Symptoms of a mismatch:

```
Error: The module '…/bcrypt.node' was compiled against a different Node.js
version using NODE_MODULE_VERSION 127. This version of Node.js requires
NODE_MODULE_VERSION 115.
```

Fixes, in order:

```bash
npm rebuild                  # after switching Node versions
rm -rf node_modules && npm ci
```

Preventions: pin Node (`engines` + `.nvmrc`), use the same Node major in CI and
production, and prefer prebuilt binaries (`sharp` ships them for common
platforms).

Cross-platform note: `node_modules` built on macOS **cannot** be copied into a
Linux container. That's one more reason it's not committed — build it inside the
target image.

## 6. Docker / CI patterns

```dockerfile
# Copy only manifests first → layer cache survives source changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY . .
CMD ["node", "src/index.js"]
```

Why this order matters: `npm ci` is the slow step, and Docker caches a layer until
its inputs change. Changing `src/` shouldn't reinstall dependencies.

```yaml
# CI
- run: npm ci
- run: npm test
- run: npm run build
```

Never `npm install` in CI — it can mutate the lockfile and mask a broken commit.

Multi-stage builds keep devDependencies out of the final image:

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
CMD ["node", "dist/index.js"]
```

## 7. Monorepo installs

```bash
npm workspaces                 # package.json: "workspaces": ["packages/*"]
npm install                    # installs all workspaces, hoisted
npm install -w packages/api express    # add a dep to one workspace
npm run build --workspaces
npm test -w packages/api
```

Hoisting means most dependencies land in the **root** `node_modules`. That's why
one workspace can accidentally use another's dependency — a phantom dependency
that `pnpm` would catch and npm won't.

## 8. Troubleshooting table

| Symptom | Cause | Fix |
|---|---|---|
| `EACCES` on `-g` install | system-owned prefix | use a version manager; don't `sudo` |
| `ERESOLVE could not resolve` | peer dependency conflict | align versions; `--legacy-peer-deps` only as a last resort |
| `MODULE_NOT_FOUND` in prod | dep in `devDependencies` | move it to `dependencies` |
| `npm ci` fails: lock out of sync | edited `package.json` by hand | run `npm install`, commit the lock |
| installs are absurdly slow | no cache, or a registry proxy | `npm cache verify`, check the registry |
| `NODE_MODULE_VERSION` mismatch | Node changed under native modules | `npm rebuild` |
| two copies of React | nested duplicates | `npm dedupe`, or align ranges |

## 9. Reference

```bash
# day to day
npm install [pkg][@range] [-D|-E|-O|-g]
npm uninstall pkg
npm ci
npm ls / npm ls --all / npm explain pkg
npm outdated / npm update / npm dedupe / npm prune / npm rebuild
npm audit [fix]
npm cache verify

# global specifics
npm root -g
npm ls -g --depth=0

# flags that matter
--omit=dev   --ignore-scripts   --dry-run
-D -E -O -g  --no-save
```
