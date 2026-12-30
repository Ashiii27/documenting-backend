# 02. Showing It to Others

> Someone will give your project about a minute. Decide what they see in it.

> **Verification:** this note is advice, not a measurement.

## The first screen of the README

```markdown
# Ticket shop

Sells seats for events without ever selling the same one twice, even when
500 people press "Buy" in the same second.

**Live:** https://…        **Test login:** demo@example.com / …

![A buyer gets the last seat while another sees "sold out"](demo.gif)

## Interesting parts
- One SQL statement prevents overselling: `src/orders/buy.ts:42`
- Pressing "Pay" twice charges once: `src/payments/idempotency.ts`
- A deploy without a failed request, with the measurement: `docs/deploy.md`

## Start it
docker compose up      → http://localhost:3000
```

- **What it does for people**, in one sentence. Not "a RESTful API built with Express and TypeScript".
- **Something to click.** Many people won't start it themselves.
- **Where to look.** Lead them straight to your best twenty lines.

## Then: what you decided

This is the part that shows experience, and nearly nobody writes it:

```markdown
## Decisions
**PostgreSQL for jobs, no Redis.** One thing less to run, and the job is saved
together with the order. I'd look again above 500 jobs a second.

## Numbers
400 purchases a second, p99 180 ms, on a 2-core server (k6, script in /load).
The first limit was the connection pool, not the processor.

## What I'd do differently
I put the prices into the order as a link to the product. After the first price
change, all old orders were wrong. Now each order has its own copy.
```

(The numbers here are made up, to show the form. Measure your own.)

That last section is the strongest. It proves you built it, ran it and learned something.

## What reviewers look at

People who read a lot of code usually go like this:

1. **README:** do I understand it?
2. **Tests:** are there any, and do they check something real?
3. **One route from start to finish:** validation, permission, errors
4. **Database:** constraints, indexes, migrations
5. **Git history:** steps, or one commit named "final final"?
6. **Something odd:** secrets, commented-out code, `any` everywhere

## Things that quietly count against you

- a dead link
- a `.env` file in the history
- the tutorial's name still in `package.json`
- 40 dependencies for five routes
- ten unfinished repositories pinned to your profile. Pin two or three, and hide the rest

## Talking about it

Prepare **two minutes**, out loud:

1. the problem, in one sentence
2. the hard part
3. two ways to solve it, and why you chose one
4. what went wrong
5. what you'd do next

Then expect: *"What happens if this server dies right here?"* Point at any line of your own code and ask yourself that. If you have an answer for each step of the main path, you're ready.

## Other things that show it

- **A short article** about one problem you solved. "How I sold the same seat twice" gets read.
- **A contribution to a tool you use.** Begin with documentation or a bug you ran into yourself. Read their rules first.
- **Reviewing** other people's code in a kind way.

## Cheat sheet

```
first line     what it does for people
then           live link, picture, where to look
decisions      choice, reason, price, when to look again
numbers        measured, with the script
mistakes       the most convincing part
practise       two minutes out loud
```

---

[← 01. Six projects](./01-six-projects.md) · [33 index](./README.md)
