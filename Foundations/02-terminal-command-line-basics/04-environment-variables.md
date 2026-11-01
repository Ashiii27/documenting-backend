# Environment Variables

An environment variable is a **name/value string pair** handed to a process when
it starts. It's the standard way to configure software without editing code —
which makes it both essential and the most common place secrets leak.

Rules that never change:

- Names are conventionally `UPPER_SNAKE_CASE` (`DATABASE_URL`, `NODE_ENV`).
- Values are **always strings**. `PORT=3000` is the characters `3`,`0`,`0`,`0`.
- The environment is **copied** at process creation. A child inherits a snapshot;
  later changes in the parent are invisible to it.
- There is no "type", no nesting, no arrays. Complex config goes in a file.

## 1. Shell variables vs environment variables

This distinction is the one people get wrong.

```bash
greeting=hello          # SHELL variable: exists only in this shell
export greeting         # now it's in the environment → children inherit it
export name=value       # one step: set and export

env | grep '^greeting=' # prints: greeting=hello
printenv greeting       # same idea
unset greeting          # remove it
```

```bash
$ local_var=xyz
$ bash -c 'echo "[$local_var]"'     # []           ← child never saw it
$ export local_var
$ bash -c 'echo "[$local_var]"'     # [xyz]        ← inherited
```

| | Shell variable | Environment variable |
|---|---|---|
| Visible to the current shell | ✅ | ✅ |
| Visible to child processes | ❌ | ✅ |
| Shown by `env` / `printenv` | ❌ | ✅ |
| Can hold shell-only state | ✅ | ✅ (but wasteful) |

So: use plain shell variables for loop counters and temporary scratch values;
`export` only what a subprocess genuinely needs.

## 2. Scope and inheritance, precisely

```
Your shell (interactive)
├── exported vars ──────────────┐
├── shell-only vars (invisible to children)
│
├─▶ script.sh  (child: gets a copy; its own exports die with it)
│     └─▶ node app.js   (grandchild: inherits the copy)
│
└─▶ ( ... )    subshell: same copy semantics
```

```bash
FOO=parent
( FOO=child; echo "subshell: $FOO" )   # child
echo "parent:   $FOO"                  # parent  ← unchanged

FOO=keep bash -c 'echo $FOO'           # one-command override, doesn't persist
```

Three ways to scope, in order of preference:

```bash
# 1. Inline, for a single command (best for secrets, no residue)
DATABASE_URL=postgres://localhost/dev ./run.sh

# 2. Exported for this shell session (fine for a dev session)
export DATABASE_URL=postgres://localhost/dev

# 3. Persisted in a startup file (⚠️ pollutes every future shell)
echo 'export DATABASE_URL=...' >> ~/.bashrc
```

## 3. Reading values

```bash
echo "$HOME"                  # usual
printf '%s\n' "$HOME"         # safer for weird values (echo mangles -n, backslashes)
printenv HOME                 # prints value, exits 1 if unset
env | sort                    # everything, sorted
declare -p HOME               # type + value (bash)

# Defaults and validation — memorise these four
${VAR:-default}    # use default if VAR is unset OR empty      (most common)
${VAR-default}     # use default only if VAR is UNSET
${VAR:=default}    # like :- but also ASSIGNS the default
${VAR:?message}    # error out with message if unset/empty     (scripts!)
${VAR:+alternate}  # use alternate only if VAR is set
${#VAR}            # length
${VAR%.*}          # strip shortest suffix after .    (file → name)
${VAR%%.*}         # strip longest suffix
${VAR#*/}          # strip shortest prefix up to /
${VAR%%/*}         # strip longest prefix
```

`${VAR:?}` is the single most useful guard in scripts:

```bash
: "${DATABASE_URL:?DATABASE_URL must be set}"   # fails fast with a clear message
```

### Unset vs empty is a real distinction

```bash
unset A; echo "[${A:-d}]"   # [d]
A="";    echo "[${A:-d}]"   # [d]
A="";    echo "[${A-d}]"    # []  ← only `-` distinguishes them
```

