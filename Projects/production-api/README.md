# A Production API

> The project behind the [production-grade Express guide](../../production-grade-expressjs-backend-guide.md). The guide explains why it looks like this. Here, you find out how to run it.

Accounts, logging in, and posts: small on purpose, so that everything around them has room. TypeScript, Express 5, PostgreSQL with Prisma 7, Redis, BullMQ.

## Start it

You need Node 24 or newer, and Docker.

```bash
docker compose up -d --wait         # PostgreSQL and Redis
npm ci
npm run generate                    # Prisma writes the types for our tables
cp .env.example .env                # then put a JWT_SECRET in. The file says how
npm run migrate:deploy              # creates the tables
npm run seed                        # an admin: admin@example.com, "correct horse battery"
npm run dev                         # http://localhost:4000/docs
npm run dev:worker                  # in a second terminal: sends the "emails"
```

Say hello:

```bash
curl -i localhost:4000/v1/auth/register -H 'Content-Type: application/json' \
  -d '{"name":"Ada","email":"ada@example.com","password":"a sentence is fine"}'
```

## Test it

```bash
npm run test:unit     # only the rules, without a database
npm test              # everything. Creates its own database, production_api_test
npm run check         # types, style and tests: what CI does as well
```

`npm test` empties what it works with. That's why it refuses any database whose name doesn't end in `_test`.

## The way it runs in production

```bash
docker compose --profile all up --build --wait
```

This builds the images, changes the tables, and then starts the server and the worker. `docker compose --profile all down` stops everything, and with `-v` the data goes too.

## Where is what?

| Path | What |
|---|---|
| [`src/server.ts`](./src/server.ts) | starts, and stops politely |
| [`src/app.ts`](./src/app.ts) | puts everything together, in the right order |
| [`src/worker.ts`](./src/worker.ts) | the second program: does what may take a while |
| [`src/config/env.ts`](./src/config/env.ts) | all settings, checked at the start |
| [`src/modules/`](./src/modules/) | one folder per subject: `auth`, `users`, `posts` |
| [`src/middlewares/`](./src/middlewares/) | what happens before and after: who is it, how often, what went wrong |
| [`src/lib/`](./src/lib/) | database, Redis, logs, metrics, outbox |
| [`prisma/`](./prisma/) | the tables, and how they got there |
| [`tests/`](./tests/) | tests through HTTP, with a real database |

> **Verification:** Node 26, PostgreSQL 17, Redis 8. All 39 tests pass on every push. Of 16 mistakes planted one at a time, the tests caught all 16.

---

[← Projects](../README.md) · **Read on:** [The guide](../../production-grade-expressjs-backend-guide.md) →
