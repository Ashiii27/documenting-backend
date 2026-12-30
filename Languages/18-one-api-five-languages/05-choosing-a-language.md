# 05. Choosing a Language

> Your first language matters far less than people say. Changing it every month matters a
> lot.

> **Verification:** this note is advice, not measurement. The survey figure has a link; the
> rest is general industry knowledge.

## The short answer

- **You already know one of them:** use that one.
- **You're starting from nothing:** JavaScript or Python. Both let you see results on day
  one, and this course's main path is in JavaScript.
- **You're aiming at one particular company or city:** open twenty job adverts and count.

Then stay with it until you've finished Stage 6 of the [roadmap](../../ROADMAP.md).

## What each one is like to work in

| | Good at | Costs you | Often seen in |
|---|---|---|---|
| **Node.js** (TypeScript) | APIs that mostly wait on other systems; sharing code with a web frontend | heavy calculation blocks every request | startups, web products |
| **Python** | getting going quickly; anything near data or machine learning | slower to run; types are optional | data and AI products, internal tools |
| **Go** | small, fast services; easy to deploy as one file | more typing for simple things, such as handling every error yourself | infrastructure, cloud tools (Docker and Kubernetes are written in it) |
| **Java** (Spring Boot) | large systems with many teams; a library for everything | more to learn before your first endpoint; uses more memory | banks, airlines, large companies |
| **C#** (ASP.NET Core) | much the same as Java, with a very tidy set of tools | fewer jobs in some regions | companies using Microsoft tools, games, finance |

Others you'll come across: **PHP** (Laravel) runs a huge part of the web, **Ruby** (Rails) is
loved by small product teams, **Kotlin** is a popular alternative to Java, and **Rust** is
used where speed and memory safety matter most.

In JetBrains' 2026 survey, 65% of developers said they used Python and 59% said JavaScript
([TechRepublic's summary](https://www.techrepublic.com/article/news-jetbrains-2026-python-javascript-rust-survey/)).
That counts all kinds of programming, not only backend work, so don't choose from it alone.

## What carries over

Look at the five versions of the books API side by side. This is the same in all of them:

- methods, status codes, headers and JSON
- checking input at the edge
- one place where errors become responses
- protecting shared data
- the database, and nearly everything about caching, queues, security and deployment

That's most of the job. What changes is the syntax, the libraries and a handful of traps,
which is what [note 04](./04-where-languages-disagree.md) covers. An experienced developer can
be useful in a new language within weeks, because the hard part is already in their head.

## Does speed matter?

Less than you'd expect. Take a typical request:

```
database query              20 ms
calling another service     60 ms
your code                    2 ms
```

Making your code ten times faster saves under 2 ms out of 82. Adding a missing index can save
19. Language speed starts to matter when you do real calculation (images, video, large files),
or when you run hundreds of servers and pay for each one.

The numbers above are an illustration. Measure your own before deciding anything.

## In interviews

Coding rounds usually let you choose. Pick the language you can write **without looking
anything up**: loops, maps, sorting, reading input. Python is popular because it's short. A
job that's clearly about one language may ask questions about it, and those notes are in the
section for that language.

## Learning your second language

Once you're comfortable in one, do this over a weekend:

1. Read that language's version of the books API here, next to the one you know.
2. Close it, and write your own from the contract.
3. Run `contract_test.py` until everything passes.
4. Read [note 04](./04-where-languages-disagree.md) for the traps.

If you know Node or Python, make your second one Go or Java. Working with real threads and a
strict compiler will teach you things your first language hides.

## Pitfalls

- **Switching because of a video.** Every language looks better in a ten-minute demo.
- **Learning syntax without building anything.**
- **Writing your old language in the new one.** Learn how its own community writes it.
- **Arguing about it.** Teams choose what they can hire for and already know, and that's a
  good reason.

---

[← 04. Where languages disagree](./04-where-languages-disagree.md) · [18 index](./README.md)
