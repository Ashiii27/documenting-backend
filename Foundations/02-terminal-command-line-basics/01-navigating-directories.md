# Navigating Directories: `cd`, `ls`, `pwd`

> "Cannot find module", "no such file or directory", "it works in the other window". Very often the program is fine, and you're standing in the wrong folder.

> **Verification:** the commands were run with bash and zsh on Linux.

**New to this?** Read sections 1 to 4 and do the exercise at the end. Sections 5 and 6 are **for later**.

## 1. Folders are a tree, and you're always somewhere in it

```mermaid
flowchart TD
  r["/<br/>the root"] --> home["home"] & etc["etc<br/>settings"] & var["var"] & tmp["tmp<br/>may be emptied"]
  home --> ada["ada<br/>your home, also ~"]
  ada --> shop["shop"]
  shop --> src["src"] & pk["package.json"]
  var --> log["log<br/>log files"]
  class shop good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

There are no drives such as `C:`. Everything hangs from one root, called `/`. Say you're in the green one. Then:

```console
$ pwd
/home/ada/shop
```

`pwd` means "print working directory": **where am I?** When something can't be found, type this first.

## 2. Two ways to give directions

| | Example | Starts from |
|---|---|---|
| **Absolute** | `/home/ada/shop/src` | the root. Correct from anywhere, like a full postal address |
| **Relative** | `src` or `../blog` | where you're standing, like "second door on the left" |

If it begins with `/`, it's absolute. Four short forms are worth knowing:

| | |
|---|---|
| `.` | here |
| `..` | one up |
| `~` | your home folder |
| `-` | where I was before (only for `cd`) |

**In your code, relative paths are a trap.** `readFile('config.json')` doesn't look next to your script. It looks **where you were standing when you started it**:

```console
$ cd ~/shop      && node src/app.js      # looks for ~/shop/config.json
$ cd ~/shop/src  && node app.js          # looks for ~/shop/src/config.json
```

That's why a program can work for you and fail as soon as a timer or a server starts it. How to do it right is in the [`path` note](../07-builtin-node-modules/01-path.md).

## 3. `ls`: what's here?

```bash
ls            # names
ls -la        # everything about them, including hidden files. The one you'll type most
ls -lh        # sizes as 4.0K or 12M
ls -lt        # newest first. "What did I just change?"
```

A name that begins with a dot is **hidden**: `.env`, `.git`, `.gitignore`. There's nothing special about these files. `ls` just doesn't mention them unless you say `-a`.

Here's what one line of `ls -l` means:

```
-rwxr-xr--  1  ada  team  4096  Nov  1 16:29  deploy.sh
```

| Part | Meaning |
|---|---|
| `-` | a file. `d` is a folder, `l` is a link to something else |
| `rwx` | the owner may **r**ead, **w**rite and e**x**ecute (run) it |
| `r-x` | the group may read and run it |
| `r--` | everybody else may only read it |
| `1` | how many names this file has. You can ignore it |
| `ada`, `team` | owner and group |
| `4096` | size in bytes |
| `Nov 1 16:29` | last changed |

"Permission denied"? The answer is in the first ten letters. [Note 02](./02-creating-files-and-folders.md) shows how to change them.

## 4. `cd`: go there

```bash
cd shop          # into a folder
cd ..            # one up
cd ../blog       # one up, then into blog
cd               # home
cd -             # back to where I just was. Type it again to switch back
```

You rarely need to type a whole name: `cd sh` and then **Tab**.

**Names with spaces** are two words for the shell. Put quotes around them:

```console
$ ls My Docs
ls: cannot access 'My': No such file or directory
ls: cannot access 'Docs': No such file or directory
$ ls "My Docs"
```

That's also why programmers write `my-docs`.

One more thing that puzzles people: **`script.sh` isn't the same as `./script.sh`.** Without a slash, the shell looks for a *command* with this name, and doesn't look in the current folder. That's on purpose, or else somebody could
put a nasty program called `ls` in a folder and wait for you. So say `./script.sh`: "the one right here".

## 5. Finding things (For later)

```bash
find . -name '*.log'                         # by name, from here downwards
find . -name '*.js' -not -path '*/node_modules/*'
grep -rn "DATABASE_URL" src/                 # by content: which file mentions this?
tree -L 2 -I node_modules                    # a picture of the folder (may need installing)
du -sh * | sort -h                           # what uses up my disk?
```

`grep -rn` is the one you'll use every day in somebody else's project. If you have `rg` (ripgrep), use that. It's much quicker, and in a git project it leaves out `node_modules` by itself.

## 6. Stars, and who reads them (For later)

```bash
ls *.log        # every name that ends in .log
ls photo-?.jpg  # exactly one character
ls {a,b}.txt    # a.txt and b.txt
```

**The shell replaces the star, and not the program.** `ls` never sees `*.log`. It gets a finished list of names. Two things follow.

**If nothing matches, shells differ:**

```console
$ bash -c 'echo *.nope'
*.nope                                    bash passes it on as it is
$ zsh -c 'echo *.nope'
zsh:1: no matches found: *.nope           zsh refuses
```

**If a program should do it, use quotes.** `find . -name '*.log'` needs them. Without quotes, the shell gets there first, and `find` receives something other than you meant. The same goes for `"src/**/*.test.js"` in your `package.json`.

And these patterns aren't regular expressions. In `grep`, a `*` means "the character before, any number of times".

## Things people get wrong

| Mistake | Better |
|---|---|
| Starting a program from another folder, and it finds nothing | `pwd` first |
| Typing long paths by hand | Tab |
| `cd` in a script that fails, and the next line runs in the **wrong folder** | `cd folder \|\| exit 1`, see [note 03](./03-running-scripts.md) |
| Files that differ only in upper and lower case: `User.js`, `user.js` | the same on a Mac, two files on a server. Stay with lower case |

The last one is a classic. `import './User.js'` works on a Mac when the file is called `user.js`, and crashes when you deploy.

## Cheat sheet

```
pwd            where am I
ls -la         everything here          ls -lt    newest first
cd x   cd ..   cd -   cd               in, up, back, home
/x  absolute   x  relative   .  here   ..  up   ~  home
find . -name '*.log'                   by name (keep the quotes)
grep -rn word folder/                  by content
```

## Practice

Type this, and say **before** each `pwd` what it will print:

```bash
mkdir -p ~/drill/a/b/c && cd ~/drill
cd a/b/c      ; pwd
cd ../..      ; pwd
cd -          ; pwd
cd ../../b/.. ; pwd
```

<details>
<summary>Answer</summary>

`~/drill/a/b/c`, then `~/drill/a`, then back to `~/drill/a/b/c`. (`cd -` prints it as well, so you see it twice.) The last one goes up twice to `a`, into `b`, and out again: `~/drill/a`.

</details>

---

[← 02 index](./README.md) · **Next:** [02. Creating files and folders](./02-creating-files-and-folders.md) →
