# `package-lock.json` (why it matters)

> "It works on my machine." "Not on mine." Same code, same `package.json`. And still, you two have different programs.

> **Verification:** run with npm 11.21.

## 1. The problem

`package.json` says `"express": "^5.1.0"`: anything from 5.1.0 on. You installed it early and got 5.1.0. Your colleague installs it a year later and gets 5.3.0. And that's only one of 68 packages.

The lock file writes down what you really got:

```json
"node_modules/ms": {
  "version": "2.1.3",
  "resolved": "https://registry.npmjs.org/ms/-/ms-2.1.3.tgz",
  "integrity": "sha512-6FlzubTLZG3J2a/NVCAleEhjzq5oxgHyaCU9yYXvcLsvoVaHJq/…"
}
```

- `version`: **exactly** this one.
- `resolved`: from here.
- `integrity`: a fingerprint of the file. If somebody exchanges it on the way, or at the source, the installation fails.

For Express alone, that's 895 lines. You never have to read them all, and never write one.

```mermaid
flowchart LR
  p["package.json<br/>^5.1.0"] --> l["package-lock.json<br/>5.1.0 + fingerprint"]
  l -->|"npm ci"| a["your colleague"]
  l -->|"npm ci"| b["GitHub"]
  l -->|"npm ci"| c["the server"]
```

All three get the same files, bit by bit. Also in a year.

## 2. The rules

1. **It belongs into Git.** Always, for every app.
2. On servers and on GitHub: `npm ci`, and not `npm install`. [Here's the difference](./03-installing-packages.md).
3. Don't edit it by hand.
4. Don't delete it because something's strange.

The fourth is a reflex that many have. It even helps sometimes, and that's the problem: you've just installed 68 new versions without knowing what's changed. Try this first:

```console
$ npm ci          # throws node_modules away and makes it new
```

## 3. Conflicts in the lock file

You've installed A, your colleague B, and Git reports a [conflict](../Foundations/17-git-and-github/) with 300 lines. Don't solve it by hand:

```console
$ git checkout --theirs package-lock.json
$ npm install
$ git add package-lock.json
```

(First solve the conflict in `package.json` by hand. That one is short.) `npm install` reads the wishes and completes the lock file. Then run your tests.

## 4. Looking at it in a review (For later)

A pull request says "corrects a typo", and changes 200 lines in the lock file. Ask why! Things that should make you suspicious:

- `resolved` points to something else than `registry.npmjs.org` (or your company's own address).
- New packages that nobody has mentioned.
- The lock file has changed, but `package.json` hasn't.

GitHub can help: the "dependency review" shows which packages are new, and whether they have known holes.

## 5. What if I write a package, not an app? (For later)

Then your lock file only counts for you. Whoever installs your package gets the versions that fit for **them**. Put it into Git anyway, so that everyone who works on it has the same. And test now and then without it, because your users will get the newest versions.

## In your language

| | Lock file | Comes by itself? |
|---|---|---|
| Node.js | `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock` | yes |
| Python | `uv.lock`, `poetry.lock` | with uv and Poetry. With plain `pip`: **no**. `pip freeze` is only half of it |
| Go | `go.mod` has exact versions, `go.sum` the fingerprints | yes |
| Java | Maven: no. But versions there are usually exact anyway | |
| C# | `packages.lock.json` | no: `RestorePackagesWithLockFile` |

## Cheat sheet

```
into Git, always
npm ci                on servers, GitHub, in Docker
strange?              npm ci, not "delete the lock file"
conflict?             take one side, then npm install
integrity             a fingerprint against exchanged files
many changed lines?   ask why
```

## Practice

Your Dockerfile has `COPY package.json ./` and `RUN npm install`. Everything works. What will go wrong one day?

<details>
<summary>Answer</summary>

The lock file isn't copied. So each image gets the newest allowed versions of that day. You build the same commit twice, and get two different programs. If you want to go back to yesterday's version in an emergency and build it again, you may get today's problem, too.

`COPY package.json package-lock.json ./` and `RUN npm ci --omit=dev`.

</details>

---

[← 06. Scripts](./06-npm-scripts.md) · [npm index](./README.md) · **Next:** [08. `npx`](./08-npx.md) →
