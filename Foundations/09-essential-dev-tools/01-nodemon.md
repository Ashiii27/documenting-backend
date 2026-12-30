# nodemon (auto-restart on changes)

> You change a line, reload the page, and nothing's different. You look for the mistake for ten minutes. Then you notice that the old version is still running.

> **Verification:** all outputs come from Node.js 26.15 and nodemon 3.1.15.

## 1. The problem

Node reads your files **once**, when it starts. Whatever you change afterwards, the running program doesn't know. So each change means: stop it, start it again. A hundred times a day.

A **watcher** does that for you. Node has one built in:

```console
$ node --watch --env-file=.env app.mjs
[1155575] listening
Change detected in '…/part.mjs'
Restarting 'app.mjs'
[1155881] listening
```

The number in brackets is the process. It's a different one, so this really is a new program, and not the old one with a new part.

## 2. What does it watch?

I changed four files, one after the other:

| Changed file | `node --watch` | `nodemon` |
|---|---|---|
| a file that's imported | restarts | restarts |
| `.env` (with `--env-file`) | restarts | **doesn't** |
| `views/mail.html`, which is only read | doesn't | doesn't |
| a mistake in the code | waits for you to repair it | the same |

So if you've changed `.env` and nothing happens, that's the reason. With nodemon, type `rs` and press Enter. That restarts it by hand.

Do you want to watch templates as well?

```console
$ npx nodemon -e js,mjs,json,html app.mjs
$ node --watch-path=./src --watch-path=./views src/server.js
```

Watch out with the second one: `--watch-path` **replaces** the normal watching. In my test with only `./views`, changes in the code weren't noticed any more. So name all folders.

## 3. Everything in memory is gone

My test server counts its visitors:

```console
$ curl localhost:3471        visit 1
$ curl localhost:3471        visit 2
   (I save a file)
$ curl localhost:3471        visit 1
```

Beginners are often surprised: "my list of users is empty again!" Everything you keep in a variable lives only as long as the program. In real life, a deployment does the same thing. What should stay belongs into a [database](../../Database/).

So the watcher is also a good teacher. If something breaks because of a restart, it would break in production as well.

## 4. "Address already in use"

```
Error: listen EADDRINUSE: address already in use :::3000
```

**There's already a program on this port.** Nearly always, it's your own: in another terminal, or left over from earlier. While I was testing for this note it happened to me too. I had stopped nodemon, and the server that it had started simply went on running.

Find it and end it:

```console
$ ss -ltnp | grep 3000                     # Linux
$ lsof -i :3000                            # Mac
$ netstat -ano | findstr :3000             # Windows
LISTEN 0  511  *:3000  users:(("node",pid=1157188,fd=21))
$ kill 1157188                             # Windows: taskkill /PID 1157188 /F
```

Look at the name first. If it says `postgres` or `docker`, better choose another port for yourself.

(On the internet you'll read that nodemon causes this error itself, and that `--signal SIGTERM` helps. I tried three restarts in a row with a normal server, and it didn't happen once.)

`--signal SIGTERM` is useful for something else: nodemon stops your app with an unusual signal (`SIGUSR2`), so your [code for a polite shutdown](../07-builtin-node-modules/03-http.md) never runs. With this option, it does. `node --watch` sends `SIGTERM` anyway.

## 5. Which one should I take?

| | `node --watch` | nodemon |
|---|---|---|
| Install | nothing | `npm install --save-dev nodemon` |
| TypeScript files | runs them directly | with the same Node, too |
| Restart by hand | no | `rs` |
| Start other programs | no | `nodemon --exec "python app.py" -e py` |
| Folders that don't report changes | no | `-L` looks every second |

**For a new project: `node --watch`.** If a project already has nodemon, there's no reason to change it.

The last row is for this situation: your code is on Windows or a Mac, and it runs in a Docker container. Then changes sometimes don't reach the container, and nothing ever restarts. `nodemon -L` helps, but it needs more power.

## 6. Not in production

A watcher is only for you. In production, the files don't change, so there's nothing to watch. And if your app crashes, nodemon **waits for you to change a file**. At three in the morning, nobody will.

There you use something that restarts after a crash: [Docker's `--restart`, systemd](../../Operations/28-docker-cicd-deployment/), or [Kubernetes](../../Operations/30-cloud-and-kubernetes/). Hence the two scripts:

```json
"dev": "node --watch --env-file=.env src/server.js",
"start": "node src/server.js"
```

## Cheat sheet

```
node --watch --env-file=.env app.js      the simple way
node --watch-path=./src --watch-path=…   replaces the normal watching. Name them all
npx nodemon -e js,json,html app.js       more kinds of files
rs + Enter                               restart nodemon by hand
EADDRINUSE                               an old copy is still running: ss -ltnp | grep 3000
memory is empty after each restart       that's the same in production
```

## Practice

You save a file, the terminal says `Restarting`, but the browser still shows the old text. Name two possible reasons.

<details>
<summary>Answer</summary>

1. The browser didn't ask again, because it has the page in its **cache**. Try `curl`, or reload with Ctrl+Shift+R.
2. You're talking to **another** copy. An old one is on port 3000, and the new one is on a different port, or crashed with `EADDRINUSE` a few lines further up.

(And the classic: you've edited a file with the same name in another folder.)

</details>

---

[← 09 index](./README.md) · **Next:** [02. dotenv](./02-dotenv.md) →
