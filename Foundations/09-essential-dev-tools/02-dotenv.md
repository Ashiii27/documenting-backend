# dotenv (`.env` files for secrets)

> On your computer, the database is at `localhost`. In production it's somewhere else, with a real password. The code is the same. So where does the difference live?

> **Verification:** the `.env` lines were read with Node.js 26.15, dotenv 18.0.10 and Docker 28.5. [`config`](./examples/) was run in Node.js, Python and Go.

## 1. Settings don't belong into the code

```js
const db = connect('postgres://admin:hunter2@db.example.com/shop');    // ❌
```

Three things are wrong with this line. Everybody who can read the code knows the password. You can't use another database for testing. And if you delete the line, it's **still in the Git history**.

Instead, the program asks its surroundings:

```js
const db = connect(process.env.DATABASE_URL);                          // ✅
```

In production, the platform sets this value. On your own computer, it would be annoying to type it every time. So you write it into a file called `.env`:

```bash
# .env   stays on your computer, never in Git
PORT=3000
DATABASE_URL=postgres://user:password@localhost:5432/shop
```

```mermaid
flowchart LR
  e[".env<br/>only on your computer"] --> p["process.env"]
  o["Docker, Kubernetes,<br/>your hosting company"] --> p
  p --> c["config.js<br/>checks everything"] --> a["your app"]
```

## 2. Loading it

Node can do it alone:

```console
$ node --env-file=.env app.js
```

In older projects you'll see a package that does the same:

```js
import 'dotenv/config';          // must be the FIRST import
```

Why the first? Because all imports run **before** the rest of your file. This looks right, but it isn't:

```js
import dotenv from 'dotenv';
import './database.js';          // already reads process.env …
dotenv.config();                 // … and this comes too late
```

```console
$ node wrong.mjs
PORT is undefined
```

`--env-file` doesn't have this problem. The values are there before the first line of your code runs.

**If a value is set in both places, the real environment wins**, and not the file. I tried `PORT=9999 node --env-file=.env …` and got 9999. That's what you want: a forgotten `.env` file can't change anything in production.

## 3. What a `.env` file understands

I gave both (Node and dotenv) the same tricky file. They agreed on every line:

| In the file | What you get | |
|---|---|---|
| `PASS=abc#def` | `abc` | ⚠️ **everything after `#` is gone** |
| `PASS="abc #def"` | `abc #def` | quotes help |
| `BOOL=false` | `"false"` | text, not `false`! |
| `PORT=3000` | `"3000"` | text, too |
| `EMPTY=` | `""` | empty text, not `undefined` |
| `URL=${HOST}/api` | `${HOST}/api` | nothing is filled in |
| `KEY = hello` | `hello` | spaces are fine |
| `"a\nb"` / `'a\nb'` | a new line / the characters `\n` | double and single quotes differ |

The first row costs people hours. Password generators love `#`. The app starts, and then the database says "wrong password", although it's written correctly in the file. **Put passwords in quotes.**

And now the mean part. Docker reads `.env` files as well, **with other rules**:

```console
$ cat d.env
QUOTED="hello"
PLAIN=hello
$ docker run --rm --env-file d.env node:26-alpine sh -c 'echo $QUOTED $PLAIN'
"hello" hello
```

With `docker run --env-file`, the quotes become a **part of the value**. It works on your computer, and in the container the password has two characters too many. The safest solution: only use letters and numbers in passwords that you generate (`openssl rand -hex 32`). Then no quotes are needed anywhere.

## 4. Check everything at the start

```js
if (process.env.DEBUG) { … }          // ❌ "false" is a text, so this is true
```

And if `DATABASE_URL` is missing, your app starts happily and only breaks at the first order. So read all settings in **one** file, check them, and refuse to start if something's wrong:

