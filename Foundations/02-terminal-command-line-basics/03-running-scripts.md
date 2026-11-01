# Running Scripts

A script is just a text file plus two decisions: **who interprets it** (the
shebang) and **whether it's allowed to run** (the exec bit). Get those two right
and the rest is conventions.

## 1. The four ways to run a file — and how they differ

```bash
./deploy.sh          # execute directly: needs exec bit + shebang
bash deploy.sh       # hand it to bash explicitly: shebang and exec bit ignored
sh deploy.sh         # hand it to sh (POSIX/dash — no bashisms)
source deploy.sh     # run in the CURRENT shell
. ./deploy.sh        # same thing, POSIX spelling
```

| | `./x.sh` | `bash x.sh` | `source x.sh` |
|---|---|---|---|
| Exec bit required | ✅ | ❌ | ❌ |
| Shebang respected | ✅ | ❌ (bash forced) | ❌ (your shell) |
| Runs in a **child** process | ✅ | ✅ | ❌ **current shell** |
| Can change your env/cwd | ❌ | ❌ | ✅ |
| `exit 1` ends… | the script | the script | **your shell** |
| `$0` | `./x.sh` | `x.sh` | your shell's `$0` |
| Sees your functions/aliases | ❌ | ❌ | ✅ |

That middle block is the whole story: executed scripts get a copy of the
environment, so `export` and `cd` inside them die with them. `source` is
in-place inclusion — which is exactly why activating a virtualenv uses
`source venv/bin/activate` (it must mutate your current shell's `PATH`) and why
a stray `exit` in a sourced file closes your terminal.

## 2. The shebang

The first two bytes of an executable text file are `#!`, followed by the
interpreter. The **kernel** reads this line to decide what program to launch.

```bash
#!/bin/bash                 # bash at a known, absolute path
#!/bin/sh                   # POSIX shell (dash/busybox on many Linuxes)
#!/usr/bin/env bash         # find `bash` on the caller's PATH
#!/usr/bin/env python3      # find python3 on PATH
#!/usr/bin/env -S node --enable-source-maps   # env with args (GNU coreutils 8.30+)
```

**`#!/usr/bin/env <prog>` vs an absolute path:**

- `#!/usr/bin/env python3` → works inside venvs, pyenv, asdf, nix, Homebrew
  (`/opt/homebrew/bin/python3`), and anywhere a Python isn't at `/usr/bin`.
  Use this for anything a human will run on their own machine.
- `#!/usr/bin/python3` → pinned to that exact binary. Use in containers and
  system packaging, where the path is known and must not vary. Some argue this is
  *more* secure (no PATH hijack); it's certainly more predictable.

Rules the shebang lives by:

- It must be the **very first line** — no blank line, no `# comment`, no BOM, no
  leading whitespace.
- It is length-limited (commonly 127 or 255 bytes including `#!`). Long
  interpreter paths silently truncate.
- **Windows line endings break it.** A `#!/bin/bash\r` file fails with
  `bash^M: bad interpreter: No such file or directory` — one of the most common
  confusing errors, fixed by `dos2unix` or `sed -i 's/\r$//' file`.
- No shebang at all → the kernel returns `ENOEXEC` and your *shell* decides what
  to do. `bash` will run it with itself, which makes behaviour shell-dependent.
  Never rely on it.

## 3. Making a script executable

```bash
chmod +x deploy.sh         # add exec for ugo (subject to umask), not just the owner
chmod u+x deploy.sh        # owner only — safer for personal scripts
chmod 755 deploy.sh        # explicit: rwxr-xr-x
ls -l deploy.sh            # confirm the x appears
./deploy.sh                # now works
```

Cost of skipping this: `bash: ./deploy.sh: Permission denied` (exit `126`).

```bash
# Find scripts missing exec bit
find scripts/ -name '*.sh' ! -perm -u+x
# Fix them
chmod u+x scripts/*.sh
```

**Git remembers the exec bit.** `chmod +x` in the repo and commit it, or every
colleague gets "permission denied". If a script mysteriously loses its bit after
checkout, check `git ls-files -s script.sh` — the mode should be `100755`, not
`100644`. On Windows, `core.fileMode` can be off entirely; `git update-index
--chmod=+x script.sh` fixes it.

## 4. Finding and running things on `PATH`

Typing `deploy.sh` (no `./`) makes the shell search `$PATH` for an executable of
that name. **The current directory is not on `PATH`** (deliberately — otherwise
`cd`-ing into a malicious directory could execute `ls`).

```bash
command -v deploy.sh       # portable: prints path if runnable, else nothing
which deploy.sh            # common, less reliable (may miss functions/aliases)
type deploy.sh             # bash builtin: tells you if it's a function, alias, or file
echo $PATH | tr ':' '\n'   # see the search order, left to right
hash -r                    # forget cached command locations (after installing a binary)
```

When `command not found` but you *know* it's installed, it's one of:

1. Binary is not on `PATH` (add the dir).
2. It's in a shell function/alias in an rc file that this shell didn't load.
3. Wrong architecture or missing shared library (`ldd $(command -v prog)`).
4. It's an npm `bin` — use `npx` or add `node_modules/.bin`.
5. `hash` cached a stale path after a version switch.

## 5. Arguments and exit codes

```bash
#!/usr/bin/env bash
set -euo pipefail

echo "script: $0"           # $0  — how it was invoked
echo "count:  $#"           # $#  — number of positional args
echo "all:    $@"           # $@  — all args, quoted-safe; use "$@" not $*
echo "first:  ${1:-none}"   # ${1:-default} — safe default

name=${1:?usage: $0 <name>}  # error out with a message if $1 is unset/empty
shift                        # drop $1, shifting the rest down
```

**`"$@"` vs `$*`** — the classic subtlety:

```bash
./s.sh "a b" c
# "$@" → two args: "a b"  and  c        ← correct, preserves quoting
# $*   → one string, split again into: a, b, c   ← loses the grouping
```

Always `"$@"`. Always quote variables (`"$dir"`); unquoted expansion word-splits
and glob-expands, which is how filenames with spaces break scripts.

### Option parsing

```bash
# Small scripts: a while loop
while [ $# -gt 0 ]; do
  case "$1" in
    -v|--verbose) verbose=1 ;;
    -o|--output)  out=$2; shift ;;
    -h|--help)    echo "usage: $0 [-v] [-o file]"; exit 0 ;;
    --)           shift; break ;;
    *)            echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

# Real CLIs: getopts (POSIX, short options only) or a library
```

### Exit codes

`0` = success, anything else = failure. Your script should:

```bash
exit 0                       # success
exit 1                       # generic failure
exit 2                       # commonly "bad usage" (matches getopts convention)
printf 'fatal: %s\n' "reason" >&2   # errors go to stderr, not stdout
exit 1
```

Reserved-by-convention codes you'll meet:

| Code | Meaning |
|------|---------|
| `126` | found but not executable (or not a valid binary) |
| `127` | command not found |
| `128+N` | killed by signal N — `130` = SIGINT (Ctrl-C), `143` = SIGTERM, `137` = SIGKILL (often the OOM killer) |
| `2` | on many tools: usage error; on `grep`: no match |

`137` in a container's exit status is the single most useful diagnostic in Docker:
it means SIGKILL, and SIGKILL almost always means **out of memory**.

## 6. `set -euo pipefail` — the header every script should have

```bash
#!/usr/bin/env bash
set -euo pipefail
IFS=$'\n\t'
```

| Option | Effect |
|--------|--------|
| `-e` | exit immediately when a command fails |
| `-u` | error on use of an **unset** variable (catches typos like `$PAYH`) |
| `-o pipefail` | a pipeline fails if **any** stage fails, not just the last |
| `IFS=$'\n\t'` | stop word-splitting on spaces (safer filename handling) |

Without `pipefail`, `false | tee log` succeeds — because `tee` succeeded. That
silently swallows failures in exactly the log-capturing lines you use most.

`set -e` has well-known blind spots you must know:

```bash
# 1. Commands in a condition don't trigger -e (this is by design)
if grep -q x f; then ...    # grep returning 1 is fine here
cmd || handle_failure       # also fine, -e suppressed

# 2. It doesn't apply inside command substitution in the same way
out=$(false)                # DOES exit under -e in modern bash; verify with your version
                            # but: out=$(some | pipeline) needs pipefail to catch it

# 3. Failures inside a subshell/functions-with-conditions can be masked
( cd /nope && ./x )         # subshell fails → script exits, good
some_fn || true             # deliberately ignored

# 4. Arithmetic and (( )) returning 0
(( count++ ))               # returns non-zero when the result is 0 → exits under -e
                            # write: (( count++ )) || true   or   count=$((count+1))
```

Practical style: don't sprinkle `|| true` to silence `-e` — that defeats it.
Prefer explicit handling: `if ! cmd; then ...; fi`.

Useful extras:

```bash
set -x        # trace: print each command before running (to stderr)
set -v        # print input lines as read
set -o errtrace   # inherit ERR trap into functions/subshells
trap 'echo "failed at line $LINENO" >&2' ERR
trap 'rm -f "$tmp"' EXIT        # cleanup that runs even on failure
```

Debug a failing script with `bash -x script.sh`, or `bash -x -o pipefail`.
And run **`shellcheck script.sh`** — it catches unquoted variables, `[ ]` vs
`[[ ]]`, `cd` without `|| exit`, and most of the foot-guns in this note. Wire it
into CI.

## 7. Running scripts in the background

```bash
./worker.sh &              # start in background, get a job number
jobs                       # list background jobs in this shell
fg %1                      # bring job 1 to the foreground
bg %1                      # resume a suspended job in the background
Ctrl-Z                     # suspend the foreground job (SIGTSTP)
Ctrl-C                     # interrupt it (SIGINT)
Ctrl-D                     # send EOF on stdin (not a signal — end of input)

nohup ./worker.sh > out.log 2>&1 &    # survive terminal close (SIGHUP ignored)
disown %1                            # detach a job from this shell's job table
setsid ./worker.sh                   # new session, fully detached
```

Reality: `nohup ... &` is fine for a quick-and-dirty long job, but for anything
that matters use a **process supervisor** (systemd, Docker, supervisord, k8s).
They give you restarts, logs, and resource limits; a backgrounded shell job gives
you none of those, and dies with the machine.

For interactive long-running work, use `tmux` or `screen` — a session you can
detach from (`Ctrl-b d`) and reattach to over SSH. This is the standard way to run
a long migration without risking a dropped connection.

### Watching logs

```bash
tail -f app.log                    # classic
tail -F app.log                    # survives log rotation (use in prod)
journalctl -u myservice -f         # systemd
docker logs -f --tail 100 myctr    # containers
kubectl logs -f deploy/api -c app  # k8s
```

## 8. Scripts in other languages

The same mechanics apply — the shebang just names a different interpreter.

```bash
#!/usr/bin/env python3
# save as tool.py, chmod +x tool.py, run ./tool.py
import sys
print(f"args: {sys.argv[1:]}")
sys.exit(0)
```

```bash
#!/usr/bin/env node
console.log("args:", process.argv.slice(2));
process.exit(0);
```

```bash
python3 tool.py arg      # explicit interpreter, no exec bit needed
node tool.js
```

Cross-platform escape hatch when a shebang isn't reliable:

```bash
exec python3 "$(dirname "$0")/tool.py" "$@"   # polyglot launcher
```

## 9. Environment differences when scripts run "somewhere else"

The #1 cause of "works in my terminal, fails in cron/CI/container": the
environment is different.

**cron** gives you a minimal environment: no `PATH` beyond `/usr/bin:/bin` (on
many systems), a different `$HOME`, no `~/.bashrc` loaded (it's a non-interactive,
non-login shell), and a working directory you didn't choose.

```bash
# Robust crontab entry — be explicit about everything
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin
0 3 * * * cd /srv/app && /bin/bash -lc './backup.sh' >> /var/log/backup.log 2>&1
```

**systemd** services also start with an almost-empty environment and no shell
rc files:

```ini
[Service]
User=app
WorkingDirectory=/srv/app
EnvironmentFile=/srv/app/.env
Environment=NODE_ENV=production
ExecStart=/srv/app/bin/start.sh
```

**Docker**: no init system, no login shell, `ENV` only what the image sets. If
your entrypoint relies on a variable from your machine, it simply won't exist.

**CI**: a clean checkout with none of your local dotfiles and none of your
installed tools. Pin versions in the repo, don't rely on `$PATH` luck.

The fix in all four cases is the same: **make the script self-sufficient** —
absolute paths or explicit `PATH`, explicit `cd`, no reliance on aliases or
interactive-shell settings.

## 10. Checklist before you hand a script to someone else

- [ ] Shebang with `#!/usr/bin/env bash` (or `/bin/sh` if genuinely POSIX)
- [ ] `set -euo pipefail` near the top
- [ ] All variables quoted: `"$var"`
- [ ] `"$@"` for arguments, `--` before file arguments
- [ ] Usage message + non-zero exit on bad input (exit `2`)
- [ ] Errors to `stderr`, normal output to `stdout`
- [ ] No hardcoded absolute paths into someone's home directory
- [ ] `mkdir -p` (idempotent), `trap ... EXIT` for cleanup
- [ ] Exec bit committed in git (`100755`)
- [ ] Passes `shellcheck`
- [ ] Unix line endings
