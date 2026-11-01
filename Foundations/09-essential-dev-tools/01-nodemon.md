# nodemon (auto-restart on changes)

Without a watcher, every code change costs you: **edit → save → switch to terminal →
Ctrl-C → ↑ → Enter → wait → switch back to editor.** Twenty times an hour.

nodemon closes that loop: it runs your script, watches the files, and when one
changes it kills the old process and starts a new one.

> Verified on **nodemon 3.1.14**, Node **v22.22.3**. Every transcript below was
> captured from a real run.

## 1. Install and wire it up

```bash
npm install -D nodemon
```

```json
{
  "scripts": {
    "start": "node src/index.js",
    "dev": "nodemon src/index.js"
  }
}
```

```bash
npm run dev
```

The pattern matters: **`start` is what production runs, `dev` is what you run.**
The watcher never ships — it's a `devDependency`, and a production image installed
with `npm ci --omit=dev` simply doesn't contain it.

Don't install it globally. A global nodemon is a second version to keep in sync and
isn't available in CI.

## 2. What you actually see

```console
$ npm run dev

> nodemon src/index.js

[nodemon] 3.1.14
[nodemon] to restart at any time, enter `rs`
[nodemon] watching path(s): *.*
[nodemon] watching extensions: js,mjs,cjs,json
[nodemon] starting `node src/index.js`
[pid 5248] listening on 3001
```

Change a file and save:

```console
[nodemon] restarting due to changes...
[nodemon] starting `node src/index.js`
[pid 5258] listening on 3001
```

New PID, same port. The `watching path(s)` and `watching extensions` lines are the
two things to read when a restart *doesn't* happen.

## 3. How it works

```
        ┌──────────── nodemon (parent process) ────────────┐
        │  fs.watch('.', { recursive })                    │
        │  filter: extension ∈ {js,mjs,cjs,json}           │
        │  filter: not in default ignore list              │
        └───────────────┬──────────────────────────────────┘
                        │ on change
                        ▼
        kill child process (default signal: SIGUSR2)
                        │
                        ▼
        spawn `node src/index.js` again
```

Default ignore list, straight from `nodemon --dump`:

```
**/.git/**  **/.nyc_output/**  **/.sass-cache/**
**/bower_components/**  **/coverage/**  **/node_modules/**
```

So `node_modules` writes are ignored (important — a `npm install` mid-run would
otherwise trigger a storm of restarts), but **`.env`, `.md`, `.sql`, and `.ts` files
are ignored too** unless you widen the extension list.

`--dump` is the debugging tool for "why did it restart?" / "why didn't it?":

```bash
npx nodemon --dump
```

```
timeout: 1000,          ← debounce window
watch: [ '*.*' ],       ← everything in cwd
ignore: [ ... ],        ← the list above
```

## 4. Signals — the part that causes `EADDRINUSE`

When nodemon restarts, it must stop the old process first. **The default signal is
`SIGUSR2`**, not `SIGTERM`. Verified by installing handlers for every signal:

```js
console.log(`[pid ${process.pid}] started`);
for (const s of ['SIGUSR2', 'SIGTERM', 'SIGINT']) {
  process.on(s, () => console.log(`[pid ${process.pid}] received ${s}`));
}
setInterval(() => {}, 1000);
```

```console
$ nodemon sig.js          # then touch sig.js
[nodemon] restarting due to changes...
[pid 5660] received SIGUSR2
```

**This is why a `SIGTERM`-only graceful-shutdown handler never runs during
restarts.** If your server needs a moment to close connections, nodemon's default
signal bypasses it entirely — and if the old server is still holding the port when
the new one starts, you get:

```
Error: listen EADDRINUSE: address already in use :::3001
[nodemon] app crashed - waiting for file changes before starting...
```

Fix: tell nodemon which signal to send.

```json
{
  "nodemonConfig": {
    "signal": "SIGTERM"
  }
}
```

```console
$ nodemon --signal SIGTERM app.js     # then touch app.js
[nodemon] restarting due to changes...
[pid 5544] got SIGTERM -> closing
[pid 5544] closed
[nodemon] starting `node app.js`
[pid 5553] listening on 3001
```

The old process now finishes its shutdown *before* the new one binds. This is the
single most valuable line of configuration in this note.

## 5. Crash behaviour

If your program throws on start, nodemon doesn't give up — it stays alive and waits
for you to fix the file:

```console
[nodemon] starting `node crashme.js`
/tmp/devtools/crashme.js:1
const x = ;
          ^
SyntaxError: Unexpected token ';'
[nodemon] app crashed - waiting for file changes before starting...
```

Then, after saving a valid file:

