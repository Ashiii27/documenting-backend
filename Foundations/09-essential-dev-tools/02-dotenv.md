# dotenv (`.env` files for secrets)

Your app needs a database URL, an API key, a port. Hardcoding them means the same
build can't run in dev and production; committing them means the key is in git
history forever.

`.env` is the convention that splits them out:

```ini
# .env  — never committed
PORT=3000
DATABASE_URL=postgres://user:pass@localhost:5432/app
API_KEY="sk-live-abc123"
```

```ini
# .env.example — committed, with the keys but no real values
PORT=3000
DATABASE_URL=postgres://user:pass@localhost:5432/app
API_KEY=
```

> Verified on **dotenv 18.0.9** and **Node v22.22.3**. Both parsers were tested
> against the same hostile `.env`.

## 1. Two ways to load it

### Option A — Node built-in (no dependency)

```bash
node --env-file=.env src/index.js
node --env-file=.env --env-file=.env.local src/index.js
node --env-file-if-exists=.env src/index.js
```

Since Node 20.6 this is in core. Values land in `process.env` before your module
runs, so code doesn't even need to know a file exists.

### Option B — the `dotenv` package

```bash
npm install dotenv
```

```js
// must run before anything reads process.env
require('dotenv').config();
```

or, without touching code:

```bash
node -r dotenv/config src/index.js
```

Verified: `PORT=1234 node -r dotenv/config app.js` → the app sees `1234`, not the
file's value.

**Which one?** If your only need is "load `.env` at startup", use the built-in —
zero dependencies, one flag, and it behaves the same. Reach for `dotenv` when you
need:

- per-path loading (`config({ path: '.env.test' })`),
- `override: true`,
- programmatic access to the parsed object,
- tooling that expects it (`dotenv-cli`, test runners, bundlers).

## 2. Precedence is the whole point

Real environment variables beat file values. This is not arbitrary — it's what
makes the same code work in a container:

```js
process.env.PORT = '9999';                  // simulate what the shell set
require('dotenv').config({ quiet: true });
console.log(process.env.PORT);
```

```console
no override  -> PORT = 9999
override:true-> PORT = 3000
```

So:

```
shell / Docker / systemd / CI  ──wins over──▶  .env file
```

`override: true` inverts that. Use it almost never — it means a developer's `.env`
silently beats the value your orchestrator injected.

```js
require('dotenv').config({ override: true });   // ⚠️ only for local tooling
```

## 3. What the format actually supports

Both parsers were run against this file:

```ini
# full-line comment
PORT=3000
DATABASE_URL=postgres://user:pass@localhost:5432/app
API_KEY="secret with spaces"
SINGLE='single quoted'
INLINE=value # trailing comment
export EXPORTED=yes
MULTILINE="line one
line two"
ESCAPES="tab:\there newline:\nhere"
EXPAND=${PORT}/api
DOLLAR_LITERAL=\$HOME
EMPTY=
NUMBER=42
BOOL=false
```

Results (identical for `dotenv` and `node --env-file`):

| Line | Result | Note |
|---|---|---|
| `# comment` | ignored | |
| `PORT=3000` | `"3000"` | **always a string** |
| `API_KEY="secret with spaces"` | `secret with spaces` | quotes stripped |
| `SINGLE='single quoted'` | `single quoted` | single quotes also stripped |
| `INLINE=value # trailing comment` | `value` | inline comment stripped (**only after a space**) |
| `export EXPORTED=yes` | `yes` | `export` prefix tolerated |
| multi-line quoted value | `line one\nline two` | real newline |
| `ESCAPES="tab:\there newline:\nhere"` | `tab:\there` + newline + `here` | **`\n` is converted, `\t` is not** |
| `EXPAND=${PORT}/api` | `${PORT}/api` | **no variable expansion** |
| `DOLLAR_LITERAL=\$HOME` | `\$HOME` | backslash kept literally |
| `EMPTY=` | `""` | empty string, not `undefined` |
| `NUMBER=42` | `"42"` | **still a string** |
| `BOOL=false` | `"false"` | truthy! |

Three of those bite regularly:

**Everything is a string.** `process.env.PORT` is `"3000"`, so
`if (process.env.DEBUG)` is **true** for `DEBUG=false`. Coerce explicitly:

```js
const port = Number(process.env.PORT ?? 3000);
const debug = process.env.DEBUG === 'true';
```

**No expansion.** `DATABASE_URL=postgres://${HOST}/app` stays literal. Use
`dotenv-expand`, or just write the value out.

**`\t` isn't a tab.** Only `\n` gets interpreted. Verified in both parsers:
`"tab:\\there newline:\nhere"`.

Also: the format is `KEY=value`, one per line, no spaces around `=` (spaces *are*
trimmed around the value, but `KEY = value` is not guaranteed — write it tight), and
`#` needs whitespace before it to count as a comment.

## 4. Loading order and multiple files

`node --env-file` accepts the flag more than once, and **the last one wins**:

```console
$ printf 'PORT=7777\nSECOND=from-local\n' > .env.local
$ node --env-file=.env --env-file=.env.local -e 'console.log(process.env.PORT, process.env.SECOND)'
7777 from-local
```

With `dotenv` you'd do it in code:

```js
require('dotenv').config({ path: ['.env.local', '.env'], quiet: true });  // dotenv 16.4+
```

The layering convention that works at scale:

```
.env                 committed? NO   — real local values
.env.local           NO              — personal overrides
.env.test            YES (or generated) — deterministic test values
.env.example         YES             — keys only, no values
```

`.env*.local` and `.env` in `.gitignore`, `.env.example` committed:

