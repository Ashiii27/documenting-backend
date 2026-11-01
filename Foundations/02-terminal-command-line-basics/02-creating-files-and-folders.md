# Creating Files & Folders: `touch`, `mkdir`, and Friends

You can't create files with just two commands, so this note covers the small set
you actually use together: create (`touch`, `mkdir`), populate (`echo >`, `tee`,
heredoc), inspect (`cat`, `head`, `less`, `stat`, `wc`, `file`), move/rename,
link, and delete.

## 1. `mkdir` — make directories

```bash
mkdir photos                 # one directory
mkdir -p src/utils/models    # parents as needed; no error if already exists
mkdir -p logs/{nginx,api,worker}   # brace expansion creates three (bash/zsh)
mkdir -m 700 private         # set mode at creation time
mkdir -v backups             # verbose: print what was created
```

Flags that matter:

| Flag | Meaning | Why you care |
|------|---------|--------------|
| `-p` | create parents, ignore if exists | **Use this always in scripts** — makes `mkdir` idempotent |
| `-m MODE` | mode (permissions) | Avoids the create-then-`chmod` race |
| `-v` | verbose | Nice in install scripts and CI logs |

`mkdir` **without** `-p` fails if the path exists, or if a parent is missing:

```bash
mkdir logs/api        # ok
mkdir logs/api        # mkdir: logs/api: File exists          (exit 1)
mkdir a/b/c           # mkdir: a/b: No such file or directory (exit 1)
mkdir -p a/b/c        # ok, and ok again on re-run
```

That difference is exactly why installer scripts use `mkdir -p`: re-running must
be safe.

### Default permissions and `umask`

A new directory gets `0777` **minus the umask**. Typical umask `022` → `755`
(`drwxr-xr-x`). If you see directories created `700` for a team project, someone
has umask `077`.

```bash
umask              # e.g. 0022 or 0077
umask -S           # symbolic: u=rwx,g=rx,o=rx
```

Sensitive dirs (SSH keys, secrets) want `700` explicitly:

```bash
mkdir -m 700 ~/.ssh/secrets
```

## 2. `touch` — create empty files, update timestamps

```bash
touch file.txt                 # create if missing, else update mtime/atime
touch a.txt b.txt c.txt        # several at once
touch -c existing.txt          # --no-create: update only if it exists
touch -t 202611011630.00 f     # set a specific timestamp
touch -d '2 hours ago' f       # GNU: relative timestamps
touch -r ref.txt f             # copy timestamps from ref.txt
```

Two behaviours in one command, and it's worth being precise about which you're
using:

1. **Create** — makes a zero-byte file if absent.
2. **Update timestamps** — if present, sets atime/mtime to now.

That second behaviour is the whole point of the name: `touch` is how you tell
`make`, `npm run`, or a file watcher "this file changed". It's a build tool
trigger, not just a stub-file creator.

Things `touch` is *not* good for:

- Creating a file **with content** → use `>: file` or a heredoc (below).
- Creating directories → `mkdir`.
- Creating a file in a missing directory → it fails; `mkdir -p` first.

### The "empty file" alternatives, and why they differ

```bash
touch f1          # truncates nothing; creates zero bytes. Keeps existing content!
: > f2            # shell builtin redirect — truncates to zero bytes
> f3              # same, shorter (works in bash/zsh; POSIX sh prefers ': >')
true > f4         # creates; fine but slower
```

Note the danger: **`touch` on an existing file keeps its content**, whereas
`: > file` **wipes it**. Choose consciously.

## 3. Creating a file with content

```bash
# simple one-liner
echo '{"debug": true}' > config.json      # write (overwrite)
echo 'more' >> config.json                # append

# multi-line, no escaping headaches
cat > notes.md <<'EOF'
# Notes
Literal $HOME and `backticks` because the delimiter is quoted.
EOF

# heredoc WITH expansion (unquoted delimiter)
NAME=world
cat > greet.txt <<EOF
Hello, $NAME        # → Hello, world
EOF
```

