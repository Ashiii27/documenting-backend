# 04. Sixty Backend Questions

> Don't learn the answers by heart. Cover the short answer, say your own out loud, and then compare.

> **Verification:** the short answers sum up notes in this repository. The links lead to the details, and most of those were run and measured.

Two or three sentences are enough for each, followed by one example of your own. **"It depends" is a good beginning, if you then say on what.**

## The web and HTTP

1. **What happens when you type an address?** DNS finds the server, TCP and TLS open a connection, HTTP asks, the server answers, the browser draws. [Details](../../Foundations/01-how-the-internet-works/01-what-happens-when-you-type-a-url.md)
2. **What does HTTPS protect?** Data on the way: nobody can read or change it, and you know who you're talking to. It doesn't protect against mistakes in your code. [Details](../../Foundations/01-how-the-internet-works/03-http-https-basics.md)
3. **PUT, PATCH or POST?** PUT replaces and can be repeated. PATCH changes a part. POST creates, and twice makes two. [Details](../../Express/12-restful-api-design/03-crud-mapped-to-http-methods.md)
4. **401 or 403?** 401: I don't know who you are. 403: I do, and you may not. [Details](../../Security/19-authentication-and-authorization/04-who-may-do-what.md)
5. **What makes an API good?** Predictable names, right status codes, errors in one form, pages for lists, and changes that break nobody. [Details](../../Express/12-restful-api-design/)
6. **How do you change an API without breaking clients?** Add, don't rename. Announce, measure who uses the old one, then remove it. [Details](../../Operations/28-docker-cicd-deployment/04-releasing-safely.md)
7. **What does CORS do?** It lets a browser read answers from another origin. It doesn't protect your server. [Details](../../Security/20-api-security/03-the-browsers-rules.md)
8. **Polling, SSE or WebSocket?** Every few seconds is fine: polling. News from the server: SSE. Both ways: WebSocket. [Details](../../BeyondREST/26-realtime-webhooks-uploads/01-telling-the-browser-something.md)
9. **REST, GraphQL or gRPC?** REST by default, GraphQL for many different screens, gRPC between services. [Details](../../BeyondREST/27-graphql-and-grpc/03-which-one.md)

## Databases

10. **SQL or NoSQL?** Relational unless there's a concrete reason: it has transactions, joins and constraints. [Details](../../Database/14-data-persistence-concepts/02-sql-vs-nosql.md)
11. **What's an index, and what does it cost?** A sorted copy of some columns. Reading gets faster, every write gets slower. [Details](../../Database/22-databases-in-depth/01-indexes-and-query-plans.md)
12. **This query is slow. What do you do?** `EXPLAIN ANALYZE`, then look for full scans and wrong row estimates. [Details](../../Database/22-databases-in-depth/01-indexes-and-query-plans.md)
13. **Why is page 5,000 slow?** `OFFSET` reads and throws away everything before it. Continue after the last id you saw. [Details](../../Database/22-databases-in-depth/01-indexes-and-query-plans.md)
14. **What's N+1?** One query for the list and one for each row. Use a join, or `IN`. [Details](../../BeyondREST/27-graphql-and-grpc/01-graphql.md)
15. **What does ACID mean?** All or nothing, the rules hold, transactions don't disturb each other, and what's confirmed stays. [Details](../../Database/22-databases-in-depth/02-transactions-and-isolation.md)
16. **Two requests change the same row. Who wins?** By default the last one, and the first change is lost. One statement, a lock or a version column prevents it. [Details](../../Database/22-databases-in-depth/02-transactions-and-isolation.md)
17. **What's a deadlock?** Two wait for each other. The database ends one. Always lock in the same order, and repeat the transaction. [Details](../../Database/22-databases-in-depth/03-locks-and-deadlocks.md)
18. **Why a connection pool, and how large?** Opening one is expensive. Smaller than most people think: more connections don't make the database faster. [Details](../../Database/22-databases-in-depth/04-connection-pools.md)
19. **How do you add a column to a huge table?** Without rewriting it, with a `lock_timeout`, and fill it in small steps. [Details](../../Database/22-databases-in-depth/05-changing-tables-safely.md)
20. **How do you store money and time?** Whole cents or `numeric`, never floats. `timestamptz`, and the time zone separately for future events. [Details](../../Database/22-databases-in-depth/06-column-types-that-bite.md)
21. **Replication or sharding?** Copies help with reading. Splitting helps with writing and size, and costs you joins. [Details](../../SystemDesign/32-system-design/03-building-blocks.md)

