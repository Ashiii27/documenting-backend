# 02. Transactions and Isolation

> `BEGIN` and `COMMIT` protect you from half-finished work. They don't, by themselves, protect
> you from other people working at the same time.

> **Verification:** all output comes from [`examples/isolation.py`](./examples/isolation.py) on
> PostgreSQL 17.

## What a transaction promises

Moving money is two steps: take 30 from Ada, give 30 to Alan. If the program dies in between, 30
has vanished. A transaction makes the two steps one: both happen, or neither does.

That's the part everyone teaches. The part they skip is this question: **what do you see while
somebody else is in the middle of their own transaction?** The answer is called the **isolation
level**, and the default is weaker than most people think.

## The bug: money that comes back

Ada and Alan share an account holding 100. At the same moment, one spends 30 and the other
spends 50. There should be 20 left.

```mermaid
sequenceDiagram
  participant Ada
  participant DB as Database
  participant Alan
  Ada->>DB: BEGIN, SELECT balance
  DB-->>Ada: 100
  Alan->>DB: BEGIN, SELECT balance
  DB-->>Alan: 100
  Ada->>DB: SET balance = 70, COMMIT
  Note over DB: 70
  Alan->>DB: SET balance = 50, COMMIT
  Note over DB: 50, and Ada's purchase is gone
```

```
READ_COMMITTED   balance 50   second buyer: ok
```

The balance is 50. Ada's purchase has been erased, both people have their goods, and **the
database reported no error at all**. This is a **lost update**. Both sides used transactions,
and it made no difference.

The cause is the pattern from [the last ticket](../../Languages/18-one-api-five-languages/03-the-last-ticket.md):
read, decide in your code, write. ORMs make it very easy to write:

```js
const account = await Account.findById(1);
account.balance -= 30;
await account.save();        // writes 70, whatever has happened since
```

## Four ways to fix it

**1. Let the database do the sum.** Best when it fits, because there's no gap at all:

```sql
UPDATE accounts SET balance = balance - 30
WHERE id = 1 AND balance >= 30;      -- 0 rows changed means: not enough money
```

**2. Lock the row while you think.** For when the decision needs real code:

```sql
BEGIN;
SELECT balance FROM accounts WHERE id = 1 FOR UPDATE;   -- others wait here
-- decide in your code
UPDATE accounts SET balance = 70 WHERE id = 1;
COMMIT;
```

**3. Check that nothing changed.** Called *optimistic locking*. Good when a person is editing a
form, because you can't hold a lock while they go for lunch:

```sql
UPDATE articles SET body = '…', version = 8
WHERE id = 5 AND version = 7;        -- 0 rows: someone else saved first → 409
```

**4. Ask for stronger isolation, and retry.**

```
REPEATABLE_READ  balance 70   second buyer: 40001 could not serialize access due to concurrent update
```

Now the second buyer gets an error, and nothing is lost. Your code has to catch it and try the
whole thing again.

| Situation | Use |
|---|---|
| Counters, stock, balances | 1 |
| Several steps that depend on what you read | 2 |
| People editing the same thing | 3 |
| Complicated rules across many rows | 4 |

## The levels

