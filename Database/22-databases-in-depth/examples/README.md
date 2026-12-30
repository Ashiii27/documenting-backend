# Examples for topic 22

Every output in the notes came from these files, on PostgreSQL 17.

## Start a throwaway database

It listens on port 5433, so it won't clash with a PostgreSQL you already have:

```bash
docker run -d --name learn-postgres -p 127.0.0.1:5433:5432 \
  -e POSTGRES_PASSWORD=learn postgres:17-alpine

export DATABASE_URL=postgresql://postgres:learn@127.0.0.1:5433/postgres
```

## Run them

The SQL file needs only `psql`. If you don't have it, use the one inside the container:

```bash
docker exec -i learn-postgres psql -U postgres < indexes.sql
```

The Python files show two people using the database at the same moment, which is hard to do by
hand:

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt

python3 isolation.py      # lost updates and write skew
python3 locks.py          # row locks, SKIP LOCKED, deadlock, lock queue
python3 pool.py           # a pool running dry
python3 migrations.py     # which schema changes block your users
python3 types_that_bite.py
```

Each file creates its own tables and drops them first, so you can run them as often as you like.
**Don't point `DATABASE_URL` at a database you care about.**

---

[← 22 index](../README.md)
