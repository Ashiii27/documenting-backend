# Running Scripts

> You've typed the same five commands three times today. Put them in a file, and it's one command. A script is nothing more than that. The difficult part is what happens
> when line 3 fails.

> **Verification:** all outputs were captured with bash 5 on Linux. The scheduler and service examples in section 7 are written from their documentation and weren't run.

**New to this?** Read sections 1 to 5. The rest is **for later**.

## 1. Your first script

Make a file called `hello.sh`:

```bash
#!/usr/bin/env bash
echo "Hello, $1!"
```

```console
$ ./hello.sh Ada
bash: ./hello.sh: Permission denied
$ chmod +x hello.sh
$ ./hello.sh Ada
Hello, Ada!
```

Three things to notice:

- **The first line** says who should read this file. It's called the **shebang**. With `#!/usr/bin/env node`, it would be JavaScript. The ending `.sh` is only for people.
- **`chmod +x`** says "this file may be run". New files may not.
- **`$1`** is the first word after the name. `$2` is the second, and `"$@"` is all of them.

**Tell git about it.** Git remembers `chmod +x`. If you forget it, your script works for you and gives "permission denied" to everyone else. On Windows, set it with `git update-index --chmod=+x hello.sh`.

## 2. Run it, or read it in?

```bash
./setup.sh         # run it
bash setup.sh      # run it, without needing chmod +x
source setup.sh    # read it in, as if you typed every line yourself
```

A script that you **run** gets a copy of your surroundings, like a guest who gets their own room. Whatever they move in there, your room stays the same. Here's a script that sets a variable and changes the folder:

```console
$ bash e.sh   ; echo "[$COLOR] $PWD"
[] /home/ada                               nothing changed for you
$ source e.sh ; echo "[$COLOR] $PWD"
[blue] /tmp                                it happened in your own shell
```

That's why Python tells you to type `source venv/bin/activate`: it has to change **your** shell. And it's why an `exit` in a file you `source` closes your window.

## 3. The line that every script needs

Look at this innocent script:

```bash
cd /nope
echo "deleting everything in $PWD"
```

The folder doesn't exist. What happens?

```console
$ bash d.sh
d.sh: line 1: cd: /nope: No such file or directory
deleting everything in /tmp
```

**It just went on.** By default, a shell script ignores errors. Imagine an `rm -rf *` in the second line. So start every script with this:

```bash
#!/usr/bin/env bash
set -euo pipefail
```

```mermaid
flowchart LR
  a["cd /nope<br/>fails"] -->|"normally"| b["next line runs<br/>in the wrong folder"]
  a -->|"set -e"| c["stops here<br/>exit code 1"]
  class b bad
  class c good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

| Part | Without it | With it |
|---|---|---|
| `-e` | goes on after an error | stops |
| `-u` | a typing mistake in a variable name is just empty text | `NOPE: unbound variable`, and it stops |
| `-o pipefail` | `false \| cat` counts as a success, because `cat` was fine | counts as a failure |

The last one matters more often than you'd think: `npm test | tee test.log` would be "green" even when the tests fail.

## 4. Always use quotes

```bash
for a in "$@"; do echo "[$a]"; done       # with quotes
for a in $*;   do echo "[$a]"; done       # without
```

```console
$ ./a.sh "my file.txt" b
[my file.txt]
[b]
--
[my]                                       one name became two
[file.txt]
[b]
```

Without quotes, the shell cuts at every space. So write `"$file"`, `"$@"`, `"$(pwd)"`, always. Even if there's no space today.

The same goes for making sure that something was given:

```bash
name=${1:?usage: ./deploy.sh <name>}       # stops with this message if it's missing
port=${2:-3000}                            # 3000 if it's missing
```

## 5. What the exit code tells you

A script should end with 0 if it worked, and with another number if it didn't. These have a fixed meaning, and you'll meet them in Docker and in CI:

| Code | Means | Usually |
|---|---|---|
| `0` | fine | |
| `1` | something failed | read the output |
| `2` | often: called in the wrong way | |
| `126` | found it, and can't run it | `chmod +x` is missing, or Windows line endings |
| `127` | command not found | not installed, or not in `PATH` |
| `130` | stopped with Ctrl + C | |
| **`137`** | killed, without a chance to clean up | in a container, usually **out of memory** |
| `143` | asked to stop | normal, when you deploy a new version |

Everything above 128 is "128 + the number of the signal". 137 is 128 + 9.

**The strangest message of all:**

```console
$ ./w.sh
bash: ./w.sh: /bin/bash^M: bad interpreter: No such file or directory
```

`/bin/bash` does exist! The file comes from Windows, where each line ends with an extra invisible character, shown as `^M`. Repair it with `sed -i 's/\r$//' w.sh`. Prevent it with a file called `.gitattributes` in your project, containing `*.sh text eol=lf`.

## 6. Tidying up, and finding mistakes (For later)

```bash
#!/usr/bin/env bash
set -euo pipefail
trap 'echo "failed at line $LINENO" >&2' ERR
trap 'echo "cleaning up"' EXIT

