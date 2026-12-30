# 04. Prisma Schema & Migrations

> You rename a field from `name` to `fullName`. It's one word in one file. Prisma turns it into: delete the column with all the names, and create an empty one.

**New to this?** Sections 1 to 4. You should know [SQL](./01-sql-basics.md) already.

## 1. ⚠️ First: which version?

Between 2025 and the end of 2026, Prisma changed a lot. Most articles and videos show version 5 or 6. If you copy from them, it doesn't work. And since December 22, 2026, a simple `npm install prisma @prisma/client` gives you **two versions that don't belong together**: `prisma` 8 and `@prisma/client` 7. There's no `@prisma/client` 8.

So always write the number:

```bash
npm install @prisma/client@7 @prisma/adapter-pg@7
npm install --save-dev prisma@7
```

| | 6 | **7 (here)** | 8 |
|---|---|---|---|
| Address of the database | in `schema.prisma` | in `prisma.config.ts` | in `prisma.config.ts` |
| Generated code | in `node_modules` | in your project (`output`) | `contract.json` + types |
| Needs a driver (`adapter`) | no | **yes** | `pg` is included |
| `migrate dev` also generates the client | yes | **no**, `prisma generate` yourself | |
| Create a migration | `migrate dev` | `migrate dev` | `migration plan`, then `db migrate` |
| Online | `migrate deploy` | `migrate deploy` | `db migrate` |
| File with the tables | `schema.prisma` | `schema.prisma` | `contract.prisma` |

Why is this note about 7? Because version 8 was a week old when I wrote it, and because Prisma says it'll look after 7 for another 18 months. In a job, you'll meet 5, 6 and 7. The ideas are the same everywhere: a file describes the tables, and migrations change them step by step.

