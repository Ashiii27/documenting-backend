# Environment Variables

> The same program runs on your laptop, on a test server, and for real customers. Each time with another database and another password. So those things can't be in the code.

> **Verification:** the shell outputs were captured with bash 5, and the examples in Node.js 26, Python 3.14 and Go 1.27 were run. Java and C# come from their documentation. Docker, systemd and
> Kubernetes lines weren't run here.

**New to this?** Read sections 1 to 5. The rest is **for later**.

## 1. Notes on the fridge

An **environment variable** is a name with a text, given to a program when it starts. Like a note on the fridge: the program can read it, and you can change it without touching the program.

```bash
PORT=8080 node server.js        # only for this one start
```

Your computer has plenty of them already. Type `env` to see them, or `echo "$HOME"` for one.

```mermaid
flowchart LR
  code["the same code"] --> dev["your laptop<br/>DATABASE_URL = local"]
  code --> test["test server<br/>DATABASE_URL = test"]
  code --> prod["production<br/>DATABASE_URL = the real one"]
```

## 2. In your language

| Language | Read `PORT`, or take 3000 |
|---|---|
| Node.js | `Number(process.env.PORT ?? 3000)` |
| Python | `int(os.environ.get("PORT", "3000"))` |
| Go | `os.Getenv("PORT")`, and use 3000 if it's `""` |
| Java | `Integer.parseInt(System.getenv().getOrDefault("PORT", "3000"))` |
| C# | `int.Parse(Environment.GetEnvironmentVariable("PORT") ?? "3000")` |

**It's always text.** That leads to a bug that nearly everyone makes once. I started this with `DEBUG=false`:

```js
Boolean(process.env.DEBUG)      // true!
```

The text `"false"` isn't empty, so it counts as true. Python's `bool("false")` does the same. Compare it yourself: `process.env.DEBUG === 'true'`.

**Check everything when the program starts**, and stop if something is missing. Otherwise you'll find out at three in the morning, when the first person needs that part:

```js
for (const name of ['DATABASE_URL', 'SESSION_SECRET']) {
  if (!process.env[name]) { console.error(`${name} is missing`); process.exit(1); }
}
```

## 3. `export`, and who gets to see it

```console
$ v=1
$ bash -c 'echo "[$v]"'
[]
$ export v
$ bash -c 'echo "[$v]"'
[1]
```

Without `export`, a variable belongs only to your shell. With it, every program you start **from then on** gets a **copy**. A copy has two consequences:

- A program can't change yours. What happens in there stays in there.
- **A program that's already running doesn't notice your change.** You changed the setting and nothing happened? Restart it. That goes for your editor and its built-in terminal as well.

## 4. The `.env` file

Typing ten settings each time is tedious. So put them in a file called `.env`:

```bash
# .env
PORT=3000
DATABASE_URL=postgres://localhost:5432/shop
STRIPE_KEY=your-test-key
```

**Nothing reads this file by itself.** Your program has to load it:

| Language | How |
|---|---|
| Node.js | `node --env-file=.env server.js`, no package needed |
| Python | `python-dotenv`: `load_dotenv()` |
| Go | `github.com/joho/godotenv` |
| Java (Spring) | normally `application.properties` instead |
| C# | normally `appsettings.Development.json` and user secrets |

### Never commit it

Put `.env` in `.gitignore` **before** the first commit. Commit a `.env.example` with the same names and no real values, so that others know what they need.

If it's already on GitHub, deleting it isn't enough, because it stays in the history. Programs search GitHub for keys all the time and find yours within minutes. **Make a new key and cancel the old one.** That's the only real cure.

### Small traps

- **The real one wins.** If `PORT` is already set in your shell, the one in `.env` is ignored. So "I changed `.env` and nothing happens" often means that there's an old `export` around. `echo $PORT` tells you.
- **It isn't a shell script.** `REF=$PORT` stays the five characters `$PORT` in Node. Every library has slightly different rules for quotes and `#`.
- **Several files:** `.env.local`, `.env.test`, `.env.production`. Find out which one your framework loads, and in which order.

## 5. `PATH`: where commands are found

You type `node`. How does the shell know where that is? It looks through a list of folders, from left to right, and takes the first match:

```console
$ echo "$PATH" | tr ':' '\n'
/home/ada/.local/bin
/usr/local/bin
/usr/bin
```

"Command not found" means: in none of these. Two commands help:

```bash
type -a node                              # which ones are there, and which one is used?
export PATH="$HOME/.local/bin:$PATH"      # add a folder in front
```

