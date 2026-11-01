# `npm init` → `package.json` Explained

`package.json` is the manifest of a Node project. It declares the name, the entry
point, the dependencies, the scripts, and how the package may be imported. npm
reads it for everything; Node itself reads parts of it (`type`, `main`, `exports`)
at runtime.

## 1. Creating one

```bash
npm init            # interactive questionnaire
npm init -y         # accept all defaults
npm init --yes
npm init <initializer>     # e.g. npm init vite@latest  → runs create-vite
```

Verified output of `npm init -y`:

```json
{
  "name": "npmtest",
  "version": "1.0.0",
  "description": "",
  "main": "index.js",
  "scripts": {
    "test": "echo \"Error: no test specified\" && exit 1"
  },
  "keywords": [],
  "author": "",
  "license": "ISC"
}
```

`name` comes from the directory. `license: ISC` is npm's default (not MIT —
change it deliberately). The placeholder `test` script exists so `npm test` fails
loudly instead of silently passing.

`npm init <name>` is sugar for `npx create-<name>` — that's how
`npm init vite@latest`, `npm init next-app` work. Same thing as `npx
create-vite@latest`, and it's the standard scaffolding path for new projects.

## 2. The fields that actually matter

```json
{
  "name": "my-service",
  "version": "1.4.2",
  "private": true,
  "type": "module",

  "main": "./dist/index.cjs",
  "module": "./dist/index.mjs",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.mjs",
      "require": "./dist/index.cjs"
    },
    "./package.json": "./package.json"
  },
  "types": "./dist/index.d.ts",
  "bin": { "my-cli": "./bin/cli.js" },
  "files": ["dist", "bin", "README.md"],

  "scripts": {
    "start": "node src/index.js",
    "dev": "node --watch src/index.js",
    "build": "tsc",
    "test": "node --test"
  },

  "dependencies": { "express": "^4.18.2" },
  "devDependencies": { "typescript": "^5.6.0" },
  "peerDependencies": { "react": "^18 || ^19" },
  "engines": { "node": ">=20" },

  "packageManager": "npm@10.9.8",
  "license": "MIT",
  "repository": { "type": "git", "url": "git+https://github.com/me/repo.git" },
  "keywords": ["api", "service"]
}
```

### Identity

| Field | Notes |
|---|---|
| `name` | lowercase, URL-safe, ≤ 214 chars; scoped names are `@scope/name` |
| `version` | semver; must be bumped to publish again |
| `private` | `true` → **cannot be published**. Set it on applications. |
| `description` / `keywords` | used by registry search; meaningless if `private` |
| `license` | an SPDX identifier; `UNLICENSED` for closed code |
| `author` / `contributors` | string or `{ name, email, url }` |
| `repository` | lets `npm repo` work and links the registry page |

`"private": true` is the most valuable field on an application: it's the seatbelt
that stops a stray `npm publish` from shipping your service to the world.

### Entry points — `main`, `module`, `exports`, `types`

```json
"main": "./dist/index.cjs",          // what require() gets (CJS)
"module": "./dist/index.mjs",        // bundler hint for ESM (non-standard but widespread)
"types": "./dist/index.d.ts",        // TypeScript types (fallback)
"exports": { … }                     // the modern, authoritative map
```

`exports` **encapsulates** the package: once present, anything not listed cannot
be imported.

```json
"exports": {
  ".": {
    "types": "./dist/index.d.ts",
    "import": "./dist/index.mjs",
    "require": "./dist/index.cjs",
    "default": "./dist/index.cjs"
  },
  "./utils": "./dist/utils.mjs",
  "./package.json": "./package.json"
}
```

- Conditions are matched in order; `types` must come first, `default` last.
- Deep imports (`pkg/lib/internal.js`) become **impossible** unless listed —
  which is a feature (you can refactor internals) and a breaking change if you
  add `exports` to a package that previously allowed deep imports.
- Include `"./package.json": "./package.json"` — lots of tooling reads it.

### `type` — the module format switch

```json
"type": "module"     // .js files are ESM
"type": "commonjs"   // .js files are CJS (default)
```

This is the single most consequential field in the file, because it changes how
Node interprets every `.js` in the package. `.mjs` and `.cjs` override it per
file. See
[Node.js essentials: ES modules](../Foundations/05-nodejs-essentials/05-es-modules.md).

### Publishing surface