## Security

22. **How do you store passwords?** Argon2id, scrypt or bcrypt: slow, with a salt per user. [Details](../../Security/19-authentication-and-authorization/01-storing-passwords.md)
23. **Session or JWT?** Sessions for your own website, because you can end them. Short tokens for several services. [Details](../../Security/19-authentication-and-authorization/02-sessions-and-tokens.md)
24. **How do you log someone out who has a valid token?** Keep it short, and cancel the refresh token. If it must be instant, you need a lookup. [Details](../../Security/19-authentication-and-authorization/03-staying-logged-in.md)
25. **What's the most common hole in APIs?** A missing ownership check: change the id, and see someone else's data. [Details](../../Security/19-authentication-and-authorization/04-who-may-do-what.md)
26. **How do you prevent SQL injection?** Placeholders for values, a fixed list for column names. [Details](../../Security/20-api-security/01-injection.md)
27. **What's SSRF?** Getting your server to call something internal. Check the resolved address, not the text. [Details](../../Security/20-api-security/02-when-your-server-makes-requests.md)
28. **CSRF or XSS?** CSRF: another site uses your cookie. XSS: foreign code runs on your page. [Details](../../Security/19-authentication-and-authorization/03-staying-logged-in.md)
29. **How does "Log in with Google" work?** The browser brings a code, your server swaps it for tokens, checks them, and starts its own session. [Details](../../Security/19-authentication-and-authorization/05-log-in-with-google.md)
30. **A key was pushed to GitHub. And now?** Replace it first. Clean up the history afterwards. [Details](../../Foundations/17-git-and-github/04-secrets-and-gitignore.md)
31. **How does a rate limiter work?** A token bucket for each user, counted in one shared place. [Details](../../Security/20-api-security/04-limits-and-abuse.md)

## Caching and queues

32. **When do you cache?** Expensive, asked for often, and allowed to be a little old. An index first. [Details](../../Production/23-caching/01-do-you-need-a-cache.md)
33. **How do you keep the cache right?** Save, commit, delete the key, and always set an expiry time. [Details](../../Production/23-caching/03-keeping-it-right.md)
34. **A popular key expires. What happens?** Everybody builds it at once. Let one do it, or show the old one meanwhile. [Details](../../Production/23-caching/04-when-a-popular-key-expires.md)
35. **Redis is down. And now?** Short time limit, carry on without it, and know whether the database can take it. [Details](../../Production/23-caching/05-running-redis.md)
36. **When do you use a queue?** Slow work, or work that may fail, that the answer doesn't depend on. [Details](../../Production/24-background-jobs-and-queues/01-why-do-it-later.md)
37. **Can a job run exactly once?** Not across systems. At least once, and make repeating harmless. [Details](../../Production/24-background-jobs-and-queues/03-the-job-ran-twice.md)
38. **How do you save an order and send an event, safely?** An outbox: both in one transaction. [Details](../../Production/24-background-jobs-and-queues/04-saving-and-telling.md)
39. **Kafka or RabbitMQ?** A log that many can read again, or a to-do list. [Details](../../Production/24-background-jobs-and-queues/05-choosing-and-running-one.md)

## Reliability and operations

