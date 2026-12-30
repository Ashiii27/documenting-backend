# Proper status codes for each operation

> Your monitoring says: everything green, 100% `200 OK`. Meanwhile, nobody has been able to pay for an hour. Each answer was `200 {"success": false}`.

## 1. The first digit is the message

| | Means | What does a client do? |
|---|---|---|
| **2**xx | it worked | carry on |
| **3**xx | look somewhere else, or: you have it already | follow |
| **4**xx | **you** made a mistake | don't repeat it, correct it |
| **5**xx | **we** made a mistake | wait a moment, try again |

Machines act on this. Load balancers take a server with many 5xx out of service. Clients repeat a 503, but not a 400. Your alarm counts 5xx. **If you put the error only into the body, all of them are blind.**

It also works the other way round: if you answer 500 for a typing mistake of the client, you'll be woken up at night because somebody mistyped something.

## 2. Which one?

```mermaid
flowchart TB
  a{{"readable?"}} -->|"no"| a1["400"]
  a -->|"yes"| b{{"who are you?"}}
  b -->|"unknown"| b1["401"]
  b -->|"known"| c{{"allowed?"}}
  c -->|"no"| c1["403, or 404"]
  c -->|"yes"| d{{"does it exist?"}}
  d -->|"no"| d1["404"]
  d -->|"yes"| e{{"are the<br/>values fine?"}}
  e -->|"no"| e1["422 or 400"]
  e -->|"yes"| f{{"does it fit the<br/>state of things?"}}
  f -->|"no"| f1["409"]
  f -->|"yes"| g["2xx"]
  class g good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

The ones you really need:

| | When | Example |
|---|---|---|
| `200` | worked, here's something | read, changed |
| `201` | created | with `Location` |
| `202` | accepted, will be done later | the export is being prepared |
| `204` | worked, nothing to say | deleted |
| `400` | can't make sense of it | broken JSON, `/tasks/abc` |
| `401` | I don't know who you are | no token, or it has expired |
| `403` | I know who you are, and no | |
| `404` | doesn't exist (**or: you needn't know that it exists**) | |
| `409` | doesn't fit what's there | email taken, already cancelled |
| `412` | changed since you last looked | [Ada and Bob](./03-crud-mapped-to-http-methods.md) |
| `422` | readable, but the values are wrong | title is empty |
| `429` | too many | with `Retry-After: 30` |
| `500` | our mistake | |
| `503` | not right now | maintenance, overloaded. With `Retry-After` |

`401` is called "Unauthorized", but means "not logged in". The name is a historical accident.

**400 or 422?** Both are found everywhere. My example distinguishes them: 400 if I can't read it, 422 if the values are wrong. If you prefer to use 400 for both, that's fine. Decide once.

**403 or 404** for somebody else's things? With 403, you reveal that order 42 exists. For private things, 404 is better.

## 3. An error should help

Compare:

```json
{ "error": "Invalid input" }
```

```json
{
  "status": 422,
  "code": "invalid",
  "detail": "please correct these fields",
  "fields": [
    { "name": "title", "problem": "must be a text of 1 to 200 characters" },
    { "name": "isAdmin", "problem": "is not known" }
  ]
}
```

With the second one, a website can mark the right field in red. What a good error has:

| | For whom? |
|---|---|
| `status` | machines |
| `code`: a short, fixed word | programs. **They compare this**, so never change it |
| `detail`: a sentence | people. You may improve it at any time |
| `fields`: all problems **at once** | whoever fills in a form. Not one after the other! |

⚠️ Without `code`, somebody will write `if (error.detail.includes('already taken'))`. And then you can't even correct a typing mistake in it.

There's a standard for that shape, "Problem Details" (RFC 9457), with the type `application/problem+json`. ASP.NET and Spring can do it out of the box. If you start fresh, take it.

What doesn't belong in there: SQL, file names, addresses of your servers, [messages from other libraries](../11-middleware/07-error-handling-middleware.md).

## 4. Two that are often wrong

**Login failed.** "This email doesn't exist" and "wrong password" as two different errors? Then anyone can find out who's a customer of yours. One text for both: "email or password is wrong". `401`.

**An empty list** isn't an error. `GET /tasks?done=true` with no result: `200 {"items": []}`. A 404 is for one certain thing that doesn't exist.

## In your language

| | |
|---|---|
| Express | `res.status(422).json(…)` |
| FastAPI | `raise HTTPException(422, …)`. Checks with Pydantic give 422 by themselves |
| Go | `http.Error(w, …, http.StatusUnprocessableEntity)`. ⚠️ And then `return`! |
| Spring | `ResponseEntity.status(422)`, `ProblemDetail` |
| ASP.NET | `Results.ValidationProblem(…)` gives 400 |

## Cheat sheet

```
4xx you, 5xx we. Never 200 with success: false
401 who are you?   403 no   404 doesn't exist (or: none of your business)
400 unreadable     422 wrong values     409 doesn't fit     412 changed meanwhile
429, 503           with Retry-After
{ status, code, detail, fields }        all problems at once
code never changes, detail may
empty list         200
```

---

[← 03. Create, read, update, delete](./03-crud-mapped-to-http-methods.md) · [12 index](./README.md) · **Next:** [05. Versions](./05-api-versioning.md) →
