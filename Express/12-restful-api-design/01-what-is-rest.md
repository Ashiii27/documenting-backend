# What is REST?

> In a job interview: "What's REST?" Many answer: "JSON over HTTP." That's about like: "Cooking is when something's hot."

## 1. Things, not commands

There are two ways to look at an API:

```
POST /createTask            GET    /tasks
POST /getTaskById           POST   /tasks
POST /deleteTask            DELETE /tasks/7
      commands                    things
```

On the left, each command has to be learned. On the right, there are **things** (called "resources") with an address, and always the same few methods for them.

What do you get from that? All the machines between you and the client understand it. A cache knows that it may keep the answer to a `GET`. A proxy knows that it may repeat a `DELETE`, but not a `POST`. Your log shows at once what was only read. With `POST /getTaskById`, nobody knows anything.

## 2. The server doesn't remember you

This is the part with the largest consequences. It's called **stateless**: each request brings along everything that's needed to answer it. Who are you? What do you want? Nothing like "the same as before, please".

```js
const loggedIn = new Map();                 // ❌ in the memory of this one process
```

Why is that a problem? As soon as you have two servers, or restart one:

```mermaid
flowchart LR
  subgraph bad["remembered in one server"]
    direction LR
    u1["log in"] --> s1["server 1<br/>knows Ada"]
    u2["next request"] --> s2["server 2<br/>who are you?"]
  end
  subgraph good["remembered outside"]
    direction LR
    v1["any request<br/>+ cookie or token"] --> t1["any server"] --> db[("Redis or<br/>database")]
  end
  class s2 no
  class t1 yes
  classDef yes fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef no fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

⚠️ A widespread mistake: "Stateless means no sessions, so I need JWT." No. You can have [sessions](../../Security/19-authentication-and-authorization/02-sessions-and-tokens.md), as long as they aren't in the memory of **one server**, but in Redis or the database. Of course your system remembers something. Only the single server doesn't.

The nice result: any server can be thrown away and replaced at any time. All of [cloud and Kubernetes](../../Operations/30-cloud-and-kubernetes/) is built on this.

## 3. Thing and picture

What you send isn't the thing itself. It's a **picture** of it. In the database, a task has 14 columns. In the API, five of them, with other names. That's not laziness, but protection: you can rebuild your database without anyone noticing.

```js
res.json(row);                                          // ❌ everything, also password_hash
res.json({ id: row.id, title: row.title });             // ✅ what you've decided on
```

If you add a column `internal_note` next year, the first line publishes it.

## 4. How much REST do you need?

| Level | |
|---|---|
| 0 | one address, everything with `POST` |
| 1 | an address for each thing |
| **2** | **+ methods and status codes with their real meaning** |
| 3 | + links in each answer that say what's possible next |

Nearly everything that's called "REST" is level 2, and that's good enough. From level 3, one thing is worth taking: a ready-made link to the next page. (If somebody insists that only level 3 is "real" REST: according to the inventor, they're right. Be friendly, and carry on.)

## 5. When it doesn't fit

| | Better |
|---|---|
| "tell me as soon as something changes" | [SSE, WebSocket, webhooks](../../BeyondREST/26-realtime-webhooks-uploads/) |
| services among themselves, very many small calls | [gRPC](../../BeyondREST/27-graphql-and-grpc/) |
| many apps, each wants other fields | [GraphQL](../../BeyondREST/27-graphql-and-grpc/) |
| "calculate this" | simply `POST /calculations`. No drama |

## Cheat sheet

```
things with addresses, few methods, always the same ones
stateless          no memory in one single server
                   sessions in Redis are fine
picture            choose the fields, never send the whole row
level 2            is enough
```

---

[← 12 index](./README.md) · **Next:** [02. Naming things](./02-resource-naming-conventions.md) →
