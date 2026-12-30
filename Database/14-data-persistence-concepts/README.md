# 14. Data Persistence Concepts

> 50 orders arrive at the same moment. You save them in a JSON file. Afterwards there's one in it. And no error message.

> **Verification:** the measurements were made with the files in [`examples/`](./examples/), on Node 26 and Python 3.14. You don't have to install anything for them.

## Notes

| # | Note | The question |
|---|---|---|
| 1 | [Why databases?](./01-why-we-need-databases.md) | what can it do that a file can't? |
| 2 | [SQL and NoSQL](./02-sql-vs-nosql.md) | tables or documents? |
| 3 | [Which one?](./03-choosing-a-database.md) | how do I choose without regretting it? |
| 4 | [ORMs](./04-orm-odm-concept.md) | do I still need SQL? |

**New to this?** Read note 1, run the example, and then go on to [PostgreSQL](../15b-postgresql-prisma/). Notes 2 to 4 make more sense after your first own table.

## The four jobs of a database

```mermaid
flowchart LR
  a["<b>keep</b><br/>also after a<br/>power cut"] --> b["<b>coordinate</b><br/>many people<br/>at once"] --> c["<b>find</b><br/>one among<br/>millions"] --> d["<b>refuse</b><br/>what must<br/>not be"]
```

A file can do the first job, more or less. The other three are the reason why nearly every website has a database.

| Where you see it | What would happen without |
|---|---|
| two people book seat 14C | both of them sit on it |
| the shop loses power while you pay | money gone, no order |
| you search your mail from 2019 | read all the mails, one by one |
| a bug sends "-3 pieces" | the shop pays you |

---

[← Database](../README.md) · **Next:** [01. Why databases?](./01-why-we-need-databases.md) →
