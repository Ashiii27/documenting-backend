# documenting-backend

Notes on backend engineering, written to be read end-to-end rather than skimmed.

## Contents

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
    resource naming, CRUD mapped to HTTP methods, status codes, versioning
    (`/api/v1`), and a complete CRUD API built end to end.
  - [Connecting Database to Express](./Express/16-database-to-express/) — the MVC
    pattern, separating routes → controllers → models, the service layer
    (transactions, mapping database errors to HTTP), and request validation
    with Zod or Joi.
- **[Database](./Database/)** — the persistence layer: what a database buys you,
  SQL vs NoSQL, and the two client paths.
  - [Data Persistence Concepts](./Database/14-data-persistence-concepts/) — why
    files stop being enough, SQL vs NoSQL, choosing a database, and what an
    ORM/ODM actually does.
  - [MongoDB + Mongoose](./Database/15-mongodb-mongoose/) — documents and
    collections, connecting, schemas & models, CRUD, validation, methods &
    statics, and `populate`.
  - [PostgreSQL + Prisma](./Database/15b-postgresql-prisma/) — SQL basics,
    tables/relationships/joins, setup, Prisma schema & migrations, and CRUD with
    Prisma Client.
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