echo "step 1"
false
echo "never"
```

```console
$ ./trap.sh
step 1
failed at line 6
cleaning up
```

The `EXIT` part always runs, whether it worked or not. That's the right place for deleting temporary files.

**To watch a script at work**, run it with `bash -x script.sh`. It shows each line before running it, with everything filled in. Careful: that includes passwords.

**Install [ShellCheck](https://www.shellcheck.net).** It reads your script and finds missing quotes, and nearly everything else in this note.

### Where `set -e` doesn't help

```bash
local x=$(false)        # goes on! "local" itself succeeded
local x; x=$(false)     # stops

((count++))             # stops, if count was 0, although nothing is wrong
count=$((count + 1))    # does what you mean
```

And within an `if`, or before `||`, errors are allowed, since you're dealing with them there.

If a script grows beyond 50 lines or so, or needs lists and JSON, change to a real language. Nobody has ever regretted that.

## 7. When nobody's watching (For later)

"It works when I type it, but not at night." A script that runs by itself has **different surroundings**: another folder, hardly any variables, and a short `PATH`. You can try that without waiting for the night:

```console
$ env -i PATH=/usr/bin:/bin bash --noprofile --norc -c 'command -v node || echo "node: not found here"'
node: not found here
```

There it is. My own `node` is somewhere else, and only my shell's settings know about that. So a script for a timer must bring everything with it:

```bash
#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin
cd "$(dirname "$0")"                        # the folder where this script is
```

| Who starts it | Remember |
|---|---|
| **cron** (`0 3 * * * /srv/app/backup.sh >> /var/log/backup.log 2>&1`) | without `>>`, you'll never see the errors |
| **systemd** | set `WorkingDirectory=`, `User=` and `EnvironmentFile=` |
| **Docker** | end a start script with `exec node server.js`. Otherwise the shell gets the "please stop" and your app doesn't |
| **CI** | an empty computer each time. Nothing from yesterday is there |

**Don't leave a server running with `&`.** `node app.js &` dies when you close the window, or at the next restart, and nobody starts it again. That's a job for [systemd or Docker](../../Operations/28-docker-cicd-deployment/). For one long task over SSH, use `tmux`: you can close the laptop and come back later.

## 8. Scripts in other languages

The first line decides. All three are started with `./name "a b" c`:

| | First line | The words after the name | Exit code |
|---|---|---|---|
| Bash | `#!/usr/bin/env bash` | `"$@"` | `exit 3` |
| Python | `#!/usr/bin/env python3` | `sys.argv[1:]` | `sys.exit(3)` |
| Node.js | `#!/usr/bin/env node` | `process.argv.slice(2)` | `process.exitCode = 3` |

Go, Java and C# are normally compiled first. For small things, there are `go run tool.go`, `java Tool.java` and, since .NET 10, `dotnet run tool.cs`.

## In real projects

- `scripts/deploy.sh`, `scripts/backup.sh`, `scripts/setup.sh`: nearly every company has them.
- The `"scripts"` in a `package.json` are small shell lines. So everything here applies there too.
- The start file of many Docker images: wait for something, prepare the database, then `exec` the app.

## Cheat sheet

```
#!/usr/bin/env bash          line 1
set -euo pipefail            line 2, always
"$1"  "$@"  "$file"          always with quotes
${1:?message}                stop if it's missing        ${2:-3000}  or use this
chmod +x                     and commit it
source x                     changes your own shell      ./x  doesn't
bash -x script.sh            watch it work
126 can't run   127 not found   137 killed, often out of memory
```

## Practice

Your backup script has run every night for a month. Now you need the backup, and all the files are empty (0 bytes). The script says:

```bash
#!/bin/bash
pg_dump shop | gzip > backup.sql.gz
echo "backup done"
```

What happened, and which three things would you change?

<details>
<summary>Answer</summary>

`pg_dump` wasn't found or had no password, because the timer has other surroundings. `gzip` packed nothing at all, successfully, and the script went on to say "done".

1. `set -euo pipefail`, so that it fails when `pg_dump` fails.
2. Write the output to a log, and get a message when the exit code isn't 0.
3. **Try to restore a backup** from time to time. A backup that nobody has ever restored is only a hope.

</details>

---

[← 02. Creating files and folders](./02-creating-files-and-folders.md) · [02 index](./README.md) · **Next:** [04. Environment variables](./04-environment-variables.md) →
