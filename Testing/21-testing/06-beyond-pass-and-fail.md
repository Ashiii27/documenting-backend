# 06. Beyond Pass and Fail

> The tests are green. Will it hold on launch day? Can you change the ten-year-old part? What happens after you deploy?

> **Verification:** this note describes methods and tools. Nothing here was run.

## Run them without being asked

A test that depends on someone remembering isn't much protection. **Continuous integration** (CI) runs everything on each
push:

1. **Quick checks first:** formatting, linting, types. Seconds.
2. **Unit tests.** Seconds.
3. **API and database tests.** A few minutes.
4. **Slow ones** at night: load, full browser runs, mutation testing.

Protect the main branch, so nothing gets in while tests are red. And agree on one rule: **when main is broken, fixing it comes
first.** [Topic 28](../../Operations/28-docker-cicd-deployment/03-ci.md) builds the whole pipeline.

## Load tests

"It works" with one user says nothing about a thousand. A load test pretends to be many users at once. Popular tools are k6,
Locust (Python), Gatling (Java) and `wrk`.

| Kind | Question |
|---|---|
| **Load** | is it fine at the traffic we expect? |
| **Stress** | where does it break, and how? |
| **Spike** | what if everyone arrives in the same minute? |
| **Soak** | is it still fine after eight hours? (finds memory leaks) |

What people get wrong:

- **Looking at the average.** If 95 requests take 50 ms and 5 take 4 seconds, the average is a comfortable 250 ms, and five people in
  a hundred are leaving. Look at **p95** and **p99**: the time that 95% or 99% of requests stay under.
- **Testing with an empty database.** Everything is quick with 100 rows. See
  [indexes and query plans](../../Database/22-databases-in-depth/01-indexes-and-query-plans.md).
- **Running the tool on the same machine as the server.** They fight over the processor.
- **Waiting for each answer before sending the next request.** When the server slows down, a tool like that slows down with it, and the
  results look better than they are. Real users keep arriving. Choose a fixed **arrival rate** if your tool offers one.
- **Pointing it at someone else's service.** Your test may cost them, or you, real money. And only test systems you own.

Decide what's good enough **before** you run it: "200 requests a second, p95 under 300 ms, errors under 0.1%". Otherwise, any result
looks fine.

## Old code without tests

You'll inherit a 900-line function that nobody understands, and you'll be asked to change it.

1. **Don't tidy it yet.**
2. **Write down what it does today**, right or wrong. Give it many inputs, save the outputs, and make those your tests. They're called
   **characterization tests**.
3. Change it in small steps, running them each time.
4. If you find a bug, ask before fixing it. Another system may depend on it.

The first test is the hardest. After it, there's a place to put the second.

## Testing in production

However good your tests are, production has more data, more traffic and stranger users. So careful teams keep checking after release:

- **Smoke test:** right after a deploy, a script checks the few most important things.
- **Canary release:** the new version gets 1% of the traffic. If errors rise, it's taken back automatically.
- **Feature flags:** the code is there but switched off. Turn it on for your own team, then for 5%, then for all.
- **Shadow traffic:** copy real requests to the new version and compare the answers, without showing them to anyone. Be sure it can't send
  emails or charge cards.
- **Synthetic checks:** a robot logs in and buys something every five minutes, all day.

This is in addition to testing before release. It never replaces it.

## Checking more than behaviour

| Check | Tools |
|---|---|
| Types | TypeScript, mypy or pyright |
| Common mistakes | ESLint, Ruff, `go vet`, SonarQube |
| Races | `go test -race` |
| Known holes in packages | [secrets and dependencies](../../Security/20-api-security/05-secrets-and-dependencies.md) |
| A changed API that breaks clients | an OpenAPI comparison tool, such as `oasdiff` |
| Migrations that lock tables | `squawk` for PostgreSQL ([why](../../Database/22-databases-in-depth/05-changing-tables-safely.md)) |

They're cheap, they run in seconds, and they never get tired.

## What interviewers ask

- *"How would you test this function?"* Start with the normal case, then go through the list in
  [note 01](./01-what-to-test.md): nothing, one, many, the edges, twice, broken.
- *"Mock or real database?"* Real for your own database, a fake for other companies' services, **and say why**.
- *"What's a good coverage number?"* Explain what it can't tell you.
- *"A test fails one time in twenty. What do you do?"* Walk through [note 05](./05-tests-that-fail-sometimes.md).

## Cheat sheet

```
CI            quick checks → unit → API and database → slow ones at night
load          set the target first · p95 and p99 · real data size · fixed arrival rate
old code      record what it does → small steps → ask before fixing
production    smoke test · canary · flags · shadow · synthetic
```

---

[← 05. Tests that fail sometimes](./05-tests-that-fail-sometimes.md) · [21 index](./README.md)
