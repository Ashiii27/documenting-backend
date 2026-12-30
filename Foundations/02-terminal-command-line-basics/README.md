# Terminal / Command Line Basics

> A server has no windows, no mouse and no desktop. You type, it answers. The good news: you need about fifteen commands, and you can learn them in an afternoon.

> **Verification:** the examples were run with bash 5 and zsh on Linux. Notes about macOS come from its documentation.

Think of the difference between **pointing at a menu** and **talking to the waiter**. Pointing is easy, but you only get what's on the menu. Once you can talk, you can say
"the same as yesterday, but for all twelve tables". That's why programmers type: a command can be repeated, combined, saved in a file, and sent to a colleague.

## Notes

| # | Note | After it, you can |
|---|---|---|
| 1 | [Navigating directories](./01-navigating-directories.md) | find your way around, and read what `ls -l` tells you |
| 2 | [Creating files and folders](./02-creating-files-and-folders.md) | create, copy, move and delete, without deleting too much |
| 3 | [Running scripts](./03-running-scripts.md) | put commands in a file that stops when something goes wrong |
| 4 | [Environment variables](./04-environment-variables.md) | give a program its settings, and keep passwords out of your code |

## Where do I find a terminal?

| System | How |
|---|---|
| macOS | press Cmd + Space, type "Terminal" |
| Linux | usually Ctrl + Alt + T |
| Windows | install **WSL**: open PowerShell as administrator, type `wsl --install`, and restart. You get a real Linux, the same as on most servers |

On Windows, use WSL for this course. PowerShell is good, but its commands are different, and nearly every tutorial and server speaks Linux.

You'll see something like this, and it's called the **prompt**:

```
ada@laptop:~/projects$
```

Who you are, on which computer, in which folder. `$` means "your turn". In tutorials, don't type the `$`.

## Three ideas that explain the rest

### 1. The window isn't the thing that understands you

```mermaid
flowchart LR
  t["terminal<br/>draws the window"] --> s["shell (bash, zsh)<br/>understands your line"] --> c["programs<br/>ls, git, node"]
```

The **terminal** only shows text. The **shell** reads what you typed and starts programs. There are several shells: `bash` on most servers, `zsh` on a Mac, and a very small one called `sh` in many
Docker images. Most things are the same in all of them. If a script works for you and fails in a container, this is a good first suspect.

### 2. Every program has one entrance and two exits

```mermaid
flowchart LR
  i["0: input<br/>your keyboard"] --> p["a program"]
  p --> o["1: normal output"]
  p --> e["2: error messages"]
```

Both exits usually lead to your screen, so you don't notice that they're separate. You can redirect them:

```bash
node app.js > out.log            # normal output into a file. Errors still appear on the screen
node app.js > out.log 2>&1       # both into the file ("send 2 to where 1 goes")
```

And you can connect the exit of one program to the entrance of the next. The `|` is called a **pipe**, and it's the best idea in here. Many small programs, plugged together like pipes under a sink:

```bash
cat access.log | grep ' 500 ' | wc -l     # how many errors today?
```

### 3. Every program says whether it worked

Not in words, but with a number that you normally don't see. **0 means fine. Anything else means trouble.**

```console
$ grep -q abc notes.txt ; echo $?
0                                       found
$ grep -q zzz notes.txt ; echo $?
1                                       not found
$ grep -q abc no-such-file ; echo $?
2                                       a real problem
```

It looks strange that 0 is good, but there's only one way to succeed and many ways to fail. Everything that runs without a person relies on this: `&&`, scripts, Docker, and the green tick on GitHub.

```bash
npm test && git push        # push only if the tests passed
```

## The fifteen commands

```
pwd                    where am I?
ls -la                 what's here, including hidden files?
cd folder   cd ..      go in, go out
cd -                   back to where I just was
mkdir -p a/b           make folders
touch file             make an empty file
cat file   less file   show it (less: for long ones, q to leave)
cp -r a b              copy
mv a b                 move, or rename
rm file                delete. There's no bin to get it back from
grep word file         find a word
cmd > file             into a file
cmd1 | cmd2            into the next program
man ls   ls --help     how does this work?
Ctrl + C               stop it!
```

## Keys that save hours

Courses show commands and forget the keyboard:

| Key | Does |
|---|---|
| **Tab** | finishes the name for you. Twice: shows the choices. It also prevents typing mistakes |
| **↑** | the last command again |
| **Ctrl + R** | search in everything you've ever typed |
| **Ctrl + A**, **Ctrl + E** | to the beginning, to the end of the line |
| **Ctrl + C** | stop the program |
| **Ctrl + D** | "that's all from me". Closes the shell |
| `q` | leave `less`, `man` and `git log` |

If you ever land in an editor called **vim** and can't get out: press Esc, type `:q!`, press Enter. It happens to everyone.

## Linux and macOS aren't quite the same

macOS has different versions of the same tools:

| Task | Linux | macOS |
|---|---|---|
| Change text inside a file | `sed -i 's/a/b/' f` | `sed -i '' 's/a/b/' f` |
| Yesterday's date | `date -d '-1 day'` | `date -v-1d` |
| Size of a file | `stat -c '%s' f` | `stat -f '%z' f` |

So a script from a Mac can fail on the server. Try it once in a container before you rely on it.

---

[← 01. How the internet works](../01-how-the-internet-works/) · [Foundations](../README.md) · **Next:** [01. Navigating directories](./01-navigating-directories.md) →
