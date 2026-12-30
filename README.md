[![Learn backend development by watching it break](./.github/preview.png)](https://ashiii27.github.io/learn-backend-development/)

# Learn Backend Development

[![checks](https://github.com/Ashiii27/learn-backend-development/actions/workflows/checks.yml/badge.svg)](https://github.com/Ashiii27/learn-backend-development/actions/workflows/checks.yml)

A free course, from "what is a server?" to system design and job interviews. 34 topics in 10 stages.
You run code that looks right, see what really happens, and then fix it.

**[Read it as a website](https://ashiii27.github.io/learn-backend-development/)** (with search) ·
**[Open the roadmap](./ROADMAP.md)** (in which order, and where to start for your level)

## Six things that look right

Each of these is an example you can start yourself:

| What you do | What happens | Why |
|---|---|---|
| 20 people borrow the last copy of a book at once | **17 of them get it** | [Service layer](./Express/16-database-to-express/03-service-layer.md) |
| 50 orders at once, saved in a JSON file | **1 is left**, and there's no error | [Why databases?](./Database/14-data-persistence-concepts/01-why-we-need-databases.md) |
| `deleteMany({ where: { orderId: id } })` with a typo, so `id` is `undefined` | **the whole table is empty** | [CRUD with Prisma](./Database/15b-postgresql-prisma/05-crud-with-prisma-client.md) |
| Ada logs out | **her access token still works** | [Staying logged in](./Security/19-authentication-and-authorization/03-staying-logged-in.md) |
| You deploy while 20 visitors click around | **112 requests fail**. Done differently: none | [Deploying](./Operations/28-docker-cicd-deployment/02-deploying-while-people-use-it.md) |
| 3 people upload 90 MB each | **317 MB more memory**. Done differently: 33 | [File uploads](./BeyondREST/26-realtime-webhooks-uploads/04-file-uploads.md) |

## Who it's for

| You | Start with |
|---|---|
| have never programmed | [Stage 1](./ROADMAP.md#stage-1-how-computers-talk-to-each-other), and take your time |
| know JavaScript | Stage 1, then skim Stage 2 |
| come from Python, Go, Java or C# | [the same API in five languages](./Languages/18-one-api-five-languages/) |
| already build APIs | [Stage 4](./ROADMAP.md#stage-4-store-data-without-losing-it), and everything after it |
| want to see how it all fits together | [one complete project](./production-grade-expressjs-backend-guide.md), explained file by file |
| have interviews soon | [System design](./SystemDesign/32-system-design/) and [getting the job](./Career/34-getting-the-job/) |

The main path uses Node.js. Many notes also show how it's done in Python, Go, Java and C#.

## What a backend does

When you tap "Pay" in an app, the screen is the small part. Somewhere else, a
program checks who you are, checks that the item is in stock, charges your card
exactly once, saves the order, and sends a receipt. If the network drops halfway
through, it still has to get the right answer. That program is the backend, and
this repo teaches you to build it.

```mermaid
sequenceDiagram
  actor You as You, in the app
  participant Backend
  participant DB as Database
  participant Bank as Payments
  You->>Backend: tap "Pay"
  Note over Backend: who is this? may they?
  Backend->>DB: in stock? keep one aside
  Backend->>Bank: charge the card, exactly once
  Bank-->>Backend: paid
  Backend->>DB: save the order
  Backend-->>You: thank you!
  Note over Backend: later: send the receipt
```

## How to use this repo

1. **Follow the roadmap in order** if you're new. Later topics rely on earlier ones.
2. **Type the code and run it.** Reading about a timeout isn't the same as watching
   a request hang.
3. **Break it on purpose.** Most notes show a failure along with its real output. Try
   to cause it yourself, then fix it.
4. **Use the "move on when you can" line** at the end of each stage. If you can't do
   it yet, that's the stage to stay on.

Each note says what was run, and on which version. Where something was not run, the
note says that too.

## What you need

- A computer with a terminal (on Windows, use WSL)
- [Node.js](https://nodejs.org/) 22.13 or newer
- [Python](https://www.python.org/) 3, for some of the examples and tests
- [Git](https://git-scm.com/)
- From Stage 4: [Docker](https://docs.docker.com/get-docker/), or PostgreSQL installed
  directly

## Everything in it

- **[Foundations](./Foundations/)** — the layer-zero concepts: networking, HTTP,
  DNS, addressing.
  - [How the Internet Works](./Foundations/01-how-the-internet-works/) — URL to
    response, client/server, HTTP/HTTPS, request/response cycle, IP/ports/DNS,
    status codes.
  - [Terminal / Command Line Basics](./Foundations/02-terminal-command-line-basics/)
    — navigating directories, creating files & folders, running scripts,
    environment variables.
  - [Node.js Core](./Foundations/04-nodejs-core/) — the V8 runtime, Node vs
    browser JS, blocking vs non-blocking, event-driven architecture.
  - [Node.js Essentials](./Foundations/05-nodejs-essentials/) — REPL, running
    files, global objects, CommonJS vs ES modules, how the module system works.
  - [Built-in Node Modules](./Foundations/07-builtin-node-modules/) — `path`,
    `fs`, `http` (raw server), `url`, `os`, `events`.
  - [Essential Dev Tools](./Foundations/09-essential-dev-tools/) — `nodemon`
    (auto-restart), `dotenv` (`.env` files), ESLint (code quality), Prettier
    (formatting).
  - [Git and GitHub](./Foundations/17-git-and-github/) — commits, branches, undoing
    mistakes, leaked secrets, conflicts and code review.
- **[JavaScript](./JavaScript/)** — the language itself, runtime-independent.
  - [JavaScript Fundamentals](./JavaScript/03-javascript-fundamentals/) —
    types & coercion, functions & `this`, objects/arrays, array methods,
    template literals, ES6+ (spread/rest/modules), error handling, JSON.
  - [Asynchronous JavaScript](./JavaScript/06-async-javascript/) — callbacks &
    callback hell, promises, async/await, the event loop, timers & `nextTick`.
- **[Express](./Express/)** — the framework layer on top of `node:http`.
  - [Routing](./Express/10-routing/) — HTTP methods, route parameters
    (`req.params`), query strings (`req.query`), request bodies (`req.body`),
    `app.route()` chaining, and `express.Router()` for modular routes.
  - [Middleware](./Express/11-middleware/) — what middleware is, `next()` and
    its variants, application- vs router-level, built-in parsers and
    `express.static`, third-party (`cors`, `morgan`, `helmet`), error handling,
    and execution order.
  - [RESTful API Design](./Express/12-restful-api-design/) — what REST is,
    resource naming, CRUD mapped to HTTP methods, status codes, versioning, two people
    editing the same thing, and a complete API with tests.
  - [Calling and Debugging Your API](./Express/13-calling-and-debugging-your-api/) —
    curl, what each network failure means (in Node, Python and Go), API clients, and a
    method for finding bugs.
  - [Connecting Database to Express](./Express/16-database-to-express/) — the MVC
    pattern, who may know whom, the service layer with transactions, checking data, and a
    library API tested against a real PostgreSQL.
- **[Database](./Database/)** — the persistence layer: what a database buys you,
  SQL vs NoSQL, and the two client paths.
  - [Data Persistence Concepts](./Database/14-data-persistence-concepts/) — why
    files stop being enough, SQL vs NoSQL, choosing a database, and what an
    ORM/ODM actually does.
  - [PostgreSQL + Prisma](./Database/15b-postgresql-prisma/) — SQL basics,
    joins and the queries that quietly give the wrong number, setup, migrations, and
    reading and writing with Prisma 7.
  - [MongoDB + Mongoose](./Database/15-mongodb-mongoose/) — what belongs in one
    document, connecting, schemas, reading and writing, validation, hooks, and
    `populate`.
  - [Databases in Depth](./Database/22-databases-in-depth/) — query plans and indexes,
    isolation levels, locks and deadlocks, connection pools, safe migrations, and column
    types that cause trouble later.
- **[Security](./Security/)** — making an API safe to put on the internet.
  - [Authentication and Authorization](./Security/19-authentication-and-authorization/) —
    passwords, sessions and tokens, stolen tokens, ownership checks, logging in with
    Google, and the reset and two-factor flows people forget.
  - [API Security](./Security/20-api-security/) — injection, server-side request forgery,
    CORS, rate limits, secrets and dependencies, each with the attack and the fix.
- **[Testing](./Testing/)** — knowing that it works, and changing it without fear.
  - [Testing a Backend](./Testing/21-testing/) — tests that notice mistakes, fakes and
    real databases, API tests, and tests that only fail sometimes.
- **[Production](./Production/)** — staying fast and staying up when things break.
  - [Caching](./Production/23-caching/) — what a cache really saves, HTTP caching, stale
    data, stampedes and running Redis.
  - [Background Jobs and Queues](./Production/24-background-jobs-and-queues/) — a queue
    built from scratch, jobs that run twice, the outbox, and choosing a broker.
  - [Reliability](./Production/25-reliability/) — timeouts, retries, idempotency keys,
    circuit breakers, and deciding how reliable is enough.
- **[Beyond REST](./BeyondREST/)** — when "ask, and get an answer" isn't enough.
  - [Real-time, Webhooks and Uploads](./BeyondREST/26-realtime-webhooks-uploads/) —
    server-sent events, WebSockets, signed webhooks, and files too big for memory.
  - [GraphQL and gRPC](./BeyondREST/27-graphql-and-grpc/) — what each solves, what each
    costs, and how to choose.
- **[Operations](./Operations/)** — shipping it, and knowing how it's doing.
  - [Docker, CI/CD and Deployment](./Operations/28-docker-cicd-deployment/) — careful
    images, deploys that nobody notices, and the pipeline that checks this repository.
  - [Observability](./Operations/29-observability/) — finding one failed request among
    millions, with logs, metrics and traces.
  - [Cloud and Kubernetes](./Operations/30-cloud-and-kubernetes/) — where to run it, what
    each line of a Kubernetes file is for, networks and rights.
- **[System Design](./SystemDesign/)** — arranging the pieces, from one program to
  millions of users.
  - [Architecture](./SystemDesign/31-architecture/) — a tidy monolith, when to split it,
    events, and code that doesn't depend on its framework.
  - [System Design](./SystemDesign/32-system-design/) — a method for 40 minutes, the
    numbers worth knowing, and a URL shortener worked out from start to finish.
- **[Projects](./Projects/)** — building something you can show.
  - [Projects That Show What You Know](./Projects/33-projects/) — six projects with a
    "done when" list, and a ticket shop with a test that checks your version.
- **[Career](./Career/)** — getting hired.
  - [Getting the Job](./Career/34-getting-the-job/) — an eight-week plan, résumé, coding
    interviews, sixty backend questions, offers and the first weeks.
- **[Languages](./Languages/)** — the same ideas outside JavaScript.
  - [One API, Five Languages](./Languages/18-one-api-five-languages/) — one small API in
    Node.js, Python, Go, Java and C#, checked by one shared test.
- **[npm](./npm/)** — package management, kept in its own folder since it isn't a
  Foundation or a language topic.
  - [npm / yarn / pnpm](./npm/01-what-is-npm-yarn-pnpm.md) — what a package
    manager does, and how the three differ.
  - [`npm init` → package.json](./npm/02-npm-init-package-json.md) — every field,
    what to actually set, and what not to commit.
  - [Installing packages](./npm/03-installing-packages.md) — local vs global, and
    why global installs bite.
  - [dependencies vs devDependencies](./npm/04-dependencies-vs-devdependencies.md)
    — the five dependency fields, peers, overrides, `--omit=dev`.
  - [Semantic versioning](./npm/05-semantic-versioning.md) — `^`, `~`, the 0.x
    trap, prereleases, ranges vs the lockfile.
  - [npm scripts](./npm/06-npm-scripts.md) — `start`/`dev`/custom, pre/post
    hooks, `node_modules/.bin`, passing arguments.
  - [package-lock.json](./npm/07-package-lock-json.md) — why it matters, and
    `npm ci` vs `npm install`.
  - [`npx`](./npm/08-npx.md) — running binaries without installing them.
- **[Production-grade Express guide](./production-grade-expressjs-backend-guide.md)** —
  one complete TypeScript project, explained file by file, from the settings to the
  running containers. The project itself is in [`Projects/production-api`](./Projects/production-api/),
  and its tests run on every push. Best after Stage 4 of the roadmap.

## Contributing

Found a mistake, or want to add an example in your language? See
[CONTRIBUTING.md](./CONTRIBUTING.md). No contribution is too small: one wrong word corrected
helps everybody who comes after you.

If the course helped you, a star helps others find it.

## License

Use this however you like, including at work, in a course or in your own product. Just give
credit.

- **Code**, including the code samples inside the notes: [MIT](./LICENSE)
- **Notes and other text**: [CC BY 4.0](./LICENSE-CC-BY-4.0.txt). Credit "Ashiii27", link to this
  repository, and say if you changed anything.
