# `package-lock.json` (why it matters)

`package.json` says *"any 4.x"*. `package-lock.json` says *"exactly 4.21.1,
downloaded from this URL, with this SHA-512 hash, and here is the entire tree
including the 48 transitive packages."*

It is the difference between a reproducible build and a lottery.

## 1. What it contains

Verified header of a real, freshly generated lockfile (npm 10):

```json
{
  "name": "npmtest",
  "version": "1.0.0",
  "lockfileVersion": 3,
  "requires": true,
  "packages": {
    "": {
      "name": "npmtest",
      "version": "1.0.0",
      "license": "ISC",
      "dependencies": { "ms": "^2.1.3" },
      "devDependencies": { "is-number": "^7.0.0" }
    },
    "node_modules/is-number": {
      "version": "7.0.0",
      "resolved": "https://registry.npmjs.org/is-number/-/is-number-7.0.0.tgz",
      "integrity": "sha512-41Cifkg6e8TylSpdtTpeLVMqvSBEVzTttHvERD741+pnZ8ANv0004MRL43QKPDlK9cGvNp6NZWZUBlbGXYxxng==",
      "dev": true,
      "license": "MIT",
      "engines": { "node": ">=0.12.0" }
    }
  }
}
```

Field by field:

| Field | Meaning |
|---|---|
| `lockfileVersion` | format version; **3** since npm 7+ (npm 6 wrote 1, npm 7–8 wrote 2) |
| `packages` | every directory in `node_modules`, keyed by path (`""` = the root project) |
| `version` | the **exact** resolved version |
| `resolved` | the tarball URL that was actually used |
| `integrity` | SHA-512 (Subresource Integrity) of the tarball |
| `dev` / `optional` / `peer` | flags so `--omit=dev` can prune correctly |
| `dependencies` (per entry) | that package's own resolved requirements |
| `funding`, `license`, `engines` | metadata for audit/licence tooling |

The **`resolved` + `integrity` pair is the security story**: npm verifies the hash
before unpacking, so a compromised registry or a man-in-the-middle serving a
different tarball fails the install.

## 2. Why it matters — five concrete reasons

**1. Reproducibility.** Without a lockfile, `npm install` on a fresh clone
resolves every `^` range to *the newest matching version that day*. Two
developers on the same commit can get different trees; yesterday's green CI can
fail today with no code change.

**2. Security and supply chain.** Exact versions plus hashes mean a package you
audited stays the package you install. It also makes `npm audit` meaningful —
you're auditing what you'll ship, not a hypothetical resolution.

**3. Debugging.** "It works on my machine" usually means a different transitive
tree. With a lockfile, `git diff package-lock.json` shows exactly what changed.

**4. Review.** It's ugly, but a lockfile diff in a PR tells you precisely which
packages moved — including transitive ones you never named. Review it (skim it);
don't skip it.

**5. Install speed.** npm can skip resolution entirely and install the recorded
tree, which is why `npm ci` is much faster than `npm install`.

## 3. `npm ci` vs `npm install`

| | `npm install` | `npm ci` |
|---|---|---|
| Input | `package.json` + lockfile (may **update** the lock) | lockfile **only** |
| `node_modules` | reused and adjusted | **deleted first** |
| Range resolution | yes | none |
| Lockfile out of sync | fixed silently | **hard error** |
| Speed | slower | faster |
| Writes lockfile | possibly | never |

`npm ci` fails loudly when the manifest has moved ahead of the lock. Verified:

```
$ npm ci
npm error code EUSAGE
npm error `npm ci` can only install packages when your package.json and
package-lock.json or npm-shrinkwrap.json are in sync. Please update your lock
file with `npm install` before continuing.
npm error Missing: lodash@4.18.1 from lock file
$ echo $?
1
```

That is exactly what a pipeline should do: refuse to build something different
from what was tested.

```bash
# the workflow
git pull
npm ci            # in CI and Docker
npm install       # locally, when you're changing dependencies
```

Rules:

- **Never use `npm install` in CI.** It can mutate the lock and mask a stale one.
- **Commit the lockfile after every dependency change**, in the same commit.
- **Never hand-edit it.** npm rewrites it; your edit will be blown away or worse.

