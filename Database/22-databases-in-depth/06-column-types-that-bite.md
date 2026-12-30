# 06. Column Types That Bite

> Choosing a column type takes five seconds. Changing it two years later takes a month.

> **Verification:** all output comes from
> [`examples/types_that_bite.py`](./examples/types_that_bite.py) on PostgreSQL 17.

## Money

```
0.1 + 0.2 as float                      0.30000000000000004
0.1 + 0.2 as numeric                    0.3
ten thousand payments of 0.10, float    1000.0000000001588
```

Computers store `float` in binary, and 0.1 has no exact binary form, just as one third has no
exact decimal form. Each error is tiny. Add up ten thousand payments and the books don't balance.

Use one of these:

- **A whole number of the smallest unit:** `total_cents int`. Simple, fast and safe in every
  language. Stripe's API works this way.
- **`numeric(12, 2)`:** exact decimals. But be careful in JavaScript: the `pg` driver returns
  these as **text**, and turning them into a number brings the problem back.

Store the currency next to the amount. And don't assume two decimal places: the Japanese yen has
none, and the Kuwaiti dinar has three.

**Splitting loses money too:**

```
100 cents split three ways:  33 each, 99 in total
```

One cent has disappeared. Decide who gets it. Usually you give each person 33 and hand out the
leftover cents one at a time.

## Time

The same row, read by two people:

```
                    timestamp              timestamptz
read in India       2026-03-01 09:00:00    2026-03-01 09:00:00+05:30
read in New York    2026-03-01 09:00:00    2026-02-28 22:30:00-05
```

`timestamp` is a photo of a clock with no note saying which country it's in. "09:00" is true in
India and wrong in New York. `timestamptz` is a real moment, shown in each reader's own time.
**Use `timestamptz` for anything that happened.**

The name is misleading: it doesn't store the time zone. It converts to UTC when saving and back
again when reading.

**The future is different.** A dentist appointment at 09:00 on 1 October stays at 09:00 even if the
government changes the clocks before then. For future plans, store the local time **and** the place:
`2026-10-01 09:00` with `Europe/Paris`.

**A day isn't always 24 hours:**

```
2026-03-07 12:00 New York + 1 day       2026-03-08 12:00
2026-03-07 12:00 New York + 24 hours    2026-03-08 13:00
```

The clocks went forward that night. For "remind me tomorrow at noon", add a day. For "this link
expires in 24 hours", add hours.

## NULL

`NULL` means "unknown". Is one unknown thing equal to another? The answer is unknown as well:

```
NULL = NULL                        NULL
NULL IS NOT DISTINCT FROM NULL     true
3 NOT IN (1, 2)                    true
3 NOT IN (1, 2, NULL)              NULL
```

The last line causes real bugs. This finds customers who never ordered:

```sql
SELECT * FROM customers WHERE id NOT IN (SELECT customer_id FROM orders);
```

If a **single** order has a `NULL` customer, it returns **no rows at all**. Use `NOT EXISTS`, which
has no such trap:

```sql
SELECT * FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);
```

Another surprise: a `UNIQUE` column can hold many `NULL`s, because each one counts as different.
The example table has two. From PostgreSQL 15, `UNIQUE NULLS NOT DISTINCT` allows only one.

**So make columns `NOT NULL` unless "unknown" really means something.** `shipped_at` can be null:
it hasn't shipped yet. `email` probably shouldn't be.

## Ids

```
2147483647 + 1    ERROR: integer out of range
```

An `int` id runs out just after 2.1 billion. That sounds like plenty, but busy tables such as
events and logs get there, and when it happens **every insert fails at once**. Use `bigint`.

| | `bigint`, counting up | Random UUID (v4) | Time-ordered UUID (v7) |
|---|---|---|---|
| Size | 8 bytes | 16 bytes | 16 bytes |
| Can be created without asking the database | no | yes | yes |
| Gives away how many you have | yes | no | no |
| Speed of inserting into a huge table | best | worst, lands all over the index | good |

A common choice is `bigint` inside and a separate public id in URLs. With `/orders/1041`, anyone
can see roughly how many orders you've had, and try 1042. **Hiding an id isn't security, though.**
You still have to check who's asking.

## Text

- **`'10' < '9'` is true** when both are text, because it compares letter by letter. Numbers stored
  as text sort wrongly.
- **"How long is it?" has several answers.** A family emoji 👨‍👩‍👧 is one symbol on screen,
  5 characters to PostgreSQL, and 18 bytes. JavaScript says 8. Your 20-character limit means
  something different in each layer.
- **The same letter can be written two ways.** `é` can be one character, or `e` plus an accent:

```
é = é (written two ways)       false
after normalising both         true
```

  They look identical, so two accounts can appear to have the same name. Normalise names and
  emails to one form (NFC) before you save or compare them.

- In PostgreSQL, `varchar(255)` is no faster than `text`. Use `text`, with a `CHECK` on the length
  when there's a real limit.

Some things that look like numbers are text: phone numbers, postcodes, card numbers. If you'd never
add two of them together, and a zero at the front matters, store text.

## Choosing quickly

| Data | Use | Avoid |
|---|---|---|
| Money | `bigint` cents, or `numeric` | `float`, `money` |
| Something that happened | `timestamptz` | `timestamp` |
| A birthday | `date` | any kind of timestamp |
| Id | `bigint` or UUIDv7 | `int` |
| Yes or no | `boolean NOT NULL` | `0/1`, `'Y'/'N'` |
| One of a few choices | `text` with a `CHECK` | bare numbers nobody can read |
| Flexible extra details | `jsonb` | `jsonb` for things you search or join on |

On that second-last row: `status = 3` means nothing to the person reading the table at 3 a.m.

And consider replacing a yes/no column with a time. `is_deleted` says it was deleted, and
`deleted_at` says it was deleted **and when**, for the same effort.

## Practice

Design a table for a cinema booking: a price, when it was booked, when the film starts, the seat
and the customer's phone number. For each column, write one sentence explaining the type you chose.

---

[← 05. Changing tables safely](./05-changing-tables-safely.md) · [22 index](./README.md)
