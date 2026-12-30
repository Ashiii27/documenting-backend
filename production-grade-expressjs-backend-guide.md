# Designing a Production-Grade Backend with Express.js
### A complete, file-by-file guide — from `npm init` to deployment

> **Who this is for:** You know basic JavaScript/Node and have maybe built a "todo API" before. You now want to understand how real companies structure, secure, test, observe, and deploy an Express backend that serves real users.
>
> **How to use this guide:** Read it top to bottom once. Then build the project alongside it, section by section. Every file shown here fits into one coherent project — by the end you will have a complete, working backend skeleton you can reuse for any product.

---

## Table of Contents

0. [What "Production-Grade" Actually Means](#0-what-production-grade-actually-means)
1. [Choosing the Tech Stack (and Why)](#1-choosing-the-tech-stack-and-why)
2. [Project Initialization & Tooling](#2-project-initialization--tooling)
3. [Folder Structure — The Architecture](#3-folder-structure--the-architecture)
4. [Configuration & Environment Variables](#4-configuration--environment-variables)
5. [Logging](#5-logging)
6. [`app.ts` vs `server.ts` + Graceful Shutdown](#6-appts-vs-serverts--graceful-shutdown)
7. [The Middleware Pipeline](#7-the-middleware-pipeline)
8. [Error Handling Done Right](#8-error-handling-done-right)
9. [Request Validation](#9-request-validation)
10. [Database Layer (PostgreSQL + Prisma)](#10-database-layer-postgresql--prisma)
11. [The Module Pattern: Routes → Controller → Service → Repository](#11-the-module-pattern-routes--controller--service--repository)
12. [Authentication & Authorization](#12-authentication--authorization)
13. [Caching with Redis](#13-caching-with-redis)
14. [Background Jobs & Queues](#14-background-jobs--queues)
15. [File Uploads](#15-file-uploads)
16. [API Design Conventions](#16-api-design-conventions)
17. [Security Hardening Checklist](#17-security-hardening-checklist)
18. [Testing Strategy](#18-testing-strategy)
19. [API Documentation (OpenAPI/Swagger)](#19-api-documentation-openapiswagger)
20. [Observability: Health Checks, Metrics, Tracing](#20-observability-health-checks-metrics-tracing)
21. [Containerization with Docker](#21-containerization-with-docker)
22. [CI/CD Pipeline](#22-cicd-pipeline)
23. [Deployment, Scaling & Operations](#23-deployment-scaling--operations)
24. [The Final Production Checklist](#24-the-final-production-checklist)
25. [Your Learning Roadmap](#25-your-learning-roadmap)

---

## 0. What "Production-Grade" Actually Means

A hobby API "works on my machine." A production API keeps working when:

| Concern | Hobby project | Production-grade |
|---|---|---|
| **Correctness** | Happy path works | Every input is validated; edge cases are tested |
| **Errors** | App crashes, stack trace sent to user | Errors are classified, logged with context, and users get safe, consistent messages |
| **Security** | Passwords in plain text, secrets in code | Hashed passwords, secrets in env/secret manager, rate limiting, secure headers, least privilege |
| **Config** | Hard-coded values | Validated env config; app refuses to start if config is wrong |
| **Observability** | `console.log` | Structured logs, request IDs, metrics, tracing, health checks |
| **Data** | Ad-hoc queries | Migrations, transactions, indexes, connection pooling |
| **Performance** | Fine for 1 user | Caching, pagination, compression, background jobs, horizontal scaling |
| **Reliability** | Restart manually | Graceful shutdown, health probes, auto-restart, zero-downtime deploys |
| **Maintainability** | One 2,000-line file | Layered modules, typed code, linting, docs, tests, CI |
| **Deployability** | `node index.js` over SSH | Docker image built by CI, deployed by pipeline, rollbacks possible |

Keep this table in mind. **Every section of this guide maps to one or more rows above.**

### The core principles we'll follow

1. **Separation of concerns** — HTTP handling, business logic, and data access live in separate layers.
2. **Fail fast** — invalid config or invalid input is rejected immediately and loudly.
3. **Stateless servers** — no user state in memory, so you can run 1 or 100 instances.
4. **Defense in depth** — multiple security layers, assuming any one can fail.
5. **Everything observable** — if you can't see it, you can't fix it.
6. **Automate everything** — formatting, linting, tests, builds, deploys.

---

## 1. Choosing the Tech Stack (and Why)

| Layer | Choice | Why | Alternatives |
|---|---|---|---|
| Runtime | **Node.js LTS** (22.x / 24.x) | LTS = security patches for ~30 months | Bun, Deno |
| Framework | **Express 5** | Huge ecosystem, minimal, Express 5 natively forwards async errors | Fastify, NestJS, Hono |
| Language | **TypeScript** | Catches whole classes of bugs at compile time; self-documenting | Plain JS + JSDoc |
| Database | **PostgreSQL** | Reliable, ACID, JSON support, mature | MySQL, MongoDB |
| ORM | **Prisma** | Type-safe queries, migrations, great DX | Drizzle, TypeORM, Knex, Sequelize |
| Validation | **Zod** | Schema → TypeScript types automatically | Joi, Yup, express-validator |
| Cache / Queue store | **Redis** | Fast, used for cache, rate-limits, sessions, queues | Memcached, Valkey |
| Jobs | **BullMQ** | Reliable Redis-backed job queue | Agenda, pg-boss |
| Logging | **Pino** | Fastest JSON logger for Node | Winston |
| Auth | **JWT (access + refresh)** + **argon2** | Stateless auth, strong hashing | Sessions, OAuth provider (Auth0, Clerk) |
| Testing | **Vitest/Jest + Supertest** | Unit + HTTP integration tests | Mocha, Node test runner |
| Docs | **OpenAPI (Swagger)** | Industry standard API contract | Postman collections |
| Container | **Docker** | Same artifact everywhere | Buildpacks |
| CI/CD | **GitHub Actions** | Built into GitHub | GitLab CI, CircleCI |

> **Rule of thumb:** Choose boring, well-supported technology. The goal of production systems is predictability, not novelty.

---

## 2. Project Initialization & Tooling

### 2.1 Create the project

```bash
mkdir my-api && cd my-api
git init
npm init -y

# Runtime dependencies
npm install express@5 helmet cors compression cookie-parser hpp \
  express-rate-limit rate-limit-redis zod dotenv pino pino-http \
  @prisma/client@6.19.3 ioredis bullmq argon2 jsonwebtoken \
  swagger-ui-express prom-client multer @aws-sdk/client-s3 \
  @aws-sdk/s3-request-presigner

# Dev dependencies
npm install -D typescript tsx @types/node @types/express @types/cors \
  @types/compression @types/cookie-parser @types/hpp @types/jsonwebtoken \
  @types/swagger-ui-express @types/multer @types/supertest \
  prisma@6.19.3 vitest supertest pino-pretty \
  eslint @eslint/js typescript-eslint eslint-config-prettier prettier \
  husky lint-staged
```

> **Why Prisma is pinned:** the Prisma code in this guide is written for version 6. From version 7,
> `PrismaClient` needs a driver adapter and the database URL moves out of `schema.prisma` into
> `prisma.config.ts`, so an unpinned install gives you a version this code does not match. See the
> [Prisma 7 upgrade guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7).

**Why each tool matters:**

- `tsx` — runs TypeScript directly in development with fast reloads (`tsx watch`).
- `pino-pretty` — makes JSON logs human-readable *only in development*.
- `husky` + `lint-staged` — run lint/format on staged files before each commit so bad code never enters the repo.

### 2.2 `package.json` scripts

```json
{
  "name": "my-api",
  "version": "1.0.0",
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "build": "tsc -p tsconfig.build.json",
    "start": "node dist/server.js",
    "lint": "eslint .",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "db:migrate": "prisma migrate dev",
    "db:deploy": "prisma migrate deploy",
    "db:generate": "prisma generate",
    "db:seed": "tsx prisma/seed.ts",
    "prepare": "husky"
  },
  "lint-staged": {
    "*.{ts,js}": ["eslint --fix", "prettier --write"],
    "*.{json,md,yml}": ["prettier --write"]
  }
}
```

**Explanation:**

- `"type": "module"` — use modern ES modules (`import/export`).
- `"engines"` — documents and enforces the Node version.
- `dev` vs `start` — dev runs TypeScript with watch; production runs **compiled JavaScript** (never run `tsx` in production).
- `db:migrate` (dev: creates migrations) vs `db:deploy` (prod: only applies existing migrations — never generates new ones).

### 2.3 `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2022"],
    "outDir": "dist",
    "rootDir": ".",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "sourceMap": true,
    "baseUrl": "."
  },
  "include": ["src", "tests", "prisma"]
}
```

### `tsconfig.build.json` (only compiles `src/` for production)

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "rootDir": "src", "outDir": "dist" },
  "include": ["src"],
  "exclude": ["**/*.test.ts", "tests"]
}
```

**Key flags:**

- `strict: true` — non-negotiable. Turns on null checks, strict function types, etc.
- `noUncheckedIndexedAccess` — `arr[0]` is typed as `T | undefined`, which forces you to handle missing values.
- `sourceMap` — stack traces in production point to your `.ts` lines.

> **Note on imports with `NodeNext`:** you write relative imports with a `.js` extension, even in `.ts` files: `import { env } from './config/env.js'`. TypeScript resolves it to the `.ts` file at compile time.

### 2.4 ESLint (`eslint.config.js`)

```js
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    rules: {
      'no-console': 'error', // force use of the logger
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
);
```

`no-console: error` is a small but important production habit: all output goes through the structured logger.

### 2.5 Prettier (`.prettierrc`)

```json
{ "singleQuote": true, "semi": true, "trailingComma": "all", "printWidth": 100 }
```

### 2.6 Git hooks

```bash
npx husky init
echo "npx lint-staged" > .husky/pre-commit
```

### 2.7 `.gitignore`

```
node_modules
dist
coverage
.env
.env.*
!.env.example
*.log
```

> **Never commit `.env`.** Commit `.env.example` with placeholder values so teammates know what's required.

### 2.8 `.editorconfig` & `.nvmrc`

```
# .nvmrc
22
```

`.nvmrc` makes `nvm use` pick the right Node version, keeping every developer and CI on the same runtime.

---

## 3. Folder Structure — The Architecture

There are two common ways to organize:

- **By technical layer** (`controllers/`, `services/`, `models/`) — simple but scales badly; one feature is spread across 5 folders.
- **By feature/module** (`modules/users/`, `modules/orders/`) — each feature is self-contained. **This is what production teams prefer.** Shared infrastructure lives in its own folders.

```
my-api/
├── prisma/
│   ├── schema.prisma          # Database schema (source of truth for tables)
│   ├── migrations/            # Generated SQL migrations (committed to git)
│   └── seed.ts                # Seed data for dev/test
├── src/
│   ├── server.ts              # Entry point: starts HTTP server, handles shutdown
│   ├── app.ts                 # Builds the Express app (middleware + routes), no listen()
│   ├── config/
│   │   └── env.ts             # Loads + validates environment variables
│   ├── lib/                   # Shared infrastructure clients (singletons)
│   │   ├── logger.ts          # Pino logger
│   │   ├── prisma.ts          # Prisma client
│   │   ├── redis.ts           # Redis client
│   │   ├── queue.ts           # BullMQ queues
│   │   └── metrics.ts         # Prometheus metrics
│   ├── middlewares/           # Cross-cutting Express middleware
│   │   ├── requestId.ts
│   │   ├── rateLimiter.ts
│   │   ├── validate.ts
│   │   ├── authenticate.ts
│   │   ├── authorize.ts
│   │   ├── notFound.ts
│   │   └── errorHandler.ts
│   ├── modules/               # Feature modules (the business)
│   │   ├── auth/
│   │   │   ├── auth.routes.ts
│   │   │   ├── auth.controller.ts
│   │   │   ├── auth.service.ts
│   │   │   ├── auth.schema.ts
│   │   │   └── token.service.ts
│   │   ├── users/
│   │   │   ├── user.routes.ts       # URL → middleware → controller mapping
│   │   │   ├── user.controller.ts   # HTTP in/out only
│   │   │   ├── user.service.ts      # Business rules
│   │   │   ├── user.repository.ts   # Database access
│   │   │   ├── user.schema.ts       # Zod schemas + inferred types
│   │   │   └── user.service.test.ts # Unit tests live next to code
│   │   └── health/
│   │       └── health.routes.ts
│   ├── routes/
│   │   └── index.ts           # Mounts all module routers under /api/v1
│   ├── jobs/
│   │   ├── worker.ts          # Separate process that consumes queues
│   │   └── email.job.ts
│   ├── utils/
│   │   ├── AppError.ts        # Custom error classes
│   │   ├── apiResponse.ts     # Consistent response helpers
│   │   └── pagination.ts
│   ├── docs/
│   │   └── openapi.ts         # OpenAPI spec
│   └── types/
│       └── express.d.ts       # Extends Express Request type (req.user, req.id)
├── tests/
│   ├── setup.ts               # Global test setup
│   └── integration/
│       └── users.test.ts      # HTTP-level tests with Supertest
├── .env.example
├── .dockerignore
├── Dockerfile
├── docker-compose.yml
├── .github/workflows/ci.yml
├── eslint.config.js
├── tsconfig.json
├── tsconfig.build.json
├── vitest.config.ts
└── package.json
```

### The request lifecycle through these layers

```
Client
  │  HTTP request
  ▼
server.ts ──► app.ts
               │
               ├─ Global middleware (requestId, logger, helmet, cors, rate-limit, body parser)
               │
               ├─ routes/index.ts ──► modules/users/user.routes.ts
               │                         │
               │                         ├─ authenticate  (who are you?)
               │                         ├─ authorize     (are you allowed?)
               │                         ├─ validate      (is the input valid?)
               │                         ▼
               │                     user.controller.ts   (parse req, call service, send res)
               │                         ▼
               │                     user.service.ts      (business rules, transactions, cache)
               │                         ▼
               │                     user.repository.ts   (Prisma queries)
               │                         ▼
               │                     PostgreSQL
               │
               ├─ notFound middleware (no route matched)
               └─ errorHandler middleware (anything threw)
```

### Responsibilities of each layer — memorize this

| Layer | Knows about HTTP? | Knows about DB? | Contains |
|---|---|---|---|
| **Routes** | Yes | No | Path, HTTP verb, middleware chain |
| **Controller** | Yes (`req`, `res`) | No | Extract input, call service, shape response, status codes |
| **Service** | **No** | No (uses repository) | Business rules, orchestration, transactions, cache, emitting jobs |
| **Repository** | No | Yes | Queries only. No business logic |

**Why this matters:** The service layer has no `req`/`res`, so you can reuse it from a CLI script, a queue worker, a GraphQL resolver, or a test, without faking HTTP. Swapping Prisma for another ORM only touches repositories.

---

## 4. Configuration & Environment Variables

**Principle (12-Factor App):** config that changes between environments (dev/staging/prod) lives in **environment variables**, never in code.

**Production rule:** validate every env var at startup. If something is missing or malformed, **crash immediately** with a clear message. A server that boots with a missing `JWT_SECRET` and fails at 3 AM on the first login is far worse.

### `.env.example`

```bash
# ---------- App ----------
NODE_ENV=development
PORT=4000
API_PREFIX=/api/v1
CORS_ORIGINS=http://localhost:3000
LOG_LEVEL=debug
TRUST_PROXY=1

# ---------- Database ----------
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/myapi?schema=public&connection_limit=10

# ---------- Redis ----------
REDIS_URL=redis://localhost:6379

# ---------- Auth ----------
JWT_ACCESS_SECRET=change-me-to-a-64-char-random-string-xxxxxxxxxxxxxxxxxxxxxxxx
JWT_REFRESH_SECRET=change-me-to-another-64-char-random-string-xxxxxxxxxxxxxxxxx
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN_DAYS=7

# ---------- AWS S3 (uploads) ----------
AWS_REGION=ap-south-1
S3_BUCKET=my-api-uploads
```

Generate strong secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### `src/config/env.ts`

```ts
import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_PREFIX: z.string().default('/api/v1'),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 chars'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN_DAYS: z.coerce.number().int().positive().default(7),

  AWS_REGION: z.string().optional(),
  S3_BUCKET: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Logger isn't initialized yet (it depends on env), so stderr is acceptable here.
  // eslint-disable-next-line no-console
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = Object.freeze({
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
  isDev: parsed.data.NODE_ENV === 'development',
});

export type Env = typeof env;
```

**What's happening:**

- `z.coerce.number()` — env vars are always strings, so we convert them.
- `.transform()` on `CORS_ORIGINS` turns `"a.com,b.com"` into `['a.com', 'b.com']`.
- `Object.freeze` — config is read-only at runtime.
- **The rest of the codebase imports `env` and never touches `process.env` directly.** That's one place to look for all config, fully typed.

> **Secrets in production:** Don't put real secrets in a `.env` file on a server. Use your platform's secret manager (AWS Secrets Manager / SSM Parameter Store, GCP Secret Manager, Kubernetes Secrets, Doppler, Vault). They inject values as env vars at runtime.

---

## 5. Logging

`console.log` is synchronous to a TTY, unstructured, and has no levels. In production you need:

- **Structured JSON** — log aggregators (Datadog, Loki, ELK, CloudWatch) can search/filter fields.
- **Levels** — `debug` in dev, `info` in prod.
- **Context** — every log line in a request carries the same `requestId`, so you can trace one user's request across logs.
- **Redaction** — never log passwords, tokens, or cookies.

### `src/lib/logger.ts`

```ts
import pino from 'pino';
import { env } from '../config/env.js';

export const logger = pino({
  level: env.isTest ? 'silent' : env.LOG_LEVEL,
  base: { service: 'my-api', env: env.NODE_ENV },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.refreshToken',
    ],
    censor: '[REDACTED]',
  },
  // Pretty output only for local development; production stays raw JSON
  transport: env.isDev
    ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } }
    : undefined,
});
```

### Log levels — when to use which

| Level | Use for | Example |
|---|---|---|
| `fatal` | App is about to crash | Can't connect to DB at startup |
| `error` | Something failed that needs attention | Unhandled exception, payment provider 500 |
| `warn` | Unexpected but handled | Retry succeeded, deprecated endpoint used |
| `info` | Significant business/lifecycle events | Server started, user registered, order placed |
| `debug` | Developer detail | Cache hit/miss, query params |
| `trace` | Very noisy internals | Rarely used |

### Logging best practices

```ts
// ✅ Good: structured fields + message
logger.info({ userId: user.id, orderId }, 'Order placed');

// ✅ Good: errors go under the `err` key so pino serializes the stack
logger.error({ err, orderId }, 'Payment capture failed');

// ❌ Bad: string concatenation (not searchable)
logger.info('Order ' + orderId + ' placed by ' + user.id);

// ❌ Bad: logging secrets/PII
logger.info({ body: req.body }, 'Login attempt'); // body contains password!
```

Logs go to **stdout**. In containers the platform collects stdout and ships it to your log system. Your app should **never** manage log files or rotation itself.

---

## 6. `app.ts` vs `server.ts` + Graceful Shutdown

**Why split them?**

- `app.ts` **builds and exports** the Express app. It does not call `listen()`.
- `server.ts` **imports the app**, connects to infrastructure, starts listening, and handles shutdown.

This lets tests import `app` and hit it with Supertest **without opening a real port**, and keeps startup/shutdown logic in one place.

### `src/app.ts`

```ts
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import hpp from 'hpp';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';

import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { requestId } from './middlewares/requestId.js';
import { globalRateLimiter } from './middlewares/rateLimiter.js';
import { metricsMiddleware } from './lib/metrics.js';
import { notFound } from './middlewares/notFound.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { apiRouter } from './routes/index.js';
import { healthRouter } from './modules/health/health.routes.js';
import { openApiSpec } from './docs/openapi.js';

export function createApp(): Express {
  const app = express();

  // --- 1. Platform settings ---
  app.disable('x-powered-by'); // don't advertise Express
  app.set('trust proxy', env.TRUST_PROXY); // correct req.ip behind load balancers

  // --- 2. Request identity & logging (first, so everything after is traceable) ---
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      customLogLevel: (_req, res, err) =>
        err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      autoLogging: { ignore: (req) => req.url === '/health/live' },
    }),
  );
  app.use(metricsMiddleware);

  // --- 3. Security ---
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS, // explicit allow-list, never '*' with credentials
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 600,
    }),
  );

  // --- 4. Parsing (with size limits to prevent payload DoS) ---
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));
  app.use(cookieParser());
  app.use(hpp()); // prevent ?role=user&role=admin parameter pollution

  // --- 5. Performance ---
  app.use(compression());

  // --- 6. Routes ---
  app.use('/health', healthRouter); // no rate limit / auth on health checks
  if (!env.isProd) {
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  }
  app.use(env.API_PREFIX, globalRateLimiter, apiRouter);

  // --- 7. Fallbacks (must be last) ---
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
```

**Middleware order matters.** Express runs middleware top to bottom. The logic is:

1. Assign ID → log → measure (so even rejected requests are visible)
2. Security headers & CORS
3. Parse body (with limits)
4. Compress responses
5. Route
6. 404 → error handler (always last; the error handler has **4 parameters**)

### `src/server.ts`

```ts
import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';

async function bootstrap() {
  // 1. Verify dependencies before accepting traffic
  await prisma.$connect();
  await redis.ping();
  logger.info('Connected to PostgreSQL and Redis');

  // 2. Start HTTP server
  const app = createApp();
  const server = http.createServer(app);

  // Timeouts: protect against slow-loris and hung connections.
  // keepAliveTimeout must exceed the load balancer's idle timeout (AWS ALB default: 60s)
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 30_000;

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, '🚀 Server listening');
  });

  // 3. Graceful shutdown
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutdown signal received, draining connections...');

    // Force-exit if graceful shutdown hangs
    const forceExit = setTimeout(() => {
      logger.fatal('Graceful shutdown timed out, forcing exit');
      process.exit(1);
    }, 15_000);
    forceExit.unref();

    // Stop accepting new connections; wait for in-flight requests
    server.close(async (err) => {
      if (err) logger.error({ err }, 'Error closing HTTP server');
      try {
        await prisma.$disconnect();
        await redis.quit();
        logger.info('Shutdown complete');
        process.exit(err ? 1 : 0);
      } catch (e) {
        logger.error({ err: e }, 'Error during shutdown');
        process.exit(1);
      }
    });
    server.closeIdleConnections();
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM')); // Docker/Kubernetes stop
  process.on('SIGINT', () => void shutdown('SIGINT'));   // Ctrl+C
}

// Last-resort safety nets: log and exit, let the orchestrator restart us.
process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Unhandled promise rejection');
  process.exit(1);
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});
```

**Why graceful shutdown is essential:** during a deploy, the orchestrator sends `SIGTERM` to old instances. Without handling it, in-flight requests (e.g., a payment in progress) get cut off. With it, the server stops taking new work, finishes current requests, closes DB pools cleanly, then exits.

**Why exit on `uncaughtException`?** After an uncaught exception the process is in an unknown state. The safe move is to log and crash. Docker/Kubernetes/PM2 restarts the process cleanly.

### `src/types/express.d.ts` — extend the Request type

```ts
import type { Role } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      id: string;
      user?: { id: string; role: Role };
    }
  }
}

export {};
```

---

## 7. The Middleware Pipeline

### 7.1 Request ID — `src/middlewares/requestId.ts`

Every request gets a unique ID, returned in a response header. When a user reports a bug, they give you the ID and you find every log line for that request.

```ts
import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

export const requestId: RequestHandler = (req, res, next) => {
  // Respect an upstream ID (from a gateway/load balancer) if it looks safe
  const incoming = req.header('x-request-id');
  req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  res.setHeader('x-request-id', req.id);
  next();
};
```

### 7.2 What each security/perf middleware does

| Middleware | Protects against / provides |
|---|---|
| `helmet()` | Sets ~15 security headers: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, CSP, etc. |
| `cors()` | Controls which browser origins can call your API. Use an explicit allow-list. |
| `express.json({ limit })` | Rejects huge bodies that could exhaust memory. |
| `hpp()` | HTTP Parameter Pollution: `?sort=a&sort=b` becoming an array and breaking your logic. |
| `compression()` | Gzip/Brotli responses; often 70–90% smaller JSON. (Can be offloaded to Nginx/CDN instead.) |
| `cookie-parser` | Reads cookies (we'll store the refresh token in an httpOnly cookie). |
| Rate limiter | Brute force, scraping, accidental client loops, basic DoS. |

### 7.3 Rate limiting — `src/middlewares/rateLimiter.ts`

**Important:** the default in-memory store doesn't work with multiple instances (each instance counts separately). Use **Redis** so limits are shared.

```ts
import { rateLimit } from 'express-rate-limit';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import { redis } from '../lib/redis.js';
import { env } from '../config/env.js';

const makeStore = (prefix: string) =>
  env.isTest
    ? undefined // use memory store in tests
    : new RedisStore({
        prefix,
        sendCommand: (command: string, ...args: string[]) =>
          redis.call(command, ...args) as Promise<RedisReply>,
      });

/** General API limit: 300 requests / 15 min per IP */
export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7', // RateLimit-* headers
  legacyHeaders: false,
  store: makeStore('rl:global:'),
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } },
});

/** Strict limit for auth endpoints: 10 attempts / 15 min per IP */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true, // only count failures
  store: makeStore('rl:auth:'),
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many attempts, try later' } },
});
```

> **`trust proxy` matters here:** behind a load balancer, every request appears to come from the LB's IP unless you set `app.set('trust proxy', 1)`. Then everyone shares one rate limit bucket. Set it to the number of proxies in front of you.

---

## 8. Error Handling Done Right

Error handling is where most hobby backends fall apart. The production approach:

1. **Classify errors** into *operational* (expected: invalid input, not found, unauthorized) and *programmer* errors (bugs: undefined is not a function).
2. **Throw typed errors** from anywhere (service, repository, middleware).
3. **Catch everything in one place** — a global error handler that logs and formats the response.
4. **Never leak internals** (stack traces, SQL errors) to clients in production.

### 8.1 Custom error classes — `src/utils/AppError.ts`

```ts
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Bad request', details?: unknown) {
    super(400, 'BAD_REQUEST', message, details);
  }
}
export class ValidationError extends AppError {
  constructor(details: unknown) {
    super(422, 'VALIDATION_ERROR', 'Request validation failed', details);
  }
}
export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(401, 'UNAUTHORIZED', message);
  }
}
export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(403, 'FORBIDDEN', message);
  }
}
export class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(404, 'NOT_FOUND', `${resource} not found`);
  }
}
export class ConflictError extends AppError {
  constructor(message = 'Resource already exists') {
    super(409, 'CONFLICT', message);
  }
}
```

**Why a machine-readable `code`?** Frontends shouldn't parse English messages. `if (err.code === 'CONFLICT')` is stable; messages can change or be translated.

### 8.2 Async errors in Express 5

In **Express 4**, if an `async` handler threw, the error was *not* caught: you got an unhandled rejection and a hung request. Everyone wrapped handlers in an `asyncHandler` helper.

In **Express 5**, rejected promises from handlers and middleware are **automatically forwarded to `next(err)`**. So this just works:

```ts
router.get('/:id', async (req, res) => {
  const user = await userService.getById(req.params.id); // throws NotFoundError
  res.json(user);
});
```

> If you're stuck on Express 4, use this wrapper:
> ```ts
> export const asyncHandler =
>   (fn: RequestHandler): RequestHandler =>
>   (req, res, next) =>
>     Promise.resolve(fn(req, res, next)).catch(next);
> ```

### 8.3 404 handler — `src/middlewares/notFound.ts`

```ts
import type { RequestHandler } from 'express';
import { NotFoundError } from '../utils/AppError.js';

export const notFound: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl}`));
};
```

### 8.4 Global error handler — `src/middlewares/errorHandler.ts`

```ts
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

interface ErrorBody {
  success: false;
  error: { code: string; message: string; details?: unknown; requestId: string; stack?: string };
}

function normalize(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    return new AppError(422, 'VALIDATION_ERROR', 'Request validation failed', err.flatten());
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': // unique constraint
        return new AppError(409, 'CONFLICT', 'A record with this value already exists', {
          fields: err.meta?.target,
        });
      case 'P2025': // record not found
        return new AppError(404, 'NOT_FOUND', 'Record not found');
      case 'P2003': // foreign key
        return new AppError(400, 'BAD_REQUEST', 'Related record does not exist');
    }
  }

  if (err instanceof jwt.TokenExpiredError) {
    return new AppError(401, 'TOKEN_EXPIRED', 'Access token expired');
  }
  if (err instanceof jwt.JsonWebTokenError) {
    return new AppError(401, 'INVALID_TOKEN', 'Invalid token');
  }

  // Malformed JSON body from express.json()
  if (err instanceof SyntaxError && 'body' in err) {
    return new AppError(400, 'INVALID_JSON', 'Malformed JSON in request body');
  }

  // Payload too large from body parser
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }

  // Unknown = programmer error / bug
  const unknownErr = new AppError(500, 'INTERNAL_ERROR', 'Something went wrong');
  (unknownErr as { isOperational: boolean }).isOperational = false;
  return unknownErr;
}

// Express identifies error handlers by their 4 arguments — keep `_next`!
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const appErr = normalize(err);

  // Log: full detail server-side, always with requestId
  const logPayload = { err, requestId: req.id, path: req.originalUrl, method: req.method };
  if (appErr.statusCode >= 500) {
    req.log.error(logPayload, 'Unhandled error');
  } else {
    req.log.warn({ ...logPayload, err: undefined, code: appErr.code }, appErr.message);
  }

  if (res.headersSent) return; // response already started; nothing more we can do safely

  const body: ErrorBody = {
    success: false,
    error: {
      code: appErr.code,
      message: appErr.message,
      details: appErr.details,
      requestId: req.id,
      // Stack traces only outside production
      ...(env.isProd ? {} : { stack: err instanceof Error ? err.stack : undefined }),
    },
  };

  res.status(appErr.statusCode).json(body);
};
```

**Result — every error the client ever sees has the same shape:**

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "User not found",
    "requestId": "3f1c2a0e-8b1d-4c39-9a51-1f9a2b7c6d10"
  }
}
```

---

## 9. Request Validation

**Never trust client input.** Validate `body`, `params`, and `query` on every endpoint *before* it reaches your controller. Zod gives us validation **and** TypeScript types from one schema.

### 9.1 Generic validation middleware — `src/middlewares/validate.ts`

```ts
import type { RequestHandler } from 'express';
import { z, type ZodTypeAny } from 'zod';
import { ValidationError } from '../utils/AppError.js';

type Schemas = { body?: ZodTypeAny; params?: ZodTypeAny; query?: ZodTypeAny };

export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, _res, next) => {
    const errors: Record<string, unknown> = {};

    for (const key of ['body', 'params', 'query'] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key]);
      if (!result.success) {
        errors[key] = z.flattenError(result.error).fieldErrors;
      } else if (key === 'query') {
        // In Express 5, req.query is a getter — store parsed data separately
        Object.defineProperty(req, 'query', { value: result.data, writable: true });
      } else {
        req[key] = result.data; // replaced with parsed, coerced, stripped data
      }
    }

    if (Object.keys(errors).length) return next(new ValidationError(errors));
    next();
  };
```

> If you're on Zod 3, use `result.error.flatten().fieldErrors` instead of `z.flattenError(...)`.

**Key behavior:** Zod `object` schemas **strip unknown keys** by default. If an attacker sends `{ "name": "x", "role": "ADMIN" }` and your schema only has `name`, `role` disappears. This defeats **mass-assignment attacks**.

### 9.2 Example schemas — `src/modules/users/user.schema.ts`

```ts
import { z } from 'zod';

export const userIdParams = z.object({
  id: z.string().uuid(),
});

export const updateUserBody = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    bio: z.string().trim().max(500).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

export const listUsersQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['createdAt', 'name', 'email']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

// Types inferred from schemas — no duplicate interface definitions!
export type UpdateUserInput = z.infer<typeof updateUserBody>;
export type ListUsersQuery = z.infer<typeof listUsersQuery>;
```

**Notice:**

- `max(100)` on `limit` — never let clients request unbounded result sets.
- `sortBy` is an **enum** — never pass raw user strings into `ORDER BY`.
- `.trim()` normalizes input.

---

## 10. Database Layer (PostgreSQL + Prisma)

### 10.1 Schema — `prisma/schema.prisma`

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  USER
  ADMIN
}

model User {
  id            String         @id @default(uuid()) @db.Uuid
  email         String         @unique
  name          String
  passwordHash  String
  role          Role           @default(USER)
  bio           String?
  emailVerified Boolean        @default(false)
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt
  deletedAt     DateTime?      // soft delete

  refreshTokens RefreshToken[]
  posts         Post[]

  @@index([createdAt])
  @@map("users")
}

model RefreshToken {
  id         String    @id @default(uuid()) @db.Uuid
  tokenHash  String    @unique     // store a HASH, never the raw token
  userId     String    @db.Uuid
  user       User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  familyId   String    @db.Uuid    // for refresh-token reuse detection
  expiresAt  DateTime
  revokedAt  DateTime?
  createdAt  DateTime  @default(now())
  userAgent  String?
  ip         String?

  @@index([userId])
  @@index([familyId])
  @@map("refresh_tokens")
}

model Post {
  id        String   @id @default(uuid()) @db.Uuid
  title     String
  content   String
  published Boolean  @default(false)
  authorId  String   @db.Uuid
  author    User     @relation(fields: [authorId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([authorId, createdAt])
  @@map("posts")
}
```

**Design decisions explained:**

- **UUID primary keys** — don't leak business volume ("user #1043") and are safe to generate anywhere. (UUIDv7 is even better for index locality if your DB supports it.)
- **`@@map("users")`** — snake_case plural table names in SQL; PascalCase models in code.
- **`createdAt` / `updatedAt` on every table** — you will always need them for debugging and auditing.
- **Soft delete (`deletedAt`)** — keep data for audits/recovery; filter it out in queries.
- **Indexes** on foreign keys and on columns you filter/sort by. Missing indexes are the #1 cause of slow APIs.
- **Hash refresh tokens** — if your DB leaks, attackers can't use the tokens.

### 10.2 Migrations workflow

```bash
# Development: edit schema.prisma, then create + apply a migration
npx prisma migrate dev --name add_posts_table

# CI/Production: apply committed migrations only (never auto-generates)
npx prisma migrate deploy
```

**Migration rules for production:**

1. Migrations are **committed to git** and reviewed like code.
2. Never edit a migration that has already run in production; create a new one.
3. Make changes **backward compatible** for zero-downtime deploys (expand → migrate → contract):
   - *Rename a column?* Add new column → write to both → backfill → switch reads → drop old column in a later release.
4. Run migrations as a **separate step** before the new code goes live (CI job or init container), not on every app boot of every instance.

### 10.3 Prisma client singleton — `src/lib/prisma.ts`

```ts
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';
import { logger } from './logger.js';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: [
      { level: 'warn', emit: 'event' },
      { level: 'error', emit: 'event' },
      ...(env.isDev ? [{ level: 'query' as const, emit: 'event' as const }] : []),
    ],
  });

prisma.$on('warn', (e) => logger.warn({ prisma: e }, 'Prisma warning'));
prisma.$on('error', (e) => logger.error({ prisma: e }, 'Prisma error'));
if (env.isDev) {
  prisma.$on('query', (e) => logger.debug({ query: e.query, durationMs: e.duration }, 'SQL'));
}

// Avoid creating many clients during hot reload in development
if (!env.isProd) globalForPrisma.prisma = prisma;
```

**Why a singleton?** Each `PrismaClient` opens its own connection pool. Creating one per request would exhaust database connections within seconds.

### 10.4 Connection pooling — the math

Postgres has a hard limit on connections (often 100). If you run **10 instances × 10 connections = 100** you're at the limit. Plan for it:

- Set `connection_limit` in `DATABASE_URL`.
- At scale, put **PgBouncer** (or a managed pooler like RDS Proxy / Supabase pooler) in front of Postgres.

### 10.5 Transactions

When multiple writes must all succeed or all fail, use a transaction:

```ts
// Transfer credits between users atomically
await prisma.$transaction(async (tx) => {
  const sender = await tx.wallet.update({
    where: { userId: fromId },
    data: { balance: { decrement: amount } },
  });
  if (sender.balance < 0) throw new BadRequestError('Insufficient balance'); // rolls back
  await tx.wallet.update({
    where: { userId: toId },
    data: { balance: { increment: amount } },
  });
  await tx.ledgerEntry.create({ data: { fromId, toId, amount } });
});
```

### 10.6 Seed script — `prisma/seed.ts`

```ts
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      name: 'Admin',
      role: 'ADMIN',
      emailVerified: true,
      passwordHash: await argon2.hash('Admin@12345'),
    },
  });
}

main().finally(() => prisma.$disconnect());
```

`upsert` makes the seed **idempotent**: running it twice is safe.

---

## 11. The Module Pattern: Routes → Controller → Service → Repository

Let's build the complete **users** module and see how the layers cooperate.

### 11.1 Repository — `src/modules/users/user.repository.ts`

**Only database access. No business rules, no HTTP.**

```ts
import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

// Never select passwordHash by default — explicit allow-list of safe fields
export const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  bio: true,
  emailVerified: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

export const userRepository = {
  findById(id: string) {
    return prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: publicUserSelect,
    });
  },

  findByEmailWithPassword(email: string) {
    return prisma.user.findFirst({ where: { email, deletedAt: null } });
  },

  create(data: Prisma.UserCreateInput) {
    return prisma.user.create({ data, select: publicUserSelect });
  },

  update(id: string, data: Prisma.UserUpdateInput) {
    return prisma.user.update({ where: { id }, data, select: publicUserSelect });
  },

  softDelete(id: string) {
    return prisma.user.update({ where: { id }, data: { deletedAt: new Date() } });
  },

  async list(params: {
    skip: number;
    take: number;
    search?: string;
    orderBy: Prisma.UserOrderByWithRelationInput;
  }) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(params.search && {
        OR: [
          { name: { contains: params.search, mode: 'insensitive' } },
          { email: { contains: params.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [items, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: publicUserSelect,
        skip: params.skip,
        take: params.take,
        orderBy: params.orderBy,
      }),
      prisma.user.count({ where }),
    ]);

    return { items, total };
  },
};
```

### 11.2 Pagination helper — `src/utils/pagination.ts`

```ts
export function toSkipTake(page: number, limit: number) {
  return { skip: (page - 1) * limit, take: limit };
}

export function buildPageMeta(total: number, page: number, limit: number) {
  const totalPages = Math.ceil(total / limit);
  return { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
}
```

> **Offset vs cursor pagination:** Offset (`page=50`) is simple but gets slow on huge tables and can skip/duplicate items when data changes. For feeds/infinite scroll at scale, use **cursor pagination** (`?cursor=<lastId>&limit=20` → `WHERE createdAt < cursor ORDER BY createdAt DESC`).

### 11.3 Service — `src/modules/users/user.service.ts`

**Business rules live here. No `req`/`res`.**

```ts
import { userRepository, type PublicUser } from './user.repository.js';
import type { ListUsersQuery, UpdateUserInput } from './user.schema.js';
import { ForbiddenError, NotFoundError } from '../../utils/AppError.js';
import { buildPageMeta, toSkipTake } from '../../utils/pagination.js';
import { cache } from '../../lib/redis.js';
import type { Role } from '@prisma/client';

type Actor = { id: string; role: Role };

const userCacheKey = (id: string) => `user:${id}`;

export const userService = {
  async getById(id: string): Promise<PublicUser> {
    return cache.wrap(userCacheKey(id), 300, async () => {
      const user = await userRepository.findById(id);
      if (!user) throw new NotFoundError('User');
      return user;
    });
  },

  async list(query: ListUsersQuery) {
    const { skip, take } = toSkipTake(query.page, query.limit);
    const { items, total } = await userRepository.list({
      skip,
      take,
      search: query.search,
      orderBy: { [query.sortBy]: query.order },
    });
    return { items, meta: buildPageMeta(total, query.page, query.limit) };
  },

  async update(actor: Actor, targetId: string, input: UpdateUserInput) {
    // Business rule: users edit themselves; admins can edit anyone
    if (actor.id !== targetId && actor.role !== 'ADMIN') {
      throw new ForbiddenError('You can only update your own profile');
    }
    const existing = await userRepository.findById(targetId);
    if (!existing) throw new NotFoundError('User');

    const updated = await userRepository.update(targetId, input);
    await cache.del(userCacheKey(targetId)); // invalidate stale cache
    return updated;
  },

  async remove(actor: Actor, targetId: string) {
    if (actor.id !== targetId && actor.role !== 'ADMIN') throw new ForbiddenError();
    const existing = await userRepository.findById(targetId);
    if (!existing) throw new NotFoundError('User');
    await userRepository.softDelete(targetId);
    await cache.del(userCacheKey(targetId));
  },
};
```

### 11.4 Response helpers — `src/utils/apiResponse.ts`

A consistent success envelope makes frontends simpler:

```ts
import type { Response } from 'express';

export function ok<T>(res: Response, data: T, meta?: Record<string, unknown>, status = 200) {
  return res.status(status).json({ success: true, data, ...(meta && { meta }) });
}

export function created<T>(res: Response, data: T) {
  return ok(res, data, undefined, 201);
}

export function noContent(res: Response) {
  return res.status(204).send();
}
```

### 11.5 Controller — `src/modules/users/user.controller.ts`

**Thin. Translate HTTP → service call → HTTP.**

```ts
import type { Request, Response } from 'express';
import { userService } from './user.service.js';
import { ok, noContent } from '../../utils/apiResponse.js';
import type { ListUsersQuery, UpdateUserInput } from './user.schema.js';

export const userController = {
  async me(req: Request, res: Response) {
    const user = await userService.getById(req.user!.id);
    ok(res, user);
  },

  async getById(req: Request<{ id: string }>, res: Response) {
    const user = await userService.getById(req.params.id);
    ok(res, user);
  },

  async list(req: Request, res: Response) {
    const { items, meta } = await userService.list(req.query as unknown as ListUsersQuery);
    ok(res, items, meta);
  },

  async update(req: Request<{ id: string }, unknown, UpdateUserInput>, res: Response) {
    const user = await userService.update(req.user!, req.params.id, req.body);
    ok(res, user);
  },

  async remove(req: Request<{ id: string }>, res: Response) {
    await userService.remove(req.user!, req.params.id);
    noContent(res);
  },
};
```

Notice: **zero try/catch**. Errors bubble to the global handler (Express 5 forwards async rejections).

### 11.6 Routes — `src/modules/users/user.routes.ts`

**Declarative: path + verb + middleware chain + controller.**

```ts
import { Router } from 'express';
import { userController } from './user.controller.js';
import { validate } from '../../middlewares/validate.js';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { listUsersQuery, updateUserBody, userIdParams } from './user.schema.js';

export const userRouter = Router();

userRouter.use(authenticate); // every user route requires login

userRouter.get('/me', userController.me);
userRouter.get('/', authorize('ADMIN'), validate({ query: listUsersQuery }), userController.list);
userRouter.get('/:id', validate({ params: userIdParams }), userController.getById);
userRouter.patch(
  '/:id',
  validate({ params: userIdParams, body: updateUserBody }),
  userController.update,
);
userRouter.delete('/:id', validate({ params: userIdParams }), userController.remove);
```

> **Order matters:** `/me` must be declared before `/:id`, otherwise `"me"` would be treated as an `id`.

### 11.7 Root router — `src/routes/index.ts`

```ts
import { Router } from 'express';
import { authRouter } from '../modules/auth/auth.routes.js';
import { userRouter } from '../modules/users/user.routes.js';

export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/users', userRouter);
// apiRouter.use('/posts', postRouter);  ← adding a feature = one line
```

**Adding a new feature** now always follows the same recipe: create `modules/<feature>/` with schema, repository, service, controller, routes, tests, then mount it here. Consistency is what makes a codebase easy to work on with a team.

---

## 12. Authentication & Authorization

- **Authentication** = *who are you?* (login, tokens)
- **Authorization** = *what are you allowed to do?* (roles, ownership)

### 12.1 Strategy: short-lived access token + rotating refresh token

| Token | Lifetime | Stored where (web client) | Sent how | Purpose |
|---|---|---|---|---|
| **Access token** (JWT) | 15 min | Memory (JS variable) | `Authorization: Bearer <token>` | Authorize API calls |
| **Refresh token** (random opaque string) | 7–30 days | `httpOnly`, `Secure`, `SameSite` cookie | Automatically by browser to `/auth/refresh` | Get new access tokens |

**Why this design?**

- Access tokens are stateless (fast, no DB hit), and a stolen one is only useful for 15 minutes.
- Refresh tokens are **stored hashed in the DB**, so they can be **revoked** (logout, password change, "log out of all devices").
- **Rotation + reuse detection:** every refresh issues a *new* refresh token and revokes the old one. If an old (already used) token is presented again, someone stole it → revoke the entire token *family*.
- `httpOnly` cookies can't be read by JavaScript, protecting against XSS token theft.

### 12.2 Password hashing

Use **argon2id** (current OWASP recommendation) or bcrypt (cost ≥ 12). **Never** use MD5/SHA-256 for passwords; they're fast, and fast is bad for password hashes.

```ts
import argon2 from 'argon2';

const hash = await argon2.hash(password, { type: argon2.argon2id });
const isValid = await argon2.verify(hash, password);
```

### 12.3 Auth schemas — `src/modules/auth/auth.schema.ts`

```ts
import { z } from 'zod';

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Z]/, 'Must contain an uppercase letter')
  .regex(/[a-z]/, 'Must contain a lowercase letter')
  .regex(/[0-9]/, 'Must contain a number');

export const registerBody = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password,
});

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});

export type RegisterInput = z.infer<typeof registerBody>;
export type LoginInput = z.infer<typeof loginBody>;
```

### 12.4 Token service — `src/modules/auth/token.service.ts`

```ts
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { UnauthorizedError } from '../../utils/AppError.js';

export interface AccessTokenPayload {
  sub: string; // user id
  role: Role;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const tokenService = {
  signAccessToken(payload: AccessTokenPayload) {
    return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
      issuer: 'my-api',
      audience: 'my-api-clients',
    });
  },

  verifyAccessToken(token: string): AccessTokenPayload {
    return jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: 'my-api',
      audience: 'my-api-clients',
      algorithms: ['HS256'], // pin the algorithm; never accept "none"
    }) as AccessTokenPayload;
  },

  async issueRefreshToken(userId: string, meta: { ip?: string; userAgent?: string }, familyId = randomUUID()) {
    const raw = randomBytes(48).toString('base64url'); // opaque, high-entropy
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_IN_DAYS * 86_400_000);
    await prisma.refreshToken.create({
      data: { tokenHash: sha256(raw), userId, familyId, expiresAt, ip: meta.ip, userAgent: meta.userAgent },
    });
    return { raw, expiresAt };
  },

  /** Validates, rotates, and detects reuse. Returns the userId and a new refresh token. */
  async rotateRefreshToken(raw: string, meta: { ip?: string; userAgent?: string }) {
    const record = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(raw) } });
    if (!record) throw new UnauthorizedError('Invalid refresh token');

    // Reuse detection: a revoked token is being replayed → compromise. Kill the whole family.
    if (record.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: { familyId: record.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedError('Refresh token reuse detected');
    }
    if (record.expiresAt < new Date()) throw new UnauthorizedError('Refresh token expired');

    await prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: new Date() } });
    const next = await this.issueRefreshToken(record.userId, meta, record.familyId);
    return { userId: record.userId, refresh: next };
  },

  async revokeRefreshToken(raw: string) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(raw), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },

  async revokeAllForUser(userId: string) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  },
};
```

### 12.5 Auth service — `src/modules/auth/auth.service.ts`

```ts
import argon2 from 'argon2';
import { userRepository } from '../users/user.repository.js';
import { tokenService } from './token.service.js';
import { ConflictError, UnauthorizedError } from '../../utils/AppError.js';
import { emailQueue } from '../../lib/queue.js';
import { prisma } from '../../lib/prisma.js';
import type { LoginInput, RegisterInput } from './auth.schema.js';