```json
"files": ["dist", "bin"]     // ALLOWLIST — everything else is excluded
"bin": { "my-cli": "./bin/cli.js" }
```

Without `files` (or a `.npmignore`), npm publishes everything not in
`.gitignore` — including tests, fixtures, and stray secrets. Always set `files`.

`bin` entries are what make a package executable: npm links them into
`node_modules/.bin`, which is why `npx my-cli` and `npm run` scripts can call
them. The file must start with `#!/usr/bin/env node` and be executable in git.

### `engines`

```json
"engines": { "node": ">=20.11", "npm": ">=10" }
```

Advisory by default — npm warns but installs. To enforce:

```bash
npm config set engine-strict true     # or in .npmrc
```

Use it when you rely on newer APIs (`import.meta.dirname`, `fs.glob`, native
`fetch` stability). Without it, a deploy onto an old runtime fails at runtime with
a confusing `TypeError`.

### `packageManager`

```json
"packageManager": "npm@10.9.8"
```

Pins the manager version for Corepack and tells teammates what to use. Pairs with
`engines`.

## 3. Editing package.json safely

Don't hand-edit JSON when a command exists — commands keep formatting and
validate fields:

```bash
npm pkg get name version                 # read
npm pkg set description="demo app"       # write
npm pkg set scripts.dev="node --watch src/index.js"
npm pkg set dependencies.express="^4.18.2"
npm pkg delete keywords
npm pkg fix                              # normalise names/paths
npm pkg get scripts --json
```

Verified: `npm pkg get description keywords` returns the current values as JSON.

Semver bumps + tags:

```bash
npm version patch        # 1.4.2 → 1.4.3, commits + tags in git
npm version minor        # 1.4.2 → 1.5.0
npm version major        # 1.4.2 → 2.0.0
npm version prerelease --preid=beta   # 1.4.2 → 1.4.3-beta.0
```

## 4. Adjacent files worth knowing

| File | Purpose |
|---|---|
| `package-lock.json` | exact dependency tree ([notes](./07-package-lock-json.md)) |
| `.npmrc` | per-project config: registry, `save-exact`, `engine-strict` |
| `.npmignore` | legacy publish exclusion (prefer `files`) |
| `.nvmrc` / `.node-version` | Node version for version managers |
| `node_modules/` | installed packages — **never committed** |
| `.npmrc` + `//registry:_authToken` | private registry auth (**never commit**) |

Common `.npmrc` for an application:

```ini
save-exact=true
engine-strict=true
fund=false
audit=true
```

`save-exact=true` makes `npm install x` write `1.4.2` instead of `^1.4.2` — a
legitimate choice for applications (libraries should use ranges).

## 5. Required reading: what NOT to put in git

```gitignore
node_modules/
npm-debug.log*
.npm/
*.tgz
.env
```

A committed `node_modules` is tens of thousands of files, platform-specific
binaries, and a merge-conflict generator. The lockfile is the correct artefact.

## 6. Minimal templates

**Application**

```json
{
  "name": "my-service",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "main": "src/index.js",
  "scripts": {
    "start": "node src/index.js",
    "dev": "node --watch --env-file=.env src/index.js",
    "test": "node --test"
  },
  "engines": { "node": ">=20" }
}
```

**Library**

```json
{
  "name": "@me/my-lib",
  "version": "0.1.0",
  "type": "module",
  "exports": {
    ".": { "types": "./dist/index.d.ts", "import": "./dist/index.mjs", "require": "./dist/index.cjs" },
    "./package.json": "./package.json"
  },
  "files": ["dist"],
  "sideEffects": false,
  "peerDependencies": { "react": ">=18" },
  "engines": { "node": ">=20" },
  "license": "MIT"
}
```

`"sideEffects": false` is a bundler hint enabling tree shaking for a package with
no import-time side effects.

## 7. Checklist

- [ ] `private: true` on anything that isn't published
- [ ] `type` set explicitly (`module` for new code)
- [ ] `exports` map with `types` → `import` → `require` → `default`
- [ ] `files` allowlist, checked with `npm pack`
- [ ] `engines.node` matching what you actually use
- [ ] Real `license`, not the default `ISC` by accident
- [ ] `scripts.start` / `dev` / `test` defined
- [ ] `.npmrc` with `engine-strict`/`save-exact` if the team agrees
- [ ] Lockfile committed, `node_modules` ignored
