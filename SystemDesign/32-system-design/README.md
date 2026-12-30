# 32. System Design

> "Design Twitter" isn't a question about Twitter. It's about how you think when there's no right answer.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [A method for 40 minutes](./01-a-method-for-40-minutes.md) | what to do first, next and last, in an interview or a real meeting |
| 02 | [Numbers](./02-numbers.md) | the few worth knowing by heart, and how to estimate |
| 03 | [Building blocks](./03-building-blocks.md) | copies, splitting, hashing rings, ids, and what CAP really says |
| 04 | [A URL shortener, from start to finish](./04-a-url-shortener.md) | a complete worked example |
| 05 | [Five more, in short](./05-five-more-in-short.md) | the one hard idea in each classic question |

## Try it

In [`examples/`](./examples/), with Node 22 or newer:

```bash
node hashing.mjs          # add a server: how many keys move?
node shortcodes.mjs       # short codes, and how often they collide
```

`ids.py` needs Python 3.14 and a throwaway PostgreSQL. It takes under a minute:

```bash
docker run --rm -d --name learn-db -e POSTGRES_PASSWORD=learn -p 127.0.0.1:5440:5432 postgres:17-alpine
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
DATABASE_URL=postgresql://postgres:learn@127.0.0.1:5440/postgres .venv/bin/python ids.py
docker stop learn-db
```

> **Verification:** all output in this topic came from these files, on Node 26, Python 3.14 and PostgreSQL 17. The big designs are worked out on paper. Nobody built them for these notes.

---

[← System Design](../README.md) · **Next:** [01. A method for 40 minutes](./01-a-method-for-40-minutes.md) →