type ClientMeta = { ip?: string; userAgent?: string };

// A precomputed hash used to keep login timing constant when the user doesn't exist
const DUMMY_HASH_PROMISE = argon2.hash('dummy-password-for-timing');

async function issueTokens(user: { id: string; role: 'USER' | 'ADMIN' }, meta: ClientMeta) {
  const accessToken = tokenService.signAccessToken({ sub: user.id, role: user.role });
  const refresh = await tokenService.issueRefreshToken(user.id, meta);
  return { accessToken, refresh };
}

export const authService = {
  async register(input: RegisterInput, meta: ClientMeta) {
    const existing = await userRepository.findByEmailWithPassword(input.email);
    if (existing) throw new ConflictError('Email is already registered');

    const user = await userRepository.create({
      name: input.name,
      email: input.email,
      passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }),
    });

    // Don't make the user wait for email delivery — queue it
    await emailQueue.add('welcome', { userId: user.id, email: user.email, name: user.name });

    return { user, ...(await issueTokens(user, meta)) };
  },

  async login(input: LoginInput, meta: ClientMeta) {
    const user = await userRepository.findByEmailWithPassword(input.email);

    // Always run a hash verification, even if the user doesn't exist (prevents timing-based
    // user enumeration). Always return the SAME generic message.
    const hash = user?.passwordHash ?? (await DUMMY_HASH_PROMISE);
    const valid = await argon2.verify(hash, input.password);
    if (!user || !valid) throw new UnauthorizedError('Invalid email or password');

    const { passwordHash: _omit, ...safeUser } = user;
    return { user: safeUser, ...(await issueTokens(user, meta)) };
  },

  async refresh(rawRefreshToken: string | undefined, meta: ClientMeta) {
    if (!rawRefreshToken) throw new UnauthorizedError('Missing refresh token');
    const { userId, refresh } = await tokenService.rotateRefreshToken(rawRefreshToken, meta);
    const user = await prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!user) throw new UnauthorizedError();
    const accessToken = tokenService.signAccessToken({ sub: user.id, role: user.role });
    return { accessToken, refresh };
  },

  async logout(rawRefreshToken: string | undefined) {
    if (rawRefreshToken) await tokenService.revokeRefreshToken(rawRefreshToken);
  },
};
```

### 12.6 Auth controller & routes

```ts
// src/modules/auth/auth.controller.ts
import type { CookieOptions, Request, Response } from 'express';
import { authService } from './auth.service.js';
import { env } from '../../config/env.js';
import { ok, created, noContent } from '../../utils/apiResponse.js';

