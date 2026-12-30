# dependencies vs devDependencies

> On your computer everything works. On the server: `Cannot find package`. The code is the same, down to the last letter.

> **Verification:** run with npm 11.21 and Node.js 26.15.

## 1. Two lists

A cook needs flour for the cake, and a cookbook to learn from. The guests only get the cake. So there are two lists:

| | `dependencies` | `devDependencies` |
|---|---|---|
| Question | does the **running app** need it? | do only **you** need it? |
| Examples | express, pg, zod, pino | eslint, prettier, typescript, testing tools |
| Command | `npm install express` | `npm install --save-dev eslint` |
| On the server | is installed | is left out |

Leaving things out is good: a smaller image, a faster start, and fewer packages in which a hole could be found.

## 2. The classic mistake

I put `ms` into the wrong list, and used it in `server.js`:

```console
$ node server.js                  # at home
2d
$ npm ci --omit=dev               # like on the server
$ node server.js
Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'ms' imported from …/server.js
```

At home, both lists are installed. So you don't notice anything until the deployment. The repair: `npm install ms` (without `--save-dev`) moves it to the other list.

**Test it before the server does.** Your check on GitHub should start the app once with `--omit=dev`. If you build a [Docker image](../Operations/28-docker-cicd-deployment/) there and open `/health`, you've done that already.

⚠️ The other direction is sneaky, too. With `NODE_ENV=production` in the environment, `npm ci` leaves out the tools **without** being asked. In my test, `node_modules` was empty. If your build says `tsc: not found`, that's why. `npm ci --include=dev` helps.

## 3. And TypeScript?

`typescript` and all `@types/…` belong to `devDependencies`. They're only needed for building. In Docker, you build in the first stage with everything, and copy the result into a second one, with only `dependencies`:

```mermaid
flowchart LR
  a["stage 1<br/>npm ci, then build"] -->|"only dist/"| b["stage 2<br/>npm ci --omit=dev"] --> c["small image"]
```

## 4. `peerDependencies` (For later)

These are for packages that plug into another one. A plugin for ESLint says: "I need ESLint, but please take the one **you** already have."

You'll meet them as an error:

```
npm error ERESOLVE unable to resolve dependency tree
```

Translated: plugin A wants ESLint 9, but you have 10. What to do:

1. Is there a newer version of the plugin? Nearly always the solution.
2. If not: can you stay with the older ESLint for now?
3. `--legacy-peer-deps` or `--force`: "install it anyway". Only if you know why. The conflict is still there, you just don't see it any more.

## 5. A hole deep down (For later)

`npm audit` complains about a package that you've never installed yourself. Express needs A, A needs B, and B has a hole. A isn't repaired yet. Then you can force a version:

```json
"overrides": { "b": "^2.4.1" }
```

Write down why, and remove it once A has caught up. pnpm has this too, and in yarn it's called `resolutions`.

## In your language

| Language | Only for development |
|---|---|
| Node.js | `npm install --save-dev x`, `npm ci --omit=dev` |
| Python (uv) | `uv add --dev x`, `uv sync --no-dev` |
| Go | not needed. Only what's imported gets into the program |
| Java (Maven) | `<scope>test</scope>` |
| C# | a separate test project, or `PrivateAssets="all"` |

Go's answer is elegant. The compiler puts everything that's used into one file. Nothing can be missing on the server.

## Cheat sheet

```
does the running app need it?     dependencies
only I need it?                   --save-dev
npm ci --omit=dev                 like on the server. Try it!
NODE_ENV=production               leaves out dev tools without asking
ERESOLVE                          a plugin wants another version. Update it
"overrides"                       force a version deep down. Temporarily
```

---

[← 03. Installing packages](./03-installing-packages.md) · [npm index](./README.md) · **Next:** [05. Version numbers](./05-semantic-versioning.md) →
