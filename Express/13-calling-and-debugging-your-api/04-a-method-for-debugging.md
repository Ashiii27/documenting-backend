# 04. A Method for Debugging

> Beginners change things until it works. Experienced engineers ask a question that cuts
> the problem in half, then ask another.

> **Verification:** the outputs below were captured on Node 26 and curl 8.24. Only the user
> name in the `lsof` output was changed.

## The method

1. **Reproduce it.** Find one command that shows the bug every time.
2. **Read the whole error.** The useful part is often the last line, or the `cause`.
3. **Halve the problem.** Did the request reach the server? Did the data leave the
   database? Pick the middle and look.
4. **Guess once, then test the guess.** "If I'm right, this log line will print a string."
5. **Change one thing.** If you change three and it works, you've learned nothing.
6. **Explain it before you fix it.** If you can't say why it broke, the bug has moved, not
   gone.
7. **Leave a test behind** so it can't come back.

## Halving a backend problem

A request passes through these stages. Check the middle one first, not the first one:

```
client → DNS → connection → proxy → your app → middleware → handler → database
```

| Question | How to check |
|---|---|
| Does the request arrive at all? | look for it in the app's log |
| Does it arrive correctly? | log the method, URL and body at the top of the handler |
| Is the data right in the database? | run the query yourself in `psql` |
| Is the response right when it leaves? | `curl -i` straight to the app, skipping the proxy |

If curl to the app works and curl through the proxy doesn't, your code is fine and you've
ruled out half the system in one step.

## A real example: the empty user

A user exists, but the API returns this:

```console
$ curl "http://localhost:4322/a?id=1"
{"user":{}}
```

Look closely. It isn't `null` and it isn't an error. It's an **empty object**. The code:

```js
const users = new Map([[1, { id: 1, name: 'Ada' }]]);
const findUser = async (id) => users.get(id);

res.end(JSON.stringify({ user: findUser(Number(id)) }));   // ❌ no await
```

`findUser` is `async`, so it returns a promise, and a promise turned into JSON is `{}`.
Remember this one: **an unexpected `{}` in a Node response usually means a missing
`await`.**

The next attempt adds `await`, and drops the `Number(…)`:

```console
$ curl "http://localhost:4322/b?id=1"
{}
```

Now `user` has disappeared completely. That's a different symptom, so it's a different bug.
`JSON.stringify` drops fields that are `undefined`, so the lookup found nothing. Don't
guess why. Log what the code is really comparing:

```js
console.log({ id, type: typeof id, keys: [...users.keys()] });
```

```
{ id: '1', type: 'string', keys: [ 1 ] }
```

There it is: `'1'` is not `1`. **Everything in a URL is text.** Convert it at the edge of
your app, which is what [validation](../16-database-to-express/04-data-validation-zod-joi.md)
is for.

```console
$ curl "http://localhost:4322/c?id=1"
{"user":{"id":1,"name":"Ada"}}
```

Notice the log line prints the **type** as well as the value. `console.log(id)` would have
printed `1`, and you'd have moved on.

### The same bugs in other languages

| Language | Forgetting to wait | Text compared with a number |
|---|---|---|
| Node.js | `{}` in the response, no error | silently not found |
| Python | a warning that the coroutine "was never awaited" | silently not found: `"1" != 1` |
| Go | not possible in this form; calls wait by default | won't compile |
| Java, C# | you get a `Future` or `Task` and not the value, and the compiler often catches it | usually won't compile |

This is a large part of why teams move to TypeScript: it turns the silent cases into errors
you see before running anything.

## Two problems everyone hits

### "Address already in use"

```
Error: listen EADDRINUSE: address already in use :::4322
```

Another program has the port, very often an older copy of your own server. Find it:

```console
$ lsof -nP -iTCP:4322 -sTCP:LISTEN
COMMAND      PID USER FD   TYPE  DEVICE SIZE/OFF NODE NAME
node-Main 637480 ada  21u  IPv6 1337992      0t0  TCP *:4322 (LISTEN)
```

Check what it is before you stop it, then `kill 637480`. Plain `kill` lets the program
finish its work. Keep `kill -9` for one that won't respond.

### It works with `127.0.0.1` but not with `localhost`

This server listens on one address only:

```console
$ curl http://127.0.0.1:4323/
hi
$ curl "http://[::1]:4323/"
curl: (7) Failed to connect to ::1:4323 after 2 ms: Could not connect to server
$ ss -ltn "sport = :4323"
State  Recv-Q Send-Q Local Address:Port
LISTEN 0      511        127.0.0.1:4323
```

The **Local Address** column says who can connect:

| Listening on | Reachable from |
|---|---|
| `127.0.0.1:3000` | this machine only, IPv4 |
| `[::1]:3000` | this machine only, IPv6 |
| `0.0.0.0:3000` | anywhere, IPv4 |
| `*:3000` or `[::]:3000` | anywhere |

You'll meet this again with Docker. Inside a container, `127.0.0.1` means *the container*,
so an app listening there can't be reached from outside, even with the port published. Make
it listen on `0.0.0.0`.

## Using a real debugger

Logs answer the question you thought of. A debugger lets you ask new ones while the program
is paused.

```bash
node --inspect-brk server.mjs      # then open chrome://inspect, or attach from VS Code
```

In VS Code, click beside a line number to set a breakpoint, then run "Debug: Attach to Node
Process". You'll use these most:

- **Conditional breakpoint:** pause only when `id === '42'`
- **Logpoint:** print a value without editing the code
- **Call stack:** see who called this function with the wrong value

Other languages have the same thing: `breakpoint()` in Python, Delve (`dlv debug`) in Go,
and the built-in debuggers in the Java and C# IDEs.

Never pause a debugger on a production server. Every request waits while you think.

## When you're stuck

- **Explain it out loud**, to a person or an object on your desk. You'll often stop halfway
  through a sentence.
- **Question what you're sure of.** Is this the file that's running? Is it the right
  database? Did the server restart? Put a deliberate error in and check that it appears.
- **Make it smaller.** Delete code until the bug disappears. The last thing you deleted
  matters.
- **Ask well.** Give the command, what you expected, what happened, and what you've ruled
  out.

## Cheat sheet

```
reproduce → read → halve → guess → change one thing → explain → test

{} in a Node response        missing await
field missing from JSON      the value was undefined
log the type, not only the value: console.log({ id, type: typeof id })

lsof -nP -iTCP:3000 -sTCP:LISTEN     who has the port
ss -ltnp                             everything that is listening
listen on 0.0.0.0 inside a container
```

---

[← 03. API clients](./03-api-clients.md) · [13 index](./README.md) · [Express index](../README.md)