const REFRESH_COOKIE = 'refresh_token';

const cookieOptions = (expires: Date): CookieOptions => ({
  httpOnly: true,              // JS can't read it (XSS protection)
  secure: env.isProd,          // HTTPS only in production
  sameSite: 'strict',          // CSRF protection ('lax' if frontend is on a different site)
  path: `${env.API_PREFIX}/auth`, // only sent to auth endpoints
  expires,
});

const meta = (req: Request) => ({ ip: req.ip, userAgent: req.get('user-agent') });

export const authController = {
  async register(req: Request, res: Response) {
    const { user, accessToken, refresh } = await authService.register(req.body, meta(req));
    res.cookie(REFRESH_COOKIE, refresh.raw, cookieOptions(refresh.expiresAt));
    created(res, { user, accessToken });
  },

  async login(req: Request, res: Response) {
    const { user, accessToken, refresh } = await authService.login(req.body, meta(req));
    res.cookie(REFRESH_COOKIE, refresh.raw, cookieOptions(refresh.expiresAt));
    ok(res, { user, accessToken });
  },

  async refresh(req: Request, res: Response) {
    const { accessToken, refresh } = await authService.refresh(req.cookies[REFRESH_COOKIE], meta(req));
    res.cookie(REFRESH_COOKIE, refresh.raw, cookieOptions(refresh.expiresAt));
    ok(res, { accessToken });
  },

  async logout(req: Request, res: Response) {
    await authService.logout(req.cookies[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, { path: `${env.API_PREFIX}/auth` });
    noContent(res);
  },
};
```

```ts
// src/modules/auth/auth.routes.ts
import { Router } from 'express';
import { authController } from './auth.controller.js';
import { validate } from '../../middlewares/validate.js';
import { authRateLimiter } from '../../middlewares/rateLimiter.js';
import { loginBody, registerBody } from './auth.schema.js';

export const authRouter = Router();

authRouter.post('/register', authRateLimiter, validate({ body: registerBody }), authController.register);
authRouter.post('/login', authRateLimiter, validate({ body: loginBody }), authController.login);
authRouter.post('/refresh', authController.refresh);
authRouter.post('/logout', authController.logout);
```

### 12.7 Authentication middleware — `src/middlewares/authenticate.ts`

```ts
import type { RequestHandler } from 'express';
import { tokenService } from '../modules/auth/token.service.js';
import { UnauthorizedError } from '../utils/AppError.js';

export const authenticate: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new UnauthorizedError();

  const token = header.slice(7);
  const payload = tokenService.verifyAccessToken(token); // throws on invalid/expired
  req.user = { id: payload.sub, role: payload.role };
  next();
};
```

### 12.8 Authorization middleware (RBAC) — `src/middlewares/authorize.ts`

```ts
import type { RequestHandler } from 'express';
import type { Role } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../utils/AppError.js';

