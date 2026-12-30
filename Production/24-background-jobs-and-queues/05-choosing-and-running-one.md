# 05. Choosing and Running One

> There are two very different things called "a queue". Knowing which one you need matters more than the brand.

> **Verification:** this note compares tools from their documentation. None of them were run here.

## A to-do list or a diary?

**A queue is a to-do list.** Someone takes an item, does it, and it's gone. Use it for **work**: "send this email".

**A log is a diary.** Everything is written down in order and stays there. Each reader has their own bookmark, so ten teams can read the same
entries, and a new team can start from last month. Use it for **facts**: "order 81 was paid".

| | Queue | Log |
|---|---|---|
| Examples | RabbitMQ, SQS, a table, Redis | Kafka, Kinesis, Redpanda |
| After reading | removed | stays for days, or forever |
| Many readers | each needs a copy | natural |
| Read it again | no | yes |
| Order | not with several workers | kept within a partition |
| One stuck message | others go past it | everything behind it in the partition waits |

## Which one?

| Situation | Take |
|---|---|
| A normal product, up to hundreds of jobs a second | a table in PostgreSQL |
| You already use Redis and a library you like supports it | Redis (check what happens when it restarts) |
| You're on AWS and don't want to run anything | SQS |
| Complicated routing, or many languages | RabbitMQ |
| Many teams reading the same events; huge volume; replaying history | Kafka |

"We need Kafka" is said far more often than it's true. It's an excellent system, and a lot to look after. Start with the smallest thing that
works.

### Kafka in six sentences

A **topic** is split into **partitions**. Messages with the same key, such as a customer id, go to the same partition, and order is kept **only
there**. Workers in one **consumer group** share the partitions, so ten partitions can keep at most ten workers busy. Each group saves an
**offset**, its bookmark. If a worker saves the bookmark before finishing the work, a crash loses messages, and if after, it repeats some. So
everything in [note 03](./03-the-job-ran-twice.md) applies here too.

## Work on a schedule

"Every night at 2:00, send the reports." `cron` is enough until you have two servers. Then the reports go out twice.

- **Let the schedule only add a job** with a unique key such as `reports-2026-03-29`. The second one is refused.
- **2:00 doesn't always exist.** When the clocks change, some nights have no 2:30, and some have two. Schedule in UTC, or avoid the hours between
  1:00 and 3:00.
- **What if last night's is still running?** Decide: skip, wait or run both.
- **What if the server was off at 2:00?** Work out what's missing ("reports not sent for yesterday") and don't rely on the clock.
- **Not everyone at midnight.** If all your customers' jobs start at 00:00, spread them out by a random number of minutes.
- **Notice when it doesn't run.** A job that never starts gives no error. Have it report in when it finishes, and set an alert for silence.

## What to watch

| Number | Tells you |
|---|---|
| **Age of the oldest waiting job** | how late you are. The most useful one |
| Queue length | growing for an hour means the workers can't keep up |
| Failures and retries | something you depend on is in trouble |
| Size of the dead pile | someone should look today |
| Time per job, by kind | which one got slow |

Length alone can mislead you. Ten thousand quick jobs may be gone in a minute, and ten slow ones may take an hour.

## Running workers well

- **Stop politely.** During a deploy, the worker gets a signal (`SIGTERM`). It should take no new jobs, finish the current one, and then leave.
  If it can't finish in time, the lease will handle it.
- **Separate queues for fast and slow.** One customer's 50,000-row import shouldn't hold up everybody's password reset emails.
- **Be fair.** Limit how many jobs one customer can have running.
- **Limit how many run at once.** Twenty workers with ten jobs each are 200 database connections. See
  [connection pools](../../Database/22-databases-in-depth/04-connection-pools.md).
- **Give every job a time limit.** One that hangs forever takes a worker with it.
- **Adding workers can make things worse.** If the database is what's slow, more workers push it harder.
- **Have a switch** to pause one kind of job. During an incident you'll want it.

## Pitfalls

- **Files in messages.** Put the file in storage and send its address. Every broker has a size limit.
- **Jobs that wait for other jobs.** If all the workers are waiting, nobody is left to do the work.
- **Retrying a request that was refused.** A 400 will be a 400 next time.
- **Jobs that skip permission checks**, because "it's internal".

## Cheat sheet

```
work to do          queue: SQS, RabbitMQ, a table
facts to share      log: Kafka
start with          your own database
schedule            the clock adds a job with a unique key; alert on silence
watch               the age of the oldest job, and the dead pile
deploy              stop taking, finish, leave
```

---

[← 04. Saving and telling](./04-saving-and-telling.md) · [24 index](./README.md)
