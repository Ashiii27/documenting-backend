# Installing Packages (Local vs Global)

> You install a package to format dates. You haven't written a single line with it yet. It could already have read all your passwords.

> **Verification:** run with npm 11.21, using a small package that I made for this purpose. How npm 12 behaves is from [GitHub's announcement](https://github.blog/changelog/2026-06-09-upcoming-breaking-changes-for-npm-v12/).

**New to this?** Read sections 1 to 3.

## 1. Into this project

```console
$ npm install express               # the newest version
$ npm install express@5.2.1         # exactly this one
$ npm install --save-dev eslint     # a tool, only for you
$ npm uninstall express
$ npm install                       # everything that's in package.json
```

The package lands in `node_modules`, and `package.json` gets a new line. That's how others know that it's needed.

Don't change files in `node_modules`. With the next `npm install`, your change is gone, and nobody else ever had it.

## 2. `npm install` or `npm ci`?

| | `npm install` | `npm ci` |
|---|---|---|
| Takes | what `package.json` allows | **exactly** what the lock file says |
| Changes the lock file | yes, if needed | never. If something doesn't fit, it stops |
| `node_modules` before | is kept | is deleted |
| For | your computer | **servers, Docker, GitHub** |

If somebody has changed `package.json` by hand and forgotten the rest:

```console
$ npm ci
npm error `npm ci` can only install packages when your package.json and package-lock.json … are in sync.
npm error Invalid: lock file's ms@2.1.3 does not satisfy ms@1.0.0
```

Good! You want to hear about that **before** the deployment.

## 3. Everywhere (`-g`)? Better not

`npm install -g eslint` installs something for your whole computer. The trouble with it: your colleague doesn't have it, or has another version. And two projects may need two different ones. Install it into the project and use [`npx`](./08-npx.md) or a [script](./06-npm-scripts.md).

If you see `EACCES: permission denied`, **don't** type `sudo`. You'd give strangers' code the rights of the administrator. Install Node with `nvm` or `fnm`, and the problem is gone.

## 4. ⚠️ Installing can run code

A package may bring a script that runs **during** the installation. That's called `postinstall`, and it was meant for things like compiling. I wrote a package that uses it to leave a message in my project:

```console
$ npm install ../tea-tool-1.2.0.tgz
added 2 packages in 426ms
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   tea-tool@1.2.0 (postinstall: node -e …)

$ cat I-WAS-HERE.txt
could have read: 103 settings
```

It could just as well have sent all my environment variables, keys and passwords to somebody. I hadn't written any `import` yet!

This isn't theory. In September 2025, the worm "Shai-Hulud" spread in exactly this way. It stole keys while it was being installed, and used them to infect more packages, [at least 187 of them](https://www.bleepingcomputer.com/news/security/self-propagating-supply-chain-attack-hits-187-npm-packages/).

What happens now depends on your version of npm:

```mermaid
flowchart TB
  q{{"npm --version"}}
  q -->|"10 and older"| a["runs all scripts,<br/>says nothing"]
  q -->|"11 (new versions)"| b["runs them,<br/>and warns you"]
  q -->|"12"| c["doesn't run them,<br/>unless you allow it"]
  class a,b bad
  class c good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

**With npm 11, one line in `.npmrc` makes it strict:**

```ini
strict-allow-scripts=true
```

Then the installation stops until you've decided:

```console
$ npm install-scripts ls                    # who wants to run something?
$ npm install-scripts approve better-sqlite3
$ npm install-scripts deny tea-tool
```

The decision is stored in `package.json`, for the whole team. Most packages need no script at all. The ones that do are mostly those with parts in C or C++.

(On older versions: `npm ci --ignore-scripts`. It switches off all of them, and also those of your own project.)

And remember: a package that you `import` runs with all rights **anyway**, script or not. So this only closes one of two doors. The other one is [choosing well](./01-what-is-npm-yarn-pnpm.md).

## 5. Keeping them fresh

```console
$ npm outdated             # what's new?
$ npm update               # within the allowed range
$ npm audit                # known security holes
$ npm audit signatures     # are these really the published files?
```

`npm audit` often reports more than you can handle. Ask for each: can a stranger reach this at all? A hole in a tool that only runs on your computer is less urgent than one in Express.

⚠️ `npm audit fix --force` may install new **major** versions, and break your app. Never without looking at what has changed.

A good rhythm: **small updates every week, and tests that tell you if something broke.** Dependabot or Renovate open a pull request for it automatically. If you wait for two years, you have to do everything at once. More in [topic 20](../Security/20-api-security/05-secrets-and-dependencies.md).

## Things people get wrong

| Mistake | Better |
|---|---|
| `node_modules` in Git | `.gitignore` |
| `node_modules` copied from Windows into a Linux container | `.dockerignore`, and `npm ci` in the container. Some packages have parts for one system only |
| Something's strange, so delete the lock file | delete only `node_modules`, then `npm ci`. Without the lock file, you get 68 new versions at once |
| `npm install` on the server | `npm ci --omit=dev` |

## Cheat sheet

```
npm install x / uninstall x
npm ci                        exact, for servers and GitHub
npm ci --omit=dev             without your tools
strict-allow-scripts=true     in .npmrc (npm 11): nobody runs code without your yes
npm install-scripts approve / deny
no sudo, no -g
npm outdated, npm audit       weekly
```

---

[← 02. `package.json`](./02-npm-init-package-json.md) · [npm index](./README.md) · **Next:** [04. dependencies or devDependencies?](./04-dependencies-vs-devdependencies.md) →
