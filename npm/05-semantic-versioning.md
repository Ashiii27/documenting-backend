# Semantic Versioning (`^`, `~`)

A version is `MAJOR.MINOR.PATCH`, and **semver is a promise about compatibility**:

```
1.4.2
│ │ └─ PATCH: bug fix, no API change        → safe to auto-upgrade
│ └─── MINOR: new features, backwards compatible → safe to auto-upgrade
└───── MAJOR: breaking change                → you must read the changelog
```

Prereleases add a suffix: `2.0.0-beta.1`, `1.4.0-rc.2`. Build metadata
(`1.4.2+build.7`) is ignored for comparison.

The promise only works if maintainers keep it — which is why a lockfile plus tests
is what actually protects you.

## 2. Ranges, and what they allow

This is the table to memorise. Every row was verified with npm's own `semver`
implementation:

| Range | Equivalent | `1.2.3` | `1.2.9` | `1.3.0` | `2.0.0` |
|---|---|---|---|---|---|
| `1.2.3` | exactly `1.2.3` | ✅ | ❌ | ❌ | ❌ |
| `^1.2.3` | `>=1.2.3 <2.0.0` | ✅ | ✅ | ✅ | ❌ |
| `~1.2.3` | `>=1.2.3 <1.3.0` | ✅ | ✅ | ❌ | ❌ |
| `1.2.x` | `>=1.2.0 <1.3.0` | ✅ | ✅ | ❌ | ❌ |
| `1.x` | `>=1.0.0 <2.0.0` | ✅ | ✅ | ✅ | ❌ |
| `*` | anything | ✅ | ✅ | ✅ | ✅ |
| `>=1.2.0 <2.0.0` | explicit range | ✅ | ✅ | ✅ | ❌ |

```js
semver.validRange('^1.2.3')   // '>=1.2.3 <2.0.0-0'
semver.validRange('~1.2.3')   // '>=1.2.3 <1.3.0-0'
```

Mnemonic: **caret = "same major", tilde = "same minor".**

```json
"lodash":  "^4.17.21"    // any 4.x  ≥ 4.17.21      ← default npm behaviour
"express": "~4.18.2"     // any 4.18.x ≥ 4.18.2
"pg":      "8.13.0"      // exactly 8.13.0           (--save-exact)
"react":   "^18 || ^19"  // OR ranges
"node":    ">=20"        // open-ended
```

## 3. The 0.x trap

**Before 1.0.0, semver says anything can break.** npm's caret implements that
literally, which surprises almost everyone:

```
^0.2.3   →  >=0.2.3 <0.3.0        (verified)
^0.0.3   →  >=0.0.3 <0.0.4        (verified — effectively pinned!)
```

| Range | Allows |
|---|---|
| `^1.2.3` | `1.x.x` — minor + patch upgrades |
| `^0.2.3` | `0.2.x` — **patch only** |
| `^0.0.3` | `0.0.3` — **nothing** |

So on a `0.x` package, `^` gives you almost no upgrade room, and `~` is nearly
identical. If you want minor bumps on a 0.x package, be explicit:

```json
"lib": ">=0.2.3 <0.4.0"
```

The flip side: while maintainers are on 0.x, **assume every minor bump can
break**. Read the changelog.

## 4. Prereleases are opt-in

```
1.3.0-beta  satisfies  ^1.2.3   →  false
1.3.0-beta  satisfies  ^1.2.3   →  true   (with includePrerelease)
```

A prerelease version is **not** matched by a normal range, even if it's
numerically inside it. You must ask for it:

```json
"next": "2.0.0-rc.1"
"next": "^2.0.0-rc.1"        // allows 2.0.0-rc.2 and the final 2.0.0
```

That second form is the useful one: it lets the candidate series upgrade while
still excluding other majors.

## 5. dist-tags are not versions

```bash
npm install react@latest     # a dist-tag
npm install react@next       # another dist-tag
npm view react dist-tags
```

`latest` is a **label pointing at a version**, not a range. Verified:

```
semver.satisfies('2.0.0', 'latest')   →  false
```

So `"react": "latest"` in `package.json` is legal-but-awful: it bypasses semver
entirely, and the lockfile is the only thing keeping it stable. Write a real
range, or pin exactly.

Publishing side:

```bash
npm version prerelease --preid=beta
npm publish --tag beta            # does NOT move `latest`
npm dist-tag ls my-pkg
npm dist-tag add my-pkg@1.4.0 latest
```

`npm publish` without `--tag` moves `latest` — the classic way to accidentally
release an RC to everyone.

## 6. Range vs lockfile — the part that actually decides

Two different questions:

```
package.json   "express": "^4.18.2"     what I'm willing to accept
package-lock.json  "version": "4.21.1"  what was actually resolved
```

Consequences:

- **A fresh `npm install` respects the lockfile**, so `^` doesn't cause surprise
  upgrades in a repo with a committed lock.
- **Deleting the lockfile = re-resolving every range** → the tree can jump
  arbitrarily far within those ranges.
- **`npm ci` refuses to resolve.** It installs the lock exactly and errors if
  `package.json` and the lock disagree.
- **`npm update`** moves everything to the highest version allowed by the ranges
  and rewrites the lock.

To upgrade deliberately:

```bash
npm outdated                    # current / wanted / latest
npm update express              # within the range
npm install express@latest      # beyond the range — edits package.json
npm install express@4.21.1 --save-exact
```

`npm outdated` output is the important bit: **"wanted"** is what your range
allows, **"latest"** is what exists. A big gap between them means your range is
stale by choice.

## 7. Choosing a policy

| Context | Recommendation |
|---|---|
| Application, most deps | `^` (npm default) + committed lockfile |
| Application, critical deps (db driver, auth, framework) | `~` or exact, deliberate upgrades |
| Library | `^` for deps; **wide** ranges for peers (`>=18`) |
| Anything with a `0.x` version | read the changelog every bump; ranges buy little |
| CI / Docker | `npm ci` — exact, from the lock |

`save-exact` for teams that want zero drift:

```ini
# .npmrc
save-exact=true
```

The trade-off is real: you get total reproducibility, and you also get no security
patches until someone bumps versions manually. Committed lockfiles + `npm audit`
usually give you the same safety with less churn.

## 8. Bumping your own version

```bash
npm version patch                    # 1.4.2 → 1.4.3
npm version minor                    # 1.4.2 → 1.5.0
npm version major                    # 1.4.2 → 2.0.0
npm version prerelease --preid=beta  # 1.4.2 → 1.4.3-beta.0
npm version 1.4.2 --no-git-tag-version
```

By default these also create a git commit and tag `v1.4.2` (in a git repo). Tags
are what let you later say "the code at 1.4.2 was exactly this".

In CI, set `git-tag-version=false` or use `--no-git-tag-version` — otherwise the
release job fails on a detached HEAD.

## 9. Cheat sheet

```
MAJOR.MINOR.PATCH

^1.2.3  → >=1.2.3 <2.0.0      same major
~1.2.3  → >=1.2.3 <1.3.0      same minor
1.2.x   → >=1.2.0 <1.3.0
1.x     → >=1.0.0 <2.0.0
1.2.3   → exactly that

^0.2.3  → >=0.2.3 <0.3.0      patch only!
^0.0.3  → exactly 0.0.3

prereleases are excluded unless the range mentions one
latest/next are dist-tags, not ranges

npm outdated / npm update / npm install pkg@latest
npm version patch|minor|major
```
