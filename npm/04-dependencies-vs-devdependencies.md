# dependencies vs devDependencies

`package.json` has **five** dependency fields. Putting a package in the wrong one
is the most common cause of "works locally, crashes in production".

## 1. The five fields

| Field | Needed at | Installed by `npm ci` | Installed by `npm ci --omit=dev` |
|---|---|---|---|
| `dependencies` | **runtime** | ✅ | ✅ |
| `devDependencies` | build / test / lint only | ✅ | ❌ |
| `peerDependencies` | provided by the **consumer** | resolved + checked | ✅ (checked) |
| `optionalDependencies` | runtime, might fail | ✅ (failures tolerated) | ✅ |
| `bundledDependencies` | shipped inside your tarball | from the tarball | from the tarball |

## 2. `dependencies` — code that runs in production

Anything your application `require`s/`import`s **while serving traffic**:

```json
"dependencies": {
  "express": "^4.18.2",
  "pg": "^8.13.0",
  "zod": "^3.23.8"
}
```

```bash
npm install express            # default → dependencies
npm install express -P         # --save-prod (explicit)
```

Ask: *"if this package were missing, would the running app break?"* If yes →
`dependencies`.

## 3. `devDependencies` — tooling that builds and tests

```json
"devDependencies": {
  "typescript": "^5.6.0",
  "vitest": "^2.1.0",
  "eslint": "^9.12.0",
  "nodemon": "^3.1.0"
}
```

```bash
npm install -D vitest
npm install --save-dev vitest
```

These are installed during development and CI, but **not** in a production image.
Nothing at runtime should reference them.

### The classic production failure

```json
// ❌ wrong
"dependencies": { "express": "^4.18.2" },
"devDependencies": { "dotenv": "^16.4.5", "helmet": "^7.1.0" }
```

```dockerfile
RUN npm ci --omit=dev
```

```js
require('dotenv').config();
// Error: Cannot find module 'dotenv'
```

The fix is one line in `package.json` — but the symptom (a crash *only* in the
production image) sends people looking in entirely the wrong place. It's worth a
CI check that builds the production install and starts the app once.

Note that `NODE_ENV=production` also causes `npm install` to omit dev
dependencies. Verified in a clean project:

```
$ NODE_ENV=production npm install
node_modules/ → ms          (devDependency is-number absent)

$ npm install --omit=dev
node_modules/ → ms
```

That implicit behaviour is why some old Dockerfiles "worked" without
`--omit=dev` — and why a `NODE_ENV` typo can silently change what gets installed.

## 4. `peerDependencies` — the plugin contract

A package that *needs the host project to provide* something:

```json
// eslint-plugin-foo/package.json
"peerDependencies": {
  "eslint": ">=8"
}
```

Meaning: "I plug into ESLint, but I don't ship it — you must have a compatible
one." This is how plugins share a single instance of their host (two copies of
React or ESLint break in subtle ways).

History and behaviour:

- **npm 3–6**: peers were only warned about; you installed them yourself.
- **npm 7+**: peers are **installed automatically** if missing, and conflicts
  raise `ERESOLVE`.

```
npm error ERESOLVE could not resolve
npm error While resolving: my-app@1.0.0
npm error Found: react@17.0.2
npm error Could not resolve dependency:
npm error peer react@"^18.0.0" from react-dom@18.2.0
```

Fixes, in order of correctness:

1. **Align the versions.** Upgrade React, or use a plugin that supports your version.
2. **`--legacy-peer-deps`** — installs as npm 6 did (ignores peers). Masks the
   problem; may produce a broken tree.
3. **`--force`** — even more permissive. Last resort, and document *why*.

`peerDependenciesMeta` marks a peer as optional:

```json
"peerDependencies": { "canvas": "^2.0.0" },
"peerDependenciesMeta": { "canvas": { "optional": true } }
```

## 5. `optionalDependencies` — nice to have

```bash
npm install --save-optional fsevents
```

If the install fails (unsupported platform, missing compiler), npm continues. The
canonical example is `fsevents` (macOS-only file watching):

```js
try {
  const fsevents = require('fsevents');      // may not exist on Linux
} catch {
  // fall back to polling
}
```

Use for genuine platform- or feature-specific extras — never for something the
app requires.

## 6. `overrides` — force a version anywhere in the tree

When a transitive dependency has a CVE fix you can't reach otherwise:

```json
"overrides": {
  "ms": "2.1.3",
  "some-parent": {
    "vulnerable-child": "^2.0.0"
  }
}
```

Verified behaviour, including a trap:

```
# transitive override (debug → ms declared ^2.1.3) — WORKS
"dependencies": { "debug": "^4.3.4" },
"overrides":    { "ms": "2.1.1" }
→ installed ms: 2.1.1   (debug still declares ^2.1.3)

# direct dependency + mismatched override — FAILS
"dependencies": { "ms": "^2.1.0" },
"overrides":    { "ms": "2.1.1" }
→ npm error code EOVERRIDE
  npm error Override for ms@^2.1.0 conflicts with direct dependency

# fix: make the direct spec match the override
"dependencies": { "ms": "2.1.1" },
"overrides":    { "ms": "2.1.1" }        → ✅ installs 2.1.1
```

So: overrides are for **transitive** deps. For a direct dep, change the direct
version instead. Also note overrides are a temporary measure — remove them once
the upstream package publishes its own fix, or they silently pin you to an old
version forever.

## 7. Installing subsets

```bash
npm ci --omit=dev              # production: dependencies + optional
npm ci --omit=optional
npm ci --omit=peer
npm install --include=dev      # force dev deps in (e.g. NODE_ENV=production CI)
npm ls --omit=dev              # tree as production sees it
```

`npm ls --omit=dev` after a normal install is a good pre-deploy check: it shows
what production would actually have.

## 8. Decision guide

```
Does the code run when the server handles a request?
├─ Yes → dependencies
└─ No
   ├─ Only for building/testing/linting → devDependencies
   ├─ It's a plugin that needs a host package → peerDependencies
   ├─ It's an optional/platform-specific extra → optionalDependencies
   └─ It must be inside my published tarball → bundledDependencies
```

Rules of thumb:

- **Applications**: be generous with `devDependencies` (build tools, test
  runners, type definitions) and keep `dependencies` minimal — every one is
  attack surface and image size.
- **Libraries**: `dependencies` are installed by consumers, so keep them few and
  stable. Anything the *consumer* must also have (React, a driver) belongs in
  `peerDependencies`.
- **`@types/*` packages are always `devDependencies`** — they exist at compile
  time only.
- **Test and lint tooling never goes in `dependencies`**, even if CI runs it.
  CI does a full install.

## 9. Reference

```json
{
  "dependencies":            { "runtime":  "^1.0.0" },
  "devDependencies":         { "build":    "^1.0.0" },
  "peerDependencies":        { "host":     "^18.0.0" },
  "peerDependenciesMeta":    { "host":     { "optional": false } },
  "optionalDependencies":    { "platform": "^1.0.0" },
  "overrides":               { "transitive": "1.2.3" }
}
```

```bash
npm i pkg / -D / -O / -P      add to a field
npm ci --omit=dev             production install
npm ls --omit=dev             production view
npm explain pkg               why is this here
```
