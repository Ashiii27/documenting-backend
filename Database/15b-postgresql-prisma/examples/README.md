# Examples for topic 15b

```bash
docker compose up -d --wait                                       # PostgreSQL, only for your computer
docker compose exec -T db psql -U postgres -d shop < shop.sql     # the tables and some data
docker compose exec -T db psql -U postgres -d shop < traps.sql    # eight queries that look right
docker compose exec db psql -U postgres -d shop                   # look around yourself. \q ends it
```

You can run `shop.sql` as often as you like. It starts from the beginning each time.

## Prisma

Needs Node 24 or newer.

```bash
cd prisma-shop
npm ci
npm run setup      # creates the tables from prisma/migrations and generates the client
npm run demo       # create, read, change, delete, and the SQL behind it
npm run traps      # six things that look right
```

`docker compose down` stops the database, and `docker compose down -v` also deletes the data.