(I ran everything here for 7 myself. The column for 8 comes from Prisma's [announcement](https://www.prisma.io/blog/prisma-orm-8) and [comparison](https://www.prisma.io/docs/orm/coming-from-prisma-orm-7).)

## 2. Three files

The complete example is in [`prisma-shop`](./examples/prisma-shop/).

**`prisma.config.ts`: where's what?**

```ts
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
});
```

**`prisma/schema.prisma`: what do the tables look like?**

```prisma
generator client {
  provider = "prisma-client"
  output   = "../generated/prisma"
}

datasource db {
  provider = "postgresql"
}

model Customer {
  id        Int      @id @default(autoincrement())
  name      String
  email     String   @unique
  city      String?                                    // ? = may be missing
  orders    Order[]                                    // no column: just the way back
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz

  @@map("customers")
}

model Order {
  id         Int      @id @default(autoincrement())
  customer   Customer @relation(fields: [customerId], references: [id], onDelete: Restrict)
  customerId Int      @map("customer_id")              // this is the column

  @@index([customerId])
  @@map("orders")
}
```

**`db.mjs`: the connection, once for the whole program**

```js
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.ts';

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 10 }),
});
```

(The client is TypeScript now. Node 24 and newer can read it directly, even from a `.mjs` file.)

What you easily overlook in the schema:

| | |
|---|---|
| `@map`, `@@map` | in the code `createdAt`, in the database `created_at`. Without it, you get tables called `"Customer"`, and have to write the quotes in SQL forever |
| `@db.Timestamptz` | without it, Prisma takes `timestamp(3)`, **without a time zone** |
| `@@index([customerId])` | neither PostgreSQL nor Prisma does this by itself |
| `onDelete` | decide on it, instead of taking the default |
| a `CHECK` such as `cents > 0` | can't be written in the schema. Add it by hand to the migration (section 5) |

## 3. Migrations: the diary of your tables

A **migration** is a file with SQL that takes the tables from one state to the next. They're in Git, and are run in the same order everywhere: at your colleague's, in the test, online.

```mermaid
flowchart LR
  a["change<br/>schema.prisma"] --> b["<b>migrate dev</b><br/>writes SQL and<br/>runs it at home"] --> c["<b>read</b><br/>the SQL!"] --> d["git<br/>commit"] --> e["<b>migrate deploy</b><br/>online: only<br/>what's missing"]
  class c good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

```console
$ npx prisma migrate dev --name start
prisma/migrations/
  └─ 20261230175444_start/
    └─ migration.sql
Your database is now in sync with your schema.
$ npx prisma generate          # in version 7, an extra step!
✔ Generated Prisma Client (7.10.1) to ./generated/prisma
```

| Command | Where | What |
|---|---|---|
| `migrate dev` | **only at home** | writes a new migration and runs it. If in doubt, offers to delete everything |
| `migrate deploy` | tests, online | runs what's still missing. Asks nothing, deletes nothing |
| `generate` | everywhere | writes the code for the client. Also in the build! |
| `db push` | throwaway experiments | changes the tables without a migration |
| `migrate reset` | only at home | **deletes everything**, and starts from the beginning |

⚠️ Before `migrate dev` or `reset`, look at which database `DATABASE_URL` points to. More than one person has emptied the real one because it was still set in this window.

## 4. ⚠️ Renaming deletes

In the schema, I turned `name` into `fullName`. That's the SQL Prisma makes of it:

```sql
ALTER TABLE "customers" DROP COLUMN "name",
ADD COLUMN     "fullName" TEXT NOT NULL;
```

Prisma sees: a field is gone, and another one is there. It can't know that you mean the same one. If there are rows already, `migrate dev` stops here, because the new column must not be empty. But if the new field has a `?` or a default, Prisma only asks once whether you're sure. One `y` too fast, and the names are gone.

Two right ways:

**Only change the name in the code.** Nothing happens in the database, there isn't even a migration:

```prisma
fullName String @map("name")
```

**Really rename it.** Create the file without running it, and write the SQL yourself:

```bash
npx prisma migrate dev --create-only --name rename_name
```
```sql
-- replace the generated content with this
ALTER TABLE "customers" RENAME COLUMN "name" TO "full_name";
```

I tried the second as well: the names were still there afterwards. Online, however, that's only half the solution, because for a moment the old program is still running and looks for `name`. [Topic 22](../22-databases-in-depth/05-changing-tables-safely.md) shows how to do it in steps.

## 5. A new required field

Two customers are in the table already, and you add `phone String`:

```
Added the required column `phone` to the `customers` table without a default value.
There are 2 rows in this table, it is not possible to execute this step.
```

What should it say for these two? Prisma can't know that. Three steps:

1. `phone String?`, so it may be empty for now
2. fill in the old ones (with an `UPDATE` in the migration, or a script)
3. `phone String`, required

⚠️ With an **empty** database at home, the first attempt works. Online, it fails. So have some data in your development database.

The same trick with `--create-only` gives you everything that Prisma can't express: `CHECK (cents > 0)`, a partial index, `CREATE INDEX CONCURRENTLY`.

## 6. If the database differs from the diary (For later)

Somebody has added a column by hand. This is called **drift**.

```console
$ npx prisma migrate status
Database schema is up to date!                    ← not true!

$ npx prisma migrate dev
Drift detected: Your database schema is not in sync with your migration history.
  [+] Added column `by_hand`
We need to reset the "public" schema … All data will be lost.
```

`migrate status` only looks at whether all the files have been run. Whether the tables really look like that, this command tells you:

```bash
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
```

It answers with 0 (the same) or 2 (different). That's good for a nightly check.

The same message about deleting everything appears if you change a migration that **has already been run**. Prisma remembers a checksum for each one. So never change old migrations. If something's wrong, write a new one.

## 7. Online

```bash
npx prisma generate          # when building
npx prisma migrate deploy    # once, before the new version starts
```

- **Before** starting, and only **once**, not in each of your five containers.
- With a role that may change tables. The app itself [doesn't need that](./03-setting-up-postgresql.md).
- First run it on a copy with real amounts of data. What takes 5 ms at home can lock a table with 20 million rows for minutes.

## In your language

The idea is the same everywhere: numbered steps, in Git, each one exactly once.

| | Tool | Makes the SQL by itself? |
|---|---|---|
| Node | Prisma, Drizzle Kit | yes |
| Python | Alembic (`--autogenerate`), Django | yes. Django asks: "Did you rename …?" |
| Go | goose, golang-migrate | no, you write it |
| Java | Flyway, Liquibase | no |
| C# | Entity Framework | yes |
| Ruby | Rails | you describe the step in Ruby |

⚠️ Whatever makes the SQL by itself can only guess when renaming. **Read each migration before you commit it.** Look for `DROP`.

## Cheat sheet

```
prisma@7 @prisma/client@7 @prisma/adapter-pg@7    always the same number
migrate dev → read the SQL → generate → commit
online: migrate deploy. Never migrate dev, never db push
renaming       @map("old"), or --create-only and RENAME COLUMN
required field first optional, fill in, then required
status doesn't notice drift → migrate diff --exit-code
never change an old migration
@db.Timestamptz, @@map, @@index: think of them yourself
```

---

[← 03. Setting up PostgreSQL](./03-setting-up-postgresql.md) · [15b index](./README.md) · **Next:** [05. Prisma: reading and writing](./05-crud-with-prisma-client.md) →
