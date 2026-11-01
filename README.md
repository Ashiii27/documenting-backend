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
- **[JavaScript](./JavaScript/)** — the language itself, runtime-independent.
  - [JavaScript Fundamentals](./JavaScript/03-javascript-fundamentals/) —
    types & coercion, functions & `this`, objects/arrays, array methods,
    template literals, ES6+ (spread/rest/modules), error handling, JSON.
  - [Asynchronous JavaScript](./JavaScript/06-async-javascript/) — callbacks &
    callback hell, promises, async/await, the event loop, timers & `nextTick`.
