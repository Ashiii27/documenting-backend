# Terminal / Command Line Basics

Every server you will ever deploy is a shell prompt with no GUI. "Comfortable in
a terminal" isn't a personality trait — it's a small, finite set of commands and
three mental models. This topic covers both.

## Contents

1. [Navigating directories](./01-navigating-directories.md) — `pwd`, `ls`, `cd`,
   absolute vs relative paths, globs.
2. [Creating files & folders](./02-creating-files-and-folders.md) — `touch`,
   `mkdir`, plus the copy/move/delete/inspect commands you'll need beside them.
3. [Running scripts](./03-running-scripts.md) — shebangs, the exec bit,
   `./x` vs `bash x` vs `source x`, arguments, exit codes, `set -euo pipefail`.
4. [Environment variables](./04-environment-variables.md) — `export`, `PATH`,
   `.env` files, precedence, secrets hygiene, shell startup files.

## The three mental models

### 1. The shell is a program, not the terminal

The **terminal** is the window (a program that draws text). The **shell** is the
program running *inside* it that reads your lines and executes them (`bash`,
`zsh`, `fish`, `sh`). Confusing them makes advice like "change your terminal
prompt" meaningless.

```
Terminal (window) ──runs──▶ Shell (bash/zsh) ──forks──▶ your commands
```

Check what you're in:

```bash
echo $SHELL        # your default login shell (from /etc/passwd)
echo $0            # the shell running this session
ps -p $$ -o comm=  # the actual process
```

**`sh` is not `bash`.** `sh` is a POSIX shell; on many systems it's `dash` or
`busybox`, which lacks `[[ ]]`, arrays, `local`, and process substitution. A
script with `#!/bin/sh` and bashisms breaks in Docker slim images — a very
common "works on my machine".

### 2. Everything is a file (and the streams are too)

Files, directories, devices, sockets — all appear in one namespace rooted at
`/`. And every process gets three streams:

| FD | Stream | Default |
|----|--------|---------|
| 0 | stdin | your keyboard |
| 1 | stdout | the terminal |
| 2 | stderr | the terminal |

They're separate, which is why `cmd > out.log` still shows errors on screen, and
why `cmd 2>&1` is a thing you'll type constantly.

### 3. Exit status: 0 means success

Every command returns a number, `0`–`255`. **`0` = success, non-zero = failure.**
This is the contract `&&`, `||`, `if`, `set -e`, and CI all rely on.

```bash
ls /tmp      ; echo $?    # 0
ls /nope     ; echo $?    # 2   (and the error went to stderr)
grep -q x f  ; echo $?    # 1 if simply "no match" — not an error
```

## Notation used in these notes

| Notation | Meaning |
|----------|---------|
| `$ cmd` | run as a normal user |
| `# cmd` | run as root (or a comment, in context) |
| `<angle brackets>` | placeholder — replace it |
| `[square brackets]` | optional |
| `…` | "and so on" |

## Survival checklist

If you remember nothing else, remember these eleven:

```bash
pwd                       # where am I
ls -la                    # what's here, including hidden files
cd -                      # go back to the previous directory
mkdir -p a/b/c            # make nested dirs, no error if they exist
touch file                # create empty file / update timestamp
cp -r src/ dst/           # copy recursively
mv a b                    # move or rename
rm -rf dir/               # delete recursively — no undo, no trash
cmd > out.log 2>&1        # capture both stdout and stderr
cmd1 | cmd2               # feed output of one into the next
echo $?                   # did the last thing work?
```

## Platform note

These notes are POSIX-first and Linux-leaning. macOS ships BSD userland, which
differs from GNU in small, maddening ways:

| Task | GNU (Linux) | BSD (macOS) |
|------|-------------|-------------|
| Colour `ls` | `ls --color=auto` | `ls -G` |
| In-place edit | `sed -i 's/a/b/' f` | `sed -i '' 's/a/b/' f` |
| Date maths | `date -d '-1 day'` | `date -v-1d` |
| `readlink -f` | works | missing (use `greadlink`) |
| `xargs -r` | works | missing |
| `stat` format | `stat -c '%s' f` | `stat -f '%z' f` |

If you write a script for a team, either target one platform or use
`command -v gsed >/dev/null && gsed=gsed` style shims. Don't assume.
