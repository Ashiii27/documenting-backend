# Semantic Versioning (`^`, `~`)

> Yesterday it worked. Today it doesn't. You haven't changed anything. But somebody else has.

> **Verification:** the table was calculated with npm's own `semver` package.

## 1. What the three numbers promise

```
  5 . 3 . 0
  │   │   └─ patch: a mistake was repaired
  │   └───── minor: something new, the old things still work
  └───────── major: something works differently. Careful!
```

It's called **semantic versioning**, and it's a **promise**, not a law of nature. The person behind it decides what "still works" means. Sometimes they're wrong. That's why you need tests and a [lock file](./07-package-lock-json.md), and not only trust.

## 2. `^` and `~`

`npm install express` writes `"express": "^5.3.0"`. The little hat means: "newer is fine, as long as the first number stays."

| In `package.json` | Allows | Of these: 0.2.3, 0.2.9, 0.3.0, 1.2.3, 1.2.9, 1.9.0, 2.0.0 |
|---|---|---|
| `1.2.3` | only this | 1.2.3 |
| **`^1.2.3`** | the same major | 1.2.3, 1.2.9, 1.9.0 |
| `~1.2.3` | the same minor | 1.2.3, 1.2.9 |
| **`^0.2.3`** | ⚠️ only patches | 0.2.3, 0.2.9 |
| `^0.0.3` | only this | |
| `>=1.2.3` | everything newer | 1.2.3, 1.2.9, 1.9.0, **2.0.0** |
| `*` | everything | all |

The bold line in the middle surprises people. **Before 1.0, everything is still moving**, and each minor version may break something. So `^` is careful there. For you it means: a package with `0.` in front needs a closer look at each update.

`>=` and `*` are nearly always a mistake. One day, a new major version comes, and is taken without asking.

Versions with something added (`2.0.0-beta.1`) are only taken if you ask for them. And `1.10.0` is newer than `1.9.0`: these are three numbers, not a decimal.

## 3. "But I have a lock file"

Then `^` changes nothing by itself. It only counts in two cases:

```mermaid
flowchart LR
  p["^5.2.0<br/>in package.json"] --> l{{"is there a<br/>lock file?"}}
  l -->|"yes, with 5.2.1"| a["5.2.1, always"]
  l -->|"no"| b["the newest 5.x<br/>of today"]
  u["npm update"] --> b
  class a good
  class b bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

So `package.json` says what's **allowed**, and the lock file what's **true**.

## 4. A new major version

Major doesn't mean "dangerous", but "please read". This is how I'd do it:

1. Read the changelog, or the "migration guide". Search for "breaking".
2. **One** package at a time, in its own branch.
3. `npm install the-package@6`, then run your tests.
4. For anything large, go live with it alone, and not together with ten other changes. If something breaks, you know what it was.

And don't wait too long. From 4 to 5 is an afternoon. From 2 to 5 is a project.

## 5. Your own API has versions, too

The idea is the same: whoever uses your API relies on it. A new field in the answer is "minor". A field that's gone, or has a new meaning, is "major". For an API, you usually solve this with `/v1/` and `/v2/`, and keep both alive for a while. [Topic 12](../Express/12-restful-api-design/) is about it.

## In your language

| | How does it choose? |
|---|---|
| npm, pnpm, uv, Cargo | the **newest** that's allowed, then the lock file |
| Go | the **oldest** that's good enough for everybody. New versions only come if you ask for them |
| Maven | exactly what's written there. If two want different ones, the nearest wins |
| NuGet | the lowest that fits |

In Go, a new major version even gets a new name (`…/v2`). So both can be in the same program at once.

## Cheat sheet

```
major.minor.patch        breaks . new . repaired
^1.2.3                   up to 2.0.0, without it
~1.2.3                   up to 1.3.0, without it
^0.2.3                   only 0.2.x. Before 1.0, minor may break things
no * and no >=
package.json allows      the lock file decides
major: one at a time, read, test
```

---

[← 04. dependencies or devDependencies?](./04-dependencies-vs-devdependencies.md) · [npm index](./README.md) · **Next:** [06. Scripts](./06-npm-scripts.md) →