40. **The payment went through, and the answer got lost. Retry?** Only with an idempotency key. [Details](../../Production/25-reliability/03-idempotency.md)
41. **When do you retry, and how?** Temporary errors, in one layer, waiting longer each time, with randomness. [Details](../../Production/25-reliability/02-retries.md)
42. **Why is slow worse than down?** Waiting requests take up every place until nothing works. [Details](../../Production/25-reliability/01-timeouts.md)
43. **What does a circuit breaker do?** After several failures it stops asking, and tries again later with one call. [Details](../../Production/25-reliability/04-when-something-you-need-is-down.md)
44. **What does 99.9% mean?** 43 minutes a month. Five such services in a row make 99.5%. [Details](../../Production/25-reliability/05-how-reliable-is-enough.md)
45. **What happens to running requests when you deploy?** They fail, unless the server says "not ready", finishes them, and then leaves. [Details](../../Operations/28-docker-cicd-deployment/02-deploying-while-people-use-it.md)
46. **What's in a good Dockerfile?** Two stages, package files first, not root, the list form of `CMD`, no secrets. [Details](../../Operations/28-docker-cicd-deployment/01-containers.md)
47. **Liveness or readiness?** Restart me, or send me no traffic. Never check the database in liveness. [Details](../../Operations/30-cloud-and-kubernetes/02-kubernetes-read-slowly.md)
48. **How do you find one failed request among millions?** An id on every log line, passed on to each service. [Details](../../Operations/29-observability/01-logs-you-can-search.md)
49. **Why not look at the average?** It hides the slow ones. p95 and p99 show what people really get. [Details](../../Operations/29-observability/02-metrics.md)
50. **A service has become slow. What do you do?** Who's affected, since when, what changed? Go back first, then follow a trace. [Details](../../Operations/29-observability/04-alerts-and-being-on-call.md)

## Design and testing

51. **Monolith or microservices?** One program with clear modules, until teams or scaling give a concrete reason. [Details](../../SystemDesign/31-architecture/02-splitting-it-up.md)
52. **What does CAP say?** While the network is broken: refuse some requests, or risk old answers. [Details](../../SystemDesign/32-system-design/03-building-blocks.md)
53. **What's consistent hashing for?** A new server takes only its share of the keys, not 80% of them. [Details](../../SystemDesign/32-system-design/03-building-blocks.md)
54. **Mock or real database in tests?** Real for your own, a fake for other companies' services. [Details](../../Testing/21-testing/03-fakes-and-real-databases.md)
55. **What's good test coverage?** Low shows gaps. High proves nothing: a test without checks can reach 100%. [Details](../../Testing/21-testing/02-tests-that-notice.md)
56. **A test fails sometimes. What do you do?** Run it a hundred times, alone and under load. Look for time, order, shared data, or a real race. [Details](../../Testing/21-testing/05-tests-that-fail-sometimes.md)

## Your language

These depend on what you use. For Node.js:

57. **What does the event loop do?** One thread runs your code, and waiting happens elsewhere. A long calculation stops everybody. [Details](../../Foundations/04-nodejs-core/03-blocking-vs-non-blocking.md)
58. **Node has one thread. Can there still be race conditions?** Yes, at every `await`. [Details](../../Languages/18-one-api-five-languages/03-the-last-ticket.md)
59. **What is middleware?** Functions a request passes through one after another. The order matters. [Details](../../Express/11-middleware/)
60. **How do you handle errors?** Expected ones with a clear answer, unexpected ones logged with their cause and hidden from the user. [Details](../../Express/11-middleware/07-error-handling-middleware.md)

And look these up for yours:

| Language | Expect |
|---|---|
| Python | the GIL, `async` against threads, generators, mutable default arguments |
| Go | goroutines and channels, `context`, interfaces that are nil and not nil, slices sharing memory |
| Java | garbage collection, `equals` and `hashCode`, virtual threads, how Spring's `@Transactional` works |
| C# | `async`/`await` and deadlocks, `IDisposable`, value and reference types, lifetimes of services |

## When you don't know

> "I haven't worked with that. I'd guess it's similar to X, because… And I'd check it by…"

That's a good answer. Making something up isn't, and it's noticed quickly.

## How to practise

Ask someone to pick ten at random. After each of your answers, they ask **"why?"** twice. The second "why" is where the interview really happens.

---

[← 03. The coding interview](./03-the-coding-interview.md) · [34 index](./README.md) · **Next:** [05. Stories, offers and the first weeks](./05-stories-offers-first-weeks.md) →
