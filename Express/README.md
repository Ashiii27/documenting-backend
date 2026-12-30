# Express

> You've built a server with nothing but Node. It worked, and it was a lot of work: splitting addresses, collecting bodies, thinking of every mistake. Express does this part for you, so that you can take care of your own problem.

## Topics

| # | Topic | The question behind it |
|---|---|---|
| 10 | [Routing](./10-routing/) | which code answers which address? |
| 11 | [Middleware](./11-middleware/) | what should happen before and after it, every time? |
| 12 | [Designing an API](./12-restful-api-design/) | how do I build something that others understand without asking? |
| 13 | [Calling and debugging it](./13-calling-and-debugging-your-api/) | why doesn't it work? |
| 16 | [Connecting a database](./16-database-to-express/) | where does which code belong? (After [the databases](../Database/)) |

After topic 13, have a look at [one API in five languages](../Languages/18-one-api-five-languages/). You'll notice how much is the same everywhere.

## What Express is

```mermaid
flowchart LR
  c["request"] --> h["node:http<br/>reads bytes"] --> m["middleware<br/>body, login"] --> r["routing<br/>who's it for?"] --> y["<b>your code</b>"]
  class y good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
```

It gives you addresses with placeholders (`/users/:id`), read bodies, a chain of steps, and short commands for answers.

It does **not** give you: a database, login, checked input, settings, tests. You choose these yourself. That's freedom, and it's the reason why no two Express projects look the same. In Spring, ASP.NET or Django, more has been decided for you.

## ⚠️ Express 5 isn't Express 4

If you copy something from an older tutorial, it may not even start:

| | Express 4 | Express 5 |
|---|---|---|
| Everything below an address | `/files/*` | `/files/*path` |
| Optional part | `/tasks/:id?` | `/tasks{/:id}` |
| Only digits | `/tasks/:id(\\d+)` | gone. Check it in your code |
| No body sent | `req.body` is `{}` | `req.body` is `undefined` |
| `?filter[name]=x` | an object | a key called `"filter[name]"` |
| Changing `req.query` | works | throws an error |
| Error in an `async` function | the request hangs | goes to your [error handler](./11-middleware/07-error-handling-middleware.md) |
| Port is taken | the program crashes | your `listen` function is called **with the error** |

The first three stop the program at the start, with a message like `Missing parameter name at index 8: /files/*`. The others are quiet. The last one is the sneakiest: [note 10/06](./10-routing/06-express-router.md#4-the-start-that-lies).

## Is Express still a good choice?

For learning: yes. It's small, it's everywhere, and what you learn here is true for all others. For a new project, also look at **Fastify** (checks input and is faster) and **Hono** (small, also runs at the edge). NestJS gives you a fixed structure, like Spring. The knowledge from topics 10 to 13 works in all of them.

---

[← Roadmap](../ROADMAP.md) · [Start page](../README.md) · **Next:** [10. Routing](./10-routing/) →
