# 01. MVC Pattern

> "Where do I put this?" If you ask yourself that ten times a day, your project has no structure. If everybody in the team gives a different answer, it has several.

## 1. Three jobs

MVC is from 1979, and it means: don't mix three things.

| | Job | In a restaurant |
|---|---|---|
| **M**odel | the data and the rules | the kitchen |
| **V**iew | how it looks from outside | how it's arranged on the plate |
| **C**ontroller | takes the request, passes it on, brings the answer | the waiter |

The waiter doesn't cook. The kitchen doesn't talk to guests. That's why you can exchange the kitchen without the guests noticing.

## 2. What's the "view" in an API?

There isn't a web page. So many leave out the V, and write:

```js
res.json(row);
```

Now your guests see what the kitchen looks like. In our library, the table `members` has a column `internal_note` ("always late"). The repository loads it with everything else. With `res.json(row)`, Ada reads what we think of her.

The view of an API is **one small function**:

```js
const show = (loan) => ({
  id: loan.id,
  bookId: loan.book_id,
  dueOn: loan.due_on,
  returnedAt: loan.returned_at,
});
```

- New columns stay inside, unless you add them **on purpose**.
- `due_on` becomes `dueOn`. The database can be called what it likes.
- You can rebuild your tables, and nobody outside notices.

A test makes sure of it:

```js
assert.ok(!JSON.stringify(seen.body).includes('secret'), 'internal_note must stay inside');
```

I tried replacing `show(…)` with the bare row. The test turned red at once.

## 3. Fat and thin

In small projects, everything ends up in the controller, because that's where you start:

```mermaid
flowchart LR
  subgraph f["fat controller"]
    a["HTTP + checks +<br/>rules + SQL + answer"]
  end
  subgraph t["thin controller"]
    b["HTTP"] --> c["rules"] --> d["SQL"]
  end
  class a bad
  class c good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

What's wrong with it? Three questions show it:

1. Can you borrow a book **without HTTP**, for example from a nightly job or a command?
2. Can you test the rule "at most three books" **without a database**?
3. If a rule changes, do you have to change it in **one** place?

With a fat controller, it's three times "no".

The opposite is just as widespread: all of it in the model, with 2,000 lines in `User.js`. That's why most projects take a fourth part for the rules: the [service](./03-service-layer.md).

## 4. When is it too much?

A small tool with four routes and no rules needs no layers. One file is fine, really. Take it apart when one of these happens:

- you copy a rule for the second time
- you'd like to test something, and need a whole server for it
- two people keep getting in each other's way in the same file

What you should do **from the first day on**: check the input, and choose the fields of the answer. Both are about safety, not about beauty.

## In your language

| | Controller | Rules | Data |
|---|---|---|---|
| Express | routes, by hand | `service`, by hand | repository, Prisma, Mongoose |
| NestJS, Spring | `@RestController` | `@Service` | `@Repository` |
| ASP.NET | controller or `MapGet` | a class, injected | Entity Framework |
| Django | view (!) | often in the model | model |
| Rails | controller | model | model |
| Go | handler | package, for example `loans` | a struct with `*sql.DB` in it |

⚠️ In Django, the "view" is what others call a controller. The V is called "template" there. If somebody talks about views, ask which framework they come from.

## Cheat sheet

```
Model        data and rules
View         a function that chooses the fields
Controller   HTTP in, HTTP out
never res.json(row)
can I use it without HTTP? test it without a database?
small and without rules: one file is fine
```

---

[← 16 index](./README.md) · **Next:** [02. Routes, controllers, models](./02-routes-controllers-models.md) →
