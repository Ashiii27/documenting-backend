# 03. Choosing a Database

> The answer is PostgreSQL. This note is about when it isn't.

## 1. The short version

```mermaid
flowchart TD
  a{{"one app on one<br/>device or server?"}} -->|yes| s["<b>SQLite</b>"]
  a -->|no| b{{"do you have a good<br/>reason against it?"}}
  b -->|"no, or don't know"| p["<b>PostgreSQL</b>"]
  b -->|"yes, and I can<br/>name it"| o["something else"]
  class p,s good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

Why PostgreSQL? Not because it's the best at everything. But because it's **good enough at nearly everything**: tables, JSON, full text search, maps, and even the similarity search that AI apps need. It's free, every provider has it, and for every error message there's an answer on the internet.

"Boring" is a compliment for a database. You want to sleep at night.

MySQL and MariaDB are fine as well. If your company has them, stay with them.

## 2. Six questions before you decide

Write down the answers. It takes ten minutes and saves arguments later.

1. **What do I read together?** A whole recipe, or "all orders over €100 in March"?
2. **How much is connected with what?**
3. **Which rules must never be broken?** "One rating per person."
4. **More reading or more writing?** Usually 100 to 1.
5. **How much, really?** Not "if we become as big as Google", but in a year.
6. **Who looks after it at 3 a.m.?** Backups, updates, a full disk.

The sixth decides more often than all the others together. If nobody in the team wants to do it, take a **managed** database: the provider does backups and updates, and you pay for it.

## 3. Calculate instead of being afraid

"Do we need something that scales?" Take a shop with 100,000 orders **a day**:

```
100,000 orders / 86,400 seconds          ≈ 1.2 per second
at peak times ten times as many           ≈ 12 per second
one order ≈ 1 KB, × 365 days              ≈ 36 GB per year
```

One ordinary PostgreSQL manages thousands of these per second. The shop could grow a hundredfold. If you do this little calculation in a discussion (or [an interview](../../SystemDesign/32-system-design/)), you're ahead of most people.

## 4. An example: recipes

*People write recipes. Each has ingredients and steps. Others rate them. You can search by ingredient.*

| Question | Answer | Speaks for |
|---|---|---|
| Read together? | a whole recipe | documents |
| Connected? | people, recipes, ratings, ingredients | tables |
| Rules? | one rating per person and recipe | tables: `UNIQUE (person_id, recipe_id)` |
| Search | by ingredient | both |

Result: PostgreSQL. The steps can be in a JSON column, since they're always read together and nobody searches in them.

Would MongoDB be wrong? No. But "one rating per person", you'd have to look after more yourself.

## 5. Good reasons for something else

| Reason | Then |
|---|---|
| The same thing is asked again and again, and may be a bit old | [Redis](../../Production/23-caching/) **as well** |
| Search with typing mistakes, ranking, suggestions over millions of texts | Elasticsearch, OpenSearch, Meilisearch **as well** |
| "All clicks of the last two years, by country and hour" | ClickHouse, BigQuery, DuckDB **as well** |
| Several hundred thousand writes per second, always the same question | Cassandra, ScyllaDB, DynamoDB |
| The shape is different for every entry, always read as a whole | MongoDB |

Note the **as well**. For most of these, PostgreSQL stays the place where the truth is. The others get a copy.

⚠️ And each additional database costs: another backup, another update, another thing that can fail at night, and copies that differ from the original one day. Usually, PostgreSQL can do it "well enough" for a long time. Add the second one when you have **measured** that it no longer does.

## 6. What people regret (For later)

- **Choosing for a size they never reached.** Three years without transactions, for 200 visitors.
- **Choosing because of a blog article by a huge company.** They have 300 people for their database. You have you.
- **Prices per query.** Costs nothing at the start. One forgotten loop, and there's a bill. Always set up a spending alert.
- **Big reports on the same database as the shop.** On Monday morning, the boss opens the statistics, and nobody can order. Run reports on a copy.
- **No way back.** Changing the database later costs months. If SQL is only in [one layer](../../Express/16-database-to-express/02-routes-controllers-models.md) of your code, it costs less.

## Cheat sheet

```
one app, one device      SQLite
everything else          PostgreSQL, unless you can name a reason

ask: read together? connected? rules? read/write? how much? who looks after it?
calculate: per day / 86,400, × 10 for peaks
second database: only as well, only after measuring
```

---

[← 02. SQL and NoSQL](./02-sql-vs-nosql.md) · [14 index](./README.md) · **Next:** [04. ORMs](./04-orm-odm-concept.md) →