```gitignore
.env
.env.*.local
!.env.example
```

## 5. Failing loudly

Silent success is the dangerous outcome — the app boots with `DATABASE_URL`
undefined and fails later, in a place that doesn't mention env vars.

```js
require('dotenv').config({ quiet: true });

const required = ['DATABASE_URL', 'SESSION_SECRET', 'PORT'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required env vars: ${missing.join(', ')}`);
  process.exit(1);
}
```

Better still, validate types and shapes once, at startup, in one module:

```js
// src/config.js — the only file allowed to touch process.env
function need(name) {
  const v = process.env[name];
  if (v === undefined || v === '') throw new Error(`Missing env var: ${name}`);
  return v;
}

export const config = {
  port: Number(need('PORT')),
  databaseUrl: need('DATABASE_URL'),
  isProd: process.env.NODE_ENV === 'production',
};
```

Everything else imports `config`. That gives you one place to look, one place to
mock in tests, and a startup failure that names the variable.

Note: `dotenv` does **not** throw when the file is missing — it reports it:

```js
const result = require('dotenv').config({ path: '.env.nope', quiet: true });
result.error.code;   // 'ENOENT'
result.parsed;       // {}
```

Node's `--env-file` is the opposite — it hard-fails, exit code **9**:

```console
$ node --env-file=.env.nope -e '0'
node: .env.nope: not found
$ echo $?
9
```

That strictness is usually what you want in production. `--env-file-if-exists`
exists for the cases where it isn't:

```console
$ node --env-file-if-exists=.env.nope -e 'console.log("ok")'
.env.nope not found. Continuing without it.
ok
```

## 6. Secrets discipline

`.env` is a **local convenience**, not a secret store:

- `.env` is plaintext on disk, readable by anything running as your user, and
  trivially leaked by a `docker commit`, a screenshot, or `tar czf`.
- `git add -A` in a repo with a missing `.gitignore` entry is how keys end up on
  GitHub. Enable secret scanning; treat any committed key as compromised and rotate
  it.
- In production, prefer the platform's injection: Docker `--env-file` /
  `environment:`, Kubernetes Secrets, systemd `EnvironmentFile=`, or a secrets
  manager (Vault, AWS Secrets Manager, SOPS).

A pragmatic split that keeps `dotenv` useful everywhere:

```js
// dev/test: read .env ; production: variables already exist
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config({ quiet: true });
}
```

Or use the equivalent flag form:

```json
{
  "scripts": {
    "dev": "node --watch --env-file=.env src/index.js",
    "start": "node src/index.js"
  }
}
```

`start` has no `--env-file`: in production the values come from the environment,
and a stray `.env` in the image can't override them (they'd be overridden only with
`override: true` anyway, but not pointing at a file is stronger).

## 7. The `quiet` option and the banner

dotenv 17+ prints a startup line so people know it ran:

```console
$ node app.js
◇ injected env (14) from .env
```

That's informational, but it pollutes test output. Suppress it:

```js
require('dotenv').config({ quiet: true });
```

`config()` also returns the result, which is handy for debugging:

```js
{ parsed: { PORT: '3000', ... }, error: undefined }
```

## 8. Interaction with other tools

**Preload for one-off commands** — no code change:

```bash
node -r dotenv/config scripts/migrate.js
# or
node --env-file=.env scripts/migrate.js
```

**Test runners** — set values in the runner config, not in `.env`, so tests are
deterministic and CI doesn't need a file:

```json
{ "scripts": { "test": "node --test" } }
```

with `process.env.NODE_ENV = 'test'` at the top of a setup file, or use Node 20+'s
`--test` env handling.

**Subprocesses** inherit `process.env` automatically, so a `npm run build` spawned
from your app sees the same values.

**`cross-env`** is for the opposite problem (setting vars portably in scripts on
Windows); with `.env` files you usually don't need it:

```json
"dev": "node --watch --env-file=.env src/index.js"
```

## 9. Pitfalls

- **`dotenv.config()` after the import that reads it** — ESM imports hoist, so
  `import` runs *before* your `config()` call. Put it in a separate module imported
  first, or use `--env-file` / `-r dotenv/config`.
- **`if (process.env.DEBUG)`** — `"false"` is truthy. Compare strings.
- **Expecting `\t`, `$VAR` expansion, or `KEY = value`** — none of the three work
  the same way as in a shell.
- **Committing `.env`** — add it to `.gitignore` *before* creating it.
- **Relying on `override` in prod** — your orchestrator's values must win.
- **Different parsing between `dotenv` and `node --env-file`** — there are edge
  cases at the margins (dotenv's `config()` returns a parsed object with its own
  quirks), so don't mix the two in one project.
- **Secrets in `.env.example`** — it's committed; leave values blank.

## 10. Cheat sheet

```bash
# built-in
node --env-file=.env app.js
node --env-file=.env --env-file=.env.local app.js     # later wins
node --env-file-if-exists=.env app.js
# missing file with --env-file → exit 9

# dotenv
npm i dotenv
node -r dotenv/config app.js
require('dotenv').config();
require('dotenv').config({ path: '.env.test' });
require('dotenv').config({ override: true });   # ⚠️ rare
require('dotenv').config({ quiet: true });      # silence the banner

# convention
.env            # gitignored, real values
.env.local      # gitignored, personal
.env.example    # COMMITTED, keys only
```

```
precedence:  shell env  >  .env        (override:true flips it)
types:       everything is a string; NUMBER, BOOL included
supported:   # comments, export, quotes, multi-line, \n
NOT supported: ${VAR} expansion, \t, native numbers/booleans
```