export const authorize =
  (...allowed: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw new UnauthorizedError();
    if (!allowed.includes(req.user.role)) throw new ForbiddenError();
    next();
  };
```

### 12.9 Two levels of authorization — don't forget the second one

1. **Role-based (RBAC):** "Only ADMINs can list all users" → `authorize('ADMIN')` middleware.
2. **Resource ownership:** "Users can only edit *their own* posts" → checked in the **service** (as in `userService.update`), because it requires loading the resource.

Missing #2 is called **IDOR / Broken Object Level Authorization**, and it's the **#1 risk in the OWASP API Security Top 10**. Always ask: *"Can user A access user B's data by changing an ID in the URL?"*

> **Build vs buy:** For many products, an identity provider (Auth0, Clerk, Cognito, Keycloak, Supabase Auth) handles signup, MFA, social login, and password resets. Your API then only **verifies** their JWTs (using their public keys, via JWKS). The concepts above still apply. Know them even if you outsource.

---

## 13. Caching with Redis

**When to cache:** data that is read often, changes rarely, and is expensive to compute or fetch. **When not to:** data that must be perfectly up to date, such as balances or inventory at checkout.

### 13.1 Redis client + cache helper — `src/lib/redis.ts`

```ts
import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from './logger.js';

export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
});

redis.on('error', (err) => logger.error({ err }, 'Redis error'));
redis.on('reconnecting', () => logger.warn('Redis reconnecting'));

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    const raw = await redis.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  },

  async set(key: string, value: unknown, ttlSeconds: number) {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  },

  async del(...keys: string[]) {
    if (keys.length) await redis.del(...keys);
  },

  /** Cache-aside: return cached value or compute, store, and return it. */
  async wrap<T>(key: string, ttlSeconds: number, fn: () => Promise<T>): Promise<T> {
    try {
      const hit = await this.get<T>(key);
      if (hit !== null) return hit;
    } catch (err) {
      logger.warn({ err, key }, 'Cache read failed, falling back to source');
    }
    const value = await fn();
    this.set(key, value, ttlSeconds).catch((err) => logger.warn({ err, key }, 'Cache write failed'));
    return value;
  },
};
```

**Production details in that code:**

- **Cache failures never break the request.** If Redis is down, we fall back to the DB. The cache is an optimization, not a dependency.
- **Always set a TTL.** Data without a TTL sits in the cache forever and can be wrong forever.
- **Invalidate on write** (`cache.del` in `userService.update`).
- Use **namespaced keys**: `user:<id>`, `post:<id>:comments:page:1`.

### 13.2 HTTP caching (free performance)

For public, read-heavy endpoints, let browsers and CDNs cache:

```ts
res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
```

For private/authenticated data: `Cache-Control: private, no-store`.

---

## 14. Background Jobs & Queues

**Rule:** if the work is slow, unreliable, or doesn't need to finish before the response, **don't do it in the request**. Send emails, resize images, generate reports, call webhooks, and sync with third parties in a **background worker**.

Benefits: faster responses, automatic **retries with backoff**, rate control, and the API stays healthy if an email provider is down.

### 14.1 Queue definitions — `src/lib/queue.ts`

```ts
import { Queue } from 'bullmq';
import { env } from '../config/env.js';