That's why `if [ -z "$VAR" ]` (empty) and `[ -v VAR ]` / `[ -n "${VAR+x}" ]`
(set at all) are different tests. Config libraries vary in how they treat
`VAR=""` — some fall back to a default, some treat it as a real empty string.

### Always quote the expansion

```bash
dir=/home/me/My Docs
ls $dir          # ls: cannot access 'My' ...       ← word-split into two args
ls "$dir"        # correct
```

Unquoted expansion triggers **word splitting** and **glob expansion**. Under
`set -u`, `"$VAR"` also protects you from a confusing `unbound variable` error
message that doesn't say which line.

## 4. `PATH` — the most important variable

```bash
echo "$PATH"                 # colon-separated list of directories
echo "$PATH" | tr ':' '\n'   # one per line (do this when debugging)
PATH="$HOME/.local/bin:$PATH"   # prepend — takes precedence
export PATH
```

When you type `node`, the shell walks `PATH` left to right and runs the first
match. Order **is** precedence. Consequences:

- Prepending `~/.local/bin` shadows `/usr/bin` versions. That's how version
  managers (asdf, pyenv, nvm) switch tool versions.
- A `.` or empty entry in `PATH` means "current directory" — a genuine security
  problem (drop a malicious `ls` in a directory and wait). Never do it.
- Docker images famously lack `~/.local/bin`; install binaries into a dir that's
  already on `PATH`, or set it in the `Dockerfile`.
- Prefer appending for safety, prepending for override — decide deliberately.

## 5. Common variables worth knowing

| Variable | Used by | Note |
|----------|---------|------|
| `PATH` | shell, everything | command lookup order |
| `HOME` | shell, ~ expansion | `cd` with no args |
| `USER` / `LOGNAME` | tools, some apps | **not trustworthy** for auth |
| `SHELL` | tools | your *login* shell, not necessarily the current one |
| `PWD` / `OLDPWD` | `cd -`, prompts | maintained by the shell |
| `TMPDIR` | `mktemp`, many libs | change to redirect temp files |
| `LANG` / `LC_ALL` | libc | **sorting and formatting** depend on this — always set `LC_ALL=C` in scripts that parse tool output |
| `TZ` | dates | containers default to UTC |
| `NODE_ENV` | Node ecosystem | `production` changes library behaviour |
| `DEBUG` | many libs | debug logging switch |
| `EDITOR` / `VISUAL` | git, crontab, `kubectl edit` | which editor opens |
| `PAGER` | `less` callers | `PAGER=cat` disables paging in scripts |
| `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY` | curl, wget, many SDKs | corporate egress; `NO_PROXY=localhost,127.0.0.1,.internal` |
| `LD_LIBRARY_PATH` | dynamic linker | find shared libs; easy to break a system with |
| `PS1` | shell prompt | display only |
| `HISTFILE` / `HISTSIZE` | bash history | see secrets caveat below |

A precision point that comes up in auth code: `USER`, `HOSTNAME`, and `UID`
inside a container are trivially spoofable or simply wrong. Never use an
environment variable as proof of identity.

## 6. `LC_ALL=C` and why your script breaks in Europe

Locale changes collation, number/date formatting, and even character classes:

```bash
sort names.txt            # order depends on locale
LC_ALL=C sort names.txt   # stable, byte-order, same everywhere
```

Any script that parses another tool's output should pin `LC_ALL=C` (and often
`LANG=C`) so the output format is predictable. The classic symptom is a regex
like `[a-z]` matching (or not matching) `é` unexpectedly, or `sort` producing a
different order in CI than locally.

## 7. `.env` files — the pragma, and its traps

Real projects store local config in `.env`:

```bash
# .env
DATABASE_URL=postgres://localhost:5432/dev
API_KEY=sk_live_abc123
FEATURE_FLAGS=alpha,beta
REDIS_HOST=127.0.0.1
```

