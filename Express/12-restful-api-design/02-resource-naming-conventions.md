# Resource naming conventions

> `/getAllTasks`, `/task/7`, `/users/7/task_list`, `/Tasks/done`. All in the same API. Each new address has to be looked up.

## 1. The rules, short

| | Good | Not good |
|---|---|---|
| names, not commands | `/tasks` | `/getTasks` |
| always the plural | `/tasks/7` | `/task/7` |
| small letters, with `-` | `/shopping-lists` | `/shoppingLists`, `/Shopping_Lists` |
| no ending | `/tasks/7` | `/tasks/7.json` |
| no slash at the end | `/tasks` | `/tasks/` |

Is `/tasks` better than `/task`? You could argue about it for hours. **It's more important that it's the same everywhere.** Look at what's there already, and do it like that.

For names in JSON, it's the same: `createdAt` or `created_at`, but not both.

## 2. What belongs together

```
/users/7/tasks              the tasks of user 7
/tasks/42                   one task
```

One level is good. More than that gets heavy:

```
/companies/3/teams/9/users/7/tasks/42          ❌
```

If task 42 has a number of its own, `/tasks/42` is enough. In addition, you'd have to check whether user 7 is really in team 9, and team 9 in company 3. And if you forget one of these checks, it's a security hole.

⚠️ With `/users/7/tasks`, always ask: may **this** person see the tasks of user 7? Many APIs therefore have `/me/tasks`, or simply `/tasks` for "mine". Then nobody can enter a foreign number.

## 3. Things that aren't things

"Cancel the order." "Send the invoice again." Which method is that? Three ways, and all are fine:

| | Example | Good if |
|---|---|---|
| change a field | `PATCH /orders/7` `{"state": "cancelled"}` | it's really only a field |
| make a thing out of it | `POST /orders/7/refunds` | you want to look at it later: when, who, how much? |
| a command, as an exception | `POST /orders/7/cancel` | much happens, and neither of the others fits |

The second is often the best discovery. A refund **is** a thing: with an amount, a date, a reason. And you can ask for the list of them with `GET`.

With the first one, be careful that not everything's allowed: from "delivered" back to "open"? The [rules](../16-database-to-express/03-service-layer.md) for that belong in one place.

## 4. Lists

```
GET /tasks?done=false&sort=-createdAt&limit=20
```

- **Filter, sorting, pages** go after the question mark. Not `/tasks/done`.
- A minus before the name means "backwards". That's widespread.
- **Always an upper limit**, even if nobody has asked for one. My example has 20 by default, and 100 at most.
- Unknown filters → 400. [Why](../10-routing/03-query-strings.md).

And always answer with an **object**, not with a bare list:

```json
{ "items": [ … ], "next": "/v1/tasks?limit=20&after=42" }
```

With `[ … ]` at the top, there's no place for "next page", and adding it later breaks every client.

## 5. Pages, but the right way

This is where it's decided whether your list will still work with a million entries. Newest first, three per page. While you're reading page 1, somebody adds a task ([`pages.mjs`](./examples/pages.mjs)):

```
page 1:              [ 6, 5, 4 ]
page 2 with offset:  [ 4, 3, 2 ]        ← 4 again!
page 2 with "after": [ 3, 2, 1 ]
```

```mermaid
flowchart LR
  subgraph o["offset: skip the first three"]
    direction LR
    a7["7 new"] ~~~ a6["6"] ~~~ a5["5"] --> a4["4<br/>again"] --> a3["3"] --> a2["2"]
  end
  subgraph c["after: everything behind 4"]
    direction LR
    b4["4<br/>the last one"] --> b3["3"] --> b2["2"] --> b1["1"]
  end
  class a4 bad
  class b3,b2,b1 good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

| | `?page=5000` or `offset` | `?after=8812` ("cursor") |
|---|---|---|
| something new comes in | an entry twice, or one missing | right |
| page 5,000 | slow: 100,000 rows are counted off first | as fast as page 1 |
| "jump to page 17" | possible | not possible |
| in SQL | `OFFSET 100000 LIMIT 20` | `WHERE id < 8812 ORDER BY id DESC LIMIT 20` |

For lists that grow, take `after`. For a small table in the admin area with page numbers, `offset` is fine.

If you sort by something that can occur twice (a date), add the `id`: `ORDER BY created_at DESC, id DESC`. Otherwise, entries with the same time get lost between two pages.

**How do you know whether there's more?** Fetch 21 and show 20. If there were 21, there's a next page. It's much cheaper than `SELECT count(*)` for each page.

## 6. Which number does a thing get?

| | |
|---|---|
| `7` | short. But anyone can see how many customers you have, and try out 8, 9, 10 |
| a random UUID | can't be guessed. Long, and random order makes databases slower |
| **UUID version 7** | can't be guessed in practice, and sorted by time. Good for new projects |

⚠️ An id that can't be guessed doesn't replace the question "may this person do that?". Ids end up in links, in logs, in screenshots.

## Cheat sheet

```
/tasks, /tasks/7, /users/7/tasks         plural, small, one level
actions                                  field, thing of its own, or POST …/cancel
{ "items": […], "next": "…" }            never a bare list
after instead of offset                  fetch one more than you show
ORDER BY created_at DESC, id DESC        always something unique at the end
the same everywhere                      beats "right"
```

---

[← 01. What is REST?](./01-what-is-rest.md) · [12 index](./README.md) · **Next:** [03. Create, read, update, delete](./03-crud-mapped-to-http-methods.md) →
