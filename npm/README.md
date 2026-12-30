# npm (Node Package Manager)

> You type `npm install express`. One word. On your computer, 68 packages arrive, written by people you don't know. This topic is about using them without losing sleep.

> **Verification:** everything was run with npm 11.21 and Node.js 26.15. Where npm 12 is different, it says so.

## Notes

| # | Note | The thing courses forget |
|---|---|---|
| 1 | [What is npm / yarn / pnpm?](./01-what-is-npm-yarn-pnpm.md) | how to judge a package before you trust it |
| 2 | [`package.json`](./02-npm-init-package-json.md) | which lines matter, and which don't |
| 3 | [Installing packages](./03-installing-packages.md) | installing can run somebody else's code |
| 4 | [dependencies or devDependencies?](./04-dependencies-vs-devdependencies.md) | works here, `Cannot find package` on the server |
| 5 | [Version numbers: `^` and `~`](./05-semantic-versioning.md) | `^0.2.3` isn't `^1.2.3` |
| 6 | [Scripts](./06-npm-scripts.md) | `npm start` in Docker may cut off your visitors |
| 7 | [`package-lock.json`](./07-package-lock-json.md) | why your colleague has a different program |
| 8 | [`npx`](./08-npx.md) | a typing mistake can be expensive |

**New to this?** Read 1 to 4 and 7. The rest when you need it.

## Three files, three jobs

```mermaid
flowchart LR
  a["package.json<br/>what I want"] -->|"npm install"| b["package-lock.json<br/>what I got, exactly"] -->|"npm ci"| c["node_modules/<br/>the files"]
```

| | Who writes it? | Into Git? |
|---|---|---|
| `package.json` | you | yes |
| `package-lock.json` | npm | **yes** |
| `node_modules/` | npm | **no**. It can always be made again |

## The commands for every day

```console
$ npm init -y                    # a new project
$ npm install express            # I need this
$ npm install --save-dev eslint  # only I need this, not the server
$ npm ci                         # exactly what's in the lock file. For servers and GitHub
$ npm run dev                    # start a script
$ npm outdated                   # what's new?
$ npm audit                      # are there known holes?
```

## The same thing in other languages

| | Node.js | Python | Go | Java | C# |
|---|---|---|---|---|---|
| Tool | npm, pnpm | uv, pip | `go` | Maven, Gradle | `dotnet` |
| What I want | `package.json` | `pyproject.toml` | `go.mod` | `pom.xml` | `.csproj` |
| What I got, exactly | `package-lock.json` | `uv.lock` | `go.sum` | (nothing by default) | `packages.lock.json`, if you switch it on |
| Install exactly that | `npm ci` | `uv sync --locked` | `go build` | | `dotnet restore --locked-mode` |
| Known holes | `npm audit` | `pip-audit` | `govulncheck ./...` | OWASP Dependency-Check | `dotnet list package --vulnerable` |
| Where from | npmjs.com | pypi.org | straight from Git, through a proxy | Maven Central | nuget.org |

The commands are different, and the ideas are all the same: a wish list, an exact list, and a folder that you can throw away.

---

[← 07. Built-in Node modules](../Foundations/07-builtin-node-modules/) · [Start page](../README.md) · **Next:** [01. What is npm?](./01-what-is-npm-yarn-pnpm.md) →
