# `npx`

> `npx` fetches a program from the internet and starts it at once, with all your rights. Very practical. For attackers, too.

> **Verification:** run with npm 11.21.

## 1. What it does

It runs a tool without you having to install it for the whole computer:

```mermaid
flowchart LR
  n["npx eslint ."] --> q{{"in node_modules?"}}
  q -->|"yes"| a["runs that one"]
  q -->|"no"| b["asks, fetches it from<br/>the internet, runs it"]
  class a good
  class b bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

So there are two very different situations:

```console
$ npx eslint .                        # a tool of this project. Fine
$ npx create-vite@latest my-app       # something from the internet, once
```

In the first case, everyone in the team gets the same version, namely the one from the lock file. That's the best use for it.

## 2. ⚠️ The question that you shouldn't just confirm

```
Need to install the following packages:
  create-vite@9.4.2
Ok to proceed? (y)
```

If this comes for a tool that **should be installed** in your project, something's wrong. Either you're in the wrong folder, or you haven't run `npm ci` yet, or **you've mistyped the name**.

The third is the dangerous one. Read the name once more before you press `y`. Somebody may own the package with the typing mistake.

And one thing that hardly anyone knows: the name of the **command** and the name of the **package** may be different. `tsc` belongs to the package `typescript`. So `npx tsc` in a folder without TypeScript doesn't fetch TypeScript, but a package called `tsc`, by somebody else. If the names differ, say it clearly:

```console
$ npx --package=typescript tsc --version
```

## 3. On GitHub and in scripts

There's nobody to confirm there. Many write `npx -y something`, which means "yes, whatever it is, in the newest version". And then a build runs different code each week, with access to your deployment keys.

| | |
|---|---|
| ❌ `npx -y some-tool` | the newest of today, unchecked |
| 🟡 `npx -y some-tool@3.2.1` | at least always the same one |
| ✅ in `devDependencies`, then `npx --no some-tool` | from the lock file. `--no` means: never fetch anything |

## In other languages

| | Like `npx` |
|---|---|
| Python | `uvx ruff check .`, `pipx run` |
| Go | `go run golang.org/x/tools/cmd/goimports@v0.40.0 .` |
| C# | `dnx`, or `dotnet tool` |
| pnpm | `pnpm dlx` |

The same caution applies to all of them.

## Cheat sheet

```
npx tool                      from node_modules if it's there, else from the internet
read the name before "y"
npx --package=typescript tsc  if command and package have different names
npx --no tool                 never fetch anything. For scripts
create-something@latest       for starting a new project
```

---

[← 07. `package-lock.json`](./07-package-lock-json.md) · [npm index](./README.md) · **Next topic:** [09. Tools for every day](../Foundations/09-essential-dev-tools/) →
