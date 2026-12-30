# API versioning (`/api/v1/...`)

> You rename `name` to `title`. Much nicer. One minute later, the app crashes on 40,000 phones. An update for them takes three weeks. If people install it at all.

## 1. What breaks something?

You can change your own website together with the API. You can't change other people's programs, or apps on phones. So the question is always: **does a client that knows nothing about it carry on working?**

| Harmless | Breaks something |
|---|---|
| a new address | removing or renaming one |
| a new field in the answer | removing, renaming, or another type (`7` → `"7"`) |
| a new field in the request that **may** be there | one that **must** be there |
| | a stricter check (title at most 100 instead of 200) |
| | another status code, another `code` |
| | another order, if nobody told them that they mustn't rely on it |

And two that look harmless:

- **A new value.** So far, there was `open` and `done`. Now there's `waiting`. An app with `if (open) … else if (done) …` shows nothing any more. Write into your documentation from the start: "there may be new values."
- **`null` where there was always something.** `task.user.name` crashes.

With many users, somebody relies on **everything** that you do, even on mistakes. There's a name for that: Hyrum's law.

## 2. The best version is none

Most changes can be made without a new version, if you do it in small steps:

```mermaid
flowchart LR
  a["send both<br/>name + title"] --> b["ask everyone<br/>to use title"] --> c["watch: who still<br/>uses name?"] --> d["nobody?<br/>remove name"]
```

It's the same recipe as for [databases](../../Database/22-databases-in-depth/05-changing-tables-safely.md): add first, change over, then remove. It's never "all at once".

## 3. If it has to be one

| | | |
|---|---|---|
| **in the address** | `/v2/tasks` | easy to see, to test, to log. **My recommendation** |
| in a header | `Accept: application/vnd.shop.v2+json` | cleaner on paper. Easily forgotten |
| by date | `Stripe-Version: 2026-10-01` | excellent for large companies, a lot of work |

Write `/v1` into the address **from the first day on**. It costs nothing, and later you'll be glad.

⚠️ Not `v1.2`. For clients, there's only "still works" and "doesn't work any more". Harmless changes come without a number.

## 4. Two versions, one program

Don't copy everything! Inside, there's only one kind of task. Only the **picture** is different:

```js
const v1 = ({ id, title, done }) => ({ id, title, done });
const v2 = ({ id, title, done }) => ({ id, title, state: done ? 'done' : 'open' });

app.use('/v1/tasks', taskRoutes(store, v1));
app.use('/v2/tasks', taskRoutes(store, v2));
```

```console
$ curl http://localhost:3000/v1/tasks/1
{"id":1,"title":"buy tea","done":false,…}
$ curl http://localhost:3000/v2/tasks/1
{"id":1,"title":"buy tea","state":"open",…}
```

If you copy the whole folder, you have to repair each mistake twice. And one day, you'll forget one, usually the security hole.

## 5. Saying goodbye

Old versions don't go away by themselves. What helps:

```
Deprecation: @1798761600
Sunset: Thu, 01 Jul 2027 00:00:00 GMT
Link: </v2/tasks>; rel="successor-version"
```

"Outdated since, gone on, and here's the new one." (`Deprecation` takes a date with an `@`, in seconds since 1970: RFC 9745. In many tutorials it says `true`, which is from an old draft.)

Headers alone are read by nobody, though. So:

1. **Count who's still using it.** With name: "customer 12, 3,000 requests a day". Without that you're only guessing.
2. Write to exactly these people.
3. Switch it off for an hour, as a rehearsal, with a warning in advance. The ones who haven't read your mails will call now.
4. Then `410 Gone`, with a sentence saying where to go.

Allow for months, for phone apps rather a year. And for the app: build in from the beginning that it can say "please update".

## 6. Do I need this?

| Who uses the API? | |
|---|---|
| only my own website, delivered together with it | hardly. But: while you deploy, old pages are still open in the browsers! For some minutes, both must work |
| my app on phones | yes |
| other companies | yes, and with a contract |

## Cheat sheet

```
harmless          new addresses, new optional fields
breaks            remove, rename, other type, stricter, new required fields
new values too    announce it from the beginning
first try         both side by side, change over, remove
/v1 in the address from day one
one program, two pictures
Deprecation: @seconds, Sunset: date, Link
count who still uses it, then write to them
```

---

[← 04. Status codes](./04-proper-status-codes.md) · [12 index](./README.md) · **Next:** [06. A complete API](./06-building-a-complete-crud-api.md) →
