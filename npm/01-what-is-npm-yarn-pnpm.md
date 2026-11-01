# What is npm / yarn / pnpm

## 1. Three things called "npm"

The word covers the registry, the CLI, and the company. Being precise about which
one you mean clears up a lot:

| Thing | What it is |
|---|---|
| **The registry** | `https://registry.npmjs.org` — a giant database of published packages and their tarballs |
| **The CLI** | the `npm` command, bundled with Node |
| **npm, Inc.** | the company that runs the registry (owned by GitHub since 2020) |

A **package manager** does four jobs: resolve a dependency graph, download and
unpack tarballs, link binaries, and record exactly what it resolved (the lockfile).

## 2. What a package actually is

A package is a folder with a `package.json` plus some files, published as a
tarball. When you `npm publish`, npm tars the folder (respecting the `files`
field), computes an integrity hash, and uploads it.

```bash
npm pack              # build the tarball locally — exactly what would be published
tar -tzf my-pkg-1.0.0.tgz   # what's inside it
```

That's worth doing before your first publish: it shows precisely which files leak
out, and which are missing.

The **registry** is just an HTTP API over that idea:

```
GET /express                  → metadata: versions, dist-tags, tarball URLs
GET /express/-/express-4.18.2.tgz   → the tarball
```

You can point npm at a different one (a corporate proxy, a private registry, a
local cache):

```bash
npm config set registry https://registry.example.com/
# or per-project, in .npmrc
```

## 3. The three package managers

### npm

Bundled with Node, so it's always there. Layout:

```
node_modules/
├── express/            ← direct dep
├── ms/                 ← transitive dep, HOISTED to the top level
└── .package-lock.json  ← npm's internal view
```

**Hoisting** is the key design point: npm flattens the tree as much as it can so
that `require('ms')` works from anywhere. The cost is that unrelated code can
`require` a package it never declared ("ghost" or "phantom" dependencies) — it
happens to be there.

### yarn

Two completely different tools share the name:

| | Yarn 1 ("classic") | Yarn 2+ ("berry") |
|---|---|---|
| `node_modules` | yes, flat like npm | optional — **PnP** by default (no `node_modules`) |
| Lockfile | `yarn.lock` (v1 format) | `yarn.lock` (v2+ format, YAML) |
| Install speed | fast for its time | fast, with a real cache |
| Plug'n'Play | ❌ | ✅ resolves from a `.pnp.cjs` map, no disk unpacking |

PnP eliminates the "phantom dependency" problem and speeds up installs, at the
cost of editor/tooling support — which is why many projects stay on
`nodeLinker: node-modules`.

Yarn's historical advantages (lockfile correctness, speed, workspaces) have
largely been matched by npm 7+. Its remaining draws are PnP, stricter installs,
and Berry's plugin system.

### pnpm

The design that differs most, in a good way:

```
~/.local/share/pnpm/store/v3/     ← ONE global content-addressable store
project/node_modules/.pnpm/       ← real package dirs, hard-linked from the store
project/node_modules/express      → symlink into .pnpm/
```

- **Hard links**, not copies: 20 projects using `lodash` share one copy on disk.
- **Strict by default**: `node_modules` only contains what you declared, so
  importing an undeclared package fails immediately — which surfaces bugs npm
  hides.
- **Fast CI**: `pnpm install --frozen-lockfile` with a store cache is typically
  the quickest of the three.

The costs: symlinks confuse some tooling (older bundlers, some native modules),
and the layout is unfamiliar when debugging.

## 4. Side-by-side

| | npm | yarn 1 | yarn berry | pnpm |
|---|---|---|---|---|
| Ships with Node | ✅ | ❌ | ❌ | ❌ |
| Lockfile | `package-lock.json` | `yarn.lock` | `yarn.lock` | `pnpm-lock.yaml` |
| Layout | flat `node_modules` | flat `node_modules` | PnP or `node_modules` | symlinked store |
| Phantom deps possible | ✅ | ✅ | ❌ (PnP) | ❌ |
| Disk usage | per project | per project | per project (zip cache) | **shared store** |
| Speed | good | good | good | best on repeat installs |
| Monorepos | workspaces | workspaces | workspaces | workspaces (strongest) |
| Strictness | low | low | high | high |

"Best" is contextual. The real rules:

1. **One manager per repo.** A mix of `package-lock.json` and `yarn.lock` means
   two sources of truth and nobody knows which is correct.
2. **The lockfile decides.** Whichever lockfile is committed is the manager in use.
3. **Don't switch casually.** A switch rewrites the lockfile, so every dependency
   may shift patch versions at once — a change best made in an isolated PR.

Declare it so tooling and humans stay honest:

```json
// package.json
{ "packageManager": "pnpm@9.12.0" }
```

```bash
corepack enable          # ships with Node; makes `pnpm`/`yarn` respect that field
```

## 5. How resolution actually happens

For each dependency, the resolver:

1. reads the **range** from `package.json` (`^4.18.0`);
2. asks the registry (or its cache) for versions matching it;
3. picks the highest matching version not excluded by the lockfile;
4. records the exact version + tarball URL + integrity hash in the lockfile;
5. downloads, unpacks into `node_modules`, and links `bin` entries into
   `node_modules/.bin`.

Two consequences worth internalising:

- **`package.json` ranges are not what gets installed** once a lockfile exists.
  The lockfile wins. That's the point.
- **Transitive dependencies are someone else's ranges.** You don't control them —
  which is why lockfiles plus `npm audit` are your only grip on the tree.

```bash
npm ls express           # where does express come from
npm explain ms           # why is this version here
npm view express versions --json | tail -5   # what exists upstream
```

## 6. Security posture

Every install runs code: `postinstall` scripts, plus whatever the package does at
runtime. Practical rules:

```bash
npm audit                  # known vulnerabilities in your tree
npm audit fix              # bump within ranges (safe-ish)
npm outdated               # what's behind
npm ci --ignore-scripts    # install without running any lifecycle script
```

- **`--ignore-scripts`** in CI/comments-of-doubt is a strong mitigation against
  malicious postinstall scripts (a real supply-chain attack vector).
- **`npm ci` respects the lockfile's `integrity`**, so a tampered tarball fails.
- **Typosquatting is real**: `crossenv` vs `cross-env`, `event-stream` incidents.
  Check the package you're adding actually exists and is the one you meant.
- **Pin what you can** in CI images; prefer `npm ci` over `npm install`.

## 7. Which should you use?

- **Default / learning / small projects:** npm. Zero setup, always present.
- **Large monorepo:** pnpm or yarn workspaces — better linking, stricter trees.
- **Existing project:** whatever its lockfile says. Don't be the person who
  converts it.
- **CI:** whichever you chose locally, with `ci`/`frozen-lockfile`/`immutable`.

## 8. Summary

- npm = registry + CLI; packages are tarballs with a `package.json`.
- npm hoists a flat tree; pnpm uses a symlinked global store; yarn berry can skip
  `node_modules` entirely.
- Lockfile discipline > package manager choice. One manager, one lockfile,
  committed.
- `npm ci` for reproducibility; `npm audit` + `--ignore-scripts` for supply chain.
