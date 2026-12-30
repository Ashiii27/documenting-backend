# 01. What to Test

> You can't test everything. Good testing is choosing where a mistake would hurt.

> **Verification:** this note is advice, not a measurement.

## Why bother?

You already test. You change something, start the server, send a request and look. An automated test
is the same thing, written down once, so that a computer can repeat it in a second, every time, for
years.

The real benefit comes later. Without tests, people grow afraid of old code. They work around it, copy
it, and never clean it up.

## The kinds of test

| Kind | What it runs | Speed | Finds |
|---|---|---|---|
| **Unit** | one function, nothing outside it | under a millisecond | wrong logic |
| **Integration** | your code with a real database | milliseconds | wrong SQL, wrong assumptions |
| **API** | the whole server, through HTTP | milliseconds to seconds | wrong status, missing permission checks |
| **Contract** | the agreement between two services | seconds | "they renamed a field" |
| **End-to-end** | everything, often in a browser | many seconds | the whole journey is broken |
| **Load** | the system under heavy use | minutes | it works for one person, not for a thousand |

You'll hear people argue about pyramids and trophies, meaning how many of each to have. For most
backends, a simple rule works:

- **Unit tests** where there's real logic: prices, dates, permissions, parsing.
- **API tests against a real database** for nearly everything else. A backend is mostly joining things
  together, so test the joints.
- **A few end-to-end tests** for the journeys that pay the bills: sign up, log in, pay.

```mermaid
flowchart TD
  q1{{"Is it real logic?<br/>prices, dates, permissions"}} -->|"yes"| unit["unit test"]
  q1 -->|"no"| q2{{"Does it touch your<br/>database or routes?"}}
  q2 -->|"yes"| api["API test with a real database"]
  q2 -->|"no"| q3{{"Does it cost money<br/>if this journey breaks?"}}
  q3 -->|"yes"| e2e["end-to-end test"]
  q3 -->|"no"| none["perhaps no test at all"]
```

## Where bugs hide

Try these on every function and every route:

| | Examples |
|---|---|
| Nothing | `0`, `""`, `[]`, `null`, a missing field |
| One, and many | one item, two items, a full page, one more than a full page |
| The edges | exactly the limit, one below, one above |
| Wrong kind | `"10"` for `10`, a list for an object |
| Strange text | `O'Brien`, `李`, 👩‍👩‍👧, a very long name, only spaces |
| Time | midnight, 29 February, the hour that happens twice in autumn |
| Twice | the same request again; two at the same moment |
| Not yours | another user's id |
| It breaks | the database is down, the payment service is slow |

The last four are the ones courses skip, and where the expensive bugs live.

## What not to test

- **The framework.** Express has its own tests.
- **Code with nothing in it**, such as a function that only returns a field.
- **How it's done inside.** If a test breaks when you tidy the code but the result is the same, it's
  testing the wrong thing.

Ask: *if this test fails, will I be glad?* If you'd only sigh and update it, delete it.

## Every bug gets a test

When something breaks in production:

1. Write a test that fails **because of the bug**.
2. Fix it.
3. Watch the test pass.

Step 1 proves you understood the problem. And the bug can't quietly return. Over a few years this gives
you tests exactly where your system is weak.

## Before or after?

Writing the test first is called **test-driven development**. It's very good when you know what you want
but not how to do it, such as a pricing rule. It's awkward when you're still exploring. Use it when it
helps.

Either way, **see each test fail at least once**. Break the code for a moment and run it. A test that has
never failed might not be able to.

## Cheat sheet

```
logic               → unit tests
everything joined   → API tests with a real database
money and sign-up   → a few end-to-end tests
every bug           → a failing test first, then the fix
try                 nothing, one, many, the edges, twice, not yours, broken
skip                the framework, trivial code, how it works inside
```

---

[21 index](./README.md) · **Next:** [02. Tests that notice](./02-tests-that-notice.md) →