const connection = { url: env.REDIS_URL };

export type EmailJobData = { userId: string; email: string; name: string };

export const emailQueue = new Queue<EmailJobData>('email', {
  connection,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 5_000 }, // 5s, 10s, 20s, 40s...
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 }, // keep failures for debugging
  },
});
```

### 14.2 Job processor — `src/jobs/email.job.ts`

```ts
import type { Job } from 'bullmq';
import type { EmailJobData } from '../lib/queue.js';
import { logger } from '../lib/logger.js';

export async function processEmailJob(job: Job<EmailJobData>) {
  const { email, name } = job.data;
  switch (job.name) {
    case 'welcome':
      // await mailer.send({ to: email, template: 'welcome', vars: { name } });
      logger.info({ jobId: job.id, email }, `Welcome email sent to ${name}`);
      break;
    default:
      throw new Error(`Unknown email job: ${job.name}`);
  }
}
```

### 14.3 Worker process — `src/jobs/worker.ts`

The worker runs as a **separate process/container** from the API, so heavy jobs never slow down HTTP traffic, and you can scale each independently.

```ts
import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { processEmailJob } from './email.job.js';

const worker = new Worker('email', processEmailJob, {
  connection: { url: env.REDIS_URL },
  concurrency: 10,
});

worker.on('completed', (job) => logger.info({ jobId: job.id, name: job.name }, 'Job completed'));
worker.on('failed', (job, err) =>
  logger.error({ jobId: job?.id, name: job?.name, attempts: job?.attemptsMade, err }, 'Job failed'),
);