| Level | What you see | Lost update | Write skew |
|---|---|---|---|
| **Read committed** (PostgreSQL's default) | each statement sees the latest saved data | possible | possible |
| **Repeatable read** | one frozen picture for the whole transaction | error | possible |
| **Serializable** | as if everyone went one at a time | error | error |

The first difference, in action. Ask the same question twice in one transaction while someone
else changes the answer:

```
READ_COMMITTED   first read 100, second read 999
REPEATABLE_READ  first read 100, second read 100
```

So a report that runs several queries should use repeatable read. Otherwise its totals may not
add up, because each query saw a different moment.

The names don't mean the same thing everywhere. MySQL's default is called repeatable read, and it
behaves differently from PostgreSQL's. Check the documentation for the database you use.

## Write skew: when both people follow the rules

A hospital has one rule: at least one doctor must be on call. Ada and Alan both are, and both
feel ill. Each one's request checks the rule and then signs them off:

```
Ada    how many are on call?  → 2, so I can leave
Alan   how many are on call?  → 2, so I can leave
Ada    UPDATE … SET on_call = false WHERE name = 'Ada'
Alan   UPDATE … SET on_call = false WHERE name = 'Alan'
```

```
READ_COMMITTED   doctors on call: 0  Ada: ok  Alan: ok
REPEATABLE_READ  doctors on call: 0  Ada: ok  Alan: ok
SERIALIZABLE     doctors on call: 1  Ada: ok  Alan: 40001 could not serialize access …
```

Nobody is on call. Even repeatable read misses it, because they changed **different rows**. Only
serializable notices that each decision depended on something the other one changed.

Where you'd meet this: "a project must have at least one admin", "no two bookings for one room
may overlap", "you can't spend more than the total across all your accounts".

For overlapping bookings, PostgreSQL can enforce the rule itself with an `EXCLUDE` constraint.
Whenever a constraint can express your rule, prefer it. It can't be forgotten by the next person
who writes a query.

## Retrying properly

If you use repeatable read or serializable, error `40001` is **normal**. It means "try again".

```js
// Node, pg
async function withRetry(pool, work, attempts = 4) {
  for (let attempt = 1; ; attempt++) {
    const db = await pool.connect();
    try {
      await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
      const result = await work(db);
      await db.query('COMMIT');
      return result;
    } catch (err) {
      await db.query('ROLLBACK');
      const canRetry = err.code === '40001' || err.code === '40P01'; // conflict, deadlock
      if (!canRetry || attempt === attempts) throw err;
    } finally {
      db.release();
    }
    await new Promise((r) => setTimeout(r, Math.random() * 50 * 2 ** attempt));
  }
}
```

(This helper is a pattern to adapt. It wasn't part of the run above.)

- **Repeat everything, including the reads.** The old values are the reason it failed.
- **Wait a random moment**, or the same two requests will collide again.
- **Nothing in `work` may touch the outside world.** If it sends an email and then retries, two
  emails go out.

Frameworks have this too: Spring's `@Retryable`, EF Core's execution strategies, and
`RunInTx`-style helpers in Go.

## Keep transactions short

While a transaction is open it holds its locks, holds a connection, and stops PostgreSQL from
cleaning up old rows.

```js
await db.query('BEGIN');
await db.query('INSERT INTO orders …');
await chargeCard();                    // ❌ 2 seconds, or 30 if the provider is having a bad day
await db.query('COMMIT');
```

Never call another service inside a transaction. [Note 04](./04-connection-pools.md) measures
what it does to everyone else. As a safety net, tell PostgreSQL to end transactions that are open
and doing nothing:

```sql
ALTER DATABASE shop SET idle_in_transaction_session_timeout = '30s';
```

## Pitfalls

- **Thinking `BEGIN` prevents lost updates.** It doesn't, at the default level.
- **Using the pool instead of the connection** inside a transaction. Those statements run
  outside it. See [the service layer](../../Express/16-database-to-express/03-service-layer.md).
- **Catching an error and carrying on.** In PostgreSQL, one failed statement spoils the whole
  transaction, and every later one fails with "current transaction is aborted".
- **Expecting ids with no gaps.** A rolled-back insert still uses up its number. Don't use the id
  as an invoice number if the law wants those to be continuous.

## Cheat sheet

```
default (read committed)   protects from half-finished work, not from each other
lost update                read → think → write; use one UPDATE, or FOR UPDATE
write skew                 both checked, both changed different rows; SERIALIZABLE
40001 / 40P01              normal: roll back, wait a random moment, run it all again
reports                    REPEATABLE READ, so every query sees the same moment
keep it short              no network calls between BEGIN and COMMIT
```

---

[← 01. Indexes and query plans](./01-indexes-and-query-plans.md) · [22 index](./README.md) · **Next:** [03. Locks and deadlocks](./03-locks-and-deadlocks.md) →
