# 04. Releasing Safely

> Every deploy is a small experiment on real people. So keep it small, watch it, and know the way back.

> **Verification:** this note describes methods. The database steps were measured in
> [changing tables safely](../../Database/22-databases-in-depth/05-changing-tables-safely.md). Nothing new was run.

## Small and often

It feels safer to collect changes and release once a month, carefully. It's the opposite. When fifty changes go out together and something breaks, which one was it? With one change, you know at once, and going back is easy.

The research behind the book *Accelerate* found that teams who deploy more often also break **less**.

## Deploying isn't releasing

**Deploy** means the code is on the server. **Release** means people can see it. A **feature flag** separates the two:

```js
if (await flags.isOn('new-checkout', user)) return newCheckout(user);
return oldCheckout(user);
```

- Merge half-finished work without anyone seeing it.
- Switch it on for your team, then 1%, then everyone.
- Switch it off in seconds, **without a deploy**.

Two rules keep flags from turning into a mess. Give each one an owner and an end date, because old flags are dead code. And decide what happens when the flag service doesn't answer.

## Ways to switch

| Way | How | Good | Not so good |
|---|---|---|---|
| **Rolling** | replace servers one by one | simple, the usual choice | both versions run for a while |
| **Blue/green** | a full second set, then switch all traffic | back within seconds | double the servers for a while |
| **Canary** | 1% of the traffic first, then more | a mistake hits few people | needs good measurements |

"Canary" comes from the birds that miners took along to warn them of gas.

A canary only helps if somebody, or better something, **compares**: errors and response times of the new version against the old one, at the same moment. If it's worse, go back automatically.

## The way back

Before each deploy, ask: *if this is bad, what do I do?* The answer should be one command that takes under a minute, and that you've **tried**.

In an incident, **go back first and search later.** A brave fix at 3 in the morning is how one problem becomes two.

What makes going back impossible is usually the database.

## Changing the database

The new code needs a new column. Which goes first, the code or the migration? With two versions running side by side, neither order works for every change. So split it up. This is called **expand and contract**. Here `name` becomes `full_name`:

| Deploy | Database | Code | Can go back? |
|---|---|---|---|
| 1 | add `full_name`, may be empty | — | yes |
| 2 | — | writes **both**, reads `name` | yes |
| 3 | fill in the old rows, in small steps | — | yes |
| 4 | — | reads `full_name`, still writes both | yes |
| 5 | — | uses only `full_name` | yes, to step 4 |
| 6 | drop `name` | — | **no** |

It looks like a lot of work for a name. It is. That's also a good reason to think about names early, and to leave harmless old ones alone.

- **Run migrations as their own step**, before the new code. If every server runs them while starting, five of them run at once.
- **Wait a few days before step 6.** It's the only one you can't take back.
- **Don't count on "down" migrations.** Dropping the new column also drops what people wrote into it since. Repair forwards.

## Changing an API

The same idea works for clients you don't control:

1. Add the new field. Nothing breaks.
2. Tell people that the old one will go, and when.
3. **Measure who still uses it.**
4. Remove it when nobody does.

Apps on phones are the hard case. Some people never update, so your API must support old versions for a year or more. Build "please update" into the very first version of the app, because you can't add it later.

## Before, during and after

```
before   small? tested? is there a flag? do I know the way back? is it Friday at five?
during   watch errors, response times, and one business number such as orders per minute
after    stay for 15 minutes. "It deployed" isn't "it works"
```

The business number catches what the others miss. If the Pay button has disappeared, there are no errors at all. There are just no orders.

Also tell your monitoring about each deploy. A vertical line on the graph answers "what changed?" before anyone asks.

## Pitfalls

- **Settings changed by hand**, with no record. Treat them like code.
- **A test environment that's nothing like production**: 100 rows, one server, no real traffic.
- **Deploying two services that need each other at the same moment.** They never arrive at the same moment. Make each work with the old version of the other.
- **Going back while a migration is running.**

## Cheat sheet

```
small, often
deploy ≠ release        flags; each with an owner and an end date
rolling | blue/green | canary: compare new with old, automatically
back first, search later
database                expand → write both → fill → read new → contract (days later)
watch                   errors, speed, and orders per minute
```

---

[← 03. Continuous integration](./03-ci.md) · [28 index](./README.md)