```console
$ PORT=30000000 DEBUG=yes SESSION_SECRET=abc node config.mjs
The settings are wrong:
- PORT must be a whole number from 1 to 65535, not "30000000"
- DEBUG must be true or false, not "yes"
- DATABASE_URL is missing
- SESSION_SECRET is too short (at least 32)
```

Notice that it reports **all** problems, and not only the first. Otherwise you'd repair one, deploy, wait five minutes, and see the next.

The heart of it in [`config.mjs`](./examples/config.mjs):

```js
const config = {
  port: number('PORT', 3000, 1, 65535),
  debug: yesNo('DEBUG', false),
  databaseUrl: text('DATABASE_URL'),
  sessionSecret: text('SESSION_SECRET', 32),
};
if (problems.length > 0) throw new Error(`The settings are wrong:\n- ${problems.join('\n- ')}`);
```

The rest of your code imports `config` and never touches `process.env`. The same program is there in [Python](./examples/config.py) and [Go](./examples/config.go), with the same output.

| Language | Ready-made for this |
|---|---|
| Node.js | `zod`, `envalid` |
| Python | `pydantic-settings` |
| Go | `caarlos0/env` |
| Java | Spring's `@ConfigurationProperties` with `@Validated` |
| C# | `AddOptions<…>().ValidateOnStart()` |

## 5. `.gitignore`, before you do anything else

```bash
# .gitignore
.env*
!.env.example
```

The second line makes an exception: [`.env.example`](./examples/.env.example) **does** go into Git. It has the names of all settings, with empty or harmless values. A new colleague copies it and knows what's needed.

### Oh no, I've already pushed it

1. **Change the password or key. Now, before anything else.** Programs search GitHub for new keys all the time, and find them within minutes.
2. Then remove the file: `git rm --cached .env`, and commit.
3. It's still in the history. Cleaning that up is [possible](../17-git-and-github/), but it doesn't replace step 1. Somebody may have a copy already.

## 6. Where do secrets live in production? (For later)

| | How |
|---|---|
| Hosting platforms (Render, Fly, Heroku …) | a page "Environment variables", or a command |
| Kubernetes | [Secrets](../../Operations/30-cloud-and-kubernetes/) |
| Larger companies | AWS Secrets Manager, HashiCorp Vault. They also change passwords regularly, and record who has read them |

Environment variables are a good start, but they aren't a safe. Every program that you start gets a copy, and an error report that includes "all settings" sends them away. [Topic 20](../../Security/20-api-security/05-secrets-and-dependencies.md) goes deeper.

## Things people get wrong

| Mistake | Better |
|---|---|
| `PORT=abc` → `Number('abc')` → `NaN` | check it at the start |
| One `.env.production` in Git | the platform keeps it, not Git |
| `console.log(process.env)` for debugging | now all passwords are in the log |
| `.env` copied into the Docker image | `.dockerignore`. Everybody with the image can read it |
| Secrets in code for the browser | everything there is public, even if it came from a `.env` file |

## Cheat sheet

```
node --env-file=.env app.js        no package needed
real environment beats the file
everything is text                 "false" is true, "3000" is not a number
PASS="with#hash"                   quotes, or everything after # is lost
docker --env-file                  keeps the quotes! use only letters and digits
check all at the start             report all problems together
.env*  and  !.env.example          in .gitignore, first thing
pushed by accident?                change the key first, clean up afterwards
```

## Practice

Locally, everything works. In production: `password authentication failed`. The `.env` has `DB_PASSWORD="S3cret#2026"`, and your colleague started the container with `--env-file .env`. What's going on?

<details>
<summary>Answer</summary>

Node removes the quotes, but Docker doesn't. So in the container, the password is `"S3cret#2026"`, including the two quotes. Without quotes, Docker would be right, but on your computer Node would cut it off at `#`. A new password without special characters works in both.

</details>

---

[← 01. nodemon](./01-nodemon.md) · [09 index](./README.md) · **Next:** [03. ESLint](./03-eslint.md) →