Applications load it with a library (`dotenv` in Node/Python/Ruby, `godotenv` in
Go, `spring-dotenv`, etc.). **The shell does not read `.env` automatically** —
`echo $DATABASE_URL` will be empty until something loads it.

Loading it yourself, correctly:

```bash
# Simple but fragile: breaks on spaces/#/quotes, and runs whatever is in the file
set -a; . ./.env; set +a          # set -a = auto-export everything sourced

# Safer for shell use: export each key=value line as data, no evaluation
while IFS='=' read -r key value; do
  case "$key" in ''|\#*) continue ;; esac
  export "$key=$value"
done < .env
```

The loop version does **not** evaluate the file, so `B=two words` stays one value
and a `$` in a password is literal. Two things to know about it: `=` inside the
value is kept (`URL=postgres://h/db?sslmode=require` works, because only the
first `=` splits), and **surrounding quotes are kept literally** — `KEY="a b"`
exports `"a b"` including the quotes. Strip them if your values are quoted:

```bash
value=${value%\"}; value=${value#\"}     # remove one surrounding double-quote pair
```

### `.env` gotchas

1. **Never commit it.** Put `.env` in `.gitignore` and commit `.env.example`
   with dummy values. A leaked `.env` is a leaked production credential — and
   it's in the git history forever, even if deleted.
2. **The syntax is not shell syntax.** `KEY=some value with spaces`,
   `KEY="a #b"`, multi-line values, and `export KEY=x` are all handled
   differently by each parser. Don't assume bash semantics.
3. **Values are strings and are not expanded** by most dotenv parsers
   (`A=$B` stays literal). Some support `${B}`, some don't. Check your library.
4. **Precedence**: most dotenv libraries **do not override** variables that
   already exist in the real environment (`override: false`). This is a feature —
   it lets production set real env vars and keeps `.env` as a local fallback.
   Don't fight it.
5. **`.env` files multiply**: `.env.local`, `.env.production`, `.env.test`. Know
   which one your toolchain loads and in what order. Debugging "wrong database"
   is almost always this.
6. **Not for secrets in production.** Use your platform's secret manager
   (Kubernetes Secrets, AWS Secrets Manager/SSM, Vault, Docker secrets) so
   values aren't sitting in an image layer or a build log.

## 8. Environments in every platform you'll meet

```bash
# Docker: build-time vs run-time
ARG NODE_VERSION=20            # build-time only, NOT present at runtime
ENV NODE_ENV=production        # baked into the image, visible at runtime
# docker run -e API_KEY=... myimage       → runtime override
# docker run --env-file .env myimage      → load a file

# docker compose
# services: { api: { env_file: [.env] , environment: { DEBUG: "1" } } }

# systemd
# EnvironmentFile=/srv/app/.env
# Environment="NODE_ENV=production"

# Kubernetes
# envFrom: [ { secretRef: { name: api-secrets } } ]
```

Key distinction in Docker: `ARG` is a build argument (gone after build, and
**baked into image layers/history** if used in a `RUN` — so never `ARG` a secret);
`ENV` is runtime configuration.

## 9. Secrets hygiene

Environment variables are better than hardcoded secrets, and still leaky.
Concrete ways they leak:

| Leak | Why |
|------|-----|
| `history` | `export API_KEY=...` lands in `~/.bash_history` |
| `ps aux` | `mysql -pSECRET` / `curl -H "Auth: $T"` — **argv is world-readable** on Linux |
| Logs | a crash dump or `set -x` trace printing `$DATABASE_URL` |
| CI logs | echoing env for "debugging"; mask secrets in CI config |
| Child processes | any program you launch can read your whole environment |
| `/proc/<pid>/environ` | readable by the same user (and root) |
| Core dumps | can contain the environment |
| Image layers | `ENV SECRET=...` in a Dockerfile is recoverable from the image forever |

Mitigations:

