# 27. GraphQL and gRPC

> REST is the default for good reasons. These two solve real problems it has, and each brings some of its own.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [GraphQL](./01-graphql.md) | the client chooses the fields: what that gives you, and what it costs |
| 02 | [gRPC](./02-grpc.md) | small and fast calls between services, with a contract both sides share |
| 03 | [Which one?](./03-which-one.md) | an honest comparison, with REST, events and the rest |

## Try it

In [`examples/`](./examples/):

```bash
npm install
node graphql.mjs

python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python versions.py                  # message sizes, and changing them safely
.venv/bin/python server.py                    # a gRPC server in Python: leave it running
node client.mjs 127.0.0.1:50051               # a client in Node.js, in a second terminal
```

> **Verification:** all output in this topic came from these files, on Node 26 and Python 3.14.

---

[← Beyond REST](../README.md) · **Next:** [01. GraphQL](./01-graphql.md) →
