# 03. Setting Up PostgreSQL

> You change the password in `compose.yaml`, start again, and get: "password authentication failed". You type it in ten times. It's right.

**New to this?** Sections 1 to 3.

## 1. On your computer: in a container

```yaml
services:
  db:
    image: postgres:17-alpine
    environment:
      POSTGRES_PASSWORD: learn            # only for your own computer
      POSTGRES_DB: shop
    ports: ["127.0.0.1:5443:5432"]        # only reachable from this computer
    volumes: ["shop-data:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d shop"]
      interval: 2s
      retries: 15
volumes:
  shop-data:
```

```bash
docker compose up -d --wait
```

Four details, each of which costs somebody an evening:

**The version number.** `postgres` without a number means "the latest". One day, that's a new main version, and it can't read the files of the old one.

**`127.0.0.1:` in front of the port.** Without it, the database is open to the whole network, in the café as well. On a rented server, even to the whole internet, and [Docker goes past the firewall](../../Operations/28-docker-cicd-deployment/).

**The volume.** Without it, the data is gone with the container.

**`--wait` with a `healthcheck`.** "Started" doesn't mean "ready". Without it, your app comes up faster than the database, and breaks.

## 2. The two traps with the volume

⚠️ **The password only counts the first time.** I tried it: a database with an old password, then a new container with a new password and the **same volume**:

```
new password:  FATAL: password authentication failed for user "postgres"
old password:  works. And the database "other" from POSTGRES_DB doesn't exist
```

`POSTGRES_PASSWORD` and `POSTGRES_DB` are only read when the volume is still **empty**. After that, the settings are in the data. Either you change the password in the database (`ALTER ROLE postgres PASSWORD '…'`), or you throw the data away with `docker compose down -v`.

⚠️ **From version 18 on, the path is different.** With the one that's in nearly all the instructions on the internet, the container ends straight away:

```
Error: in 18+, these Docker images are configured to store database data in a
       format which is compatible with "pg_ctlcluster" …
       Counter to that, there appears to be PostgreSQL data in:
         /var/lib/postgresql/data (unused mount/volume)
```

| Version | Volume to |
|---|---|
| up to 17 | `/var/lib/postgresql/data` |
| from 18 | `/var/lib/postgresql` |

## 3. The address

```
postgresql://shop_app:secret@127.0.0.1:5443/shop?sslmode=require
             └──┬───┘ └─┬──┘ └───┬───┘ └┬─┘ └┬─┘
              who   password   where   port  database
```

It belongs in [`DATABASE_URL`](../../Foundations/09-essential-dev-tools/), not in the code.

What goes wrong, and what it really means:

| Message | Means |
|---|---|
| `Connection refused` | nobody's listening there: container off, or wrong port |
| `password authentication failed` | wrong password, or [the volume](#2-the-two-traps-with-the-volume) |
| `database "shopp" does not exist` | everything else is right already! |
| `could not translate host name "ss"` | there's an `@` in the password, see below |
| `server does not support SSL, but SSL was required` | `sslmode=require` with a local database |
| `getaddrinfo ENOTFOUND db` | `db` only exists between containers. From your computer: `127.0.0.1` |
| `too many clients already` | too many connections: [topic 22](../22-databases-in-depth/04-connection-pools.md) |

**Special characters in the password** break the address. With `p@ss/1`, everything after the `@` counts as the computer's name. Write `p%40ss%2F1`, or let JavaScript do it: `encodeURIComponent('p@ss/1')`. Simplest: a password of letters and digits, but a long one.

⚠️ **From inside a container, `localhost` is the container itself.** If your app runs in Compose, the database is called `db:5432`: with the name of the service, and the port **inside**.

## 4. Looking around with `psql`

```bash
docker compose exec db psql -U postgres -d shop
```

| | |
|---|---|
| `\dt` | which tables are there? |
| `\d orders` | what's in this one? Columns, indexes, rules |
| `\x` | long rows, one below the other |
| `\timing` | how long did it take? |
| `\i file.sql` | run a file |
| `\q` | end |

If nothing happens after Enter, the `;` is missing. The prompt then shows `shop-#` instead of `shop=#`.

By the way: here, you didn't have to give a password. From inside the container, the database trusts everybody. That's not a hole, but it's why "it works in the container" doesn't prove that your password is right.

If you prefer to click: DBeaver, pgAdmin, or the database view in your editor.

## 5. Not everything as the boss (For later)

`postgres` may do anything, including deleting all the databases. Your app only needs to read and write:

```sql
CREATE ROLE shop_app LOGIN PASSWORD '…';
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO shop_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO shop_app;
```

```
as shop_app:  DROP TABLE orders        ERROR: must be owner of table orders
              CREATE TABLE x (n int)   ERROR: permission denied for schema public
```

If somebody finds a hole in your app, they can do much less.

⚠️ The **third** command is the one people forget. `ON ALL TABLES` only means those that exist today. After the next migration, it says `permission denied for table …`, and only online, because at home you're working as `postgres`. It applies to the tables created by the role that gave the command, so run it as the one who does the migrations.

## 6. Online: rent instead of doing it yourself

For anything real, take a managed database. Backups, updates and a second computer in case the first one fails: you don't want to build that yourself.

| | Examples |
|---|---|
| with the big ones | AWS RDS, Google Cloud SQL, Azure Database |
| simpler, often free at first | Neon, Supabase, Render, Railway |

What to look for:

- **Is it in the same region as your app?** If each query travels 80 ms, a page with 20 queries takes 1.6 seconds.
- **Is it reachable from the internet?** Preferably not.
- **`sslmode=require`** encrypts, but doesn't check who's at the other end. Safer is `verify-full`, with the provider's certificate.
- **How many connections?** Small plans often have 20 or fewer.
- **Does it fall asleep** when nobody comes? Then the first visitor waits.
- **Until when can I go back in time?** Try it once.

## 7. Backups

```bash
docker compose exec -T db pg_dump -U postgres -Fc shop > shop.dump
docker compose exec db createdb -U postgres shop_test
docker compose exec -T db pg_restore -U postgres -d shop_test < shop.dump
```

I did that with a table and counted afterwards: everything was there. The second half is the important one. **A backup that has never been restored is a hope.** Put a date in your calendar.

And: a copy of the data on a second server isn't a backup. If you delete a table by mistake, it's gone on the copy after a second as well.

## Practice

Your app runs in Compose next to the database, with `DATABASE_URL=postgresql://postgres:learn@localhost:5443/shop`. From your computer it works, in the container it doesn't. Why? And what's right?

<details>
<summary>Answer</summary>

Two mistakes. In the container, `localhost` is the app's own container, and there's no database there. And `5443` is the door **on your computer**; between containers, it's the inner port.

```
postgresql://postgres:learn@db:5432/shop
```

</details>

## Cheat sheet

```
postgres:17-alpine            always with a version
"127.0.0.1:5443:5432"         not open to everybody
password only counts for an empty volume    → ALTER ROLE, or down -v
from 18 on: volume to /var/lib/postgresql
container to container: db:5432              your computer: 127.0.0.1:5443
@ in the password → %40
the app gets a role of its own + ALTER DEFAULT PRIVILEGES
pg_dump, and also pg_restore!
```

---

[← 02. Tables and joins](./02-tables-relationships-joins.md) · [15b index](./README.md) · **Next:** [04. Prisma: tables and migrations](./04-prisma-schema-and-migrations.md) →
