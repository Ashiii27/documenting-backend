# 04. Where Languages Disagree

> All five versions pass the same test. Send them something the contract doesn't mention, and
> they start giving different answers.

> **Verification:** every cell in the first table was captured by sending the same request to all
> five versions in this folder. Changing a framework's settings can change these results.

## The same request, five answers

| Request | Node (Express) | Python (FastAPI) | Go | Java (Spring) | C# (ASP.NET) |
|---|---|---|---|---|---|
| `DELETE /books` (no such method) | 404 | **405** | 404 | **405** | 404 |
| `GET /books/` (extra slash) | works | 307 redirect | 404 | 404 | works |
| `GET /BOOKS` | works | 404 | 404 | 404 | works |
| A form where JSON was expected | 422 | 422 | 400 | **415** | 400 |
| `{"TITLE": "x", …}` | refused | refused | **accepted** | refused | **accepted** |
| `"pages": 1.0` | accepted | refused | refused | refused | refused |
| `?limit=1&limit=2` | 400 | uses 2 | uses 1 | uses 1 | 400 |
| `/books/99999999999999999999` | 400 | 404 | 400 | 400 | 400 |
| The same key twice in the JSON | last wins | last wins | last wins | last wins | last wins |
| An extra field nobody asked for | ignored | ignored | ignored | ignored | ignored |

None of these is a bug by itself. They become bugs when a client depends on one of them and
you then move the service to another language. **If a behaviour matters, put it in the contract
test.**

Two cells are down to how these versions were written. Go and C# can answer 405 on their own, but
the "unknown URL" route we added catches the request first.

## When a disagreement becomes a security hole

Look at the `TITLE` row again, and imagine two services in a line:

```
client ──► gateway (Node) ──► accounts service (Go)
           checks "role"       reads "role"
```

An attacker sends `{"ROLE": "admin"}`. The gateway looks for `role`, doesn't find it, and lets
the request through. Go's JSON reader ignores upper and lower case, so it treats `ROLE` as `role`
and accepts it.

The repeated `limit` works the same way. If the first service checks one value and the second uses
the other, the check was pointless. This is called **parameter pollution**.

The defence is simple: after checking a request, pass on the **cleaned values you checked**, and
never the original text.

## Big numbers lose digits

Send `{"id": 9007199254740993}` and read it back:

```
node       9007199254740992      ← wrong
python     9007199254740993
go map     9007199254740992      ← wrong
go struct  9007199254740993
```

JavaScript keeps every number as a 64-bit float, which is exact only up to 9,007,199,254,740,991.
After that it rounds without a word. Go does the same if you read JSON into a loose `map`, and gets
it right with a typed struct.

This has bitten real products: Twitter's post ids outgrew JavaScript numbers, so its API added an
`id_str` field with the same id as text. **Send large ids as strings.**

## Traps to know in each language

**Node.js**

- A slow calculation stops **every** request, not only the one that asked for it.
- A forgotten `await` gives you `{}`, or an error nobody catches.
- `[10, 9, 1].sort()` gives `[1, 10, 9]`, because it sorts as text unless you pass a function.

**Python**

- Calling something slow and ordinary, such as `requests.get`, inside `async def` freezes every
  other request. Use an async library, or a plain `def` route.
- `def add(item, items=[])` shares one list between every call.
- One process mostly uses one CPU core, so you run several workers. They don't share memory, so
  the books in this example would differ from worker to worker.

**Go**

- An empty list declared with `var` becomes `null` in JSON.
- If you ignore a returned `err`, nothing tells you.
- Forgetting `res.Body.Close()` slowly uses up your connections.
- A goroutine that waits forever is never cleaned up.

**Java**

- `==` on text compares whether it's the same object, not the same letters. Use `.equals()`.
- `int` can't be missing. Use `Integer` when it can.
- Spring shares one controller between all requests, so a field on it is shared data.

**C#**

- Calling `.Result` or `.Wait()` on async work can freeze the app under load. Use `await` all the
  way up.
- `async void` errors can't be caught, and they can end the program.
- A LINQ query runs when it's read, not where it's written, and it runs again every time it's
  read.

## What to do about it

1. **Decide**, even if your decision is "we don't care".
2. **Write it in the contract test**, so the next version agrees with this one.
3. **Be strict from the start.** Allowing something later is easy. Refusing something people
   already rely on breaks them.

That third point has a name, **Hyrum's Law**: with enough users, every behaviour you can observe
will be relied on by somebody, whatever your documentation says.

## Exercise

Pick two versions and send both a request that isn't in the table. Some ideas: an empty body, a
title 10,000 letters long, an emoji as the author, `limit=+5`, or a `Content-Type` header with a
typo. Find one more disagreement, decide which answer is right, and add it to
`contract_test.py`.

---

[← 03. The last ticket](./03-the-last-ticket.md) · [18 index](./README.md) · **Next:** [05. Choosing a language](./05-choosing-a-language.md) →
