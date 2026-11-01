# Navigating Directories: `cd`, `ls`, `pwd`

## 1. Where am I: `pwd`

```bash
pwd          # print working directory (logical path)
pwd -P       # physical path — resolves symlinks to the real location
```

The difference matters. If `/home/me/app` is a symlink to `/srv/app-v2`:

```bash
cd /home/me/app
pwd        # /home/me/app
pwd -P     # /srv/app-v2
```

Shells keep a *logical* path by default so the prompt stays readable. When
debugging "why is it writing to the wrong directory", `pwd -P` is the answer.

## 2. Absolute vs relative paths

| Kind | Example | Resolved against |
|------|---------|------------------|
| Absolute | `/var/log/nginx/error.log` | always the root `/` |
| Relative | `logs/error.log` | the current working directory |

Rules:

- A path starting with `/` is absolute. **Everything else is relative.**
- `.` = this directory, `..` = parent directory.
- `~` = your home directory (`$HOME`); `~user` = another user's home.
- A path with **no slash** (`script.sh`) is *not* a path — the shell looks it up
  on `$PATH` and will fail with "command not found". This trips up beginners
  constantly: `script.sh` ≠ `./script.sh`.

Path arithmetic:

```
/var/log/nginx  +  ../mysql      →  /var/log/mysql
/data/apps/api  +  ./conf/x.yml  →  /data/apps/api/conf/x.yml
```

Paths are also just strings — which is why spaces need quoting:

```bash
cd "/home/me/My Documents"     # quoted
cd /home/me/My\ Documents      # escaped
cd ~/My\ Documents             # both
```

**Never write scripts that break on spaces.** Quote every variable you expand:
`"$dir"`, not `$dir`.

## 3. Listing: `ls`

```bash
ls                    # names in the current directory
ls -l                 # long format: perms, owner, size, mtime, name
ls -a                 # include hidden files (names starting with .)
ls -la               # both — the most-typed command in existence
ls -lh                # human-readable sizes (K/M/G)
ls -lt                # sort by modification time, newest first
ls -ltr               # ...reversed: oldest first (mean checks last line)
ls -R                 # recurse into subdirectories
ls -d */              # list directories only (the trailing slash is the filter)
ls -i                 # inode numbers (needed for the "hard link" mental model)
ls -1                 # one per line — good for piping
```

Reading a long listing, field by field:

```
-rwxr-xr-x  1  me  staff  4096  Nov  1 16:29  deploy.sh
│└┬┘└┬┘└┬┘  │   │     │     │        │         │
│ │  │  │   │   │     │     │        │         └─ name
│ │  │  │   │   │     │     │        └────────── last modified
│ │  │  │   │   │     │     └─────────────────── size in bytes
│ │  │  │   │   │     └───────────────────────── group
│ │  │  │   │   └─────────────────────────────── owner
│ │  │  │   └─────────────────────────────────── hard link count
│ │  │  └─────────────────────────────────────── others: r-x
│ │  └────────────────────────────────────────── group: r-x
│ └───────────────────────────────────────────── owner: rwx
└─────────────────────────────────────────────── file type: - file, d dir, l symlink
```

Two details people miss:

- The **first character** is the type: `-` regular file, `d` directory, `l`
  symlink, `c`/`b` device, `s` socket, `p` pipe.
- **Size is bytes, not "size on disk"** for `ls -l`; `du -h` reports actual disk
  blocks, which can be larger (small files round up to the block size) or smaller
  (sparse files).

### Hidden files

A leading `.` is the *only* thing that makes a file "hidden" — there's no
attribute. Hence `.env`, `.git`, `.bashrc`. `ls -a` shows `.` and `..` too;
`ls -A` shows hidden files but omits those two (usually what you want in scripts).

## 4. Changing directory: `cd`

```bash
cd /var/log          # absolute
cd nginx             # relative — into ./nginx
cd ..                # up one level
cd ../..             # up two levels
cd                   # go home (same as cd ~)
cd ~                 # home
cd -                 # previous directory (prints where it went)
cd /                 # filesystem root
```

`cd -` is the one to adopt: it makes "go back to where I was" instant and prints
the destination so you know where you landed. `cd -` twice toggles.

Notes and traps:

- `cd` with no arguments uses `$HOME`. If `$HOME` is unset, behaviour is
  shell-dependent — in scripts, use `cd "$HOME"` or better, use absolute paths.
- `cd ..` from `/` stays at `/` (the root is its own parent).
- `cd` only changes the **current shell's** directory. A script calling `cd`
  cannot move your shell — that's why `source` exists for `.env` files but a
  `cd` in an executed script has no visible effect.
- Symlinks: `cd` follows them but remembers the logical path. `cd -P` jumps to
  the physical path.
- `CDPATH` can make `cd` search multiple roots — a nice feature, and a fantastic
  way to confuse a teammate. Avoid it in shared docs.

**Without `cd`**: prefer running commands with an explicit path or a subshell
`( cd dir && cmd )` so a failure doesn't strand you in the wrong place. In
scripts, `cd` failures are silent unless you check them:

```bash
cd /path/that/might/not/exist || { echo "no such dir" >&2; exit 1; }
```

## 5. Quick orientation: other "where am I" tools

```bash
tree -L 2              # directory tree, 2 levels deep (tree pkg may be needed)
find . -maxdepth 2 -type d     # dirs, no external tool, scriptable
find . -name '*.log' -type f   # files matching a pattern
realpath ./x           # canonical absolute path (resolves symlinks and ..)
basename /a/b/c.txt    # c.txt
dirname  /a/b/c.txt    # /a/b
ls -la --time-style=full-iso   # precise timestamps for debugging (GNU)
```

`realpath` is the correct way to normalise a path in a script; do not hand-roll
it.

## 6. Globbing (the shell's filename shorthand)

Globs are expanded **by the shell, before the command runs** — the command just
sees a list of matching filenames.

| Pattern | Matches |
|---------|---------|
| `*` | any string, including empty (not `/`) |
| `?` | exactly one character |
| `[abc]` | one of a, b, c |
| `[0-9]` | one digit |
| `[!abc]` | any character except a, b, c |
| `*.log` | names ending in `.log` |
| `**/*.js` | recursive — **only** with `globstar` in bash, on by default in zsh |

```bash
shopt -s globstar          # bash: opt in to **
echo *.txt                 # expanded by bash
echo "*.txt"               # literal string — quoted globs don't expand
```

Critical difference: **a glob is not a regex.** `*.txt` in a glob means "anything
then the literal `.txt`"; in a regex `*` means "repeat the previous char", so
`*.txt` is a syntax error. Globs match *filenames*; regexes match *text* (used by
`grep`, `sed`, `find -regex`).

A trap: if a glob matches nothing, bash passes the pattern through literally, so
`rm *.log` with no matches tries to delete a file named `*.log`. Enable sanity:

```bash
shopt -s nullglob     # no match → expands to nothing
shopt -s failglob     # no match → error out
```

## 7. Drill

Do this once in a scratch directory; it covers 90% of navigation:

```bash
mkdir -p ~/drill/a/b/c && cd ~/drill
pwd                       # ~/drill
cd a/b/c && pwd           # ~/drill/a/b/c
cd ../..                  # ~/drill/a
cd -                      # back to ~/drill/a/b/c
pwd -P
cd ~                      # home
ls -la ~/drill
```
