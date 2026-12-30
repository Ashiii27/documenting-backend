# `npm init` → `package.json` Explained

> A new colleague downloads your project. How do they start it? Which Node version? What does it need? One file has to answer all of this.

> **Verification:** run with npm 11.21.

## 1. Making one

```console
$ npm init -y
```

That gives you a file full of things you don't need. This is a good one for a backend:

```json
{
  "name": "tea-shop",
  "private": true,
  "type": "module",
  "engines": { "node": ">=24" },
  "scripts": {
    "dev": "node --watch --env-file=.env src/server.js",
    "start": "node src/server.js",
    "test": "node --test"
  },
  "dependencies": { "express": "^5.3.0" },
  "devDependencies": { "eslint": "^10.17.0" }
}
```

## 2. Line by line

| Line | What it's for |
|---|---|
| `private: true` | ⚠️ protects you from publishing your company's code with `npm publish`. **Always write it**, except if you want to publish |
| `type: "module"` | `import` instead of `require`. npm 11 writes `"commonjs"` by default. [Change it](../Foundations/05-nodejs-essentials/05-es-modules.md) |
| `engines` | which Node does it need? |
| `scripts` | [short names for commands](./06-npm-scripts.md) |
| `dependencies` | the server needs these |
| `devDependencies` | [only you need these](./04-dependencies-vs-devdependencies.md) |

You can delete `main`, `keywords`, `author`, `description` and `version` in an app. They're for packages that you publish.

JSON has no comments. If you must explain something, write it into the README.

### `engines` is only a wish

I asked for Node 99, and npm installed everything anyway, with a small warning:

```
npm warn EBADENGINE Unsupported engine
```

If it should really stop, put this in a file called `.npmrc`, next to `package.json`:

```ini
engine-strict=true
```

And an `.nvmrc` with the version number lets tools like `nvm` and `fnm` change to the right one by themselves.

## 3. More useful things in `.npmrc` (For later)

```ini
engine-strict=true
min-release-age=3
```

The second line means: don't install a version that's younger than 3 days. Most poisoned versions are found and removed within hours, so this simple line saves you from many attacks. I tried it with a whole year: npm took Express 5.2.1, though 5.3.0 existed.

⚠️ The `.npmrc` in your project belongs into Git. The one in your **home folder** may have your password for npm in it. Never copy that one into a project, or into a Docker image.

## 4. If you publish a package (For later)

Then other lines become important:

```json
{
  "name": "@ada/tea-tools",
  "version": "1.0.0",
  "exports": "./src/index.js",
  "files": ["src"]
}
```

`exports` says what others may use. Everything else stays inside, and you can change it later. `files` says what's uploaded. Before the first time, look at the list: `npm pack --dry-run`. Many `.env` files have become public because nobody looked.

## Cheat sheet

```
npm init -y
"private": true          against accidental publishing
"type": "module"         import instead of require
"engines"                only warns. engine-strict=true in .npmrc makes it serious
min-release-age=3        in .npmrc: nothing younger than 3 days
npm pack --dry-run       what would I publish?
```

---

[← 01. What is npm?](./01-what-is-npm-yarn-pnpm.md) · [npm index](./README.md) · **Next:** [03. Installing packages](./03-installing-packages.md) →