## 4. The classic lockfile incidents

**(a) Merge conflicts.** Both branches changed dependencies; git can't merge JSON
line-by-line.

```bash
# safest resolution
git checkout --theirs package-lock.json    # or --ours; take either
npm install                                 # regenerate correctly
npm ci                                      # verify it's consistent
git add package-lock.json
```

Better: `.gitattributes` to stop git from trying to merge it textually.

```gitattributes
package-lock.json merge=binary
```

Some teams add `.gitattributes` with `-diff` so it doesn't pollute review
comments — a judgement call; hiding it from review also hides dependency changes.

**(b) "Lockfile deleted to fix an error."** This is never the fix. Deleting it
re-resolves everything, which can silently jump dozens of packages. If installs
are broken, delete `node_modules` and run `npm ci` first.

**(c) Lockfile committed, `node_modules` also committed.** Two sources of truth,
and a repo nobody can clone in under a minute. `.gitignore` `node_modules/`.

**(d) `package-lock.json` in a library.** Still commit it. The advice "libraries
shouldn't lock" is mostly obsolete: consumers ignore your lockfile, but your own
CI and contributors benefit from it. What consumers see is your tarball, and npm
strips the lockfile from published packages anyway.

## 5. `npm-shrinkwrap.json`

Same format, different rules:

```bash
npm shrinkwrap        # renames package-lock.json → npm-shrinkwrap.json
```

- A **published** package's `npm-shrinkwrap.json` **is** included and **is**
  honoured when consumers install — the lockfile is not.
- Use it only for CLI tools or apps distributed via npm where you need to pin the
  tree for end users. Never for a normal library (it forces your resolution onto
  consumers, which they will resent).

## 6. How the lockfile relates to ranges

```
package.json          "express": "^4.18.2"      ← your intent
package-lock.json     "version": "4.21.1"       ← your reality
```

- `npm install` **will not** change the locked version if it satisfies the range.
- Bumping a range in `package.json` and running `npm install` re-resolves that
  package (only if the current version no longer satisfies).
- `npm update` deliberately moves everything to the newest version the ranges
  allow, and rewrites the lock.
- `npm ci` never resolves; it installs 4.21.1 or fails.

## 7. Other package managers

| Manager | Lockfile | Notes |
|---|---|---|
| npm | `package-lock.json` | v3 in npm 7+ (v2 for npm 7–8 compat) |
| yarn 1 | `yarn.lock` | custom format, checksums |
| yarn 2+ | `yarn.lock` | YAML; `checksum` per entry |
| pnpm | `pnpm-lock.yaml` | YAML; `--frozen-lockfile` = `npm ci` |

The concept is identical everywhere: **record the exact resolved graph + hashes,
commit it, install from it in CI.** The filenames differ, the discipline doesn't.

## 8. When installing from the lock fails

| Symptom | Cause | Fix |
|---|---|---|
| `EUSAGE … not in sync` | manifest newer than lock | `npm install`, commit |
| `EINTEGRITY` | hash mismatch — corrupted cache or tampered tarball | `npm cache verify`, then `npm ci`; investigate if it persists |
| `ETARGET No matching version` | a locked version was unpublished | `npm install` to re-resolve that package |
| native build errors | Node ABI changed | `npm rebuild` |
| everything else weird | partially-populated `node_modules` | `rm -rf node_modules && npm ci` |

`EINTEGRITY` deserves attention: it means the tarball didn't match the recorded
hash. Usually a corrupt local cache — but if `npm cache clean --force` doesn't fix
it, treat it as a supply-chain signal and check what changed.

## 9. Checklist

- [ ] `package-lock.json` committed, `node_modules/` ignored
- [ ] Lockfile changes reviewed alongside dependency changes in the PR
- [ ] CI and Docker use `npm ci`, never `npm install`
- [ ] No `NODE_ENV`-dependent install behaviour in CI (use explicit `--omit=dev`)
- [ ] Merge conflicts resolved by regenerating, never by hand-editing
- [ ] `.gitattributes` decision made for merge noise
- [ ] Cache the npm cache directory in CI (`~/.npm`), not `node_modules`
