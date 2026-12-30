# Languages

The main path of this course uses JavaScript, but almost nothing about backend development
belongs to one language. This section shows the same ideas in several, so you can follow along
in the one you prefer, or add a second.

## Index

| # | Topic | Notes |
|---|-------|-------|
| 18 | One API, Five Languages | [18-one-api-five-languages/](./18-one-api-five-languages/) |

## Following the course in another language

Stages 3 to 5 of the [roadmap](../ROADMAP.md) use Express for their examples. The ideas are the
same everywhere, and this table gives you the word to search for:

| Idea | Node.js | Python | Go | Java | C# |
|---|---|---|---|---|---|
| Web framework | Express, Fastify, NestJS | FastAPI, Django, Flask | `net/http`, chi, Gin | Spring Boot | ASP.NET Core |
| Packages | npm, pnpm | uv, pip | Go modules | Maven, Gradle | NuGet |
| Checking input | Zod | Pydantic | validator | Jakarta Validation | DataAnnotations, FluentValidation |
| Middleware | middleware | middleware, dependencies | handlers that wrap handlers | filters, interceptors | middleware |
| PostgreSQL | `pg`, Prisma, Drizzle | SQLAlchemy, psycopg | pgx, sqlc | JPA/Hibernate, jOOQ | EF Core, Dapper |
| Migrations | Prisma Migrate, Knex | Alembic | goose, golang-migrate | Flyway, Liquibase | EF Core migrations |
| Tests | Vitest, `node:test` | pytest | `testing` | JUnit | xUnit |
| Background jobs | BullMQ | Celery | asynq, River | Spring Batch, Quartz | Hangfire |
| Formatting | Prettier | Ruff | gofmt | Spotless | `dotnet format` |
