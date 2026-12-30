# 24. Background Jobs and Queues

> Some work doesn't have to be finished before you answer the user. Moving it out of the request makes your API
> fast. Making sure it still happens, exactly as it should, is the hard part.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Why do it later?](./01-why-do-it-later.md) | what belongs in a job, and why "just don't await it" loses work |
| 02 | [A queue in PostgreSQL](./02-a-queue-in-postgresql.md) | how a queue works inside, in about 60 lines |
| 03 | [The job ran twice](./03-the-job-ran-twice.md) | why that's normal, and how to make it harmless |
| 04 | [Saving and telling](./04-saving-and-telling.md) | the order was saved and the message was lost: the outbox |
| 05 | [Choosing and running one](./05-choosing-and-running-one.md) | RabbitMQ, SQS, Kafka, schedules, and what to watch |

## Try it

Start a throwaway PostgreSQL:

```bash
docker run --rm -d --name learn-db -e POSTGRES_PASSWORD=learn -p 127.0.0.1:5440:5432 postgres:17-alpine
```

Then, in [`examples/`](./examples/):

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
export DATABASE_URL=postgresql://postgres:learn@127.0.0.1:5440/postgres

.venv/bin/python claim.py      # four workers, one list
.venv/bin/python demo.py       # retries, crashes, and a job that never works
.venv/bin/python outbox.py     # dying between two systems

docker stop learn-db
```

The scripts create and delete their own tables, so don't point them at a database you care about.

> **Verification:** all output in this topic came from these files, on Python 3.14 and PostgreSQL 17.

## Prerequisites

- [Locks and deadlocks](../../Database/22-databases-in-depth/03-locks-and-deadlocks.md)

---

[← Production](../README.md) · **Next:** [01. Why do it later?](./01-why-do-it-later.md) →
