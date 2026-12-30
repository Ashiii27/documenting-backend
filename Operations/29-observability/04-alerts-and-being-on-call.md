# 04. Alerts and Being On Call

> An alert that fires every night teaches people to sleep through it.

> **Verification:** this note describes how teams work. The numbers are arithmetic. Nothing was run.

## Would you want to be woken for this?

Each alert that wakes someone needs three yeses:

1. Are **users** suffering, or about to?
2. Must it be done **now**, not tomorrow morning?
3. Is there something a person **can do**?

If not, make it a ticket or a line on a dashboard.

| Don't wake anyone | Wake someone |
|---|---|
| processor at 85% | 5% of checkouts fail |
| one server restarted | no orders for 10 minutes, and that's not normal at this hour |
| disk 70% full | disk full in 4 hours at this speed |
| a job failed once | the oldest job has waited for 30 minutes |

Alert on what **hurts** (symptoms), not on what **might** be the reason (causes). A processor at 85% may be healthy. Failing checkouts never are.

## Alerting on the error budget

"More than 1% errors for 5 minutes" fires for a hiccup at night, and misses a slow leak that goes on for days. A better question is: **how fast are we using up our [error budget](../../Production/25-reliability/05-how-reliable-is-enough.md)?**

With a target of 99.9% over 30 days, 0.1% may fail:

| Errors now | The budget lasts | Do |
|---|---|---|
| 0.1% | 30 days | nothing. That's the plan |
| 0.6% | 5 days | a ticket |
| 1.44% | about 2 days | wake someone |
| 10% | 7 hours | wake someone, quickly |

This is called **burn rate**. The usual setup is to wake someone when 2% of the month's budget goes in one hour, which is 14.4 times too fast.

## A good alert

```
Checkout is failing for 6% of customers (normal: 0.05%)
Since 14:05. The last deploy was at 14:03: 3f9a1c2
Dashboard: …      What to do: …
```

It says **who suffers**, since when, what changed, and where to look. Compare that with `ALERT: http_5xx_rate > 0.05 on prod-eu-3`.

The link "what to do" leads to a **runbook**: a short page with the first steps. Write it for a colleague at 3 in the morning who has never seen this service. How to check, how to go back, how to switch the feature off, who to call.

## The alert that doesn't fire

- **Silence.** If your monitoring is down, everything looks calm. Have something outside check on it.
- **No data isn't zero errors.** If a server dies, its error count stops growing. Alert on missing data too.
- **Things that should happen and don't:** the nightly backup, the report, the certificate renewal. Have them report in, and alert when they don't.
- **Certificates and domains** that expire. A calendar with 30 days' warning. This has taken down very large companies.
- **From outside.** A robot that logs in and buys something every few minutes sees what your users see, including DNS.

## On call

If you build it, you'll probably be asked to look after it. Ask about this in interviews. Healthy looks like this:

- at least 5 or 6 people taking turns, so it's about one week in six
- a second person, if the first doesn't answer
- extra pay, or time off
- **fewer than two interruptions per shift.** More means something has to be repaired, not endured
- newcomers go along with someone first

After each shift, go through every alert: was it useful? **Delete the ones that weren't.** It's the most valuable half hour of the week.

## During an incident

1. Say that you're on it.
2. **How bad is it?** How many users, which feature?
3. **What changed?** Deploys, flags, settings, traffic, or a provider. Look at their status page.
4. **Stop the harm:** go back, switch off, add servers.
5. Say what's going on, every 30 minutes, even if it's "no news".
6. Only then look for the cause. Save the evidence first.

Try one thing at a time, and write down what you did.

## In an interview

*"A service has become slow. What do you do?"* They want to see a method, not a lucky guess:

> "First, who's affected, and since when? Then what changed around that time. If it was a deploy, I go back first. Then I check rate, errors and duration, to see whether there's more traffic or whether each request got slower. A trace of a slow request shows me where the time goes, usually the database or another service. For the database, I look at slow queries,
> locks and the connection pool."

## Cheat sheet

```
wake someone     users suffer + now + something can be done
symptoms         not causes
burn rate        how fast is the budget going?
an alert says    who suffers, since when, what changed, what to do
silence          alert on missing data and on things that didn't happen
after a shift    delete the useless ones
incident         what changed? → go back → tell people → then the cause
```

---

[← 03. Traces](./03-traces.md) · [29 index](./README.md)