```console
[nodemon] restarting due to changes...
[nodemon] starting `node crashme.js`
fixed
[nodemon] clean exit - waiting for changes before restart
```

Two messages worth knowing:

| Message | Meaning |
|---|---|
| `app crashed - waiting for file changes before starting...` | child exited non-zero; nodemon is idling |
| `clean exit - waiting for changes before restart` | child exited **0** — your script finished normally |

The second one trips people up: a script with no server (`console.log` and done)
stops immediately, and nodemon just sits there. That's correct behaviour, not a
bug.

Use `--exitcrash` when you want nodemon to exit instead of waiting — useful when
nodemon is wrapped by another supervisor (Docker, `concurrently`) that should see
the failure.

## 6. Configuration

Three places, in precedence order:

1. **CLI flags** (highest)
2. **`nodemon.json`**
3. **`nodemonConfig` in `package.json`**
4. defaults (lowest)

For a single-script project, `package.json` keeps everything in one file — verified
honoured:

```json
{
  "scripts": { "dev": "nodemon src/index.js" },
  "nodemonConfig": {
    "ext": "js",
    "ignore": ["notes.md", "dist/*"],
    "signal": "SIGTERM",
    "delay": 250
  }
}
```

```console
$ nodemon --dump
[nodemon] watching path(s): *.*
[nodemon] watching extensions: js          ← was js,mjs,cjs,json → now just js
```

For anything longer, use `nodemon.json` so `package.json` stays about the package:

```json
{
  "watch": ["src"],
  "ext": "js,json",
  "ignore": ["src/**/*.test.js", "dist"],
  "signal": "SIGTERM",
  "delay": 250,
  "verbose": true,
  "exec": "node --enable-source-maps src/index.js"
}
```

### The flags you'll actually use

| Flag | Purpose |
|---|---|
| `-w, --watch <path>` | watch only this dir/file (repeatable) — faster, fewer false restarts |
| `-e, --ext <list>` | extensions to watch, e.g. `js,mjs,cjs,json,ts` |
| `-i, --ignore <glob>` | skip test fixtures, `dist/`, generated code |
| `-x, --exec <cmd>` | run through a wrapper: `"node --inspect"`, `"tsx"`, `"babel-node"` |
| `--signal <sig>` | kill signal for restarts (`SIGTERM` for graceful shutdown) |
| `-d, --delay <sec>` | debounce — let the editor finish writing, batch saved files |
| `-L, --legacy-watch` | **polling**; required on Docker bind mounts / network drives |
| `-V, --verbose` | print exactly which file triggered the restart |
| `-q, --quiet` | only start/stop lines |
| `--exitcrash` | exit when the child crashes instead of idling |
| `-C, --on-change-only` | don't run at startup |
| `--dump` | print the effective config and exit |
| `-- <args>` | everything after `--` goes to **your** script |

```bash
# arguments to your script, not to nodemon
nodemon src/index.js -- --port 4000 --debug
```

### Watching TypeScript or templates

```bash
nodemon --ext ts,json --exec "node --import tsx" src/main.ts
```

`--exec` replaces the implicit `node`, so it's how you keep nodemon while changing
the runtime.

### The Docker / VM case

File-change events often don't propagate through bind mounts. Symptom: nodemon
starts, and then never restarts no matter what you edit. Fix:

```bash
nodemon -L --polling-interval 500 src/index.js
```

Polling costs CPU, so use it only where the fast path doesn't work.

## 7. `rs` — manual restart

The banner line isn't decoration: nodemon passes stdin to your app **and** watches
for the literal command `rs` followed by Enter:

```console
rs
[nodemon] starting `node src/index.js`
```

That's handy for env changes: edit `.env`, type `rs`, and your process picks up the
new values without touching a source file (nodemon doesn't watch `.env` by
default).

Because stdin is shared, interactive program input is fine — as long as your app
isn't reading the same lines. `-I / --no-stdin` disables the passthrough.

## 8. Node's built-in alternative (`node --watch`)

Since Node 18.11 there's `--watch` in core, and on Node 20+ it's stable enough to
be a real choice. No dependency, no binary.

```bash
node --watch src/index.js
```

```console
[pid 5728] listening on 3002
Restarting 'app2.js'
[pid 5736] listening on 3002
```

### It watches the module graph, not the directory

This is the behavioural difference that decides which tool you want. Verified: I
changed `notes.md` (not imported) and `greeting.js` (imported by the entry point)
in the same run, and got **one** restart:

```console
$ node --watch app2.js      # touch notes.md, then touch greeting.js
[pid 5728] listening on 3002
Restarting 'app2.js'
[pid 5736] listening on 3002
```

The `.md` change produced nothing; the required module did. So:

