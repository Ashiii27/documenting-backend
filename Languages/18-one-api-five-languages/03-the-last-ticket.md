# 03. The Last Ticket

> One ticket left, fifty people press "Buy" at once. This is the most important bug in
> backend development, and it never shows up while you test by hand.

## The code everyone writes first

```js
if (stock > 0) {
  await saveOrder();     // takes a moment
  stock--;
}
```

Read it as one person and it's right. Now picture two people arriving together:

```mermaid
sequenceDiagram
  participant Ada
  participant S as stock
  participant Alan
  Note over S: 1
  Ada->>S: is there one left?
  S-->>Ada: yes
  Alan->>S: is there one left?
  S-->>Alan: yes
  Note over Ada,Alan: both save their order
  Ada->>S: take one
  Note over S: 0
  Alan->>S: take one
  Note over S: -1, sold twice
```

This is called a **race condition**, and this kind is known as **check-then-act**: the
thing you checked stopped being true before you acted on it.

## See it happen

The [`race/`](./race/) folder has the same program in five languages. Fifty buyers, one
ticket, and a one-millisecond pause where a database call would be:

```console
$ node race.mjs
nothing awaited in between: sold 1, stock left 0
await in between:           sold 50, stock left -49

$ python3 race.py
nothing awaited in between: sold 1, stock left 0
await in between:           sold 50, stock left -49
await, with a lock:         sold 1, stock left 0

$ go run race.go
no lock:   sold 50, stock left -49
with lock: sold 1, stock left 0
```

One ticket was sold fifty times.

## "But JavaScript has only one thread"

True, and it's why the first Node line is correct. Nothing else can run until your code
reaches an `await`. The mistake is thinking this protects you **across** an `await`. At every
`await`, Node goes off and runs other requests, and they can change anything you just
checked.

> **After every `await`, assume the world has changed.**

Python's `asyncio` follows the same rule. Here's where each language can switch to another
request:

| Language | When can another request run? |
|---|---|
| Node.js | only at an `await` or a callback |
| Python, `async def` | only at an `await` |
| Python, plain `def` in FastAPI | at any moment, since it runs in several threads |
| Go, Java, C# | at any moment, and truly at the same time |

So in Go, Java and C# even code with no waiting in it needs protection. In Go, two
goroutines writing to one map can stop the whole program with `fatal error: concurrent map
writes`.

## Fix 1: a lock

A lock lets one request in at a time:

| Language | Tool | Used in this topic |
|---|---|---|
| Go | `sync.Mutex` | `mu.Lock(); defer mu.Unlock()` |
| Java | `synchronized`, `ReentrantLock` | `public synchronized Book add(…)` |
| C# | `lock`, or `SemaphoreSlim` if there's an `await` inside | `lock (_lock) { … }` |
| Python | `asyncio.Lock`, or `threading.Lock` for threads | `async with lock:` |
| Node.js | keep the check and the change together with no `await` | see `addBook` in `app.mjs` |

Two rules:

1. **Hold the lock for the check and the change together.** Locking each one separately
   leaves the same gap in the middle.
2. **Let go quickly.** While you hold it, everyone else waits, so never call another
   service from inside a lock.

## Why a lock isn't enough in real life

A lock lives inside one running program. Real systems run several copies of the server:

```
             ┌─► server 1 (its own lock) ─┐
buyers ──────┤                            ├──► database
             └─► server 2 (its own lock) ─┘
```

Each copy guards its own door, and two buyers can still get in at once through different
doors. The one place that sees everything is the database, so that's where the rule has to
live.

## Fix 2: let the database decide

Do the check and the change in **one statement**:

```sql
UPDATE tickets
SET    stock = stock - 1
WHERE  id = 7 AND stock > 0;
```

If it reports one changed row, you got the ticket. If it reports zero, it's sold out. There's
no gap between checking and changing, so nobody can get into it.

The same idea works for "this title is already taken". Don't look first and then insert. Put
a `UNIQUE` rule on the column, insert, and turn the database's refusal into a 409, as in
[the service layer](../../Express/16-database-to-express/03-service-layer.md).

Topic 22 in the [roadmap](../../ROADMAP.md) goes further, with row locks, isolation levels
and retries.

## Where this happens for real

- **Concert tickets and flash sales:** thousands of people want the same few items.
- **Wallets and gift cards:** two purchases each check the balance, then both spend it.
- **Coupons that work once:** sending the same request twenty times at once is a
  well-known trick for using one repeatedly.
- **Sign-up:** two requests with the same email create two accounts.
- **Seat and room booking:** two people hold the same seat.

The coupon and gift card cases are security problems as well. People go looking for them.

## How to spot it in a code review

Look for this pattern and ask what happens if two requests arrive between the two lines:

```
read something
decide based on it
write something
```

Common disguises: "if the user doesn't exist, create it", "get the counter, add one, save
it", and "if the job isn't running, start it".

## Testing for it

One request at a time will never show the bug. Send many at once and check the total:

```python
with ThreadPoolExecutor(40) as pool:
    statuses = list(pool.map(lambda _: create(same_book), range(40)))
assert statuses.count(201) == 1
```

[`contract_test.py`](./contract_test.py) does exactly this. One warning: a race can pass a
hundred times and fail once, so a passing test doesn't prove the code is safe. Reading the
code carefully matters more here. Go can help too: `go test -race` watches for unprotected
sharing while your tests run.

## Cheat sheet

```
check, then act        the gap between them is the bug
after every await      assume the world has changed
one process            lock around the check AND the change
several servers        one SQL statement, or a UNIQUE rule
in review              read → decide → write: what if two arrive at once?
```

---

[← 02. Reading the five versions](./02-reading-the-five-versions.md) · [18 index](./README.md) · **Next:** [04. Where languages disagree](./04-where-languages-disagree.md) →
