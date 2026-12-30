# Creating Files & Folders: `touch`, `mkdir`, and Friends

> Create, copy, move, delete. Four easy things, and one of them can't be undone.

> **Verification:** the shell output below comes from bash 5 with the GNU tools on Linux. The dangerous delete was only printed, never run. The language table comes from each
> language's documentation and wasn't run.

**New to this?** Read sections 1 to 5. The rest is **for later**.

## 1. `mkdir`: make a folder

```console
$ mkdir a/b/c
mkdir: cannot create directory ‘a/b/c’: No such file or directory
$ mkdir -p a/b/c
$ mkdir -p a/b/c          # again? Fine, it's already there
```

With **`-p`**, it creates everything on the way, and doesn't complain if it exists. In scripts, always use it, because scripts get run twice.

```bash
mkdir -p src/{routes,models,tests}      # three at once
```

## 2. `touch`: make an empty file

```bash
touch index.js
```

If the file exists already, nothing in it changes. It only gets a new date. (That's where the name comes from: you just touch it.) Compare that with `>`:

```console
$ echo hi > notes.txt ; touch notes.txt ; wc -c < notes.txt
3                                             still there
$ > notes.txt ; wc -c < notes.txt
0                                             empty!
```

**`>` empties a file before it writes.** Many people have lost something with `>` when they meant `>>`.

## 3. Putting something in

```bash
echo "first line"  > notes.txt       # replaces everything
echo "second line" >> notes.txt      # adds to the end
```

For several lines, there's a form that looks strange at first. "Everything until the word EOF goes in there":

```bash
cat > .env.example <<'EOF'
PORT=3000
PRICE=$5
EOF
```

**The quotes around `'EOF'` matter.** With them, the text is taken exactly as it is. Without them, the shell replaces everything that starts with `$`, and `$5` would silently become nothing. For config files and code: with quotes.

**Writing to a file that belongs to root:** `sudo echo x > /etc/file` says "permission denied", although you said sudo. That's because `>` is done by **your** shell, and only `echo` gets the special rights. Do this instead:

```bash
echo x | sudo tee /etc/file
```

## 4. Looking inside

| Command | For |
|---|---|
| `cat file` | short files |
| `less file` | long ones. `/word` searches, `q` leaves |
| `head -n 20`, `tail -n 20` | the beginning, the end |
| **`tail -f app.log`** | **watch it grow**. You'll have this open all day |
| `wc -l file` | how many lines? |

If the log file is replaced every night, `tail -f` keeps watching the old one. `tail -F` notices.

## 5. Copy, move, delete

```bash
cp a.txt b.txt          # copy
cp -r src backup        # a whole folder
mv old.js new.js        # rename. There's no separate command for it
mv a.txt folder/        # move
rm a.txt                # delete
rm -r folder            # a folder with everything in it
```

**`cp` and `mv` overwrite without asking.** `mv a b` when `b` exists, and the old `b` is gone. With `-i`, they ask first.

### The copy that ends up one level too deep

The same command, twice, with two different results:

```console
$ cp -r src/ dst/ ; find dst
dst  dst/a
$ cp -r src/ dst/ ; find dst
dst  dst/a  dst/src  dst/src/a
```

The first time, `dst` didn't exist, so it became the copy. The second time it did exist, so the copy went **into** it. Many tutorials say that the slashes at the end prevent this. With the Linux version of `cp`, they don't. This does:

```bash
mkdir -p dst && cp -r src/. dst/        # "what's in src", every time the same
```

### `rm` has no way back

No bin, no undo. So look first: run it with `ls` instead of `rm`, and see what it would hit.

The worst case is a variable that's empty. Put `echo` in front, and you see what the shell would really run:

```console
$ echo rm -rf "$BUILD_DIR/"*
rm -rf /bin /boot /dev /etc /home ...
```

`BUILD_DIR` was never set, so `"$BUILD_DIR/"*` became `/*`, the whole computer. This isn't invented. In January 2015, exactly such a line in the start script of
[Steam for Linux](https://www.theregister.com/2015/01/17/scary_code_of_the_week_steam_cleans_linux_pcs) deleted a user's files. One small change makes the shell refuse:

```console
$ echo rm -rf "${BUILD_DIR:?is not set}"/*
bash: BUILD_DIR: is not set
```

## 6. Who may do what: permissions (For later)

Three groups of people (owner, group, everybody else) and three rights:

| | On a file | On a **folder** |
|---|---|---|
| `r` read | see what's in it | see the names |
| `w` write | change it | **create and delete files in it** |
| `x` execute | run it | go in |

The numbers you see everywhere are a sum: read 4, write 2, execute 1.

| Number | Letters | For |
|---|---|---|
| `644` | `rw-r--r--` | normal files |
| `755` | `rwxr-xr-x` | programs and folders |
| `600` | `rw-------` | secrets: `.env`, SSH keys |
| `777` | `rwxrwxrwx` | **never**. It means "anyone may change this" |

```bash
chmod +x deploy.sh         # may be run
chmod 600 .env             # only for me
sudo chown -R ada:ada .    # make these files mine again
```

People often "solve" a permission problem with `chmod 777`. It does help, in the same way as taking the door off when you've lost the key. Find out **who** the program runs as (`whoami`, or `ps aux`), and give the files to that user.

A detail that surprises people: whether you can delete a file depends on the **folder**, not on the file. A read-only file in a folder of your own can still be deleted.

## 7. Links, and the disk that stays full (For later)

```bash
ln -s /srv/app/releases/42 current      # "current" now points there
```

A **symbolic link** is a signpost. Many deployments use one: upload version 43 next to 42, then turn the signpost. That takes no time, and turning it back is just as quick.

A **hard link** (`ln a b`, without `-s`) is a second name for the same file. The file only disappears when its last name is gone, **and no program has it open any more**. That explains a famous riddle:

> The disk is full. You delete a log file of 40 GB. The disk is still full.

The server program still has it open, so it still exists, without a name. Empty it instead of deleting it: `: > app.log`. Or restart the program.

## In your language

Your code does the same jobs, with nearly the same names:

| | Make folders, like `mkdir -p` | Copy a folder | Delete a folder with contents |
|---|---|---|---|
| Node.js | `fs.mkdir(p, { recursive: true })` | `fs.cp(a, b, { recursive: true })` | `fs.rm(p, { recursive: true, force: true })` |
| Python | `Path(p).mkdir(parents=True, exist_ok=True)` | `shutil.copytree(a, b)` | `shutil.rmtree(p)` |
| Go | `os.MkdirAll(p, 0o755)` | `os.CopyFS(b, os.DirFS(a))` | `os.RemoveAll(p)` |
| Java | `Files.createDirectories(p)` | nothing built in: walk through it | walk through it |
| C# | `Directory.CreateDirectory(p)` | copy file by file | `Directory.Delete(p, true)` |

Use these, and don't build a shell command out of text, such as `exec("cp -r " + name)`. If `name` comes from a user, that's [an open door](../../Security/20-api-security/01-injection.md).

## Cheat sheet

```
mkdir -p a/b            always with -p
>  replaces             >>  adds
<<'EOF'                 with quotes: take it literally
cp -r src/. dst/        the same result every time
rm                      no undo. Try it with ls first
"${VAR:?}"              refuse if it's empty
600 secrets   644 files   755 programs and folders   777 never
```

## Practice

A script says: `rm -rf $TMP_FOLDER/cache *.bak`. Find three things that worry you.

<details>
<summary>Answer</summary>

1. If `TMP_FOLDER` is empty, it deletes `/cache`. Use `"${TMP_FOLDER:?}"/cache`.
2. No quotes: if the folder is called `/tmp/my files`, it deletes `/tmp/my` and `files/cache`.
3. `*.bak` depends on **where you are**. If a `cd` before it failed, that's a different folder.

</details>

---

[← 01. Navigating directories](./01-navigating-directories.md) · [02 index](./README.md) · **Next:** [03. Running scripts](./03-running-scripts.md) →
