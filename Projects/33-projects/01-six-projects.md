# 01. Six Projects

> Each has a "done when" list. Without one, a project is never finished, only abandoned.

> **Verification:** these are descriptions. Only the [ticket shop](./tickets/) comes with a test and a tried solution.

Use any language. Every project also has to meet the general list at the bottom.

## 1. A link shortener ⭐

A good first one. You've already seen [the design](../../SystemDesign/32-system-design/04-a-url-shortener.md).

**Practises:** routes, a database, validation, deploying.

**Done when**
- [ ] a short link leads to the long one, and an unknown code gives a clear 404
- [ ] `javascript:` addresses and your own domain are refused
- [ ] two people creating links at the same moment never get the same code
- [ ] visits are counted without slowing down the redirect
- [ ] it's online, with HTTPS

## 2. Shared expenses ⭐⭐

"Who owes whom?" after a holiday together.

**Practises:** data modelling, permissions, money, tests.

**Done when**
- [ ] amounts are whole cents, and 100 split by 3 adds up to 100 ([how](../../Testing/21-testing/02-tests-that-notice.md))
- [ ] people outside a group get 404 for everything in it
- [ ] all balances in a group add up to zero, and a test checks that with random expenses
- [ ] two people editing the same expense don't silently overwrite each other
- [ ] the list still loads quickly with 100,000 expenses, and you can show the query plan

## 3. The ticket shop ⭐⭐⭐

**The main project.** It has a [full description and an acceptance test](./tickets/).

**Practises:** nearly everything: login, races, idempotency, transactions.

## 4. A webhook sender ⭐⭐⭐

Other programs give you an event and a list of addresses, and you make sure it arrives. Companies such as Svix sell exactly this.

**Practises:** queues, retries, signatures, [SSRF](../../Security/20-api-security/02-when-your-server-makes-requests.md), observability.

**Done when**
- [ ] an event survives a crash at any point. Kill the worker in the middle and prove it
- [ ] failures are repeated with growing, random waits, and end up in a list that a person can see and send again
- [ ] receivers can check the signature, and notice repeats
- [ ] one receiver that never answers doesn't delay the others
- [ ] private addresses are refused, also after a redirect
- [ ] a dashboard shows the age of the oldest waiting event

## 5. A chat for teams ⭐⭐⭐⭐

**Practises:** WebSockets, several servers, order, reconnecting.

**Done when**
- [ ] it runs on **two** servers, and people on different ones can talk
- [ ] after 30 seconds without network, nothing is missing and nothing is there twice
- [ ] removing someone from a channel works at once, even if they're connected
- [ ] a new version can be deployed while people are chatting
- [ ] you know how many connections one server can take, because you measured it

## 6. Build something you normally install ⭐⭐⭐⭐

Choose one, and keep it small:

- a **key-value store** that survives a power cut: a log on disk, then compaction
- an **HTTP server** on plain sockets
- a **load balancer** with health checks
- a **job queue** with leases ([starting point](../../Production/24-background-jobs-and-queues/02-a-queue-in-postgresql.md))

**Practises:** what happens under everything you use. It's also the kind of project experienced interviewers like to ask about.

**Done when**
- [ ] you can explain each part without notes
- [ ] you've compared it with the real thing, with numbers, **and explained why the real one is better**
- [ ] a test switches it off at random moments, and no confirmed data is lost

## For every project

- [ ] someone else can start it with **one command**
- [ ] tests run in CI, and at least one checks that user B can't see user A's things
- [ ] no secrets in the Git history
- [ ] errors have one form and tell strangers nothing about the inside
- [ ] logs have a request id
- [ ] it stops politely ([how](../../Operations/28-docker-cicd-deployment/02-deploying-while-people-use-it.md))
- [ ] lists have pages, input has limits, and calls to others have timeouts
- [ ] a README that says **why**, not only how

## About AI tools

Use them. Your future colleagues do. But be honest with yourself about one thing: **can you explain each line, and change it without help?** In an interview, somebody will point at your code and ask "why this way?" If the answer is "it was suggested", the project works against you.

A good way: write the first version of the hard part yourself. Then ask the tool to criticise it.

---

[33 index](./README.md) · **Next:** [02. Showing it to others](./02-showing-it-to-others.md) →