The quoting rule for heredocs is the one to internalise:

- `<<'EOF'` (**quoted** delimiter) → **no** variable/command expansion. Use this
  when writing config or code that contains `$` and backticks.
- `<<EOF` (unquoted) → `$VAR`, `$(cmd)`, and backticks expand.

Both strip leading tabs when you use `<<-EOF`.

### `tee` — write *and* see it

```bash
echo hello | tee out.txt          # write to file and show on stdout
cmd 2>&1 | tee -a log.txt         # append, capture stderr too
cmd | tee /dev/stderr > result    # send a copy to stderr
sudo tee /etc/motd <<'EOF'        # write to a root-owned file with sudo
EOF
```

`tee` solves the classic `sudo echo x > /root/f` failure: the *redirect* is done
by your unprivileged shell, so it fails even though `sudo echo` doesn't. `tee`
runs as root, so its write succeeds.

## 4. Inspecting a file

```bash
cat file.txt              # dump it (fine for small files)
less file.txt             # pager: /search, n/N, g/G, q to quit — use for big files
head -n 20 file.txt       # first 20 lines (default 10)
tail -n 20 file.txt       # last 20
tail -f app.log           # follow a growing log (Ctrl-C to stop)
tail -F app.log           # follow across rotation — better for prod logs
nl file.txt               # numbered lines
wc -l file.txt            # line count (also -w words, -c bytes)
file archive.bin          # what is this, really? (uses magic bytes, not extension)
stat file.txt             # size, inode, mode, all three timestamps
du -sh dir/               # disk usage, human-readable, total only
ls -la                    # already covered, but it's the quickest peek
```

`file` is underrated: on a system with no filename extensions, it's the only
honest answer to "is this a gzip, a tar, or a text file?"

`stat` gives you the timestamps that matter for debugging:

```bash
stat -c '%n %s %y' f      # GNU: name, size, mtime
stat -f '%N %z %Sm' f     # BSD/macOS equivalent
```

## 5. Copy, move, rename

There is **no `rename` command** in the portable toolkit — `mv` *is* the rename.

```bash
cp file.txt backup.txt            # copy a file
cp -r src/ dst/                   # copy recursively
cp -a src/ dst/                   # archive: -r + preserve perms/times/links
cp -i a b                         # interactive: ask before overwriting
cp -n a b                         # never overwrite
cp -u a b                         # only if source is newer
cp file.txt dir/                  # into a directory (trailing / makes it obvious)

mv old.txt new.txt                # rename
mv file.txt dir/                  # move
mv -i a b                         # ask before overwrite (alias it!)
mv -n a b                         # refuse overwrite
mv -v a b                         # verbose
```

Trailing-slash semantics will bite you:

```bash
cp -r src dst     # if dst exists → dst/src/...   (nested!)
cp -r src/ dst/   # clearer intent
rsync -a src/ dst/   # rsync: trailing / on SOURCE means "contents of src"
rsync -a src  dst/   # rsync: no slash means "the dir src itself" → dst/src
```

`rsync` is the right tool for anything large, resumable, or over a network —
it's faster on re-runs and can delete extraneous files (`--delete`), show a
dry run (`-n`), and preserve everything (`-a`). Use `rsync -an` first, always.

### Renaming many files

```bash
# rename extension, preview first
for f in *.jpeg; do echo mv -- "$f" "${f%.jpeg}.jpg"; done
for f in *.jpeg; do       mv -- "$f" "${f%.jpeg}.jpg"; done

# GNU rename (util-linux)
rename 's/\.jpeg$/\.jpg/' *.jpeg
```

Note `--` before filenames: it tells the command "stop parsing options", so a
file named `-rf` can't be mistaken for a flag. Adopt it in scripts.

## 6. Links: two different things called "link"

```bash
ln -s /opt/app/current/config.yml config.yml   # symbolic (soft) link
ln target.txt hard.txt                          # hard link
```

