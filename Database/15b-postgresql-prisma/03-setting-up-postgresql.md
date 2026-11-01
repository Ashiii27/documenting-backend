# 03. Setting Up PostgreSQL

> Three ways to get a database, one connection string, and the `psql` commands
> you will actually type.

> **Verification:** the SQL in this note ran on PostgreSQL 18.6 (PGlite). The
> installation commands are standard package/Docker instructions and were not
> executed here — no package manager or Docker daemon was available.

## Option A — Docker (recommended for development)

```bash
docker run -d --name pg \
  -e POSTGRES_PASSWORD=devpass \
  -e POSTGRES_USER=dev \
  -e POSTGRES_DB=shop \
  -p 5432:5432 \
  -v pg-data:/var/lib/postgresql/data \
  postgres:16

docker logs -f pg        # wait for "database system is ready to accept connections"
```

```bash
docker exec -it pg psql -U dev -d shop
```

The `-v pg-data:/var/lib/postgresql/data` is the whole point: without it,
`docker rm` erases your database. If you already created the container without
a volume, you cannot add one later — recreate it.

Add `--restart unless-stopped` if you want it back after a reboot.

### A `docker-compose.yml` you can keep

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_USER: dev
      POSTGRES_PASSWORD: devpass
      POSTGRES_DB: shop
    ports: ["5432:5432"]
    volumes: ["pg-data:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U dev -d shop"]
      interval: 5s
      retries: 5
volumes:
  pg-data:
```

`docker compose up -d` then `docker compose down` (keeps data) vs
`docker compose down -v` (destroys it — be deliberate).

## Option B — local install

| Platform | Command |
|---|---|
| macOS | `brew install postgresql@16 && brew services start postgresql@16` |
| Debian/Ubuntu | `sudo apt install postgresql && sudo systemctl start postgresql` |
| Windows | the EDB installer, or `winget install PostgreSQL.PostgreSQL.16` |
| Arch | `sudo pacman -S postgresql && sudo systemctl start postgresql` |

After a package install on Linux you usually need to create a role for yourself:

```bash
sudo -u postgres createuser --interactive --superuser "$USER"
createdb shop
psql shop
```

## Option C — hosted (free tiers)

| Provider | Notes |
|---|---|
| **Neon** | serverless Postgres, generous free tier, branching, works well with Prisma |
| **Supabase** | Postgres + auth + storage + REST; the DB is plain Postgres |
| **Railway / Render** | one-click managed Postgres |
| **Aiven / RDS / Cloud SQL** | production-grade, more setup |

Hosted providers give you a URI that already contains TLS settings:

```
postgresql://user:pass@ep-cool-name-123456.us-east-2.aws.neon.tech/shop?sslmode=require
```

Two hosted gotchas:

- **`sslmode=require`** — local Postgres usually has no TLS; if you copy a
  hosted URL into local dev, drop the parameter or use `sslmode=disable`.
- **Connection limits** — free tiers cap connections (often ~20-100). A
  serverless function calling `new Pool()` per invocation will exhaust them;
  cache the pool, and keep `max` small.

## The connection string, decoded

```
postgresql://dev:devpass@localhost:5432/shop?sslmode=disable
└────┬───┘   └─┬─┘ └──┬──┘ └──┬─┘ └─┬─┘ └─┬─┘
  scheme   user    password  host  port  database
```

For Prisma the same value goes in `.env` as `DATABASE_URL`; `schema.prisma`
never contains credentials.

```bash
# .env
DATABASE_URL="postgresql://dev:devpass@localhost:5432/shop?schema=public"
```

Load it with `import 'dotenv/config'` or `node --env-file=.env server.mjs`
(Node 20.6+). Add `.env` to `.gitignore`, commit `.env.example`.

## Connecting with `pg`

```js
import pg from 'pg';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,                       // per process — see the note below
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => console.error('[pg] idle client error', err));

