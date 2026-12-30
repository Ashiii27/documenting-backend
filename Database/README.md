# Database

> You restart your server, and all the data is gone. That's how it starts for everybody. This part ends with you knowing why two customers got the last pot, and how to prevent it.

## The topics

| # | Topic | What you can do afterwards |
|---|---|---|
| 14 | [Why databases?](./14-data-persistence-concepts/) | say what a database can do that a file can't, and choose one |
| 15b | [PostgreSQL and Prisma](./15b-postgresql-prisma/) | write SQL, build tables, change them without losing data |
| 15 | [MongoDB and Mongoose](./15-mongodb-mongoose/) | store documents, and know when that's better |
| 22 | [Databases in depth](./22-databases-in-depth/) | find out why something is slow, or wrong when many come at once |

In between comes [16. Connecting the database to Express](../Express/16-database-to-express/): how the parts of an app fit together.

## In which order?

```mermaid
flowchart LR
  a["14<br/>Why?"] --> b["<b>15b</b><br/>PostgreSQL"] --> c["16<br/>with Express"] --> d["22<br/>in depth"]
  a -.-> m["15<br/>MongoDB"] -.-> c
  class b good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

**Do I need both?** No. Start with **PostgreSQL**. SQL is asked for in nearly every job advert and every interview, and it also helps you with MongoDB. The other way round, less so. Do MongoDB afterwards, if a project uses it, or if you're curious: seeing the same shop in a different shape makes you understand both better.

(Why "15b"? The numbers are labels that don't change any more. The order is in the [roadmap](../ROADMAP.md).)

## What you need

[Docker](../Operations/28-docker-cicd-deployment/) and Node 24 or newer. Each topic has an `examples/` folder with everything else. You don't have to install a database, and `docker compose down -v` removes everything again.

If Docker isn't possible: topic 14 works without anything (SQLite is built into Node and Python), and for the others, there are free databases online at Neon, Supabase and MongoDB Atlas.

## Tested with

| | Version |
|---|---|
| PostgreSQL | 17 (and 18 for the differences) |
| `pg` | 8 |
| Prisma | **7.10**. Version 8 is brand new and works differently: [what to look out for](./15b-postgresql-prisma/04-prisma-schema-and-migrations.md) |
| MongoDB | 8 |
| Mongoose | 9 |
| zod, Joi | 4, 18 |

The example programs also run on GitHub with every change, against a real PostgreSQL and MongoDB.

---

**Next:** [14. Why databases?](./14-data-persistence-concepts/) →
