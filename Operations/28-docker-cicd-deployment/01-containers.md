# 01. Containers

> "It works on my machine." Fine, then we'll ship your machine.

> **Verification:** both images were built and started with Docker 28, from the
> [careful](./examples/Dockerfile) and the [careless](./examples/Dockerfile.careless) Dockerfile.

## What it is

An **image** is a folder with everything your program needs: the code, the libraries, the right version of Node. A **container** is a program started from that folder, which sees only that folder.

It isn't a small virtual machine. There's no second operating system. It's a normal process on the host, with walls around it. That's why it starts in under a second, and why the walls are thinner than a real VM's.

## Two Dockerfiles

The careless one is what most first tutorials show:

```dockerfile
FROM node:26-slim
COPY . .
CMD npm start
```

It works. Now compare it with a careful one:

| | Careless | Careful |
|---|---|---|
| Runs as | `root` | `node` |
| What's inside | `.env`, the Dockerfile, everything in the folder | `package.json server.mjs` |
| Stopping it | **11.2 s**, killed | 2.3 s, finished its work |

### Your secrets are inside

`COPY . .` copies **everything**, and that includes `.env`:

```
$ docker run --rm careless cat .env
API_KEY=not-a-real-key
```

Whoever can download the image has your keys. A `.dockerignore` file keeps things out:

```
node_modules
.git
.env*
```

**Deleting it later doesn't help.** An image is a stack of layers, and each only adds to the one below:

```dockerfile
COPY .env .
RUN rm .env
```

```
ls: .env: No such file or directory
found in a layer: .env → API_KEY=not-a-real-key
```

Gone from the last layer, and still there for anyone who looks in the first. The same is true for `ARG` and `ENV`. If a build really needs a secret, use `RUN --mount=type=secret`. If the **running** app needs it, give it when starting.

```mermaid
flowchart BT
  l1["layer: node:26-alpine"] --> l2["layer: COPY .env<br/>the key is in here, for good"]
  l2 --> l3["layer: RUN rm .env<br/>only a note that says 'hide it'"]
  l3 --> c["what the container sees:<br/>no .env"]
  class l2 bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

### It can't hear you

```
careless
   (11.2 s)
   dev is ready on port 3000

careful
   (2.3 s)
   dev is ready on port 3000
   dev got SIGTERM
   dev finished its work and stopped
```

Docker asks a container to stop by sending it a signal, waits 10 seconds, and then kills it. In the careless version, the signal went to a shell, and **never reached Node**. So every deploy takes 10 seconds longer and cuts off whoever is being served.

The nasty part: it depends on the image. With `node:26-alpine`, the same line stops cleanly, because its shell behaves differently. [Here are the details](../../npm/06-npm-scripts.md). With `["node", …]` you don't have to think about it.

```dockerfile
CMD npm start                    # ❌ a shell, which starts npm, which starts node
CMD ["node", "server.mjs"]       # ✅ node itself
```

[Note 02](./02-deploying-while-people-use-it.md) shows what your server should do with that signal.

### It runs as root

If someone breaks into your app, they're `root` inside the container. `USER node` is one line. Most base images have such a user, and otherwise you create one.

## Fast builds

Docker keeps the result of each step and reuses it until something changes. **After the first change, everything below is done again.** So put what changes least at the top:

```dockerfile
COPY package*.json ./        # changes once a week
RUN npm ci                   # slow, so we want to keep it
COPY . .                     # changes all the time
```

After editing the server, only the last steps ran again:

```
#8  COPY package*.json ./                 CACHED
#10 RUN … npm ci                          CACHED
#11 COPY . .
#12 RUN node --test
```

With `COPY . .` first, each small change would install everything again.

## Two stages

```dockerfile
FROM node:26-alpine AS build       # tools, tests, source code
…
FROM node:26-alpine                # a fresh start
COPY --from=build /app/server.mjs ./
```

Compilers and test tools stay behind in the first stage. For compiled languages, the difference is huge:

| Language | Build in | Run in |
|---|---|---|
| Go | `golang` | `scratch` or distroless: just your one file |
| Java | a JDK image | a JRE image |
| C# | `dotnet/sdk` | `dotnet/aspnet` |
| Python | `python` with build tools | `python:…-slim` with the finished `.venv` |
| Node.js | `node` | `node:…-alpine` or `-slim`, without dev packages |

**Alpine** images are small, but they use a different C library (musl). Some Python and Node packages with C code are slower there, or don't install. If something odd happens, try `-slim`.

## Your whole project with one command

[`compose.yaml`](./examples/compose.yaml) starts the API, PostgreSQL and Redis together:

```bash
docker compose up
```

Things worth noticing in it:

- Inside, containers call each other by name: `db`, not `localhost`. That's the number one beginner problem.
- `depends_on` with `service_healthy` waits until the database **answers**. The simple form only waits until it has started.
- `127.0.0.1:3000:3000` can only be reached from your computer. With plain `3000:3000`, everybody in the café can, and on Linux Docker goes **around** your firewall.
- Without a volume, the data disappears with the container.

## Pitfalls

- **`latest`.** It's something else next month. Write the version, and for full safety the digest (`node:26-alpine@sha256:…`).
- **Never rebuilding.** The security updates in the base image only arrive with a new build. Do it weekly.
- **Writing files inside.** They're lost at the next deploy.
- **Logs in a file.** Write to standard output and let the platform collect them.
- **Memory.** Tell the container its limit, and check that your language respects it.

## Cheat sheet

```
.dockerignore       .env, .git, node_modules
order               package files → install → code
two stages          build with everything, run with little
USER                not root
CMD ["…"]           the list form, so signals arrive
secrets             never in the image, not even deleted ones
versions            exact, rebuilt weekly
```

---

[28 index](./README.md) · **Next:** [02. Deploying while people are using it](./02-deploying-while-people-use-it.md) →
