# 03. Fakes and Real Databases

> A mock answers whatever you told it to. So it can only confirm what you already believed.

> **Verification:** output from [`examples/python`](./examples/python/) with pytest 9.2 and
> PostgreSQL 17.

## A bug in plain sight

An order that has been shipped can't be cancelled:

```python
def cancel_order(db, order_id: int) -> bool:
    changed = db.execute(
        "UPDATE orders SET status = 'cancelled' WHERE id = %s AND status <> 'shiped'",
        (order_id,),
    )
    return changed.rowcount == 1
```

Here's a test with a pretend database:

```python
def test_with_a_fake_database():
    db = Mock()
    db.execute.return_value.rowcount = 0      # we tell it what to answer…
    assert cancel_order(db, 1) is False       # …and then check that it answered that
```

And one with a real database:

```python
def test_a_shipped_order_cannot_be_cancelled(db):
    db.execute("INSERT INTO orders VALUES (1, 'shipped')")
    assert cancel_order(db, 1) is False
```

```
test_shop.py::test_with_a_fake_database PASSED                           [ 33%]
test_shop.py::test_a_paid_order_can_be_cancelled PASSED                  [ 66%]
test_shop.py::test_a_shipped_order_cannot_be_cancelled FAILED            [100%]
```

The word `shiped` is misspelled. The fake passed, because the SQL was never read by anything that
understands SQL. You could write `SELECT banana` in there and it would still pass.

**Exercise:** correct the spelling in `shop.py`, and watch all three pass. Then think about how the database
itself could have refused the wrong word. (See
[column types that bite](../../Database/22-databases-in-depth/06-column-types-that-bite.md).)

## Use a real database, the same kind as in production

"But real databases are slow." All three of those tests, including connecting, took **0.80 seconds** on a slow
laptop.

Don't swap in SQLite "just for tests" when production runs PostgreSQL. They differ in types, locking and
sorting, so you'd be testing a program you don't run.

[Testcontainers](https://testcontainers.com/) starts a database in Docker for your tests and removes it
afterwards. It works in Node, Python, Go, Java, .NET and more.

### Keeping tests out of each other's way

| Method | Speed | Watch out for |
|---|---|---|
| **Undo at the end** (one transaction, then `ROLLBACK`) | fastest | doesn't work if your code commits, or uses several connections |
| **Empty the tables** before each test | good | tests can't share a database at the same time |
| **A database for each test process** | good, and runs in parallel | a little setup |

The example uses the first:

```python
@pytest.fixture
def db():
    with psycopg.connect(os.environ["DATABASE_URL"]) as connection:
        connection.execute("CREATE TEMP TABLE orders (id int PRIMARY KEY, status text NOT NULL)")
        yield connection
        connection.rollback()
```

In a real project, create the tables with **your real migrations**. Then every test run checks those too.

And make it impossible to point tests at production. For example, refuse to start unless the database's name
ends in `_test`. A test that empties tables doesn't know whose tables they are.

## So when should you use a fake?

When the real thing is **outside your control**, costs money, or can't be made to fail when you want:

- payment providers, email, text messages
- the current time, and random numbers
- "what if the other service takes 30 seconds?"

The words get mixed up a lot, so here they are:

| Name | What it does |
|---|---|
| **Stub** | gives a fixed answer |
| **Mock** | also checks how it was called |
| **Fake** | a small working version, such as an email sender that keeps messages in a list |

Prefer fakes. This one can be used in a hundred tests, and it lets you check the **result** ("one email went
to Ada") and not the steps:

```js
class FakeMailer {
  sent = [];
  async send(message) { this.sent.push(message); }
}
```

## Making code easy to test

To use a fake, you need a way to hand it in. So **pass in what a function needs**, and don't let it fetch its
own:

```js
// Hard to test: the clock and the mailer are fixed inside
async function remind(user) {
  if (user.trialEnds < new Date()) await sendgrid.send(…);
}

// Easy: give it any time and any mailer
async function remind(user, { now, mailer }) {
  if (user.trialEnds < now) await mailer.send(…);
}
```

That's all "dependency injection" means. Spring and ASP.NET Core have big systems for it, but an extra argument
is the same idea.

## Your fake can go out of date

You wrote the fake payment service in March. In June, the real one renamed a field. Your tests pass, and payments
fail. To guard against this:

- **Use the provider's test mode** for a few tests that run once a night. Stripe and others have one.
- **Record real answers** and replay them, and record again now and then.
- **For your own services**, use contract tests. The
  [books API contract](../../Languages/18-one-api-five-languages/01-the-contract.md) is one: the same checks run
  against five servers.

## Pitfalls

- **Mocking your own code everywhere.** The tests then repeat the code line by line, and break with every change.
- **`toHaveBeenCalledWith(…)` as the only check.** It proves you called something, not that it worked.
- **Shared test data** that forty tests depend on. Nobody dares to touch it. Let each test create what it needs.

## Cheat sheet

```
your database            real, same kind and version as production, in Docker
someone else's service   a fake, plus a nightly test against their test mode
time and randomness      passed in as arguments
clean up                 roll back · empty the tables · one database per process
a mock proves            that you called it, not that it works
```

---

[← 02. Tests that notice](./02-tests-that-notice.md) · [21 index](./README.md) · **Next:** [04. Testing an API](./04-testing-an-api.md) →