const shutdown = async () => {
  logger.info('Worker shutting down...');
  await worker.close(); // finishes current jobs
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

logger.info('Worker started');
```

Add to `package.json`: `"worker": "node dist/jobs/worker.js"` and `"dev:worker": "tsx watch src/jobs/worker.ts"`.

> **Jobs must be idempotent.** A retried job may run twice (e.g., it succeeded but crashed before acknowledging). Design jobs so running twice is harmless: check "already sent?" before sending, use unique keys, and so on.

### 14.4 Transactional outbox (advanced)

Problem: you save an order to the DB, then push a job to Redis, and the push fails. Now the order exists but the confirmation email never goes out. The **outbox pattern** writes the "event" into an `outbox` table **in the same DB transaction**, and a relay process pushes outbox rows to the queue. Learn this once your system has critical side effects.

---

## 15. File Uploads

**Production rule:** don't store uploaded files on the API server's disk. Servers are ephemeral and you'll run several of them. Use object storage (S3, GCS, R2, Azure Blob).

### Option A (recommended): Pre-signed URLs, so the client uploads directly to S3

The file bytes never touch your server. That gives you less bandwidth, no memory pressure, and better scaling.

```ts
// src/modules/uploads/upload.service.ts
import { randomUUID } from 'node:crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env.js';
import { BadRequestError } from '../../utils/AppError.js';

const s3 = new S3Client({ region: env.AWS_REGION });
const ALLOWED = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

export const uploadService = {
  async createAvatarUploadUrl(userId: string, contentType: string) {
    const ext = ALLOWED.get(contentType);
    if (!ext) throw new BadRequestError('Unsupported file type');

    const key = `avatars/${userId}/${randomUUID()}.${ext}`; // never trust client filenames
    const url = await getSignedUrl(
      s3,
      new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: key, ContentType: contentType }),
      { expiresIn: 300 }, // 5 minutes
    );
    return { uploadUrl: url, key };
  },
};
```

Flow: client asks `POST /uploads/avatar-url` → gets `uploadUrl` → `PUT`s file to S3 → tells API `PATCH /users/me { avatarKey }`.

### Option B: Upload through the server with `multer` (small files only)

```ts
import multer from 'multer';
import { BadRequestError } from '../utils/AppError.js';

export const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 }, // 2 MB, 1 file
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      return cb(new BadRequestError('Only JPEG, PNG, WEBP allowed'));
    }
    cb(null, true);
  },
}).single('file');
```

**Upload security checklist:** limit size, allow-list types, generate your own filenames, verify magic bytes (e.g., with the `file-type` package) instead of trusting `mimetype`, virus-scan if users share files, serve user files from a **separate domain/CDN**, never from your API's origin.

---

## 16. API Design Conventions

Consistency is a feature. Decide conventions once and apply them everywhere.

### 16.1 Resource-oriented URLs

```
GET    /api/v1/users            → list users
POST   /api/v1/users            → create user
GET    /api/v1/users/:id        → get one user
PATCH  /api/v1/users/:id        → partial update
PUT    /api/v1/users/:id        → full replace (rarely needed)
DELETE /api/v1/users/:id        → delete

GET    /api/v1/users/:id/posts  → nested resource (posts of a user)
POST   /api/v1/orders/:id/cancel → action that isn't CRUD (verb as sub-resource)
```

- Plural nouns, kebab-case (`/order-items`), no verbs in CRUD paths.
- **Version in the URL** (`/v1`). When you make breaking changes, release `/v2` and keep `/v1` alive for a deprecation period.

### 16.2 Status codes you'll actually use

| Code | Meaning | When |
|---|---|---|
| 200 | OK | Successful GET/PATCH |
| 201 | Created | Successful POST that creates (+ `Location` header ideally) |
| 202 | Accepted | Work queued for async processing |
| 204 | No Content | Successful DELETE / logout |
| 400 | Bad Request | Malformed request |
| 401 | Unauthorized | Not authenticated / bad token |
| 403 | Forbidden | Authenticated but not allowed |
| 404 | Not Found | Resource doesn't exist (also use to hide existence of others' resources) |
| 409 | Conflict | Duplicate, version conflict |
| 413 | Payload Too Large | Body/file too big |
| 422 | Unprocessable Entity | Validation failed |
| 429 | Too Many Requests | Rate limited |
| 500 | Internal Server Error | Bug |
| 502/503/504 | Bad Gateway / Unavailable / Timeout | Upstream or overload problems |

### 16.3 Response envelope

```jsonc
// Success (single)
{ "success": true, "data": { "id": "…", "name": "Asha" } }

// Success (list)
{
  "success": true,
  "data": [ … ],
  "meta": { "total": 142, "page": 2, "limit": 20, "totalPages": 8, "hasNext": true, "hasPrev": true }
}

// Error
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": { … }, "requestId": "…" } }
```

### 16.4 Filtering, sorting, pagination, sparse fields

```
GET /api/v1/posts?published=true&authorId=…&sortBy=createdAt&order=desc&page=1&limit=20
```

Always validate these with Zod enums and bounds (Section 9).

### 16.5 Idempotency keys (for POSTs that must not happen twice)

Payment or order creation can be retried by flaky mobile networks. The client sends `Idempotency-Key: <uuid>`; the server stores the first response for that key and replays it for duplicates:

```ts
// src/middlewares/idempotency.ts
import type { RequestHandler } from 'express';
import { redis } from '../lib/redis.js';
import { ConflictError } from '../utils/AppError.js';

export const idempotency: RequestHandler = async (req, res, next) => {
  const key = req.header('idempotency-key');
  if (!key) return next();

  const cacheKey = `idem:${req.user?.id ?? 'anon'}:${key}`;
  const existing = await redis.get(cacheKey);
  if (existing === 'IN_PROGRESS') throw new ConflictError('Request with this key is in progress');
  if (existing) {
    const { status, body } = JSON.parse(existing);
    return res.status(status).json(body);
  }

  // NX = only set if absent (atomic lock)
  const locked = await redis.set(cacheKey, 'IN_PROGRESS', 'EX', 60, 'NX');
  if (!locked) throw new ConflictError('Request with this key is in progress');

  const originalJson = res.json.bind(res);
  res.json = (body: unknown) => {
    if (res.statusCode < 500) {
      void redis.set(cacheKey, JSON.stringify({ status: res.statusCode, body }), 'EX', 86_400);
    } else {
      void redis.del(cacheKey); // allow retry on server errors
    }
    return originalJson(body);
  };
  next();
};
```

---

## 17. Security Hardening Checklist

Map your API against the **OWASP API Security Top 10**:

| Risk | Mitigation in this guide |
|---|---|
| **API1 Broken Object Level Authorization** | Ownership checks in services (§12.9) |
| **API2 Broken Authentication** | argon2, short-lived JWTs, rotating refresh tokens, rate-limited login, generic error messages (§12) |
| **API3 Broken Object Property Level Authorization** | Zod strips unknown fields (mass assignment); `select` allow-lists hide `passwordHash` (§9, §11.1) |
| **API4 Unrestricted Resource Consumption** | Rate limits, body size limits, `limit` max 100, timeouts, upload limits (§7, §9, §15) |
| **API5 Broken Function Level Authorization** | `authorize('ADMIN')` RBAC middleware (§12.8) |
| **API6 Unrestricted Access to Sensitive Business Flows** | Per-endpoint limits, idempotency, CAPTCHA/bot detection on signup if needed |
| **API7 Server-Side Request Forgery** | Never fetch user-supplied URLs without allow-listing hosts and blocking internal IPs |
| **API8 Security Misconfiguration** | helmet, strict CORS, no stack traces in prod, `x-powered-by` disabled, docs off in prod (§6, §8) |
| **API9 Improper Inventory Management** | Versioned APIs, OpenAPI docs, remove old/unused endpoints |
| **API10 Unsafe Consumption of APIs** | Validate third-party responses, set timeouts, use circuit breakers |

### Additional must-dos

- **SQL injection:** Prisma parameterizes queries. If you use `$queryRaw`, use the tagged template (`` prisma.$queryRaw`SELECT … WHERE id = ${id}` ``), **never** `$queryRawUnsafe` with user input.
- **Dependencies:** run `npm audit` in CI; enable Dependabot/Renovate; pin versions with `package-lock.json`; use `npm ci` in builds.
- **Secrets:** never in git. Scan with `gitleaks` in CI. Rotate if leaked.
- **HTTPS everywhere.** TLS terminates at the load balancer/reverse proxy; helmet sets HSTS.
- **Least privilege:** the DB user for the app shouldn't be a superuser; containers run as non-root (§21).
- **Account security:** email verification, password reset via single-use, short-lived, hashed tokens; optional MFA; lockout or progressive delays on repeated failures.
- **Audit logs** for sensitive actions (role changes, deletions, payments): who did what, when, and from where.
- **CSRF:** if you use cookies for auth, use `SameSite=strict/lax` + CORS allow-list; for cookie-authenticated state-changing endpoints consumed cross-site, add CSRF tokens.
- **Outbound HTTP calls:** always set a timeout (`AbortSignal.timeout(5000)` with `fetch`).

```ts
const res = await fetch('https://api.partner.com/v1/rates', {
  signal: AbortSignal.timeout(5_000),
  headers: { Authorization: `Bearer ${env.PARTNER_API_KEY}` },
});
if (!res.ok) throw new AppError(502, 'UPSTREAM_ERROR', 'Partner service failed');
```

---

## 18. Testing Strategy

### The testing pyramid

```
        ▲  E2E (few)          — full system, real browser/client
       ▲▲▲ Integration (some) — HTTP → DB, via Supertest against a real test DB
     ▲▲▲▲▲ Unit (many)        — services & utils in isolation, mocked dependencies
```

### 18.1 `vitest.config.ts`

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    fileParallelism: false, // integration tests share one DB
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      thresholds: { lines: 80, functions: 80, branches: 70 },
    },
  },
});
```

### 18.2 `tests/setup.ts`

