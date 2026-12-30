# 05. Stories, Offers and the First Weeks

> "Tell me about a time when something went wrong" isn't small talk. In many companies it counts as much as the code.

> **Verification:** this note is advice. Laws and customs differ by country.

## Stories

You'll be asked for examples of how you work. Prepare **six true stories**, and you can answer nearly everything:

1. something you're proud of
2. a mistake of yours, and what you changed afterwards
3. a disagreement with someone
4. something you had to learn quickly
5. a decision with too little information
6. a time you helped somebody, or improved something nobody asked you to

They don't have to come from an IT job. University, a club, a restaurant kitchen all count.

### The form

**Situation → task → what you did → result** (STAR), in about two minutes:

> **S** "In my ticket shop, a friend managed to buy the same seat twice.
> **T** I wanted to understand it, not just make it go away.
> **A** I wrote a test with 50 buyers at the same time, and it failed almost every time. The check and the update were two steps. I made them one SQL statement. Then I also found the same mistake in cancelling.
> **R** The test now runs on every push. And since then, whenever I read something and then write it, I ask who could come in between."

- Say **I**, not "we", for what you did yourself.
- Most of the time goes to the A.
- With mistakes: a **real** one. "I'm too much of a perfectionist" has been heard before.
- With conflicts: be fair to the other person. They're listening for how you talk about people.

### Your questions for them

Always have three. They're part of the impression you make, and **you're choosing too**:

- How does a change get from an idea to production? How long does that take?
- What was your last outage, and what changed afterwards?
- Who's on call, and how often does it ring?
- How would you know in six months that hiring me was the right decision?
- What do you find annoying here?

The answers tell you a great deal. If nobody can remember an outage, they either aren't watching or aren't saying.

## The offer

- **Say thank you, and ask for time.** A few days is normal. Ask for everything in writing.
- **Look at the whole:** salary, bonus, shares, holidays, pension, working from home, hours, on-call pay, how much you'll learn.
- **Shares in a young company** may become worth nothing. Treat them as a lottery ticket.
- **Know what's usual.** Look at several sources for your city and level, and talk to people.
- **Do negotiate**, politely, once. Most expect it, and offers are very rarely withdrawn because of a friendly question:

> "Thank you, I'm really pleased. From what I've seen for this kind of role here, I'd expected something around X. Is there room to move towards that?"

Then stay quiet, and let them answer.

- Asked early what you want? "I'd like to understand the role better first. What range did you have in mind?" In a growing number of places they have to tell you.
- **Never invent another offer.**

For a first job, the people you'll learn from may matter more than the last few percent. A good mentor pays off for years.

Before you sign, read what it says about notice, overtime, and who owns what you build in your spare time.

## The first weeks

**Week 1.** Get everything running. Write down each thing that's missing or wrong in the instructions, and fix them. That's your first contribution, and everybody will thank you.

**Month 1.** Ship something small, soon. Read code and old pull requests. Ask who knows what.

**Month 3.** Look after something small on your own. Join someone on call.

What helps:

- **Ask early.** Search for 20 to 30 minutes, then ask: "I'm trying X. I expected Y and got Z. I've already looked at A and B."
- **Keep notes.** Never ask the same thing twice, and you'll have written the missing manual.
- **Don't say "why is this so bad?"** Ask "what's the story behind this?" There nearly always is one.
- **Small pull requests.** 200 lines get read. 2,000 get waved through.
- **Say early when it'll be late.** Bad news is best when it's fresh.
- **You will break something.** Say so at once, help to repair it, and write down what would have prevented it. That's how trust grows.
- **Write down what you did**, each week, in three lines. In a year you'll be glad, for the review and for your next résumé.

Nearly everyone feels in the first months that they know too little and will be found out. It passes. Your colleagues had it too.

## And after that

This course ends here, but the subject doesn't. A few ways to go on:

- **Books:** *Designing Data-Intensive Applications* (Martin Kleppmann) is the one to read. Then *Site Reliability Engineering* (Google, free online) and *Release It!* (Michael Nygard).
- **Post-mortems** that companies publish after outages. You learn more from a good one than from ten tutorials.
- **The source code** of something you use every day.
- **Explain it to somebody.** That's how you find out what you've really understood. This repository [welcomes contributions](../../CONTRIBUTING.md).

---

[← 04. Sixty backend questions](./04-sixty-backend-questions.md) · [34 index](./README.md) · [Back to the roadmap](../../ROADMAP.md)