| | Symlink | Hard link |
|---|---|---|
| Points to | a **path** (a string) | the **inode** (the data) |
| Survives target rename/move | ❌ breaks | ✅ |
| Works across filesystems | ✅ | ❌ |
| Can point to a directory | ✅ | ❌ (usually) |
| Target deleted | link dangles ("broken symlink") | data survives until last link is gone |
| `ls -l` shows | `l` + `->` | just a second name, higher link count |

Every file's "real" identity is its inode. A hard link is another name for the
same inode; that's why deleting one name doesn't delete data. This is why `df`
and `du` disagree about disk usage — and why deleting a log file that a process
still has open frees **no** space until the process closes it (classic
"deleted the logs and the disk is still full" incident; the fix is `: > file` or
`truncate -s 0 file`, or restart the process).

## 7. Deleting: `rm`, `rmdir`

```bash
rm file.txt            # delete a file
rm -i file.txt         # ask first
rm -r dir/             # recursive
rm -rf dir/            # recursive + force: no prompts, no errors
rmdir emptydir         # only works if empty (a safety feature)
```

Reality check on `rm`:

- **There is no trash can. There is no undo.** Recovery means filesystem
  forensics or a backup.
- `rm -rf *` in the wrong directory has ended careers. It also silently does
  nothing when the directory is empty (no matches → literal `*`), which is why
  `rm -rf ./some/deep/path` fails loudly and safely while `rm -rf $VAR/` with an
  unset `$VAR` becomes `rm -rf /` — **always quote and always guard**:

```bash
# bad
rm -rf $BUILD_DIR/*

# good
: "${BUILD_DIR:?BUILD_DIR is unset}" && rm -rf -- "${BUILD_DIR:?}"/*
```

- Set a safety net if you can: `alias rm='rm -i'`, or better, use `trash-cli` so
  deletes are reversible.
- `rm -rf /` is refused by modern GNU `rm` (`--preserve-root`), but not every
  system, and not every variant.

## 8. Permissions, in the amount you need for file creation

Files and dirs have three permission triples — owner, group, others — and the
*meaning differs by type*:

| Bit | On a **file** | On a **directory** |
|-----|---------------|--------------------|
| `r` | read contents | **list** names (`ls`) |
| `w` | modify contents | **create/delete** entries |
| `x` | execute it | **enter it** (`cd`) / access by name |

That asymmetry is the single most useful thing to know: `x` on a directory is
"can I traverse it", and `w` on a directory means "can I delete files in it" —
which is why deleting a read-only file works if you own the *directory*.

```bash
chmod 755 dir/        # rwxr-xr-x
chmod 600 secret.env  # rw------- (owner only)
chmod +x script.sh    # add exec bit for everyone
chmod u+x script.sh   # add exec bit for the owner only
chmod -R g-w priv/    # recursive permission change
chown me:staff file   # change owner:group (needs root for others' files)
chgrp dev file
```

Numeric mode is just octal, one digit per triad, summing `r=4, w=2, x=1`:

```
755 = 7 5 5 = rwx r-x r-x
644 = rw- r-- r--      (typical file)
600 = rw- --- ---      (private key, .env)
777 = rwx rwx rwx      (never on purpose)
```

## 9. Putting it together: scaffold a project

```bash
set -euo pipefail

proj=${1:?usage: scaffold.sh <project-name>}

mkdir -p "$proj"/{src,test,docs,scripts}
touch "$proj"/{README.md,src/index.js,test/index.test.js}

cat > "$proj"/.gitignore <<'EOF'
node_modules/
.env
dist/
EOF

cat > "$proj"/src/index.js <<'EOF'
console.log('hello, ' + process.env.NODE_ENV);
EOF

chmod +x "$proj"/scripts/*.sh 2>/dev/null || true
echo "created $proj"
```

Notice three habits worth copying: `mkdir -p` (idempotent), `<<'EOF'` (no
surprise expansion), and `set -euo pipefail` (fail fast). All three are covered
in [Running scripts](./03-running-scripts.md).
