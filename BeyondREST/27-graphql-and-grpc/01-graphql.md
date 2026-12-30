# 01. GraphQL

> With REST, the server decides what's on the plate. With GraphQL, the client orders from a menu.

> **Verification:** output from [`examples/graphql.mjs`](./examples/graphql.mjs) on Node 26, with a SQLite database in memory.

## The problem it solves

A phone shows a book title and the author's name. With REST:

```
GET /books/7          → 30 fields, needs 1
GET /authors/8        → 25 fields, needs 1, and a second trip
```

Too much data, and too many trips. You could make a special route for that screen. Then the tablet needs another, and the watch a third.

With GraphQL there's one address, and the question describes the answer:

```graphql
{ book(id: 7) { title author { name } } }
```

```json
{"book":{"title":"book 7","author":{"name":"author 8"}}}
```

Facebook built it for exactly this: many apps, many teams, and slow phones.

## The schema

Everything that can be asked is written down, with types:

```graphql
type Author { id: ID!, name: String!, books: [Book!]! }
type Book   { id: ID!, title: String!, cents: Int!, author: Author! }
type Query  { books(first: Int = 50): [Book!]!, book(id: ID!): Book }
```

`!` means "never null". Tools read this schema, so editors complete your queries, TypeScript types can be generated, and mistakes come back with help:

```
a field that does not exist: Cannot query field "titel" on type "Book". Did you mean "title"?
```

There are three kinds of operation: **query** reads, **mutation** changes, and **subscription** listens. On the server, a function called a **resolver** fetches each field.

## Problem 1: a query for every book

```
fifty books, each with its author
   one query per book: 51 database queries
   with a loader:      2 database queries
```

The resolver for `author` runs once for each book, and knows nothing about the others. This is the N+1 problem, and in GraphQL it isn't an accident. **It's what happens unless you do something.**

A **loader** waits a tiny moment, collects all the ids that were asked for, and fetches them together: `WHERE id IN (…)`. Use the `dataloader` package, or the one for your language. Create a new one **for each request**, or one user may see what was loaded for another.

## Problem 2: a very expensive question

Authors have books, books have authors, and so on:

```
 18 characters →       602 bytes, 17 ms
 38 characters →     4,116 bytes, 67 ms
 58 characters →    21,686 bytes, 293 ms
```

Twenty more characters, five times the work, every time. That was with fifty books. Anyone can write a short question that keeps your database busy for minutes, and counting **requests** doesn't help, because it's just one.

```
with a depth limit of 4: allowed, allowed, refused before running
```

What you can do:

- **Only accept known questions.** If you write all the clients yourself, register their queries when you build them and refuse everything else ("persisted queries" or "trusted documents"). This is by far the strongest.
- For public APIs: limit the depth, **count the cost** (each field has a price, and lists multiply it), and set a time limit. GitHub and Shopify do this.
- Always limit lists: `Math.min(first, 100)`.

## Problem 3: who may see what

With REST, you check permission per route. Here there are no routes. `salary` can be reached through `employee`, `team.members`, `project.owner` and paths you've never thought of.

So check **where the data is loaded**, in the service layer, not in one resolver. Then it doesn't matter how somebody got there.

## Other things that surprise people

- **Errors come with status 200.** Part of an answer can be fine and part can fail: `{"data": {…}, "errors": […]}`. Your monitoring sees only happy 200s unless you look inside.
- **HTTP caching doesn't work by itself**, since everything is a `POST` to one address. Clients such as Apollo and Relay bring their own cache.
- **"Method not allowed", "not found" and so on** have no agreed form. Put expected problems in the schema: `union Result = Order | OutOfStock`.
- **Uploading files** isn't part of it. Use [a signed link](../26-realtime-webhooks-uploads/04-file-uploads.md).
- **No versions.** You add fields, mark old ones `@deprecated`, and watch who still uses them. That's a strength.
- **Turn off the schema explorer in production?** It hides little. The other protections matter more.

## Libraries

| Language | Look at |
|---|---|
| Node.js | GraphQL Yoga, Apollo Server, Pothos for building schemas |
| Python | Strawberry |
| Go | gqlgen |
| Java | Spring for GraphQL, Netflix DGS |
| C# | Hot Chocolate |

## Cheat sheet

```
good at       many different clients, screens that combine a lot
N+1           normal here: a loader for every relation, new for each request
big questions known queries only, or depth + cost + time limits
permission    where data is loaded, never per path
errors        200 with "errors": look inside
```

---

[27 index](./README.md) · **Next:** [02. gRPC](./02-grpc.md) →