```ts
import { afterAll, beforeEach } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';

// Run tests against a dedicated database (set in .env.test / CI)
beforeEach(async () => {
  // Clean tables between tests (order matters for FKs; or use TRUNCATE ... CASCADE)
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "refresh_tokens", "posts", "users" RESTART IDENTITY CASCADE',
  );
  await redis.flushdb();
});

afterAll(async () => {
  await prisma.$disconnect();
  await redis.quit();
});
```

> `$executeRawUnsafe` is fine here: it's a constant string in test code with no user input.

### 18.3 Unit test (service with mocked repository) — `src/modules/users/user.service.test.ts`

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./user.repository.js', () => ({
  userRepository: { findById: vi.fn(), update: vi.fn() },
}));
vi.mock('../../lib/redis.js', () => ({
  cache: { wrap: (_k: string, _t: number, fn: () => unknown) => fn(), del: vi.fn() },
}));

import { userService } from './user.service.js';
import { userRepository } from './user.repository.js';
import { ForbiddenError, NotFoundError } from '../../utils/AppError.js';

describe('userService.update', () => {
  beforeEach(() => vi.clearAllMocks());

  it('forbids a user from updating another user', async () => {
    await expect(
      userService.update({ id: 'a', role: 'USER' }, 'b', { name: 'Hacker' }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(userRepository.update).not.toHaveBeenCalled();
  });

  it('allows admins to update anyone', async () => {
    vi.mocked(userRepository.findById).mockResolvedValue({ id: 'b' } as never);
    vi.mocked(userRepository.update).mockResolvedValue({ id: 'b', name: 'New' } as never);

    const result = await userService.update({ id: 'admin', role: 'ADMIN' }, 'b', { name: 'New' });
    expect(result.name).toBe('New');
  });

  it('throws NotFound for missing user', async () => {
    vi.mocked(userRepository.findById).mockResolvedValue(null);
    await expect(
      userService.update({ id: 'a', role: 'USER' }, 'a', { name: 'X' }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
```

### 18.4 Integration test (real HTTP + DB) — `tests/integration/auth-users.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';

const app = createApp();
const api = '/api/v1';

async function registerAndLogin(email = 'asha@example.com') {
  const res = await request(app)
    .post(`${api}/auth/register`)
    .send({ name: 'Asha', email, password: 'Str0ngPass!' });
  return { token: res.body.data.accessToken as string, user: res.body.data.user, res };
}

describe('Auth & Users', () => {
  it('registers a user and sets an httpOnly refresh cookie', async () => {
    const { res } = await registerAndLogin();
    expect(res.status).toBe(201);
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.headers['set-cookie']?.[0]).toMatch(/HttpOnly/i);
  });

  it('rejects duplicate emails with 409', async () => {
    await registerAndLogin();
    const { res } = await registerAndLogin();
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('returns 422 for invalid input', async () => {
    const res = await request(app).post(`${api}/auth/register`).send({ email: 'nope' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get(`${api}/users/me`);
    expect(res.status).toBe(401);
  });

  it('returns the current user with a valid token', async () => {
    const { token } = await registerAndLogin();
    const res = await request(app).get(`${api}/users/me`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('asha@example.com');
  });

  it('prevents a user from editing another user (IDOR)', async () => {
    const a = await registerAndLogin('a@example.com');
    const b = await registerAndLogin('b@example.com');
    const res = await request(app)
      .patch(`${api}/users/${b.user.id}`)
      .set('Authorization', `Bearer ${a.token}`)
      .send({ name: 'Hijacked' });
    expect(res.status).toBe(403);
  });
});
```

**What to test, at minimum, for every endpoint:** happy path, validation failure, unauthenticated, unauthorized (wrong role/owner), not found, and conflict/edge cases.

---

## 19. API Documentation (OpenAPI/Swagger)

Your API is a contract with frontend, mobile, and partner teams. **OpenAPI** is the standard way to document it. Teams can generate client SDKs, mock servers, and Postman collections from it.

### `src/docs/openapi.ts` (hand-written starter)

```ts
export const openApiSpec = {
  openapi: '3.1.0',
  info: { title: 'My API', version: '1.0.0', description: 'Production-grade Express API' },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          email: { type: 'string', format: 'email' },
          name: { type: 'string' },
          role: { type: 'string', enum: ['USER', 'ADMIN'] },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      Error: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              requestId: { type: 'string' },
            },
          },
        },
      },
    },
  },
  paths: {
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: { email: { type: 'string' }, password: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: { description: 'Logged in; refresh token set as httpOnly cookie' },
          401: { description: 'Invalid credentials', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/users/me': {
      get: {
        tags: ['Users'],
        summary: 'Get current user',
        security: [{ bearerAuth: [] }],
        responses: {
          200: { description: 'Current user', content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } } },
          401: { description: 'Unauthorized' },
        },
      },
    },
  },
} as const;
```

> **Level up:** generate the spec **from your Zod schemas** using `@asteasolutions/zod-to-openapi`, so docs never drift from validation. Single source of truth.

---

## 20. Observability: Health Checks, Metrics, Tracing

The three pillars of observability: **logs** (what happened, §5), **metrics** (how much / how fast), and **traces** (where time went across services).

### 20.1 Health checks — `src/modules/health/health.routes.ts`

Orchestrators (Kubernetes, ECS, load balancers) use these to decide whether to send traffic or restart a container.

```ts
import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { redis } from '../../lib/redis.js';

export const healthRouter = Router();

/** Liveness: "is the process alive?" Must NOT check dependencies,
 *  or a DB outage would make Kubernetes restart every pod in a loop. */
healthRouter.get('/live', (_req, res) => {
  res.status(200).json({ status: 'ok', uptime: process.uptime() });
});

/** Readiness: "can I serve traffic right now?" Checks dependencies. */
healthRouter.get('/ready', async (_req, res) => {
  const checks = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`,
    redis.ping(),
  ]);
  const [db, cache] = checks.map((c) => (c.status === 'fulfilled' ? 'up' : 'down'));
  const healthy = db === 'up' && cache === 'up';
  res.status(healthy ? 200 : 503).json({ status: healthy ? 'ok' : 'degraded', db, cache });
});
```

### 20.2 Metrics with Prometheus — `src/lib/metrics.ts`

```ts
import type { RequestHandler } from 'express';
import client from 'prom-client';

export const register = new client.Registry();
client.collectDefaultMetrics({ register }); // CPU, memory, event loop lag, GC

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

export const metricsMiddleware: RequestHandler = (req, res, next) => {
  const end = httpDuration.startTimer();
  res.on('finish', () => {
    // Use the route PATTERN (/users/:id), not the raw URL, to avoid exploding label cardinality
    const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched';
    end({ method: req.method, route, status: String(res.statusCode) });
  });
  next();
};
```

Expose metrics on an **internal-only** endpoint or port (don't make it public):

```ts
// in app.ts, or better: a separate small server on an internal port
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', register.contentType);
  res.send(await register.metrics());
});
```

**The golden signals to dashboard and alert on:**

1. **Latency:** p50/p95/p99 response time
2. **Traffic:** requests per second
3. **Errors:** 5xx rate
4. **Saturation:** CPU, memory, event-loop lag, DB pool usage, queue depth

Example alerts: *p99 > 1s for 5 min*, *5xx rate > 1% for 5 min*, *email queue depth > 1000*.

### 20.3 Distributed tracing with OpenTelemetry

When a request passes through API → DB → Redis → another service, tracing shows a timeline of each hop.

```ts
// src/instrumentation.ts — must load BEFORE anything else
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';

const sdk = new NodeSDK({
  serviceName: 'my-api',
  traceExporter: new OTLPTraceExporter(), // reads OTEL_EXPORTER_OTLP_ENDPOINT
  instrumentations: [getNodeAutoInstrumentations()], // http, express, pg, ioredis…
});
sdk.start();
```

Run with: `node --import ./dist/instrumentation.js dist/server.js`. Send traces to Jaeger, Grafana Tempo, Honeycomb, Datadog, etc.

### 20.4 Error tracking

Add **Sentry** (or similar) to capture exceptions with stack traces, release versions, and user context, and get alerted on new error types. Call it from your error handler for 5xx errors.

---

## 21. Containerization with Docker

### 21.1 `Dockerfile` (multi-stage, small, secure)

```dockerfile
# syntax=docker/dockerfile:1

# ---------- Stage 1: install all deps & build ----------
FROM node:22-alpine AS build
WORKDIR /app

# Copy manifests first to maximize layer caching
COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# Remove dev dependencies for the runtime image
RUN npm prune --omit=dev

# ---------- Stage 2: minimal runtime ----------
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Run as non-root (the node image ships a 'node' user)
USER node

COPY --chown=node:node --from=build /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/dist ./dist
COPY --chown=node:node --from=build /app/prisma ./prisma
COPY --chown=node:node package.json ./

EXPOSE 4000

# Use node directly (not npm) so SIGTERM reaches the process for graceful shutdown
CMD ["node", "--enable-source-maps", "dist/server.js"]
```

**Why each detail matters:**

- **Multi-stage:** the final image has no TypeScript, dev deps, or source, so it's smaller with less attack surface.
- **Copy `package*.json` first:** Docker caches the `npm ci` layer until dependencies change, which makes builds much faster.
- **`npm ci`** (not `npm install`): exact versions from the lockfile, reproducible.
- **`USER node`:** if the app is compromised, the attacker isn't root.
- **`CMD ["node", ...]`** (exec form): node is PID 1 and receives `SIGTERM`. `npm start` may swallow signals.

### 21.2 `.dockerignore`

```
node_modules
dist
coverage
.git
.env
.env.*
*.log
tests
```

### 21.3 `docker-compose.yml` (local development stack)

```yaml
services:
  postgres:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: myapi
    ports: ['5432:5432']
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres']
      interval: 5s
      retries: 10

  redis:
    image: redis:7-alpine
    ports: ['6379:6379']
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 5s
      retries: 10

  api:
    build: .
    env_file: .env
    environment:
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/myapi?schema=public
      REDIS_URL: redis://redis:6379
    ports: ['4000:4000']
    depends_on:
      postgres: { condition: service_healthy }
      redis: { condition: service_healthy }

  worker:
    build: .
    command: ['node', 'dist/jobs/worker.js']
    env_file: .env
    environment:
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/myapi?schema=public
      REDIS_URL: redis://redis:6379
    depends_on:
      postgres: { condition: service_healthy }
      redis: { condition: service_healthy }

volumes:
  pgdata:
```

Daily dev workflow:

```bash
docker compose up -d postgres redis   # infra only
npm run db:migrate                    # apply migrations
npm run db:seed
npm run dev                           # API with hot reload
npm run dev:worker                    # worker in another terminal
```

---

## 22. CI/CD Pipeline

**CI (Continuous Integration):** every push/PR is automatically linted, type-checked, tested, and built.
**CD (Continuous Delivery/Deployment):** merges to `main` produce a versioned image and deploy it.

### `.github/workflows/ci.yml`

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:17-alpine
        env:
          POSTGRES_USER: postgres
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: myapi_test
        ports: ['5432:5432']
        options: >-
          --health-cmd "pg_isready -U postgres" --health-interval 5s --health-retries 10
      redis:
        image: redis:7-alpine
        ports: ['6379:6379']
        options: --health-cmd "redis-cli ping" --health-interval 5s --health-retries 10

    env:
      NODE_ENV: test
      DATABASE_URL: postgresql://postgres:postgres@localhost:5432/myapi_test?schema=public
      REDIS_URL: redis://localhost:6379
      JWT_ACCESS_SECRET: ci-access-secret-that-is-at-least-32-characters-long
      JWT_REFRESH_SECRET: ci-refresh-secret-that-is-at-least-32-characters-long

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm

      - run: npm ci
      - run: npx prisma generate
      - run: npm run lint
      - run: npm run typecheck
      - run: npx prisma migrate deploy
      - run: npm run test:coverage
      - run: npm audit --omit=dev --audit-level=high
      - run: npm run build

  docker:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with:
          push: true
          tags: |
            ghcr.io/${{ github.repository }}:${{ github.sha }}
            ghcr.io/${{ github.repository }}:latest
          cache-from: type=gha
          cache-to: type=gha,mode=max

  # deploy:
  #   needs: docker
  #   steps:
  #     1. Run `prisma migrate deploy` against production (one-off job)
  #     2. Roll out image tag ${{ github.sha }} to your platform
  #        (ECS / Kubernetes / Fly.io / Render / Railway / Cloud Run)
  #     3. Smoke test /health/ready; auto-rollback on failure
```

**Principles:**

- **Tag images with the git SHA.** You always know exactly which code is running, and rollback = redeploy the previous SHA.
- **Build once, deploy everywhere.** The same image goes to staging, then production; only env vars differ.
- **Branch protection:** `main` requires passing CI + code review.
- **Environments:** `dev` → `staging` (production-like, real migrations tested) → `production`.

---

## 23. Deployment, Scaling & Operations

### 23.1 Typical production architecture

```
                 ┌──────────── CDN / WAF (Cloudflare, CloudFront) ───────────┐
Internet ───────►│  TLS, DDoS protection, caching of static/public responses │
                 └──────────────────────────────┬────────────────────────────┘
                                                ▼
                                   Load Balancer (ALB / Nginx)
                                 ┌──────────────┼──────────────┐
                                 ▼              ▼              ▼
                             API pod 1      API pod 2      API pod N     ← stateless, autoscaled
                                 │              │              │
                 ┌───────────────┼──────────────┼──────────────┼───────────────┐
                 ▼               ▼                             ▼               ▼
          PostgreSQL       PgBouncer (pool)               Redis            Object storage (S3)
       (primary + read                                  (cache, rate
          replica)                                     limits, queues)
                                                               ▲
                                                               │
                                                      Worker pods (BullMQ)
```

### 23.2 Statelessness: the key to horizontal scaling

To run N copies of your API behind a load balancer, **no instance can hold unique state**:

| ❌ Stateful (breaks with >1 instance) | ✅ Stateless alternative |
|---|---|
| In-memory sessions | JWT / Redis-backed sessions |
| In-memory rate-limit counters | Redis store (§7.3) |
| Files saved to local disk | S3 / object storage (§15) |
| In-memory cache as source of truth | Redis cache (§13) |
| `setInterval` cron jobs in the API | Scheduled jobs in BullMQ / a single scheduler |

### 23.3 Using all CPU cores

Node runs your JS on one thread. Options for using multiple cores:

- **Containers (preferred):** run one Node process per container; set CPU limits and scale the replica count. Let the orchestrator handle it.
- **PM2 cluster mode (VMs):**

```js
// ecosystem.config.cjs
module.exports = {
  apps: [
    {
      name: 'my-api',
      script: 'dist/server.js',
      instances: 'max',     // one per CPU core
      exec_mode: 'cluster',
      max_memory_restart: '512M',
      kill_timeout: 15000,  // allow graceful shutdown
      env: { NODE_ENV: 'production' },
    },
    { name: 'my-worker', script: 'dist/jobs/worker.js', instances: 2 },
  ],
};
```

### 23.4 Nginx as reverse proxy (if self-hosting on VMs)

```nginx
upstream api {
  server 127.0.0.1:4000;
  keepalive 64;
}

server {
  listen 443 ssl http2;
  server_name api.example.com;

  ssl_certificate     /etc/letsencrypt/live/api.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;

  client_max_body_size 2m;

  location / {
    proxy_pass http://api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 30s;
  }
}

server {
  listen 80;
  server_name api.example.com;
  return 301 https://$host$request_uri;
}
```

With one Nginx in front, set `TRUST_PROXY=1`.

### 23.5 Kubernetes essentials (if using K8s)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: my-api }
spec:
  replicas: 3
  strategy:
    rollingUpdate: { maxUnavailable: 0, maxSurge: 1 } # zero-downtime deploys
  selector: { matchLabels: { app: my-api } }
  template:
    metadata: { labels: { app: my-api } }
    spec:
      terminationGracePeriodSeconds: 30
      containers:
        - name: api
          image: ghcr.io/acme/my-api:<git-sha>
          ports: [{ containerPort: 4000 }]
          envFrom: [{ secretRef: { name: my-api-secrets } }]
          resources:
            requests: { cpu: 250m, memory: 256Mi }
            limits: { memory: 512Mi }
          livenessProbe:
            httpGet: { path: /health/live, port: 4000 }
            periodSeconds: 10
          readinessProbe:
            httpGet: { path: /health/ready, port: 4000 }
            periodSeconds: 5
          lifecycle:
            preStop: { exec: { command: ['sleep', '5'] } } # let LB deregister before SIGTERM
```

Add a **HorizontalPodAutoscaler** to scale on CPU or request rate.

> **You don't need Kubernetes on day one.** Managed platforms (Render, Railway, Fly.io, Google Cloud Run, AWS App Runner/ECS Fargate) run your Docker image with health checks, autoscaling, and zero-downtime deploys. Start simple; move to K8s when you have the team and the need.

### 23.6 Database operations

- **Automated backups** + point-in-time recovery, and **test restoring** them regularly. An untested backup isn't a backup.
- **Read replicas** for heavy read traffic (analytics, listings).
- **Slow query log** / `pg_stat_statements` to find queries needing indexes. Use `EXPLAIN ANALYZE`.
- **Managed DB** (RDS, Cloud SQL, Neon, Supabase) handles patching, backups, and failover.

### 23.7 Resilience patterns

- **Timeouts** on every outbound call (DB, Redis, HTTP).
- **Retries with exponential backoff + jitter**, but only for idempotent operations.
- **Circuit breaker** (e.g., `opossum`): stop calling a failing dependency for a while instead of piling up requests.
- **Graceful degradation:** if recommendations are down, return the page without them.
- **Bulkheads:** separate queues/pools so one slow feature can't starve others.

### 23.8 Operating in production

- **Runbooks:** written steps for common incidents ("DB CPU at 100%", "queue backing up").
- **On-call + alerting** routed to Slack/PagerDuty.
- **Post-mortems** (blameless) after incidents.
- **Feature flags** to ship code dark and turn features on gradually.
- **Load testing** (k6, Artillery) before big launches:

```js
// load-test.js (k6)
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = { vus: 100, duration: '2m', thresholds: { http_req_duration: ['p(95)<300'] } };

export default function () {
  const res = http.get('https://staging-api.example.com/health/ready');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}
```

---

## 24. The Final Production Checklist

Print this and tick it off before launch.

### Code & Architecture
- [ ] TypeScript `strict` mode, ESLint, Prettier, pre-commit hooks
- [ ] Feature modules with routes → controller → service → repository
- [ ] `app.ts` separated from `server.ts`
- [ ] No `console.log`; structured logger everywhere

### Configuration
- [ ] All config from env vars, validated at startup with Zod
- [ ] `.env` gitignored; `.env.example` committed
- [ ] Production secrets in a secret manager

### Security
- [ ] helmet, strict CORS allow-list, `x-powered-by` disabled
- [ ] Body size limits; upload limits and type checks
- [ ] Redis-backed rate limiting (stricter on auth)
- [ ] Passwords hashed with argon2id/bcrypt
- [ ] Short-lived access tokens, hashed, rotating refresh tokens in httpOnly cookies
- [ ] RBAC **and** ownership checks (no IDOR)
- [ ] All input validated; unknown fields stripped
- [ ] No stack traces or internal errors leaked in production
- [ ] `npm audit` + Dependabot; secret scanning
- [ ] HTTPS only; HSTS
- [ ] Containers run as non-root

### Reliability
- [ ] Global error handler + 404 handler; consistent error format
- [ ] `unhandledRejection` / `uncaughtException` → log and exit
- [ ] Graceful shutdown on SIGTERM (HTTP, DB, Redis, workers)
- [ ] Server timeouts set; outbound calls have timeouts
- [ ] Liveness & readiness probes
- [ ] Slow work moved to background jobs with retries; jobs idempotent
- [ ] Idempotency keys for critical POSTs

### Data
- [ ] Migrations committed and applied by the pipeline (`migrate deploy`)
- [ ] Indexes on foreign keys and filtered/sorted columns
- [ ] Transactions for multi-step writes
- [ ] Connection pool sized for (instances × pool size) ≤ DB max
- [ ] Automated backups, and restore tested
- [ ] Pagination with max limits on all list endpoints

### Observability
- [ ] JSON logs with request IDs and redaction
- [ ] Metrics: latency, traffic, errors, saturation
- [ ] Alerts on error rate, latency, queue depth
- [ ] Error tracking (Sentry) and optional tracing (OpenTelemetry)

### Delivery
- [ ] Unit + integration tests with coverage thresholds
- [ ] CI: lint → typecheck → test → audit → build → image
- [ ] Images tagged by git SHA; rollback plan documented
- [ ] Staging environment mirrors production
- [ ] OpenAPI docs published for consumers
- [ ] Load tested at expected peak × 2

---

## 25. Your Learning Roadmap

Don't try to absorb everything at once. Build in this order. Each stage is a working, shippable app.

| Stage | Goal | Sections |
|---|---|---|
| **1. Foundation** | TS project, folder structure, env config, logger, app/server split | 2–6 |
| **2. Robust API** | Middleware, error handling, validation, consistent responses | 7–9, 16 |
| **3. Persistence** | Prisma, migrations, users module with repository/service/controller | 10–11 |
| **4. Auth** | Register/login, JWT + refresh rotation, RBAC, ownership | 12 |
| **5. Tested** | Unit + integration tests, CI pipeline | 18, 22 |
| **6. Performant** | Redis cache, rate limiting with Redis, background jobs | 13–14 |
| **7. Shippable** | Docker, health checks, deploy to a managed platform | 20–21, 23 |
| **8. Operable** | Metrics, alerts, tracing, load testing, runbooks | 20, 23.8 |

### Practice project ideas (apply everything above)

1. **Blog platform:** users, posts, comments, likes, image uploads, admin moderation.
2. **URL shortener:** heavy Redis caching, click analytics via a queue, rate limits.
3. **E-commerce backend:** products, cart, orders with transactions, idempotent payments, webhook handling, email jobs.

### Recommended reading

- *The Twelve-Factor App*: 12factor.net
- *OWASP API Security Top 10* and the *OWASP Cheat Sheet Series* (Authentication, Password Storage, JWT)
- *Node.js Best Practices* (the `goldbergyoni/nodebestpractices` GitHub repo)
- *Designing Data-Intensive Applications* by Martin Kleppmann, for when you want to go deep on databases, queues, and distributed systems
- Official docs: Express 5 migration guide, Prisma, Zod, BullMQ, Pino, OpenTelemetry

---

### Final words

A production-grade backend isn't defined by any one library. It comes from **habits**: validate everything, handle every error deliberately, log with context, keep servers stateless, automate checks, and design for failure. The code in this guide is a template, but the reasoning behind each decision is the actual skill. When you face a new decision, ask:

> *"What happens when this fails, when 1,000 users hit it at once, when an attacker sends garbage, and when I'm debugging it at 3 AM?"*

If you have good answers to those four questions, you're building production-grade software. 🚀
