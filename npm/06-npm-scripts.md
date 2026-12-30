# npm scripts

> "How do I start this?" "Oh, you need `node --watch --env-file=.env --enable-source-maps src/server.js`. And the tests …" There's a better way.

> **Verification:** run with npm 11.21, and in containers with `node:26-slim` and `node:26-alpine`.

## 1. Short names for long commands

```json
"scripts": {
  "dev": "node --watch --env-file=.env src/server.js",
  "start": "node src/server.js",
  "test": "node --test",
  "lint": "eslint . --max-warnings 0",
  "check": "npm run lint && npm test"
}
```

```console
$ npm run dev
$ npm run              # which ones are there?
$ npm test             # test and start work without "run"
```

**These names are a kind of agreement.** Whoever downloads a Node project tries `npm install`, `npm run dev` and `npm test`. If they work, you've made somebody's first day better.

Inside of a script, you can use installed tools directly: `eslint`, and not `npx eslint`. npm knows where to find them.

## 2. Passing something on

```console
$ npm run tea --loud
tea says [ 'hello' ]                     # --loud is gone!
$ npm run tea -- --loud
tea says [ 'hello', '--loud' ]
```

Everything that begins with `--` is taken by **npm**, unless you write `--` before it. Without that, it simply disappears. That's why `npm test --only` sometimes does nothing.

## 3. One after the other

| | |
|---|---|
| `a && b` | `b` only if `a` was fine. **Usually what you want** |
| `a ; b` | `b` in any case. On Windows it doesn't work |
| `prebuild`, `postbuild` | npm runs them by itself, before and after `build` |

⚠️ Be careful with `|`:

```json
"test": "node --test | pretty-output"
```

If the tests fail, the **last** program in the line counts. In my test, a script with `exit 3 | cat` reported 0: everything fine. GitHub shows a green check mark, and your tests are red.

## 4. ⚠️ `npm start` in production

It looks harmless, and it's in countless Dockerfiles:

```dockerfile
CMD ["npm", "start"]              # ❌
CMD ["node", "src/server.js"]     # ✅
```

At every deployment, the old version is asked to stop with a signal (`SIGTERM`). Your app then finishes the last requests [and closes](../Foundations/07-builtin-node-modules/03-http.md). But does it hear the signal? I tried it in two images:

| Started with | `node:26-slim` (Debian) | `node:26-alpine` |
|---|---|---|
| `CMD ["node", "server.mjs"]` | yes | yes |
| `CMD ["npm", "start"]` | **no** | yes |
| `CMD npm start` | **no**, and killed after 10 s | yes |

The same line, and two results! The reason: npm doesn't start your app directly. It starts a small shell, and that one starts your app. npm passes the signal on to the **shell**:

```mermaid
flowchart LR
  d["docker stop"] -->|"SIGTERM"| n["npm"] -->|"passed on"| s["shell (sh)"] -.-x|"stops here<br/>on Debian"| a["your app<br/>is cut off"]
  d2["docker stop"] -->|"SIGTERM"| a2["your app<br/>finishes its work"]
  class a bad
  class a2 good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

Alpine's shell steps aside and lets your app take its place. Debian's shell (`dash`) stays in between, ends, and says nothing to your app.

You could remember all this. Or you write `["node", …]`, and it works everywhere. "It worked on my machine" is easy to say if yours has the other shell.

## 5. If it gets longer than one line

Then write a real script. `scripts/seed.js` with `"seed": "node scripts/seed.js"` can be read, tested, and works on Windows as well. Things like `rm -rf dist && NODE_ENV=x …` don't work there.

## In other languages

Python projects often have the same with `uv run` or `poe`, Java with Maven and Gradle, C# with `dotnet run`. In Go and many mixed projects, you'll find a `Makefile`: `make dev`, `make test`. It's worth having one if your project has several languages, since everybody knows it.

## Cheat sheet

```
npm run                        shows all of them
npm run x -- --flag            without -- the flag disappears
a && b                         b only if a was fine
a | b                          hides the error of a
dev, start, test, lint         everybody expects these names
in Docker: node …              not npm start. SIGTERM may never arrive
```

---

[← 05. Version numbers](./05-semantic-versioning.md) · [npm index](./README.md) · **Next:** [07. `package-lock.json`](./07-package-lock-json.md) →
