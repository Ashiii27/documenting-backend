# The Ticket Shop

> Build an API that sells seats for events. It sounds easy. Fifty people want the last ten seats.

You choose the language, the framework and the database. The description below says what it must do, and [`acceptance_test.py`](./acceptance_test.py) checks it through HTTP, whatever it's written in:

```bash
python3 acceptance_test.py http://localhost:3000
```

It needs only Python, and makes new users and events each time.

## What it must do

All amounts are whole cents. Everything is JSON.

| Request | Login | Answer |
|---|---|---|
| `GET /health` | – | 200 |
| `POST /users` `{email, password}` | – | 201 `{id, email}` |
| `POST /sessions` `{email, password}` | – | 201 `{token}` |
| `POST /events` `{name, seats, cents}` | yes | 201 `{id, name, cents, seatsLeft}` |
| `GET /events/:id` | – | 200, the same form |
| `POST /events/:id/orders` `{quantity}` | yes | 201 `{id, eventId, quantity, cents}` |
| `GET /orders/:id` | yes | 200, the same form |
| `DELETE /orders/:id` | yes | 204, and the seats are free again |

The login token goes in `Authorization: Bearer …`. Buying needs an `Idempotency-Key` header.

| Situation | Status |
|---|---|
| broken JSON, or no `Idempotency-Key` | 400 |
| no token or a wrong one; wrong email or password | 401 |
| doesn't exist, **or belongs to someone else** | 404 |
| email already used; not enough seats; the same key is still being worked on | 409 |
| a field is missing or wrong (the answer names the field); the key was used for a different order | 422 |

## Four levels

The test goes through them in order. Get one green before you start the next.

| Level | You need | Notes |
|---|---|---|
| 1. It works | routes and storage | [18](../../../Languages/18-one-api-five-languages/) |
| 2. It refuses | validation, password hashes, tokens | [19](../../../Security/19-authentication-and-authorization/) |
| 3. It keeps things apart | ownership checks | [19/04](../../../Security/19-authentication-and-authorization/04-who-may-do-what.md) |
| 4. It survives real life | transactions, idempotency | [18/03](../../../Languages/18-one-api-five-languages/03-the-last-ticket.md), [25/03](../../../Production/25-reliability/03-idempotency.md) |

```
Level 4: it survives real life
  ok    50 people want 10 seats: exactly 10 get one
  ok    and 0 seats are left, not fewer
  ok    the same Idempotency-Key gives the same order
  ok    and takes only one seat
  …
33 of 33 checks passed
```

## Then make it real

Once all 33 are green, continue where the test can't look:

- [ ] a real database with migrations, and data that survives a restart
- [ ] seats are **held** for 8 minutes and then released, unless paid
- [ ] a pretend payment service that's sometimes slow, sometimes fails, and sometimes answers twice
- [ ] what if the payment arrives after the 8 minutes?
- [ ] the ticket is sent by a background job, at most once per order as far as the customer can see
- [ ] login attempts are limited
- [ ] a Docker image, CI, and a deploy under load without a failed request
- [ ] a load test: how many purchases per second, and **what gives way first?**

That's a project you can talk about for an hour.

## One solution

[`server.mjs`](./server.mjs) passes everything in under 200 lines, with nothing installed. **Try it yourself first**, at least up to level 3. Then compare. Look especially at:

- `placeOrder`: the check, the seats, the order and the key are in **one transaction**
- `CHECK (seats_left >= 0)`: if the code is ever wrong, the database still says no
- `cancelOrder`: only the first of five cancellations gives the seat back

```bash
node server.mjs                                         # Node 22.13 or newer
DB_FILE=tickets.db TOKEN_SECRET=… node server.mjs       # keeps its data
```

It's one server with SQLite. With PostgreSQL and several servers, the same `UPDATE … WHERE seats_left >= …` still works. But two requests with the same key may now arrive at different servers at the same moment. Which line protects you then, and what does the second person see?

<details>
<summary>Answer</summary>

The primary key of `idempotency_keys` protects you. Both look, both find nothing, and both begin. The second `INSERT` waits for the first transaction and then fails with a duplicate key. Its whole transaction is undone, **including the seat it took**. So nothing is sold twice, but that person sees a 500.

Catch that one error, read the saved order and return it. Or insert the key **first**, with `ON CONFLICT DO NOTHING`, as in [topic 25](../../../Production/25-reliability/03-idempotency.md).

</details>

## Does the test find mistakes?

It was tried on five copies of the solution, each with one mistake: no ownership check, seats given back twice, ignored keys, overselling, and an answer that reveals which emails exist. All five were caught, by the checks you'd expect.

---

[← 33 index](../README.md)
