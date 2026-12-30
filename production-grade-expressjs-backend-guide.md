# Designing a Production-Grade Backend with Express.js

### One complete project, file by file: from an empty folder to a running system

> Your API works on your computer. Now 500 people use it at once, one of them sends garbage, another tries out passwords, and you put a new version online in the middle of all that. What has to be there so that nobody notices?

This guide walks through **one finished project** that you can start, change and break: [`Projects/production-api`](./Projects/production-api/). The topics of the course explain each piece on its own. Here you see how the pieces fit together.

> **Verification:** the project runs on Node 26 with Express 5, Prisma 7, PostgreSQL 17 and Redis 8. Its 39 tests run on every push, and so does the complete start in containers. A script makes sure that the code shown here is the code of the project. Parts that aren't in the project (uploads, tracing, a reverse proxy) say so.

**New to this?** Do Stages 1 to 4 of the [roadmap](./ROADMAP.md) first. Then read sections 0 to 11 here, with the project open next to them. Take a break. Sections 12 to 23 can wait until you need them.

**In a hurry?** Section [24](#24-the-checklist) is the checklist, and section [26](#26-what-this-guide-used-to-get-wrong) lists the mistakes that were in this guide itself. They're the ones you'll find in most tutorials.

## Contents

| Basics | Around the edges | Out into the world |
|---|---|---|
| [0. What does "production-grade" mean?](#0-what-does-production-grade-mean) | [12. Logging in](#12-logging-in) | [20. Seeing what it does](#20-seeing-what-it-does) |
| [1. The tools, and why these](#1-the-tools-and-why-these) | [13. The cache](#13-the-cache) | [21. Into a container](#21-into-a-container) |
| [2. Start it first](#2-start-it-first) | [14. Things that may take a while](#14-things-that-may-take-a-while) | [22. Checked on every push](#22-checked-on-every-push) |
| [3. The map](#3-the-map) | [15. Uploads](#15-uploads) | [23. Running it](#23-running-it) |
| [4. Settings](#4-settings) | [16. Rules for the API](#16-rules-for-the-api) | [24. The checklist](#24-the-checklist) |
| [5. Logs](#5-logs) | [17. Security, looked at from outside](#17-security-looked-at-from-outside) | [25. Now you](#25-now-you) |
| [6. Starting and stopping](#6-starting-and-stopping) | [18. Tests](#18-tests) | [26. What this guide used to get wrong](#26-what-this-guide-used-to-get-wrong) |
| [7. The way in: middleware](#7-the-way-in-middleware) | [19. A description that's never wrong](#19-a-description-thats-never-wrong) | |
| [8. Errors](#8-errors) | | |
| [9. Checking what comes in](#9-checking-what-comes-in) | | |
| [10. The database](#10-the-database) | | |
| [11. A module from top to bottom](#11-a-module-from-top-to-bottom) | | |

---

## 0. What does "production-grade" mean?

Not "with Kubernetes". It means that somebody has thought about four questions:

1. What happens when **this part fails**?
2. What happens when **1,000 people** do it at the same moment?
3. What happens when somebody sends **garbage, on purpose**?
4. How will I **find the reason**, at 3 in the morning?

| | On your computer | For real people |
|---|---|---|
| Input | is what you expected | is checked before anything happens |
| Errors | you see them on the screen | users get a short answer and a number, you get the details |
| Two at once | never happens | the database has the last word |
| Settings | are in the code | come from outside, and get checked at the start |
| A new version | Ctrl+C, start again | nobody loses a request |
| Slow things | you wait | a second program does them |
| "It works" | you tried it | tests try it, on every push |

You don't need all of it for every project. A tool for five colleagues doesn't need a queue. But leave things out **on purpose**, and not because nobody thought of them.

## 1. The tools, and why these

| For | Here | Why | Also good |
|---|---|---|---|
| Language | TypeScript | finds typing mistakes and forgotten cases before you start it | JavaScript with JSDoc |
| Web | [Express 5](./Express/) | small, known everywhere, and errors in `async` functions arrive | Fastify, Hono, NestJS |
| Data | [PostgreSQL](./Database/15b-postgresql-prisma/) | reliable, and can do far more than you need today | MySQL |
| Access to it | Prisma 7 | types and migrations from one description | Drizzle, Kysely, plain SQL |
| Checking input | Zod 4 | the check and the type are the same thing | Valibot, TypeBox |
| Short-term memory | Redis 8 | limits, cache and queue, shared by all servers | Valkey |
| Jobs | BullMQ | repeats, waits, limits | pg-boss (only needs PostgreSQL) |
| Logs | pino | JSON, and fast | winston |
| Passwords | argon2 | slow on purpose | bcrypt, scrypt |
| Tests | Vitest, Supertest | through HTTP, without opening a port | `node:test` |

The names change every few years, and the jobs don't. In your language:

| For | Python | Go | Java | C# |
|---|---|---|---|---|
| Web | FastAPI | `net/http`, chi | Spring Boot | ASP.NET Core |
| Data and migrations | SQLAlchemy, Alembic | pgx or sqlc, goose | JPA or jOOQ, Flyway | EF Core |
| Checking input | Pydantic | validator | Jakarta Validation | DataAnnotations, FluentValidation |
| Jobs | Celery, arq | River, asynq | Spring Batch, JobRunr | Hangfire |
| Logs | structlog | `log/slog` | Logback with JSON | Serilog |
| Tests with a database | pytest, Testcontainers | `testing`, Testcontainers | JUnit, Testcontainers | xUnit, Testcontainers |

Choose boring tools. When something breaks at night, you want to find a hundred people who had the same problem before you.

## 2. Start it first

Before you read any more, let it run. You need Node 24 or newer, and Docker.

```bash
cd Projects/production-api
docker compose up -d --wait     # PostgreSQL and Redis
npm ci
npm run generate                # Prisma writes the types for our tables
cp .env.example .env            # put a JWT_SECRET in. The file says how
npm run migrate:deploy && npm run seed
npm run dev                     # http://localhost:4000/docs
```

You can click your way through all routes at `/docs`. In a second terminal, `npm run dev:worker` starts the program that sends the "emails".

### Three decisions about TypeScript

[`package.json`](./Projects/production-api/package.json):

```json
  "scripts": {
    "dev": "node --watch --env-file=.env src/server.ts | pino-pretty",
    "dev:worker": "node --watch --env-file=.env src/worker.ts | pino-pretty",
    "build": "tsc -p tsconfig.build.json",
    "start": "node --enable-source-maps dist/server.js",
    "start:worker": "node --enable-source-maps dist/worker.js",
```

**No build while developing.** Node can run `.ts` files itself. It simply removes the types. ⚠️ It doesn't *check* them, though: a program with type errors starts without a word. The check is `npm run typecheck`, and it runs in CI.

**A build for production.** `tsc` writes JavaScript to `dist/`. The container then needs neither TypeScript nor the sources.

[`tsconfig.json`](./Projects/production-api/tsconfig.json):

```json
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
// …
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "allowImportingTsExtensions": true,
    "rewriteRelativeImportExtensions": true,
```

| Setting | What it's for |
|---|---|
| `strict` | "this might be missing" becomes an error. Without it, TypeScript is only half as useful |
| `noUncheckedIndexedAccess` | `list[0]` may be `undefined`. The list could be empty |
| `erasableSyntaxOnly` | forbids the few things that Node can't just remove, such as `enum` |
| `rewriteRelativeImportExtensions` | you write `./app.ts`, and in `dist/` it says `./app.js` |

**The linter knows the types.** That's slower, and worth it, because it finds a forgotten `await`:

[`eslint.config.js`](./Projects/production-api/eslint.config.js):

```js
export default defineConfig(
  globalIgnores(['dist', 'coverage', 'src/generated']),
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked, // knows the types, and so it finds forgotten awaits
```

A missing `await` in front of `users.erase(id)` means: the answer says "deleted", and the error a moment later ends your program. Tests rarely notice, because it usually works.

## 3. The map

```
src/
├── server.ts            starts everything, and stops it politely
├── app.ts               puts the parts together, starts nothing
├── worker.ts            a second program: does what may take a while
├── config/env.ts        the settings
├── lib/                 database, Redis, logs, metrics, outbox, errors
├── middlewares/         who is it? how often? what went wrong?
├── docs/openapi.ts      the description for other programs
└── modules/
    ├── auth/            registering, logging in, staying logged in
    ├── users/           a module with all layers
    └── posts/           a small module, in one file
prisma/                  the tables, and how they got there
tests/                   through HTTP, with a real database
```

**Folders by subject, not by kind.** With `controllers/`, `services/` and `models/`, one change to "posts" takes you through five folders. With `modules/posts/`, it's all in one place, and you can delete it in one go.

**A small module may be one file.** `posts/posts.ts` has 60 lines and nobody gets lost in there. Split it when it hurts, as in `users/`. Four files for one `SELECT` don't make a program better.

### Who knows what

```mermaid
flowchart LR
  req([request]) --> R["routes<br/>HTTP: address, numbers"]
  R --> S["service<br/>the rules"]
  S --> Q["repository<br/>the queries"]
  Q --> DB[("PostgreSQL")]
  S --> C[("Redis")]
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  class S good
```

| Layer | Knows | Doesn't know |
|---|---|---|
| Routes | addresses, status codes, cookies | who may do what |
| Service | the rules: "only your own profile" | HTTP and SQL |
| Repository | queries | why somebody is asking |

The service in the middle is the valuable part. It can be used by a route, by the worker or by a test, because it never sees `req` or `res`.

### Everything is handed over

None of these files says `import { db } from …` and uses it. They get what they need:

[`src/app.ts`](./Projects/production-api/src/app.ts):

```ts
  const tokens = createTokens({ secret: env.JWT_SECRET, minutes: env.ACCESS_TOKEN_MINUTES });
  const auth = createAuthService({ db, tokens, days: env.REFRESH_TOKEN_DAYS });
  const users = createUsersService({ users: usersRepository(db), cache: createCache(redis) });
  const posts = createPostsService(db);
  const loggedIn = authenticate(tokens);
```

That looks like more work. It pays off the first time you write a test: hand over a pretend database, and you're done. No tricks with replaced modules. More about this in [31](./SystemDesign/31-architecture/).

## 4. Settings

> A server that starts without its password for the database, and only tells you when the first customer comes.

All settings come from **environment variables**. That way, the same program runs on your computer, in CI and in production. And they're checked **once, at the start**:

[`src/config/env.ts`](./Projects/production-api/src/config/env.ts):

```ts
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: number(4000),
  METRICS_PORT: number(9091),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
// …
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_POOL: number(10),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_SECRET: z.string().min(32, 'needs at least 32 characters. .env.example shows how to make one'),
// …
const result = schema.safeParse(process.env);
if (!result.success) {
  // Only names and reasons. Never the values: there are passwords among them
  const reasons = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  process.stderr.write(`The settings are wrong:\n${reasons.join('\n')}\n`);
  process.exit(1);
}
export const env = Object.freeze(result.data);
```

Here's what you get when the secret is missing. The process ends with exit code 1, and the platform doesn't send anybody there:

```
The settings are wrong:
  JWT_SECRET: needs at least 32 characters. .env.example shows how to make one
```

- **Names and reasons, never the values.** Error messages end up in logs, and `DATABASE_URL` contains a password.
- **Only this file reads `process.env`.** Everything there is text or missing. Behind this door, `PORT` is a number.
- ⚠️ `z.coerce.boolean()` turns the text `"false"` into `true`, because it isn't empty. Use `z.stringbool()`.
- `.env` stays out of Git, and `.env.example` goes in. In production, the values come from the platform or a [secret manager](./Security/20-api-security/05-secrets-and-dependencies.md).

## 5. Logs

[`src/lib/logger.ts`](./Projects/production-api/src/lib/logger.ts):

```ts
// Always JSON, always to stdout. `npm run dev` makes it pretty with a pipe, so the program doesn't have to know.
export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'production-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  // A second net, in case somebody logs a whole object after all
  redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]', '*.password', '*.passwordHash'],
});
```

- **JSON, one line per event, to stdout.** Then you can ask questions: "all errors of request `4c18…`". Where the lines are kept is the platform's job.
- **The program doesn't know about pretty printing.** `npm run dev` sends the output through `pino-pretty`. ⚠️ If the program loads the pretty printer itself, it needs a development package. This guide used to do that, and in the container the server didn't start.
- **`redact` is a second net**, not the first one. The first one is: don't log whole objects.

Each request gets a number. It's in every line, in the header `x-request-id`, and in every error message. A user sends you a screenshot, and you find the line.

[`src/app.ts`](./Projects/production-api/src/app.ts):

```ts
  app.use(pinoHttp({
    logger,
    genReqId(req, res) {
      const given = req.headers['x-request-id'];
      const id = typeof given === 'string' && /^[\w-]{8,64}$/.test(given) ? given : randomUUID();
      res.setHeader('x-request-id', id);
      return id;
    },
    customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
```

⚠️ Accept a number from outside only if it looks like one. Otherwise, somebody writes their own lines into your log.

| Level | For | Example |
|---|---|---|
| `fatal` | it's over | wrong settings, uncaught error |
| `error` | somebody has to look | unexpected error, job failed for good |
| `warn` | strange, but it works | Redis is gone, an old token was used again |
| `info` | what happened | started, request answered |
| `debug` | only while searching | |

A 404 or a wrong password isn't an `error`. If everything is red, nobody looks any more. More in [29](./Operations/29-observability/01-logs-you-can-search.md).

## 6. Starting and stopping

`app.ts` builds the application, and `server.ts` starts it. With this split, tests can use the real application without a port.

[`src/server.ts`](./Projects/production-api/src/server.ts):

```ts
// After an error that nobody expected, nobody knows what still works. Write it down and end.
// Docker or Kubernetes starts a fresh one.
process.on('uncaughtException', (err) => { // rejected promises arrive here as well
  logger.fatal({ err }, 'uncaught');
  process.exit(1);
});
// …
const db = createDb();
await db.$queryRaw`SELECT 1`; // no database, no start
const redis = await createRedis(); // it may come later, or go away: then it's slower, but it works
// …
server.keepAliveTimeout = 65_000; // longer than the load balancer's (AWS: 60 s), or there are odd 502s
server.requestTimeout = 30_000; // nobody may take longer than this to send a request
server.listen(env.PORT, () => logger.info({ port: env.PORT }, 'listening')); // http: only called if it worked
```

- **No database? Don't start.** Then the old version keeps running, instead of a new one that can't do anything.
- **No Redis? Start anyway.** Without it, we're slower, but we work. Decide this for each thing you depend on.
- **After an unexpected error: write it down and end.** Nobody knows what state the program is in. A fresh one is started within seconds.
- `server.listen` belongs to `node:http` here. Its callback only runs if it worked. With Express 5's `app.listen`, [the callback also gets the error](./Express/10-routing/), and many programs say "listening" although the port is taken.

### Leaving without slamming the door

On every deployment, your program gets the signal `SIGTERM`: "please finish". If you ignore it, all running requests are cut off.

```mermaid
sequenceDiagram
  participant P as Platform
  participant S as Our server
  participant L as Load balancer
  P->>S: SIGTERM
  Note over S: step 1<br/>/health/ready says no,<br/>but goes on answering
  L->>S: ready?
  S-->>L: 503
  Note over L: sends new visitors<br/>somewhere else
  Note over S: step 2<br/>take nobody new,<br/>finish what's running
  Note over S: step 3<br/>only now close<br/>the database
  S-->>P: exit code 0
```

[`src/server.ts`](./Projects/production-api/src/server.ts):

```ts
async function stop(signal: string) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'finishing what is running');
  setTimeout(() => { // less than the 30 seconds that Kubernetes gives us
    logger.error('took too long');
    process.exit(1);
  }, 20_000).unref();

  await sleep(env.DRAIN_SECONDS * 1000); // 1. /health/ready says no. Work on until it's noticed
  await new Promise((done) => server.close(done)); // 2. nobody new, finish the rest
  metrics.close();
  await db.$disconnect(); // 3. only now the database
  redis.disconnect();
  logger.info('done');
}
```

Tried with a request that was half sent when the signal came. It was still answered:

```
{"signal":"SIGTERM","msg":"finishing what is running"}
the request that was running: 201
{"msg":"done"}          exit code 0
```

**Step 1 is missing in nearly every tutorial.** The load balancer only asks every few seconds. If you close at once, it keeps sending people to a closed door. Set `DRAIN_SECONDS` to a bit more than it takes to notice. [Topic 28](./Operations/28-docker-cicd-deployment/02-deploying-while-people-use-it.md) shows the difference with numbers.

## 7. The way in: middleware

Every request goes through the same stations. **The order is the program.**

```mermaid
flowchart TB
  req([request]) --> A["count and log<br/>sees everything"]
  A --> H{{"/health?"}}
  H -- yes --> HA([answer])
  H -- no --> B["helmet, cors, compression"]
  B --> L{{"too often?"}}
  L -- yes --> E
  L -- no --> J["read JSON, read cookies"]
  J --> T{{"logged in?"}}
  T -- no --> E["error handler"]
  T -- yes --> R["route → service"]
  R -- error --> E
  R --> OK([answer])
  E --> EA([error with a number])
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
  class OK,HA good
  class E,EA bad
```

| Position | Why there |
|---|---|
| Counting and logging first | otherwise you never see what was refused |
| Health before the limits | or a busy minute makes the platform restart you |
| Limit before reading the body | refusing should be cheap |
| Body with a maximum (100 kB) | or somebody sends 2 GB, and you keep it in memory |
| "Not found" and errors last | they're for what nobody else wanted |

Read [11](./Express/11-middleware/) if the order isn't clear to you yet.

### Which websites may call us?

`cors({ origin: env.CORS_ORIGINS, credentials: true })` with a list. ⚠️ `origin: true` means "everyone", including cookies. And CORS only protects people with a browser: `curl` doesn't care.

### Limits

[`src/middlewares/rateLimiter.ts`](./Projects/production-api/src/middlewares/rateLimiter.ts):

```ts
/** Counts in Redis, so that all copies of the server count together. */
export const limiter = (redis: Redis, name: string, limit: number, minutes: number, onlyFailures = false): RequestHandler =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: onlyFailures,
    passOnStoreError: true, // Redis is gone? Better no limit than no API
    logger: { error: warn, warn },
    store: new RedisStore({
      prefix: `limit:${name}:`,
      sendCommand: (command: string, ...args: string[]) => redis.call(command, ...args) as Promise<RedisReply>,
    }),
    handler: (_req, _res, next) => next(new AppError('too_many_requests', 'slow down, please, and try again later')),
  });
```

- **Counted in Redis.** If each of four servers counts for itself, the limit is four times as high.
- **Without Redis: no limit** (`passOnStoreError`). A decision. For a bank, the other one might be right.
- **Logging in: 10 failures in 15 minutes.** ⚠️ This counts per address. An attacker with 1,000 addresses gets 1,000 times as many. For real protection, count per account as well.

⚠️ **`trust proxy` is a security setting.** Behind a load balancer, all visitors seem to come from the same address. The real one is in `X-Forwarded-For`, but anybody can write into that. So say exactly how many proxies are in front of you:

| `TRUST_PROXY` | In reality | What happens |
|---|---|---|
| 0 | one load balancer | all users share one limit. The eleventh wrong password locks out everybody |
| 1 | nobody in front | everybody invents an address, and there's no limit any more |
| the right number | | works. There's a test for it |

## 8. Errors

There are two kinds, and they need opposite treatment:

| | Expected | Unexpected |
|---|---|---|
| Example | "this email is taken" | `Cannot read properties of undefined` |
| Whose fault? | nobody's, it's part of the job | ours |
| The user gets | the reason | "something went wrong", and a number |
| The log gets | one line | everything |

Expected errors have a **code** that programs can rely on. Texts get changed and translated. The service only says what's wrong. It doesn't know anything about status codes:

[`src/lib/errors.ts`](./Projects/production-api/src/lib/errors.ts):

```ts
export type ErrorCode =
  | 'invalid_input' | 'not_logged_in' | 'wrong_login' | 'not_allowed' | 'not_found'
  | 'email_taken' | 'key_reused' | 'too_many_requests';

export class AppError extends Error {
```

One place turns this into an answer:

[`src/middlewares/errorHandler.ts`](./Projects/production-api/src/middlewares/errorHandler.ts):

```ts
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) { // half of the answer is out already: only hanging up helps
    req.log.error({ err }, 'broke in the middle of the answer');
    return next(err);
  }
  const requestId = res.getHeader('x-request-id');
  if (err instanceof AppError) {
    if (STATUS[err.code] === 401) res.set('WWW-Authenticate', 'Bearer');
    return res.status(STATUS[err.code]).json({ code: err.code, detail: err.message, fields: err.fields, requestId });
  }
  const status = statusFromExpress(err);
  if (status) return res.status(status).json({ code: 'bad_request', detail: 'this request makes no sense', requestId });

  req.log.error({ err }, 'unexpected'); // everything for us …
  res.status(500).json({ code: 'internal', detail: 'something went wrong', requestId }); // … and nothing for others
};
```

```json
{ "code": "email_taken", "detail": "there is already an account with this email", "requestId": "4c1831d1-…" }
```

- **Errors in `async` functions arrive by themselves** since Express 5. In Express 4, they didn't: the visitor waited forever. That's what all the `asyncHandler` wrappers in old projects are for.
- **Headers already sent?** Then only `next(err)` helps, which hangs up. If you simply `return`, the visitor waits for the rest.
- **Other people's errors have a number too.** Broken JSON is a 400, too much is a 413, a strange charset a 415. ⚠️ If you only handle the ones you know, the others become a 500. Then somebody can set off your alarm with `/users/%E0%A4%A`.
- ⚠️ **Only trust `err.status` if Express made the error.** An error from a library that called another server may carry *its* 404 or 401.

## 9. Checking what comes in

Everything from outside is a claim. TypeScript doesn't help here: `req.body as User` checks nothing at all.

[`src/modules/auth/auth.schema.ts`](./Projects/production-api/src/modules/auth/auth.schema.ts):

```ts
export const Email = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const Register = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: Email,
  password: z.string().min(15, 'at least 15 characters. A sentence is fine').max(200), // length counts, not special characters
});
```

[`src/lib/validate.ts`](./Projects/production-api/src/lib/validate.ts):

```ts
/** Checks what comes from outside. What comes back has the right type, without any `as`. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  throw new AppError('invalid_input', 'some of the input is wrong', result.error.issues.map((i) => ({
    name: i.path.join('.') || ('keys' in i ? i.keys.join(', ') : ''),
    problem: i.message,
  })));
}
```

```ts
router.patch('/:id', async (req, res) => {
  res.json(await users.change(actorOf(req), parse(Id, req.params).id, parse(ChangeUser, req.body)));
});
```

`parse` gives back a new value with the right type. There's nothing to convince TypeScript of, and `req.query` (which can't be replaced in Express 5) isn't a problem.

- **`strictObject` refuses fields it doesn't know.** `{"name": "Eve", "role": "admin"}` is a 422. Quietly ignoring is also safe, but then somebody searches for an hour because they wrote `emial`.
- **Everything has a maximum.** Without one for the password, somebody makes you hash 100 kB.
- **Emails in lower case**, before they're saved and before they're searched. Otherwise `Ada@…` and `ada@…` are two people.
- **Passwords: length, and nothing else.** Rules such as "one capital letter, one number" lead to `Password1`. The [American standard](https://pages.nist.gov/800-63-4/sp800-63b/authenticators) forbids such rules, and asks for 15 characters if the password is the only protection.

## 10. The database

[`prisma/schema.prisma`](./Projects/production-api/prisma/schema.prisma):

```prisma
model User {
  id           String    @id @default(uuid(7)) @db.Uuid // version 7 is sorted by time
  email        String    @unique
  name         String
  bio          String?
  passwordHash String    @map("password_hash")
  role         Role      @default(user)
  createdAt    DateTime  @default(now()) @map("created_at") @db.Timestamptz
  deletedAt    DateTime? @map("deleted_at") @db.Timestamptz
  sessions     Session[]
  posts        Post[]

  @@map("users")
}
```

| Decision | Reason |
|---|---|
| `uuid(7)` | nobody can count your customers with it. Version 7 starts with the time, so it's sorted: good for the index and for turning pages |
| `Timestamptz` | a moment is a moment. Prisma's default is a time without a time zone |
| `@map("password_hash")` | in SQL, you don't have to write quotes everywhere |
| `@unique` on the email | two people register at the same moment. Only the database can decide that |

**An index for each question you ask often**, and for each column that points to another table: PostgreSQL doesn't do that by itself. For the posts, the rule `@@unique([authorId, idempotencyKey])` is the index as well, because it starts with `authorId`. More in [22](./Database/22-databases-in-depth/01-indexes-and-query-plans.md).

### The connection

[`src/lib/db.ts`](./Projects/production-api/src/lib/db.ts):

```ts
export function createDb() {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: env.DATABASE_URL,
      max: env.DATABASE_POOL,
      connectionTimeoutMillis: 5_000, // no connection free? Say so, instead of waiting forever
      statement_timeout: 10_000, // no query may take longer
    }),
    omit: { user: { passwordHash: true } }, // whoever needs it has to say so
  });
}
```

- **The hash of the password is left out** unless somebody asks for it. That way, nobody sends it out by accident.
- **Waiting has an end.** Without `connectionTimeoutMillis`, all requests wait for a free connection, forever.
- **`strictUndefinedChecks`** is switched on in the schema. Without it, `where: { id: undefined }` means "everyone". [15b](./Database/15b-postgresql-prisma/) shows a table that got emptied like this.

⚠️ **Do the sums before you add servers.** Each one keeps up to 10 connections, and so does each worker. PostgreSQL allows 100 at first. While you deploy, old and new run at the same time:

```
(4 servers + 1 worker) × 10 connections × 2 during a deployment = 100. Full.
```

### Changing tables

`npm run migrate -- --name add_tags` writes the change as SQL into a file. The file goes into Git, and production runs exactly this file (`migrate:deploy`).

- **Read the SQL.** If you rename a field, Prisma writes "delete the column, make a new one". Your data is gone.
- **Once, before the new version starts**, and not in each server at the start.
- **The old version still runs meanwhile.** So first add, then use, and delete in a later release. [22](./Database/22-databases-in-depth/05-changing-tables-safely.md) shows how.

### All or nothing

Changes that belong together go into one transaction. But a transaction alone doesn't help if two do the same thing at once. Let the database check and change **in one step**:

```ts
// ⚠️ both see "10 in stock", and both sell the last one
const product = await tx.product.findUnique({ where: { id } });
if (product.stock >= quantity) await tx.product.update({ … });

// one step: whoever is second gets count = 0
const { count } = await tx.product.updateMany({
  where: { id, stock: { gte: quantity } },
  data: { stock: { decrement: quantity } },
});
if (count === 0) throw new AppError('sold_out', …);
```

## 11. A module from top to bottom

`GET /v1/users/:id`, on its way through all layers.

**The route** translates from HTTP and back. If there's an `if` in here, it's probably in the wrong place.

[`src/modules/users/users.routes.ts`](./Projects/production-api/src/modules/users/users.routes.ts):

```ts
  router.get('/me', async (req, res) => { res.json(await users.get(actorOf(req), actorOf(req).id)); }); // before /:id!
  router.get('/', async (req, res) => { res.json(await users.list(actorOf(req), parse(Page, req.query))); });
  router.get('/:id', async (req, res) => { res.json(await users.get(actorOf(req), parse(Id, req.params).id)); });
```

⚠️ `/me` has to come before `/:id`. Otherwise "me" is taken for an id.

**The service** knows the rules:

[`src/modules/users/users.service.ts`](./Projects/production-api/src/modules/users/users.service.ts):

```ts
  const maySeeAll = (actor: Actor, id: string) => actor.id === id || actor.role === 'admin';

  async function mustFind(id: string) {
    const user = await users.find(id);
    if (!user) throw new AppError('not_found', 'there is no such user');
    return user;
  }
// …
    /** Others see the name. The email only yourself, and an admin. */
    async get(actor: Actor, id: string) {
      if (maySeeAll(actor, id)) return ownView(await mustFind(id));
      return cache.remember(cacheKey(id), 60, async () => publicView(await mustFind(id)));
    },
```

**The view** decides what the world gets to see:

[`src/modules/users/users.view.ts`](./Projects/production-api/src/modules/users/users.view.ts):

```ts
export const publicView = (user: Row): z.output<typeof PublicUser> => ({ id: user.id, name: user.name, bio: user.bio });
export const ownView = (user: Row): z.output<typeof OwnUser> =>
  ({ ...publicView(user), email: user.email, role: user.role, createdAt: user.createdAt.toISOString() });
```

A new column in the table doesn't get out by accident, because somebody has to write it here. In the old version of this guide, every logged-in user could read everybody's email address and role. There was a list of allowed fields. But it was the same list for everybody.

**The repository** has queries, and nothing else:

[`src/modules/users/users.repository.ts`](./Projects/production-api/src/modules/users/users.repository.ts):

```ts
  find: (id: string) => db.user.findUnique({ where: { id, deletedAt: null } }),

  list: ({ after, limit }: { after?: string | undefined; limit: number }) =>
    db.user.findMany({
      where: { deletedAt: null, ...(after && { id: { gt: after } }) },
      orderBy: { id: 'asc' },
      take: limit,
    }),
```

### Deleting an account

It sounds like one line, and it's a chain of decisions:

[`src/modules/users/users.repository.ts`](./Projects/production-api/src/modules/users/users.repository.ts):

```ts
  /** The row stays, because posts point to it. Everything that says who it was goes. */
  async erase(id: string, when: Date) {
    await db.$transaction([
      db.session.deleteMany({ where: { userId: id } }),
      db.user.update({
        where: { id },
        data: { deletedAt: when, name: 'deleted', bio: null, email: `deleted-${id}@invalid`, passwordHash: '-' },
      }),
    ]);
  },
```

- The posts stay, and need an author. So the row stays too, but without the person.
- ⚠️ If you only set `deletedAt`, the email is still in use, and this person can never register again. And in many countries, "please delete my data" means the data.
- All sessions end. But the last access token works for up to 15 more minutes. The next section explains why.

## 12. Logging in

Read [19](./Security/19-authentication-and-authorization/) for the reasons. Here's how it's built.

**The password** is stored as an argon2 hash. When logging in, there's one trap:

[`src/modules/auth/auth.service.ts`](./Projects/production-api/src/modules/auth/auth.service.ts):

```ts
      const user = await db.user.findUnique({ where: { email: input.email }, omit: { passwordHash: false } });
      // Also calculate if there's no such person. Otherwise the answer comes faster, and gives that away
      const right = await argon2.verify(user?.passwordHash ?? await nobody, input.password);
      if (!user || !right || user.deletedAt) throw new AppError('wrong_login', 'wrong email or password');
```

If you answer at once when the email doesn't exist, the answer comes noticeably faster. Then anybody can find out who has an account here. ⚠️ `register` still tells: "there is already an account". If that's a problem for you, answer "we've sent you an email" in both cases.

**Then there are two tokens:**

| | Access token | Refresh token |
|---|---|---|
| Lasts | 15 minutes | 14 days, longer each time it's used |
| Where in the browser | in a variable | in a cookie that scripts can't read |
| Checked | by calculating, no database | in the database |
| Can be taken back | no | yes, at once |

⚠️ So after logging out, after deleting the account, or when somebody stops being an admin, **the access token still works until it expires**. For most apps, 15 minutes are fine. If they aren't for you, look up the session on each request. That's one query.

### Five tabs and one thief

Each refresh token works once. If an old one turns up, two people have it, and one of them stole it. Then the session ends. But there's also an innocent reason: two tabs wake up at the same moment and both send the same cookie.

```mermaid
flowchart TB
  A([refresh token arrives]) --> B{{"the current one?"}}
  B -- yes --> C["exchange it:<br/>new refresh + access token"]
  B -- no --> D{{"the one before,<br/>exchanged under 10 s ago?"}}
  D -- yes --> F["second tab:<br/>only an access token"]
  D -- no --> G["end the session,<br/>write a warning"]
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
  class C,F good
  class G bad
```

[`src/modules/auth/auth.service.ts`](./Projects/production-api/src/modules/auth/auth.service.ts):

```ts
      const { count } = await db.session.updateMany({ // checking and exchanging in one step
        where: { id, tokenHash: hash, expiresAt: { gt: now() } },
        data: { tokenHash: fingerprint(next), previousHash: hash, rotatedAt: now(), expiresAt: expires() },
      });
      const session = await db.session.findUnique({ where: { id }, include: { user: true } });
      if (!session || session.expiresAt <= now() || session.user.deletedAt) throw no;

      if (count === 1) return { access: tokens.access(session.user), refresh: `${id}.${next}` };
      const isPrevious = session.previousHash !== null && same(session.previousHash, hash);
      const justNow = now().getTime() - session.rotatedAt.getTime() < SECOND_TAB;
      if (isPrevious && justNow) return { access: tokens.access(session.user) };

      await db.session.deleteMany({ where: { id } });
      logger.warn({ userId: session.userId, sessionId: id }, 'an old refresh token was used again. Session ended');
      throw no;
    },
```

The same token, five times at once:

```
the old version of this guide
  once      200 200 200 401 200     afterwards, none of the new tokens works: logged out
  and again 200 200 200 200 200     one token became five valid ones
this version
  always    200 200 200 200 200     one new refresh token
```

The old version looked first and exchanged afterwards. In between, others looked too.

**The cookie** is `HttpOnly` (scripts can't read it), `Secure` (only HTTPS), `SameSite=Strict` (other websites can't use it) and only valid for `/v1/auth`. ⚠️ `SameSite` is about the *site*: `app.example.com` and `api.example.com` belong together. With your frontend on a completely different domain, this cookie doesn't arrive at all, and `Lax` doesn't change that for `fetch`. Put both under one domain.

### May this person do that?

Two questions, and the second one gets forgotten:

1. **May people like you do this?** Only admins see the list of users.
2. **Is this one yours?** Ada may change *a* profile, but not Bob's.

If the second one is missing, it's enough to change the number in the address. It's number one on the [OWASP list for APIs](https://owasp.org/API-Security/editions/2023/en/0x11-t10/). The check belongs in the service, and there's a test for it with two people.

Not in here: confirming the email, a forgotten password, a second factor. Those are [the flows people forget](./Security/19-authentication-and-authorization/06-the-flows-people-forget.md), and you should build them before real people come. Or let somebody else do the logging in: [log in with Google](./Security/19-authentication-and-authorization/05-log-in-with-google.md).

## 13. The cache

[`src/lib/redis.ts`](./Projects/production-api/src/lib/redis.ts):

```ts
    async remember<T>(key: string, seconds: number, load: () => Promise<T>) {
      const found = await redis.get(key).catch(() => null);
      if (found !== null) return JSON.parse(found) as T; // so only store what survives JSON: no Date!
      const value = await load();
      redis.set(key, JSON.stringify(value), 'EX', seconds).catch(() => undefined);
      return value;
    },
```

- **A cache may fail.** Then it's slower, but nothing breaks. For this, it has to fail *quickly*:

[`src/lib/redis.ts`](./Projects/production-api/src/lib/redis.ts):

```ts
  const redis = new Redis(env.REDIS_URL, {
    enableOfflineQueue: false, // Redis is gone? Then an error at once, and no waiting
    maxRetriesPerRequest: 1,
    commandTimeout: 500,
  });
```

By default, ioredis collects all commands while there's no connection, and waits. In the old version, **every request hung for more than 20 seconds** when Redis was gone, although the text said "cache failures never break the request". With these three lines, everything goes on.

- **Everything expires.** If you forget to clear it somewhere, it's wrong for a minute, and not forever.
- **Only what's the same for everybody.** The public view is cached. Your own view, with your email, isn't.
- ⚠️ **What comes out is JSON.** A `Date` goes in, and a text comes out, although TypeScript still says `Date`. That's why only finished answers are cached here.

Do you need one at all? Finding a row by its id is one of the fastest things a database does. This one is here so that you see how it's done. Read [23](./Production/23-caching/) first, and measure.

## 14. Things that may take a while

After registering, a welcome email goes out. If you send it within the request, the user waits for the email provider, and registering fails when *they* have a problem. So it's a job for later:

```ts
await db.user.create({ … });
await queue.add('welcome', { … });   // ⚠️ and if this line fails? Or the program ends right here?
```

Then there's an account without an email, and nobody knows. The other way round, there's an email without an account. PostgreSQL and Redis can't do something together. The way out: write the **note** into the same database, in the same transaction.

```mermaid
flowchart LR
  subgraph T["one transaction"]
    U["new user"]
    O["note: send welcome"]
  end
  O -- "worker takes notes<br/>to the queue" --> Q[("Redis")]
  Q --> W["worker sends it,<br/>and tries again"]
  W --> M([email])
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  class U,O good
```

[`src/modules/auth/auth.service.ts`](./Projects/production-api/src/modules/auth/auth.service.ts):

```ts
      const user = await db.$transaction(async (tx) => {
        const created = await tx.user.create({ data: { name: input.name, email: input.email, passwordHash } });
        // Not the email itself, but the note that one has to go out. Both or neither
        await tx.outboxEvent.create({ data: { type: 'welcome', payload: { userId: created.id } } });
        return created;
```

[`src/lib/outbox.ts`](./Projects/production-api/src/lib/outbox.ts):

```ts
/** Takes what's in the outbox to the queue. Rather twice than not at all: the queue recognises the id. */
export function relayOutbox(db: Db, send: (events: Event[]) => Promise<unknown>) {
  return db.$transaction(async (tx) => {
    const events = await tx.$queryRaw<Event[]>`
      SELECT id, type, payload FROM outbox_events
       WHERE sent_at IS NULL ORDER BY id LIMIT 50
         FOR UPDATE SKIP LOCKED`; // a second worker takes other ones
    if (events.length === 0) return 0;
    await send(events);
    await tx.outboxEvent.updateMany({ where: { id: { in: events.map((e) => e.id) } }, data: { sentAt: new Date() } });
    return events.length;
  });
}
```

This is called an **outbox**. `FOR UPDATE SKIP LOCKED` lets several workers do this without taking the same note.

- **Rather twice than not at all.** If the worker ends between "sent" and "ticked off", it does it again. The queue recognises the id. But a job itself can also run twice, so give your email provider the job's id too. [24](./Production/24-background-jobs-and-queues/03-the-job-ran-twice.md) explains why this can't be avoided.
- **Only the id goes into the job**, and not the whole user. Then nobody sends an email to an account that was deleted meanwhile, and there are no addresses lying around in Redis.
- **What failed for good stays** (`removeOnFail: false`). Somebody has to look at it. Set an alarm for it.
- ⚠️ Redis throws things away when it's full, if you allow it. For a queue: `maxmemory-policy noeviction`.

Not in here: old notes that were sent should be deleted from time to time.

## 15. Uploads

These aren't in the project, because they need a file storage such as S3. The usual way: your server gives out a **signed link**, and the browser sends the file straight to the storage. Your server never sees it.

⚠️ This guide used to show a link like this, and said it only allows images:

```ts
// looks as if it checked the type. It doesn't
await getSignedUrl(s3, new PutObjectCommand({ Bucket, Key, ContentType: 'image/png' }), { expiresIn: 300 });
```

If you create such a link and look inside, only the server name is signed (`X-Amz-SignedHeaders=host`). So whoever has the link may upload **anything, of any size**, for five minutes. If you want limits, use a presigned **POST** (`createPresignedPost`). Its conditions can contain the largest size and the type, and the storage checks them.

And even then, the type is only what the sender claims. Look at the first bytes of the file before you show it to others. [26](./BeyondREST/26-realtime-webhooks-uploads/04-file-uploads.md) has an example that runs without any cloud.

## 16. Rules for the API

Agree on them once. Then nobody has to look them up. [12](./Express/12-restful-api-design/) explains each one.

| Question | Here |
|---|---|
| Addresses | nouns, plural: `/v1/posts/:id` |
| Success | simply the thing itself. The status code already says that it worked |
| Lists | `{ "items": […], "next": "…" }` |
| Errors | `{ "code", "detail", "fields"?, "requestId" }` |
| Times | text, with a time zone: `2026-12-30T19:36:10.041Z` |
| A new version | only if old clients would break. New fields don't break anything |

| Code | When | Code | When |
|---|---|---|---|
| 200 | here it is | 404 | doesn't exist |
| 201 | created, and `Location` says where | 409 | collides with something that's there |
| 204 | done, nothing to say | 413 | too big |
| 400 | I can't even read this | 422 | I can read it, but something's wrong |
| 401 | who are you? | 429 | too often |
| 403 | I know you, and no | 503 | not now |

### Turning pages

Page 5 with `OFFSET 80`? If a new post arrives meanwhile, you see one of them twice. And on page 5,000, the database counts its way through 100,000 rows. It's better to say where you stopped:

[`src/modules/posts/posts.ts`](./Projects/production-api/src/modules/posts/posts.ts):

```ts
    async list({ after, limit }: z.output<typeof Page>) {
      const found = await db.post.findMany({
        where: after ? { id: { lt: after } } : {},
        orderBy: { id: 'desc' }, // newest first
        take: limit + 1,
        include: withAuthor,
      });
      const items = found.slice(0, limit);
      return { items: items.map(view), next: found.length > limit ? items.at(-1)?.id ?? null : null };
    },
```

It asks for one more than needed. Is there one? Then there's another page, without counting all of them. This works because `uuid(7)` is sorted by time.

### Sent twice, done once

The phone sends "publish", and the train enters a tunnel. Did it work? The app tries again, and now there are two posts. Or two payments. So the client makes up a key and sends it along each time (`Idempotency-Key`):

[`src/modules/posts/posts.ts`](./Projects/production-api/src/modules/posts/posts.ts):

```ts
    /** With a key, sending it again doesn't create a second post. The database makes sure of that. */
    async create(actor: Actor, input: z.output<typeof NewPost>, key?: string) {
      try {
        const data = { ...input, authorId: actor.id, ...(key && { idempotencyKey: key }) };
        return view(await db.post.create({ data, include: withAuthor }));
      } catch (err) {
        if (!key || dbCode(err) !== 'P2002') throw err;
        const first = await db.post.findUniqueOrThrow({
          where: { authorId_idempotencyKey: { authorId: actor.id, idempotencyKey: key } },
          include: withAuthor,
        });
        const isSame = first.title === input.title && first.body === input.body;
        if (!isSame) throw new AppError('key_reused', 'this key belongs to a different post');
        return view(first);
      }
    },
```

The rule `@@unique([authorId, idempotencyKey])` decides, and not a look into Redis before. Five requests at once with the same key: five times 201, one post. ⚠️ The same key with a *different* text is a mistake in the client. Say so, instead of answering with the old post. More in [25](./Production/25-reliability/03-idempotency.md).

## 17. Security, looked at from outside

OWASP's list of [the ten biggest risks for APIs](https://owasp.org/www-project-api-security/), and what this project does about them:

| Risk | Here | Section |
|---|---|---|
| 1. Other people's things | "is this one yours?" in each service | [12](#12-logging-in) |
| 2. Logging in | argon2, short tokens, limits, one answer for everything | [12](#12-logging-in) |
| 3. Single fields | views decide what gets out, `strictObject` what gets in | [9](#9-checking-what-comes-in), [11](#11-a-module-from-top-to-bottom) |
| 4. Using up everything | a maximum for size, pages, time and number | [7](#7-the-way-in-middleware), [10](#10-the-database) |
| 5. Functions for admins | checked in the service, with a test | [12](#12-logging-in) |
| 6. Business as usual, 10,000 times | only partly: registering is limited | |
| 7. Your server as a messenger | doesn't open any addresses from users. If yours does: [20](./Security/20-api-security/02-when-your-server-makes-requests.md) | |
| 8. Wrong settings | checked at the start, no details in errors, `/docs` not in production | [4](#4-settings), [8](#8-errors) |
| 9. Forgotten versions | one version, and a description made from the code | [19](#19-a-description-thats-never-wrong) |
| 10. Trusting other APIs | doesn't call any. If yours does: check their answers as well, and don't wait forever | |

For the last one, a line you should never leave out:

```ts
await fetch(url, { signal: AbortSignal.timeout(5_000) });
```

**And SQL injection?** Prisma sends values separately. The one query written by hand, in the outbox, uses `` $queryRaw`…` ``. ⚠️ `$queryRawUnsafe` with text from a user is the hole.

**Packages.** `npm audit` in CI. But read what it says. Here, it reported four serious holes in `mysql2`, and this project uses PostgreSQL. Where does it come from? See section [21](#21-into-a-container).

## 18. Tests

| | Unit | API |
|---|---|---|
| How many | 4 | 35 |
| Checks | the rules of a service | the whole way, with a real database |
| Takes | milliseconds | up to a minute |
| Finds | "Ada may change Bob" | wrong SQL, forgotten routes, two at once |

Many books draw a pyramid with lots of unit tests at the bottom. In an API like this one, most mistakes live *between* the parts. So here it's the other way round, and that's fine as long as they're fast enough that you run them.

**Unit**: the service gets a pretend repository. No database, and no replaced modules:

[`src/modules/users/users.service.test.ts`](./Projects/production-api/src/modules/users/users.service.test.ts):

```ts
  it('does not let anybody change somebody else', async () => {
    const { service, users } = setup();
    await expect(service.change(ada, 'bob', { name: 'x' })).rejects.toMatchObject({ code: 'not_allowed' });
    await expect(service.remove(ada, 'bob')).rejects.toMatchObject({ code: 'not_allowed' });
    expect(users.change).not.toHaveBeenCalled();
    expect(users.erase).not.toHaveBeenCalled();
  });
```

**API**: like a real client. The interesting tests are the ones where several things happen at once:

[`tests/auth.test.ts`](./Projects/production-api/tests/auth.test.ts):

```ts
  it('survives five tabs that refresh at the same moment', async () => {
    const ada = await register('Ada');
    const all = await Promise.all(Array.from({ length: 5 }, () => refresh(ada.cookie)));
    expect(all.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(all.filter(cookieOf)).toHaveLength(1); // but only one of them gets a new refresh token
  });
```

- **A new person for each test.** Then nobody has to clean up in between, and tests don't trip over each other's data.
- **The same database as in production**, and not SQLite "because it's faster". It behaves differently exactly where it matters.
- **Migrations run before the tests**, so they're tested too.

### ⚠️ Tests that delete your data

This guide used to have a test setup that empties all tables before each test. And its only settings file was `.env`, with the address of your development database. With one row in it, `npm test` did this:

```
before npm test, users in the dev database: 1
after:                                      0
```

If somebody had the production database in their `.env` that day, it would have been that one. So now:

[`tests/setup.ts`](./Projects/production-api/tests/setup.ts):

```ts
  // The tests delete everything. So make sure that it's the right database
  const database = new URL(process.env.DATABASE_URL ?? '').pathname.slice(1);
  if (!database.endsWith('_test')) throw new Error(`the tests would empty "${database}". Its name has to end in _test`);
```

### Do the tests find anything?

"All green" can also mean that they don't look. So break the code on purpose, and see whether they notice. Here, 16 mistakes were planted, one at a time: the check for the owner removed, `lt` turned into `lte`, the error text sent out, and so on. The tests caught all 16. Try it yourself: it teaches you more than a coverage number. [21](./Testing/21-testing/) has more about it.

## 19. A description that's never wrong

OpenAPI describes your API in a form that programs can read. Others can create clients, tests and documentation from it. If you write it by hand, it's wrong after two weeks.

Here, it's made from **the same Zod schemas** that check the input:

[`src/docs/openapi.ts`](./Projects/production-api/src/docs/openapi.ts):

```ts
    '/posts': {
      get: route({ summary: 'Newest first', query: Page, answer: list(Post) }),
      post: route({ summary: 'Write a post. With an Idempotency-Key, it can be repeated', body: NewPost, answer: Post, status: 201 }),
    },
```

If you change `NewPost`, the description changes too. What's left by hand is the list of routes. A test calls each of them and makes sure that they exist. It can't find a route that you forgot to describe.

You'll find it at `/openapi.json`, and at `/docs` to click on (not in production).

## 20. Seeing what it does

**Two questions about health**, and they aren't the same:

[`src/app.ts`](./Projects/production-api/src/app.ts):

```ts
  app.get('/health/live', (_req, res) => { res.json({ status: 'ok' }); }); // the process answers. Asks nobody!
  app.get('/health/ready', async (_req, res) => { // may visitors come? Without the database: no. Without Redis: yes
    const [database, cache] = await Promise.all([
      db.$queryRaw`SELECT 1`.then(() => 'ok', () => 'down'),
      redis.ping().then(() => 'ok', () => 'down'),
    ]);
    res.status(database === 'ok' && !isStopping() ? 200 : 503).json({ database, cache, stopping: isStopping() });
  });
```

| | "live" says no | "ready" says no |
|---|---|---|
| The platform | **restarts you** | sends nobody for now |
| So it checks | only whether the process answers | what we can't do without: the database |

⚠️ If "live" asks the database and the database has a problem, the platform restarts all your servers, again and again. That doesn't repair a database. And if "ready" insisted on Redis, a broken cache would switch off everything.

**Numbers** ("how many, how fast, how many errors") are collected by Prometheus:

[`src/lib/metrics.ts`](./Projects/production-api/src/lib/metrics.ts):

```ts
  res.on('close', () => { // not 'finish': visitors who gave up count as well
    const route = (req.route as { path?: string } | undefined)?.path;
    stop({
      method: req.method,
      route: route ? req.baseUrl + route : 'none', // /users/:id and not /users/42, or there are a million lines
      status: res.writableFinished ? String(res.statusCode) : 'aborted',
    });
  });
```

- **`close` and not `finish`.** `finish` doesn't come if the visitor gave up. Then the slowest requests of all are missing from your numbers.
- **`/v1/users/:id` and not `/v1/users/42`.** Otherwise, you get a new line for each user, and the bill for it.
- **On a port of its own**, 9091, that isn't open to the internet.

Set alarms for what people notice: errors and waiting. Not for "CPU at 80%". And one for jobs that failed for good. [29](./Operations/29-observability/) shows how to read these numbers, and how to follow a request through several programs with OpenTelemetry (not in this project).

## 21. Into a container

```mermaid
flowchart LR
  A["packages<br/>npm ci"] --> B["build<br/>TypeScript to JavaScript"]
  A --> C["packages again,<br/>without tools"]
  B --> M["image: migrate<br/>changes the tables"]
  B -- "dist/" --> R["image: server, worker<br/>374 MB"]
  C -- "node_modules/" --> R
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  class R,M good
```

[`Dockerfile`](./Projects/production-api/Dockerfile):

```dockerfile
# --- 3. the packages again, without what's only for developing ---
FROM packages AS runtime-packages
# "optional" as well: @prisma/client names the command line tool as an optional companion, and it's 270 MB
RUN npm prune --omit=dev --omit=optional --no-audit --no-fund

# --- 4. what goes out: no compiler, no tests, no TypeScript ---
FROM node:26-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=runtime-packages /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
USER node
EXPOSE 4000
# The list form starts node directly, so node gets the stop signal.
CMD ["node", "--enable-source-maps", "dist/server.js"]
```

- **The files for the packages come first.** As long as they don't change, Docker skips the slow part.
- **Not as root**, and node is started directly, so that it gets the signal to stop.
- **`.dockerignore` starts with `*`** and then allows single things. A new file with secrets doesn't get in by accident.
- **The migration is an image of its own.** It needs Prisma's tool, and the server doesn't.

⚠️ **Look at what you've packed.** With `--omit=dev` alone, `node_modules` still had 403 MB: Prisma's command line tool, a small PostgreSQL, TypeScript, and that `mysql2` with the holes. The reason: `@prisma/client` names the tool as an *optional* companion. With `--omit=optional` as well:

| | `--omit=dev` | and `--omit=optional` |
|---|---|---|
| `node_modules` | 403 MB | 130 MB |
| image | 627 MB | 374 MB |
| serious holes (`npm audit`) | 4 | 0 |

Start everything the way it runs in production: `docker compose --profile all up --build --wait`.

## 22. Checked on every push

This is what GitHub does with this project each time:

```mermaid
flowchart LR
  P([push]) --> A["types, style,<br/>39 tests with<br/>a real database"]
  A --> S["do the migrations fit?<br/>known holes in packages?"]
  S --> D["build the images,<br/>start everything"]
  D --> OK([green])
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  class OK good
```

You find it in [`checks.yml`](./.github/workflows/checks.yml), in the job `production-api`. [28](./Operations/28-docker-cicd-deployment/03-ci.md) explains such a file line by line.

For real deployments, add:

1. **Build once.** Give the image the number of the commit, not `latest`. The same image goes to the test system and then to production.
2. **First the migration, then the servers**, one by one.
3. **The way back:** start the image from before. That only works if the old version can live with the new tables ([10](#changing-tables)).

## 23. Running it

```mermaid
flowchart LR
  U([visitors]) --> L["load balancer<br/>HTTPS"]
  L --> S1["server"]
  L --> S2["server"]
  L --> S3["server"]
  S1 & S2 & S3 --> DB[("PostgreSQL")]
  S1 & S2 & S3 --> R[("Redis")]
  R --- W["worker"]
  W --> DB
  W --> E([email provider])
```

**More servers only help if none of them is special.** You can stop any one of them at any time, and nobody loses anything:

| ⚠️ On one server | Shared |
|---|---|
| sessions in memory | in the database |
| counting for limits in memory | in Redis |
| uploaded files on the disk | in a file storage |
| `setInterval` for a nightly job | a repeating job in the queue |

**One process uses about one processor core.** Start more containers instead of one big one.

**You don't need Kubernetes.** A platform that starts your container, checks its health and replaces it (Render, Fly.io, Cloud Run and others) is enough for a long time. [30](./Operations/30-cloud-and-kubernetes/) helps you choose, and explains Kubernetes for when you meet it.

**Things that aren't code:**

- **A backup that was never restored is a hope.** Try it, with a clock next to you.
- **Write down what to do** when the database is full, or the queue grows. You won't think clearly at 3 a.m.
- **Try it with many visitors** before they come. And not only with `/health`: with the page that everybody opens. [32](./SystemDesign/32-system-design/) helps with the estimate.

---

## 24. The checklist

Before real people come. Boxes marked with ☆ aren't done in the project, and you have to do them.

**Starting and stopping**
- [ ] Wrong or missing settings: it doesn't start, and says why
- [ ] `SIGTERM`: first "not ready", then finish what's running, then the database
- [ ] An unexpected error ends the program, and something starts it again

**What comes in**
- [ ] Everything is checked: body, address, query, headers. Unknown fields are refused
- [ ] There's a maximum for size, length, pages and time
- [ ] Limits are shared by all servers, and stricter for logging in
- [ ] `trust proxy` is exactly the number of proxies

**Who may do what**
- [ ] "Is this one yours?" for each thing with an id, and a test with two people
- [ ] What gets out is on a list, and others see less than you do yourself
- [ ] Passwords with argon2 or bcrypt. Refresh tokens work once, and only their hash is stored
- [ ] ☆ Confirm the email, reset the password, second factor for admins
- [ ] ☆ A limit per account, and not only per address

**Data**
- [ ] Rules that must always hold are in the database: unique, foreign keys
- [ ] Checking and changing happens in one step
- [ ] What costs money or sends something can be sent twice without happening twice
- [ ] Migrations run once, before the new version, and the old one can live with them
- [ ] (servers + workers) × connections × 2 is less than the database allows
- [ ] ☆ Backups, and one that you've really restored
- [ ] ☆ Something deletes old sessions and old notes in the outbox

**When something breaks**
- [ ] Users get a number, you get the details. Never the other way round
- [ ] You've tried it: without Redis, without the database
- [ ] Every call to somebody else has a time limit
- [ ] ☆ An alarm for errors, for waiting times and for failed jobs

**Going online**
- [ ] Tests, types, style and known holes are checked on every push
- [ ] The tests can't touch any database but their own
- [ ] The image contains only what's needed, and doesn't run as root
- [ ] ☆ You know how to go back, and you've tried it

## 25. Now you

Reading makes you feel ready. Change something:

1. **Break it.** Remove `await` from a line, change `lt` to `lte`, take out the check for the owner. Does a test notice? If not, write one.
2. **Pull the plug.** `docker compose stop redis`, and use it. Then the same with `db`. Is what you see what you'd want?
3. **Add comments to the posts.** With table, migration, routes, description and tests. Who may delete a comment: its author, or the author of the post?
4. **Add "log out everywhere".** Show people their sessions, with device and date.
5. **Reset a forgotten password.** Through the outbox. What stops somebody from using the link twice?
6. **Put it online.** On any platform, with real settings. Then deploy a second version while a script keeps asking. Did one request fail?

<details>
<summary><b>Four questions, as in an interview</b></summary>

**Why is the welcome email written into a table, and not sent right away?** Creating the account and sending can't be done together. If one fails, they no longer match. The note is in the same transaction as the account, so there are either both or none.

**A user logs out. Can their access token still be used?** Yes, for up to 15 minutes. Nobody asks the database when it's checked. If that's too long, look up the session each time, or make it shorter.

**Why does `/health/live` not check the database?** Because "no" means "restart me". Restarting doesn't repair the database, and then all servers restart at the same time.

**Two people register with the same email in the same millisecond. What happens?** Both try, and the unique rule in the database lets one through. The other one gets error P2002, and we turn it into a 409. Looking first wouldn't have helped: both would have seen "free".

</details>

After this, build something of your own: the [ticket shop](./Projects/33-projects/tickets/) comes with a test, whatever language you write it in.

## 26. What this guide used to get wrong

It was written carefully, and it looked right. But nobody had ever typed it in and started it. When that finally happened, all of this came out. It's worth reading, because you'll find the same things in many tutorials and in answers from AI:

| What it said | What really happened |
|---|---|
| "a complete, working backend" | `tsc` found ten errors, and one of its own tests failed |
| "run tests against a dedicated database" (a comment) | `npm test` emptied the development database |
| "cache failures never break the request" | without Redis, every request hung for more than 20 seconds |
| each refresh token works only once | five at once: sometimes all five worked, and sometimes an innocent user was logged out |
| `select` keeps private fields inside | everybody could read everybody's email and role |
| delete = set `deletedAt` | the same person could never register again |
| all errors have the same form | an address like `/users/%E0%A4%A` was a 500, and an alarm |
| `hpp()` protects against `?role=user&role=admin` | does nothing in Express 5, because `req.query` can't be replaced |
| the upload link only allows images | it allowed anything, of any size |
| `JWT_REFRESH_SECRET` is required | wasn't used anywhere |
| the container uses your `.env` | the server didn't start: `pino-pretty` was missing |

What do they have in common? **You can't see any of them by reading.** You have to start it, pull a plug, send it five times at once, and look inside. That's the difference between code that looks right and code that people can rely on.

---

[← The course](./README.md) · [Roadmap](./ROADMAP.md) · **Next:** [Build the ticket shop](./Projects/33-projects/tickets/) →
