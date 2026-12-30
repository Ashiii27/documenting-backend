# 03. Which One?

> The best API style is the one your callers can use without phoning you.

> **Verification:** this note is a judgement based on the notes before it. Nothing new was run.

## Side by side

| | REST | GraphQL | gRPC |
|---|---|---|---|
| Think of it as | things with addresses | a menu to order from | functions far away |
| Best for | public APIs, most products | many different screens | between your own services |
| Contract | OpenAPI, if you write it | always, the schema | always, the `.proto` |
| Try it with | curl, a browser | a special page | special tools |
| Caching | HTTP, CDN, for free | in the client | do it yourself |
| Browser | yes | yes | needs help |
| Typical trap | too many trips | N+1, expensive questions | changed numbers, balancing |
| New people learn it in | an afternoon | a week | a week |

## Choosing

```
Do other companies use it?                          REST
One website and one backend?                        REST
Many apps showing very different views?             GraphQL is worth a look
Your own services, talking a lot, in many languages? gRPC
The server has news for the browser?                SSE, or WebSocket if both talk
Another company should hear when something happens?  webhooks
Your own services should hear about it?             events through a queue or log
The work takes a minute?                            202 + a job
```

If nothing pushes you away from REST, stay there. Every developer, tool, proxy and firewall already understands it.

**You can mix them.** A common arrangement is REST or GraphQL on the outside, gRPC between services, and events for things that have happened. What you shouldn't do is offer the same thing in three styles because nobody could decide.

## Two more names

**tRPC** gives you functions with types between a TypeScript frontend and a TypeScript backend, with no schema to write. Excellent if both are yours and will stay TypeScript. Not for the public.

**Backend for frontend (BFF)** is a small backend for one app, which collects from other services exactly what its screens need. It solves the same problem as GraphQL without GraphQL.

## Practice

For each of these, choose a style and name **one thing you give up**. Then open the answers.

1. A weather service sells its data to thousands of companies.
2. A shop shows "your parcel is 3 stops away" on a map.
3. A fraud service has to approve each payment within 50 ms.
4. A bookkeeping program wants to know when an invoice in your system is paid.
5. A company has a website, two phone apps, a TV app and a watch app, all quite different.

<details>
<summary>Answers</summary>

1. **REST.** Everyone can use it, and a CDN can cache it. You give up: some callers get more data than they need.
2. **SSE**, or polling every few seconds. The news goes one way. You give up: the client can't answer over the same line.
3. **gRPC**, with a deadline of 50 ms. And decide what happens when it doesn't answer: approve or refuse? You give up: easy testing with curl.
4. **Webhooks**, signed, with retries. You give up: certainty about when it arrives. Offer a normal route as well, so they can compare.
5. **GraphQL**, or a small backend for each app. You give up: simple caching, and now you have to control the cost of questions.

Other answers can be right too. In an interview, the **reason** and the **cost** count more than the choice.

</details>

## Cheat sheet

```
default              REST
many kinds of screen GraphQL, or a BFF
service to service   gRPC
server has news      SSE → WebSocket
other companies      REST in, webhooks out
always say           what the choice costs you
```

---

[← 02. gRPC](./02-grpc.md) · [27 index](./README.md)
