# 01. A Method for 40 Minutes

> Most people fail this by starting to draw. Start by asking.

> **Verification:** this note is a method. The minutes are a suggestion.

| Minutes | Do | Say |
|---|---|---|
| 0–5 | **Ask** what's needed | "Who uses it, and for what?" |
| 5–8 | **Estimate** | "So about 4,000 reads a second" |
| 8–13 | **API and data** | "Two routes, one table" |
| 13–20 | **The simple version** | "This works, and here's where it breaks" |
| 20–35 | **Go deep** in one or two places | "The interesting part is…" |
| 35–40 | **What could go wrong**, and sum up | "If I had more time…" |

## 1. Ask (5 minutes)

**What must it do?** Agree on two or three things, and say out loud what you leave out: "I'll skip statistics and user accounts. Is that all right?"

**How well must it do it?**

- how many users, and how much more reading than writing?
- how quick?
- may the data be a little old? may any be lost?
- what's worse here: being down, or being wrong?

The last question shapes everything. For likes, wrong is fine. For money, down is better than wrong.

## 2. Estimate (3 minutes)

Not for exact numbers, but to find out **which kind of problem** this is. Does it fit on one machine? [Note 02](./02-numbers.md) shows how.

If the result is 40 writes a second, say so: "One PostgreSQL handles that easily, so I won't split the database." **Leaving something out for a good reason** impresses more than adding it.

## 3. API and data (5 minutes)

```
POST /links   {url}     → 201 {code}
GET  /:code             → 301 or 302
```

Then the tables, and above all: **which questions will be asked of this data?** They decide the keys and the indexes, and often the kind of database.

## 4. The simple version (7 minutes)

```
client → load balancer → a few servers → database
```

Draw the smallest thing that works. Follow one write and one read through it with your finger. Then look for the first place that breaks at the numbers you estimated, and fix **that**. Then the next one.

Every box has to earn its place. If you draw Kafka, expect "why?"

## 5. Go deep (15 minutes)

This is where the decision is made. Choose the hardest part yourself, or ask: "Shall I look at how we create the codes, or at the cache?"

For each choice, give **two options, one decision, and its price**:

> "We could count up or use random codes. Counting never collides, but anybody can guess the next link. I take random ones and check for collisions. The price is one extra lookup when writing, and writes are rare."

This pattern is the heart of the whole thing. There's no right answer, only one with reasons.

## 6. What could go wrong (5 minutes)

- a server dies · the database dies · the cache is empty
- everything arrives twice
- one customer or one link gets half of all traffic
- how do we notice? which three numbers would you watch?
- how do we deploy without stopping?

And finish with the next step: "With ten times the traffic, the first thing to break would be…"

## Habits that help

- **Think out loud.** They can't score your silence.
- **Take hints.** "What if the cache is down?" isn't an attack. It's a door they're holding open.
- **Say "I don't know"**, and then how you'd find out.
- **Draw as you go**, with names on the arrows.
- **Watch the clock** yourself.

## What loses points

- starting without a question
- a design for a billion users when they said ten thousand
- brand names in place of reasons ("we use Cassandra, because it scales")
- memorised answers. One changed requirement shows it immediately
- never mentioning a disadvantage of your own design

## At work, it's the same

In a real design document, the headings are nearly identical: goal, **what we won't do**, numbers, proposal, **alternatives and why not**, risks, plan. A page or two. The alternatives are the most-read part.

## Cheat sheet

```
ask → estimate → API and data → simple version → go deep → what breaks
every choice     two options, one decision, its price
every box        must earn its place
last sentence    "the next thing to break would be…"
```

---

[32 index](./README.md) · **Next:** [02. Numbers](./02-numbers.md) →
