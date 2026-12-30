# 05. How Reliable Is Enough?

> "It must never go down" isn't a target. It's a wish, and an expensive one.

> **Verification:** the downtime figures are arithmetic for a 30-day month. The rest describes how teams work.

## What the nines mean

| Target | Down each month | Feels like |
|---|---|---|
| 99% | 7 hours 12 minutes | a hobby project |
| 99.9% | 43 minutes | a good business product |
| 99.99% | 4 minutes 19 seconds | no time for a person to wake up and fix it |
| 99.999% | 26 seconds | a phone network |

Each extra nine costs about ten times as much as the last. And your users' own Wi-Fi is less reliable than 99.99%, so past some point they can't tell.

### Dependencies multiply

If your API needs five services to answer, and each is up 99.9% of the time:

```
0.999 × 0.999 × 0.999 × 0.999 × 0.999 = 99.5%      3 hours 36 minutes a month
```

Everyone kept their promise, and you're still down five times as long. That's the case for [needing less](./04-when-something-you-need-is-down.md).

## Targets that people can use

- **SLI**, the measurement: the share of checkout requests that succeed in under 500 ms.
- **SLO**, the target you set yourself: 99.9% over 30 days.
- **SLA**, the promise to customers, with money attached. Always a little lower than your own target.

Measure what the **user** feels. "The processor is at 40%" doesn't matter to anyone who can't pay.

### The error budget

A target of 99.9% means that 0.1% **may** fail. With a million requests, that's a thousand. It's a budget, and you can spend it:

- **Plenty left?** Release faster, and try things.
- **All gone?** Stop adding features and fix what's shaky.

It ends the old argument between "move fast" and "don't break anything" with a number that both sides agreed on.

## Health checks

Something has to know whether your server is all right. There are two different questions, and mixing them up causes outages:

| | Question | If the answer is no |
|---|---|---|
| **Liveness** | is this program stuck? | restart it |
| **Readiness** | can it take traffic now? | send no requests for a while |

**Never check the database in the liveness check.** If the database is slow for a minute, every server says "I'm not well", and all of them are restarted at once.
Now you have two problems, and a thousand new connections.

Be careful with readiness as well. If it checks something that all servers share, they all leave together. Often the best check is a simple one.

## No single thing

Go through your system and ask of each part: *if this one disappears, what stops?*

- One server → at least two, in different data centres
- One database → a copy that can take over. **Have you tried it?**
- One region → expensive to fix. Usually worth accepting, knowingly
- One person who knows how it works → write it down
- One DNS provider, one certificate that expires on a Sunday → the ones everybody forgets

**A backup you've never restored is only a hope.** Put a restore in the calendar, and time it. Two questions to answer first: how much data may you lose (**RPO**), and
how long may it take (**RTO**)?

## Practise

Fire drills are boring, and they work. Start small:

1. On your own machine, stop Redis. What does the API do?
2. Make the database slow. Do the timeouts work?
3. In the test environment, kill a server while it's busy.
4. Later, and with everyone watching, do it in production.

Say **beforehand** what you expect to happen. Being wrong is the point. Netflix made this famous with a program that switches off random servers during working hours, called
**Chaos Monkey**.

## When it breaks

1. **Make it work again first**, and find out why later. Undo the last deploy, turn off the feature, add servers.
2. **One person leads.** They don't type. They decide, and keep track.
3. **Tell people early.** "We know, we're working on it, next update at 14:30" is worth a lot.
4. **Write down the times** as you go.

Within a few days, write a **postmortem**: what happened, how long it took to notice, what helped, what will change. Don't blame a person. If one wrong command could delete
production, the problem isn't the person. It's that the command was possible.

Look especially at **how you found out**. If a customer told you, that's the first thing to fix.

## Most outages come from a change

Not from hardware or hackers. A deploy, a setting, a migration. So:

- release small changes, often
- release to a few users first
- be able to go back within a minute
- treat settings with the same care as code

[Topic 28](../../Operations/28-docker-cicd-deployment/) builds this.

## Exercise

The [roadmap](../../ROADMAP.md) asks you to prove one thing before leaving this stage: switch off something your API depends on, and show that it does less but doesn't fall
over.

1. Take any API you've built that calls something else. (Or use `degrade.mjs`, and add a second dependency.)
2. List what it depends on. Beside each, write what the user should see if it's gone.
3. Switch each one off, then make each one **slow**. Write down what really happened.
4. Fix the worst one.

## Cheat sheet

```
99.9%          43 minutes a month; five in a row make 99.5%
SLO            your target, measured from the user's side
error budget   what's left decides: features or repairs
liveness       stuck? restart. never check the database here
readiness      can I take traffic?
backups        count only after a restore
incident       fix first, one leader, tell people, no blame
```

---

[← 04. When something you need is down](./04-when-something-you-need-is-down.md) · [25 index](./README.md)
