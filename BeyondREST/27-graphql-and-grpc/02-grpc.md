# 02. gRPC

> Calling another service as if it were a function in your own program, whatever language it's written in.

> **Verification:** output from [`examples/`](./examples/): a server in Python 3.14, and a client in Node 26.

## One file, two languages

Both sides share this:

```proto
service Shop {
  rpc GetPrice (PriceRequest) returns (Price);
  rpc FollowOrder (OrderRequest) returns (stream OrderUpdate);
}

message Price {
  string product = 1;
  int32 cents = 2;
}
```

The server is in Python, and the client is in Node:

```
tea        {"product":"tea","cents":350}
soup       NOT_FOUND: no product called 'soup' (after 0 s)
slow       DEADLINE_EXCEEDED: … (after 0.5 s)
order 81   packed · on its way · delivered · end
```

From the `.proto` file, tools make the client, the server's outline and the types, for about a dozen languages. Nobody writes `fetch` or guesses field names.

## Small messages

```
JSON       43 bytes  {"name":"tea","cents":350,"currency":"EUR"}
protobuf   13 bytes  0a 03 74 65 61 10 de 02 1a 03 45 55 52
```

The names aren't sent. Only the **numbers** from the `.proto` file are. That makes it small and quick to read, and it means that you can't read it without the file.

Is it faster? Yes, but for most APIs the time goes into the database, not the JSON. It matters when services exchange thousands of messages a second.

## The numbers are the contract

Since only numbers are sent, changing them is dangerous. A new program talks to an old one:

```
a field was added:        the old program reads  name: "tea", cents: 350
                          and it passes the rest on: name: "tea", cents: 350, currency: "EUR"
the numbers were changed: the old program reads  name: "tea", cents: 7  ← stock, read as a price
```

Adding a field with a **new** number is safe. The old program doesn't know it, and even passes it along.

In the last line, somebody "tidied up" the numbers. **No error, no warning. Tea now costs 7 cents**, because 7 were in stock.

The rules:

- **Never change a number, and never use one again.**
- When you remove a field, reserve it: `reserved 2; reserved "cents";`
- Don't change a type.
- Renaming is fine for the messages, since names aren't sent. It does break code, and anything that uses the JSON form.
- Let a tool check it in CI: `buf breaking`.

### Zero or nothing?

```
a price of 0 looks like:    'name: "tea"'  ← the same as no price at all
```

By default, a zero, an empty text and `false` aren't sent. So the receiver can't tell "free" from "forgotten". Write `optional int32 cents = 2;` when the difference matters. For money, it does.

## Deadlines are built in

```js
getPrice({ product: 'slow' }, metadata, { deadline: Date.now() + 500 })
```

```
slow       DEADLINE_EXCEEDED: … (after 0.5 s)
```

The deadline **travels with the call**. If service A gives B half a second, B knows how much is left when it calls C. It's what [the note on timeouts](../../Production/25-reliability/01-timeouts.md) recommends, and here you get it for free. But there's **no default**: without one, it waits forever. Always set it.

## Four kinds of call

| Kind | Example |
|---|---|
| one question, one answer | get a price |
| one question, many answers | follow an order |
| many questions, one answer | upload in pieces |
| many both ways | live voice to text |

## Things to know before you start

- **Browsers can't use it directly.** They need gRPC-Web and a proxy, or **Connect**, which speaks both.
- **Load balancers may not balance.** gRPC keeps one HTTP/2 connection open and sends everything through it. A simple balancer picks a server once **per connection**, so one server gets it all. You need one that understands HTTP/2, or balancing in the client.
- **It has its own status codes:** `NOT_FOUND`, `INVALID_ARGUMENT`, `UNAVAILABLE` and so on. Only retry `UNAVAILABLE`, unless you're sure the call can be repeated.
- **4 MB is the usual limit** for a received message. Use a stream for more.
- **curl won't help you.** Use `grpcurl` or Postman.
- **The example has no encryption**, which is fine on one machine. Between real services, use TLS on both sides (mTLS).

## Cheat sheet

```
.proto        one contract, code for every language
numbers       never change, never reuse, reserve the old ones
zero          = missing, unless "optional"
deadline      always set one; it travels along
browsers      gRPC-Web or Connect
balancing     must understand HTTP/2
```

---

[← 01. GraphQL](./01-graphql.md) · [27 index](./README.md) · **Next:** [03. Which one?](./03-which-one.md) →