Don't forget the `:$PATH` at the end. Without it, you replace the whole list, and suddenly not even `ls` works. (Only in this window. Open a new one.)

**To keep it**, put the line in the file that your shell reads when it starts: `~/.bashrc` for bash, `~/.zshrc` for zsh. Then open a new window.

## 6. Defaults and checks in scripts (For later)

```bash
"${PORT:-3000}"       # 3000 if it's missing or empty
"${PORT-3000}"        # 3000 only if it's missing. Empty stays empty
"${PORT:?needed}"     # stop with a message
```

"Missing" and "empty" aren't the same. With `PORT=` (empty), the first gives `3000` and the second gives nothing.

**Reading a `.env` file in a script.** There's a loop that you'll find in many places, and it has a bug:

```bash
while IFS='=' read -r key value; do export "$key=$value"; done < .env
```

```console
A -> 1
URL -> postgres://h/db?ssl=yes
                                 where's LAST=3?
```

If the file doesn't end with an empty line, **the last setting is silently lost**. This version finds it:

```bash
while IFS='=' read -r key value || [ -n "$key" ]; do
  case "$key" in ''|\#*) continue ;; esac       # skip empty lines and comments
  export "$key=$value"
done < .env
```

## 7. On real servers (For later)

| Where | How |
|---|---|
| Docker | `docker run --env-file .env app`, or `environment:` in Compose |
| systemd | `EnvironmentFile=/srv/app/.env` |
| Kubernetes | a `ConfigMap` for normal settings, a `Secret` for passwords |
| Vercel, Render, Railway and so on | a form on their website |
| GitHub Actions | `secrets.NAME`, under Settings |

In a Dockerfile, neither `ENV PASSWORD=…` nor `ARG PASSWORD=…` is secret. Both can be read from the finished image, forever, by anyone who has it.

## 8. How secrets get out (For later)

Environment variables are better than passwords in the code. But they aren't a safe:

| Leak | What to do |
|---|---|
| **In the command itself.** `mysql -pSECRET` can be seen by every user of the computer, with `ps` | use a variable or a file, and not an argument |
| In your history: `export KEY=abc` is saved in `~/.bash_history` | `read -rs KEY; export KEY` asks for it, and shows nothing |
| In logs: `console.log(process.env)`, or `set -x` in a script | never print all of them |
| In error reports: some tools send all variables along | switch that off |
| In the browser: everything that starts with `VITE_` or `NEXT_PUBLIC_` | **ends up in the page**, for everyone to read. Never for secrets |

I checked the first one. A program started as `mysql -pSECRET` was visible to everybody, word for word.

Larger companies keep secrets in a **secret manager** (AWS Secrets Manager, Vault), which gives them only to the right program, writes down who asked, and can change them regularly.
More in [topic 28](../../Operations/28-docker-cicd-deployment/).

## Things people get wrong

| Mistake | Better |
|---|---|
| A fallback for a secret: `process.env.JWT_SECRET \|\| 'secret'` | stop the program. Otherwise it runs with a password that everyone can guess |
| `if (process.env.NODE_ENV = 'production')` all over the code | one file that reads and checks all settings, and the rest imports it |
| Trusting `USER` or `HOSTNAME` to know who it is | anyone can set them |
| A script that sorts or searches text, and behaves differently on the server | put `LC_ALL=C` in front. The language setting changes the order |

## Cheat sheet

```
NAME=x cmd                 only for this start
export NAME=x              for everything started from now on
node --env-file=.env       nothing reads .env by itself
.gitignore                 .env in there, .env.example committed
"false"                    is true. It's text!
at the start               check them all, and stop if one is missing
PATH="new:$PATH"           never forget the $PATH
leaked?                    new key. Deleting isn't enough
```

## Practice

A colleague writes: "I changed `DATABASE_URL` in `.env`, but the app still uses the old database!" Name three possible reasons.

<details>
<summary>Answer</summary>

1. The app wasn't restarted. It got its copy when it started.
2. `DATABASE_URL` is also set in the shell or on the server, and the real one wins over `.env`.
3. Another file is loaded: `.env.local`, or the `.env` in another folder, because the app was started from somewhere else.

(Or, in Docker: the container was restarted but not **created again**, so it still has the old values.)

</details>

---

[← 03. Running scripts](./03-running-scripts.md) · [02 index](./README.md) · **Next topic:** [17. Git and GitHub](../17-git-and-github/) →