- `node --watch` restarts on **code that is actually loaded** — precise, no false
  positives, but a JSON config or template file you `fs.readFile` won't trigger it.
- `nodemon` watches **the directory** — catches everything, including files your
  program merely reads.

If you need directory-level watching in core Node, add `--watch-path`:

```console
$ node --watch-path=. app4.js       # touch notes.md
app4 pid 6231
Restarting 'app4.js'
app4 pid 6238
```

### The graceful-shutdown trap

`node --watch` sends **SIGTERM** and then waits for the process to actually exit:

```console
[pid 5686] started
Restarting 'sig.js'
[pid 5686] received SIGTERM
Waiting for graceful termination...
```

…and then it **hangs there forever** if your handler is a listener that never
exits. Verified — that run had to be killed manually. Any handler of the shape:

```js
process.on('SIGTERM', () => server.close());   // ❌ register-shutdown-and-forget
```

leaves the process alive with no handles keeping it open *and* no exit. Be
explicit:

```js
process.on('SIGTERM', () => {
  server.close(() => {
    console.log('closed');
    process.exit(0);            // ✅ node --watch can now respawn
  });
  setTimeout(() => process.exit(1), 5000);   // backstop for stuck connections
});
```

nodemon shows the same waiting behaviour with `--signal SIGTERM`, but because it
kills with `SIGUSR2` by default, most people never hit it.

### Which to use

| | `nodemon` | `node --watch` |
|---|---|---|
| Install | `devDependency` | none — built in |
| Watches | the directory (`*.*` by default) | the loaded module graph |
| Directory watching | default | `--watch-path` |
| Extensions | configurable `--ext` | file-type aware |
| Kill signal | `SIGUSR2` (configurable) | `SIGTERM` |
| Manual restart (`rs`) | yes | no |
| `--exec` wrappers | yes | no |
| Polling for Docker | `-L` | not available |
| Non-JS files (`.json`, `.sql`, `.hbs`) | watch with `-e` | only if `--watch-path` |

Rules of thumb:

- **Default to `node --watch`.** Zero dependencies, and for a plain Node service it
  does the job: `node --watch --env-file=.env src/index.js`.
- **Reach for nodemon** when you need `--exec` (tsx/ts-node/babel), polling on a
  bind mount, watching `.json`/`.sql`/`.hbs` files, or the `rs` shortcut.
- Pick one. Running nodemon over `node --watch` gives you nested watchers and
  confusing double restarts.

## 9. A realistic `dev` script

```json
{
  "scripts": {
    "dev": "node --watch --env-file=.env src/index.js",
    "dev:nodemon": "nodemon --signal SIGTERM src/index.js",
    "start": "node src/index.js"
  }
}
```

The three-way split (watch / watch-with-extras / production) means the risky tooling
is opt-in and `start` stays something a container can exec.

## 10. Pitfalls

- **`EADDRINUSE` on restart** → the old process didn't die. Use `--signal SIGTERM`
  *and* a real shutdown handler.
- **Restarts on every keystroke in the editor** → the editor writes atomically
  (temp file + rename). Use `--delay 200`, or `--watch src`.
- **`node --watch` "Waiting for graceful termination..." forever** → your SIGTERM
  handler never calls `process.exit()`.
- **Never restarts in Docker** → `-L` (polling).
- **Restarts when `node_modules` changes** → you removed `**/node_modules/**` from
  the ignore list in `nodemonConfig`. Merge, don't replace.
- **`.env` changes don't apply** → not watched by default; use `rs`, or add
  `-e js,env` (which will also make it restart on every env edit — usually what you
  want).
- **Watching in a huge monorepo** → `-w packages/api/src` rather than the repo root.
- **Using `nodemon` in production** → don't. Crash-looping under a supervisor
  rebuilds state and hides real failures.

## 11. Cheat sheet

```bash
npm i -D nodemon
nodemon src/index.js                 # run + watch
nodemon -w src -e js,json src/index.js
nodemon --exec "node --inspect" src/index.js
nodemon --signal SIGTERM src/index.js     # graceful restart
nodemon -L --polling-interval 500 src/index.js   # Docker
nodemon --delay 200 src/index.js          # debounce editor saves
nodemon --dump                            # effective config
nodemon src/index.js -- --port 4000       # args to your app
rs                                        # type in the terminal: manual restart

# core Node alternative
node --watch src/index.js
node --watch --env-file=.env src/index.js
node --watch-path=src src/index.js        # directory-level, replaces module graph
```

Note: `--watch-path` **replaces** the default module-graph watching rather than
adding to it — `--watch-path=src --watch app.js` runs but never restarts on
`app.js`, because only `src/` is being watched. Use one or the other.