```bash
# Read a secret without putting it in argv or history
read -rsp "API key: " API_KEY; echo
export API_KEY

# Or from a file/stdin
API_TOKEN=$(< /run/secrets/api_token)

# Turn off tracing before handling secrets
set +x
...secret work...
set -x

# Keep secrets out of history for a single command
HISTCONTROL=ignorespace;    # then prefix the command with a space
```

And remember: an env var is visible to **every** process running as that user.
For high-value secrets, a file with `600` perms (or a socket-based secret
manager / Vault agent) is strictly better than an env var.

## 10. Shell startup files: where `export`s actually belong

Which file runs depends on **login vs non-login** and **interactive vs
non-interactive**. This is the source of "it works in my terminal but not over
SSH / in cron / in CI".

| Situation | bash reads |
|-----------|-----------|
| Interactive **login** (SSH, console login, `bash -l`, macOS Terminal default) | `/etc/profile`, then the **first** of `~/.bash_profile`, `~/.bash_login`, `~/.profile` |
| Interactive **non-login** (new terminal emulator tab, `bash` inside a shell) | `/etc/bash.bashrc` (distro-dependent), then `~/.bashrc` |
| **Non-interactive** (scripts, cron, CI) | none — unless `$BASH_ENV` is set |
| `bash -c 'cmd'` | none (not interactive, not login) |

The common fix is to source one from the other:

```bash
# ~/.bash_profile
[ -f ~/.bashrc ] && . ~/.bashrc
export PATH="$HOME/.local/bin:$PATH"     # login-only additions go here
```

```bash
# ~/.bashrc — guard interactive-only things
case $- in *i*) ;; *) return;; esac      # don't run aliases/prompts for non-interactive
export PATH="$PATH:$HOME/.local/bin"
```

zsh equivalents: `~/.zshenv` (always), `~/.zprofile` (login),
`~/.zshrc` (interactive), `~/.zlogin` (login, after).

System-wide: `/etc/environment` (PAM, `KEY=value` only, no scripts),
`/etc/profile.d/*.sh` (login shells).

Practical guidance:

- **Machine-specific env vars** → shell rc files, or better, a secret manager.
- **Project-specific env vars** → `.env` + the app's loader (or `direnv`, which
  auto-loads per-directory `.env` on `cd`; extremely good for this exact job).
- **Service env vars** → systemd `EnvironmentFile`, k8s `secretRef`, compose
  `env_file`. Never bake them into the image.

## 11. Debugging cheatsheet

```bash
printenv | sort                       # everything, sorted
echo "$PATH" | tr ':' '\n'            # is the dir even there?
env -i bash --noprofile --norc        # a truly clean environment
env -i PATH=/usr/bin:/bin ./script.sh # minimal env, isolate the problem
command -v foo                        # where is this command coming from
which -a python3                      # ALL matches, in PATH order
type -a foo                           # includes aliases/functions
bash -lc 'env | sort'                 # what a login shell would see (cron proxy)
sudo --preserve-env=API_KEY ./x       # pass one var through sudo (usually env is stripped)
sudo -E ./x                           # pass everything through (careful)
direnv status                         # if using direnv
```

A quick way to see exactly what a *service* would get:

```bash
# cron-like: minimal env, no rc files
env -i PATH=/usr/bin:/bin HOME="$HOME" bash --noprofile --norc -c './deploy.sh'
```

If it fails there but works interactively, you've found a missing variable —
and you now know the script depends on something it shouldn't.

## 12. Checklist

- [ ] `export` only what children need; keep the rest as shell variables
- [ ] Quote every expansion: `"$VAR"`
- [ ] Use `${VAR:?message}` for required config
- [ ] No secrets in argv, history, `set -x` output, or Dockerfile `ENV`
- [ ] `.env` is git-ignored; `.env.example` is committed
- [ ] `PATH` manipulated deliberately (prepend for override, never `.`)
- [ ] `LC_ALL=C` in scripts that parse command output
- [ ] Services configured via env files / secret stores, not baked images
- [ ] Verified against a clean environment (`env -i`) before shipping