export const query = (text, params) => pool.query(text, params);
```

Why a **pool** and not a client: opening a TCP connection + TLS handshake + auth
per request costs tens of milliseconds and consumes a server slot. A pool
reuses a handful of connections for all requests.

| Setting | Meaning | Sane default |
|---|---|---|
| `max` | connections this process opens | 10 (less on serverless) |
| `idleTimeoutMillis` | close idle clients after | 30 s |
| `connectionTimeoutMillis` | fail if no connection available | 5 s |
| `statement_timeout` | (server-side) kill long queries | 10 s |

> **Total connections = processes × `max`.** Ten Node instances with `max: 10`
> is 100 connections. Postgres's default `max_connections` is 100 — plan for it,
> or put PgBouncer in front.

## Essential `psql` commands

Once connected (`psql "$DATABASE_URL"`):

| Command | Does |
|---|---|
| `\l` | list databases |
| `\c shop` | connect to another database |
| `\dt` | list tables |
| `\d users` | describe a table (columns, indexes, FKs) |
| `\di` | list indexes |
| `\df` | list functions |
| `\x` | toggle expanded output (wide rows) |
| `\timing` | show query duration |
| `\e` | open the current query in `$EDITOR` |
| `\i file.sql` | run a file |
| `\q` | quit |

Shell level:

```bash
psql -h localhost -U dev -d shop -c "SELECT count(*) FROM users;"
psql "$DATABASE_URL" -f schema.sql         # run a migration file
pg_dump "$DATABASE_URL" > backup.sql       # backup
psql "$DATABASE_URL" < backup.sql          # restore
pg_isready -h localhost -p 5432            # is it up?
```

Passwords: use `PGPASSWORD=…` for one-off scripts, `~/.pgpass` for convenience,
and never put the password in a command that lands in your shell history or a CI
log.

## Creating a database and a scoped user

```sql
CREATE ROLE app_user WITH LOGIN PASSWORD 'secret';
CREATE DATABASE shop OWNER app_user;
GRANT ALL PRIVILEGES ON DATABASE shop TO app_user;
```

Production practice: the app user owns the schema but is **not** a superuser,
and migrations run as a separate role with DDL rights.

## Verifying the install

```sql
SELECT version();
```

Measured on the sandbox's embedded instance:

```
PostgreSQL 18.6 (PGlite 0.5.14) on wasm3, compiled by emcc ...
```

Then prove the driver path works end to end:

```js
const { rows } = await pool.query('SELECT now() AS now, current_database() AS db');
console.log(rows);   // [{ now: 2026-11-01T…, db: 'shop' }]
```

If that prints, everything from TCP to auth to the query planner is working.

## No-install option: PGlite

If you cannot install anything (CI, restricted sandbox, browser), PGlite is real
PostgreSQL compiled to WebAssembly:

```js
import { PGlite } from '@electric-sql/pglite';
const db = await PGlite.create();                  // in-memory
await db.exec('create table t (id serial primary key, name text)');
```

It supports `SERIAL`, constraints, joins, transactions and indexes — it is the
same engine, so the SQL you learn transfers. It does **not** support multiple
concurrent client connections, replication, or extensions. For talking to it
from a normal `pg` client, `@electric-sql/pglite-socket` exposes the real wire
protocol on a TCP port (that is how this note set was verified).

## Pitfalls

- **Docker without a volume** — data disappears on `docker rm`.
- **`localhost` inside a container** — points at the container, not the host.
  Use the service name from `docker-compose` (`db:5432`).
- **Copying a hosted URL locally with `sslmode=require`** — local Postgres has
  no TLS; connection refused or handshake error.
- **Unencoded special characters in the password** — `@`, `#`, `/` must be
  percent-encoded in a URI.
- **No `release()` after `pool.connect()`** — the pool drains and requests hang
  with no error.
- **Running migrations as the app user** in production — gives the app DDL
  rights it does not need.
- **Committing `.env`** — the single most common leaked credential.

## Cheat sheet

```
docker run -d --name pg -e POSTGRES_PASSWORD=x -e POSTGRES_USER=dev \
  -e POSTGRES_DB=shop -p 5432:5432 -v pg-data:/var/lib/postgresql/data postgres:16

URI   postgresql://user:pass@host:5432/db?sslmode=disable
      (hosted: sslmode=require, password percent-encoded)

psql  \dt \d table \di \x \timing \i file.sql \q
      psql "$DATABASE_URL" -c "select 1"
      pg_dump "$DATABASE_URL" > backup.sql

pool  new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 5000 })
      total connections = processes × max

check SELECT version(); SELECT now();
```

---

[← 02. Tables, Relationships & Joins](./02-tables-relationships-joins.md) · [15b index](./README.md) · **Next:** [04. Prisma Schema & Migrations](./04-prisma-schema-and-migrations.md) →
