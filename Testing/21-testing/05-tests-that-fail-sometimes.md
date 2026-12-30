# 05. Tests That Fail Sometimes

> A test that fails once in fifty runs is worse than no test. It teaches everyone to press "run again" and look away.

> **Verification:** output from [`examples/python/flaky.py`](./examples/python/flaky.py) on Python 3.14. The timing
> result changes from run to run. That's the point.

## Why it matters so much

These are called **flaky** tests. If each of 200 tests fails by chance once in 1,000 runs, then nearly **one run in five**
is red with nothing wrong. Soon nobody believes a red result, and a real bug walks straight through.

## Cause 1: sleeping and hoping

```python
threading.Timer(0.02, lambda: done.append(1)).start()
time.sleep(0.0203)
return bool(done)
```

Each dot is a pass and `F` is a failure, for 60 runs:

```
sleep and hope:  ............................F...............................
wait for it:     ............................................................
```

One failure in 60, and it would be worse on a busy CI machine. People "fix" it with a longer sleep, which makes the tests
slow **and** still flaky.

**Wait for the thing itself**, with a generous limit:

```python
return done.wait(timeout=5)      # returns as soon as it happens
```

It's faster too, because it continues at once. If there's nothing to wait on, check again and again every few milliseconds
until it's true or time runs out. Most test tools have this: `waitFor`, `eventually`, Awaitility in Java.

## Cause 2: the real clock

```
'today is a working day' fails on 104 days of the year
```

It was written on a Tuesday. It passes until Saturday, when somebody is trying to release an urgent fix.

The same thing happens at midnight, at the end of the month, on 29 February, when the clocks change, and on a CI server in
another time zone. **Pass the time in**, or use your test tool's fake clock.

## Cause 3: tests that share something

```
order test_empty then test_add     ..
order test_add then test_empty     .F
```

The same two tests. Only the order changed. The first one left something behind in a shared list. In real projects it's a
database row, a file, a cache or a global setting.

**Run your tests in a random order**, and you'll find these today and not in a year. Go has `go test -shuffle=on`, and pytest
has the `pytest-randomly` plugin.

## Other usual suspects

| Cause | Fix |
|---|---|
| A fixed port | ask for any free one |
| `SELECT` without `ORDER BY` | the order isn't promised; sort, or compare as sets |
| Calling a real website | use a fake |
| Random data that isn't printed | print it, or print the seed |
| Decimal numbers: `0.1 + 0.2` | compare with a small tolerance, or use whole cents |
| Two test runs sharing one database | one database each |
| **A real race in your code** | the test is right. Fix the code! |

Don't miss the last row. Sometimes the flaky test is the only one telling the truth.

## What to do with one

1. **Run it many times**, to see how often it fails: `go test -run TestName -count=100`, or a simple loop in the shell.
2. **Run it alone.** If it never fails alone, it's sharing something.
3. **Run it with the machine busy.** If it fails more often, it's about timing.
4. **Can't fix it today?** Take it out of the main run, open a ticket with a name on it, and set a date. If nobody fixes it
   by then, delete it.

Automatic retries keep a team moving, but they also hide real races. If you use them, count how often each test needed one.

## Slow tests are a problem too

If the tests take 20 minutes, people stop running them. In order of usefulness:

1. Find the slowest ten. `pytest --durations=10` and similar options list them. It's nearly always a few.
2. Remove the sleeps.
3. Start the database once, not once per test.
4. Use weaker password hashing in tests.
5. Run in parallel, which works only if your tests don't share anything.

Aim for unit tests in seconds, and everything in under ten minutes.

## Cheat sheet

```
don't sleep          wait for the event, with a limit
don't use today      pass the time in
don't share          each test makes its own data; run in random order
don't guess          run it 100 times, alone, and under load
don't retry quietly  count it, own it, fix or delete it
```

---

[← 04. Testing an API](./04-testing-an-api.md) · [21 index](./README.md) · **Next:** [06. Beyond pass and fail](./06-beyond-pass-and-fail.md) →
