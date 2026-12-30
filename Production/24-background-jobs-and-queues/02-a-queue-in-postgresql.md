# 02. A Queue in PostgreSQL

> The best way to understand queues is to build one. This one is small, and it's a real option for real products.

> **Verification:** output from [`examples/claim.py`](./examples/claim.py) and [`examples/demo.py`](./examples/demo.py)
> on Python 3.14 and PostgreSQL 17.

## A table of things to do

A queue is a list, and workers that take the next item. The interesting question is what happens when two workers reach
for the same one. Four workers, 200 jobs, three ways to pick:

```
200 jobs, 4 workers, 10 ms of work each
careless     work done  774 times   jobs run more than once  200   5.5 s
FOR UPDATE   work done  200 times   jobs run more than once    0   6.0 s
SKIP LOCKED  work done  200 times   jobs run more than once    0   2.3 s
```

**Careless** reads the first unfinished job, does it, and marks it done. All four workers read the same one. If this were
email, every customer would have received nearly four.

**`FOR UPDATE`** locks the row, so it's correct. But the other three workers stand in line for that same row. You pay for
four and get one.

**`FOR UPDATE SKIP LOCKED`** says "if somebody has this one, give me the next". Now everyone's busy:

```sql
SELECT id FROM jobs WHERE status = 'ready' ORDER BY run_at
FOR UPDATE SKIP LOCKED
LIMIT 1
```

MySQL 8 and Oracle have it as well. SQL Server calls it `READPAST`.

## What a real queue needs

The complete version is in [`jobs.py`](./examples/jobs.py). The table shows what it has to remember:

| Column | Why |
|---|---|
| `kind`, `payload` | what to do, and with what |
| `status` | ready, running, done or dead |
| `attempts` | how many times it's been tried |
| `run_at` | don't start before this. Used for delays **and** for waiting between tries |
| `lease_until` | if the worker hasn't finished by now, assume it died |
| `last_error` | for the person who has to find out what went wrong |

### Leases: when a worker dies

The example so far keeps a transaction open while it works. That's fine for 10 ms, and bad for a two-minute video, because
[long transactions hurt the whole database](../../Database/22-databases-in-depth/02-transactions-and-isolation.md).

So a real queue does it in two steps: mark the job as **mine until 14:05**, save that, and then work. If the worker dies,
nobody has to notice. At 14:05 the job is simply free again:

```sql
WHERE (status = 'ready' AND run_at <= now())
   OR (status = 'running' AND lease_until < now())     -- its worker disappeared
```

SQS calls this the **visibility timeout**. Choosing the length is a balance:

- **Too short:** a slow worker is still busy when a second one starts the same job.
- **Too long:** after a crash, the job sits there doing nothing.

Take a few times longer than the job normally needs. For very long jobs, let the worker extend its lease as it goes.

And a slow worker mustn't overwrite the result of the one that replaced it. So when saving, it checks that the job is still its
own:

```sql
UPDATE jobs SET status = 'done' WHERE id = 7 AND attempts = 1 AND status = 'running'
```

### Watching it work

```
 0.0 s  job 1 receipt      try 1  done
 0.0 s  job 2 flaky        try 1  will retry: mail server is busy
 0.0 s  job 3 poison       try 1  will retry: invalid literal for int() with base 10: 'ten'
 …
 0.2 s  job 2 flaky        try 2  will retry: mail server is busy
 0.5 s  job 2 flaky        try 3  done
 0.6 s  job 3 poison       try 3  will retry: invalid literal for int() with base 10: 'ten'
 1.1 s  job 3 poison       try 4  dead: invalid literal for int() with base 10: 'ten'
```

Job 2 had a temporary problem, and waiting solved it. Each wait is longer than the last, with some randomness, for reasons
[topic 25](../25-reliability/02-retries.md) explains.

Job 3 will **never** work, because "ten" isn't a number. This is a **poison message**. Without a limit it would be tried forever,
and enough of them would keep all your workers busy. After four tries it goes to the **dead** pile, better known as a **dead letter
queue**.

A job's whole life:

```mermaid
stateDiagram-v2
  direction LR
  [*] --> ready: added
  ready --> running: a worker takes it
  running --> ready: it failed, or the lease ran out
  running --> done: it worked
  running --> dead: failed 4 times
```

**Somebody has to look at that pile.** Set an alert for when it isn't empty. After fixing the bug, set those jobs back to `ready`.

If you already know a retry can't help, such as for a deleted user, don't retry at all.

## The advantage of using your own database

```sql
BEGIN;
INSERT INTO orders …;
INSERT INTO jobs …;        -- both, or neither
COMMIT;
```

With a separate queue system, saving the order can succeed while adding the job fails. Here that can't happen.
[Note 04](./04-saving-and-telling.md) shows how much trouble this saves.

## When it's no longer enough

This approach handles hundreds of jobs a second, and thousands with care. That's more than most companies ever need. Watch out for:

- **Old rows.** Delete finished jobs, or the table grows without end.
- **Asking too often.** Fifty workers polling ten times a second is 500 queries a second for nothing. Wait longer when it's empty, or
  use PostgreSQL's `LISTEN`/`NOTIFY` to be woken up.
- **Connections.** Each worker needs one.

You don't have to write it yourself:

| Language | On PostgreSQL | On Redis or others |
|---|---|---|
| Node.js | pg-boss, Graphile Worker | BullMQ |
| Python | Procrastinate | Celery, RQ, Dramatiq |
| Go | River | Asynq |
| Java | JobRunr, db-scheduler | Spring with RabbitMQ or Kafka |
| C# | Hangfire (also SQL Server) | MassTransit |

## Cheat sheet

```
pick a job        FOR UPDATE SKIP LOCKED
long work         claim with a lease, commit, then work
worker died       the lease runs out, another takes it
temporary error   retry later, waiting longer each time
hopeless job      stop after N tries → dead pile → alert someone
saving            only if the job is still mine
```

---

[← 01. Why do it later?](./01-why-do-it-later.md) · [24 index](./README.md) · **Next:** [03. The job ran twice](./03-the-job-ran-twice.md) →
