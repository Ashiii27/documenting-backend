# 03. Service Layer

> One copy of "Dune". Twenty people click at the same moment. Seventeen of them get it.

**New to this?** Read sections 1 to 3.

## 1. The obvious way, and what happens

"First check whether there's one left. Then take it." That's how you'd explain it to a child, and that's how it's in countless apps ([`wrong.mjs`](./examples/wrong.mjs)):

```js
const { rows: [book] } = await pool.query('SELECT copies FROM books WHERE id = 1');
if (book.copies < 1) return 'none left';
await pool.query('UPDATE books SET copies = copies - 1 WHERE id = 1');
await pool.query('INSERT INTO loans …');
```

```console
$ npm run wrong
1 copy, 11 loans, on the shelf: -10
$ npm run wrong
1 copy, 17 loans, on the shelf: -16
```

Between looking and taking, there's a gap. All the others look into that same gap:

```mermaid
sequenceDiagram
  participant A as Ada
  participant D as database
  participant B as Bob
  A->>D: how many copies?
  B->>D: how many copies?
  D-->>A: 1
  D-->>B: 1
  A->>D: take one → 0
  B->>D: take one → -1
  Note over A,B: both have "the last one"
```

When you test it alone, it always works. In production, it happens on the day when something is popular, and that's the worst day for it. It isn't a peculiarity of Node, either: [the same in Python](./examples/borrow.py) gave 4 loans for one copy.

## 2. The right way

**Look and take in one step.** The database does this one after the other, no matter how many come:

```sql
UPDATE books SET copies = copies - 1 WHERE id = $1 AND copies > 0
```

One row changed? You've got it. Zero? Then it was gone. There's no gap any more.

**All or nothing.** Taking the copy and writing the loan belong together. If the second fails, the first has to be undone, or the book has disappeared from the shelf without anyone having it. That's a **transaction**:

```js
export async function inTransaction(pool, work) {
  const client = await pool.connect();
  let broken;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch((e) => { broken = e; });
    throw err;
  } finally {
    client.release(broken);
  }
}
```

⚠️ **All commands must go through `client`**, not through `pool`. `pool.query` takes any free connection, and that one knows nothing of your transaction. There's no error, it just doesn't protect you. I planted this fault: three tests turned red.

**One after the other, for each person.** The third rule is "at most three books". If Ada asks for five at the same moment, each of the five requests counts "0 so far". That's why her row is locked first:

```sql
SELECT id FROM members WHERE id = $1 FOR UPDATE
```

The next request for Ada waits here until the first one is finished. Bob doesn't notice any of it.

Always lock in the **same order** (here: first the person, then the book). Otherwise, two of them end up waiting for each other. [Topic 22](../../Database/22-databases-in-depth/03-locks-and-deadlocks.md).

## 3. What it looks like together

```js
borrow({ bookId, memberId }) {
  return transaction(async (repo) => {
    const member = await repo.lockMember(memberId);
    if (!member) throw new RuleError('not_found', 'there is no such member');
    if (await repo.countOpen(memberId) >= MAX_LOANS) throw new RuleError('too_many_loans', '…');
    if (!await repo.takeCopy(bookId)) throw new RuleError('no_copy_left', 'all copies are on loan');
    return await repo.insert({ bookId, memberId, dueOn });
  });
}
```

You can read it out to a librarian, and they'd say: "Yes, that's how we do it." No SQL, no status codes. **That's a service.**

The tests send 20 real requests at the same moment, to a real PostgreSQL:

```
✔ 20 people want the last copy at the same moment            → 1 × 201, 19 × 409
✔ one person asks for 5 books at once, 3 are allowed         → 3 × 201, 2 × 409
✔ if saving the loan fails, the copy goes back to the shelf
```

## 4. Errors without HTTP

The service says **what** is wrong. Which number that is, only one place knows:

```js
const STATUS = { not_found: 404, no_copy_left: 409, already_borrowed: 409, too_many_loans: 409 };
```

A nightly job that uses the same service can't do anything with a 409. With `too_many_loans`, it can.

And the database has a say as well. "Nobody has the same book twice" is written in the table:

```sql
CREATE UNIQUE INDEX one_open_loan ON loans (book_id, member_id) WHERE returned_at IS NULL;
```

If it's broken, PostgreSQL reports an error with the name of the rule, and the service translates it:

```js
if (err.constraint === 'one_open_loan') throw new RuleError('already_borrowed', '…');
throw err;             // everything else stays an unknown error → 500
```

| Database | "Exists already" | "Belongs to something that doesn't exist" |
|---|---|---|
| PostgreSQL | `23505` | `23503` |
| MySQL | `1062` | `1452` |
| Prisma | `P2002` | `P2003` |
| MongoDB | `11000` | (doesn't check) |

**Why the rule twice, in the code and in the database?** The code gives a friendly answer. The database makes sure, even if somebody forgets the check, writes a second service, or types in something by hand. I left out the `AND copies > 0`: `CHECK (copies >= 0)` still prevented a negative number. The visitors saw an ugly 500, but the data was right.

## 5. Tests without a database

Because the service gets everything handed over, you can hand over something else:

```js
const { service } = setup({ countOpen: async () => 3 });
await assert.rejects(service.borrow(borrow), { code: 'too_many_loans' });
```

Milliseconds instead of seconds. Even the time is handed over (`today`), and so I can test whether 14 days over New Year are right without waiting for New Year.

⚠️ But only the tests with the real database find mistakes in SQL and with things that happen at the same time. You need **both kinds**: many of the first, and a few of the second.

## 6. When no service?

If a function looks like this, throw it out:

```js
getBook: (id) => repository.getBook(id),
```

A layer that only passes things on helps nobody. For simple reading, the route may ask the repository directly. The service is there where there are **rules**.

## Practice

Your boss wants: "If all copies are gone, put the person on a waiting list. Whoever's first in it gets the next one that comes back." What changes in which layer?

<details>
<summary>Answer</summary>

- **Database:** a table `waiting (book_id, member_id, since)`, and nobody twice for the same book.
- **Repository:** `putOnWaitingList`, `nextWaiting`.
- **Service:** `borrow` puts them on the list instead of refusing. `giveBack` asks for the next one. In the same transaction as putting the book back! Otherwise, somebody else takes it from under their nose.
- **Routes:** `borrow` may now answer something new: `202`, "you're on the list".

Two traps: may the person on the list borrow at all, if they have three books by now? And what if they never pick it up?

You see that the hard part isn't the code, but the questions. And they all belong to the service.

</details>

## Cheat sheet

```
look first, then write         a gap. Goes wrong as soon as two come
UPDATE … WHERE copies > 0      in one step. 0 rows = too late
transaction                    all or nothing. Only through client!
SELECT … FOR UPDATE            one after the other, for this one row
always lock in the same order
RuleError('no_copy_left')      the 409 is made elsewhere
rules in the database, too     the last line of defence
only passing on?               no service needed
```

---

[← 02. Routes, controllers, models](./02-routes-controllers-models.md) · [16 index](./README.md) · **Next:** [04. Checking data](./04-data-validation-zod-joi.md) →
