# Roadmap

The order to learn things in, and how to know when you are ready to move on.

**On the numbers:** a topic number is a permanent label, not a position. Topic 17
(Git) comes early in the course even though its number is high, because it was
added later. Follow the stages on this page and ignore gaps in the numbering.

**Status:** ✅ written · 🚧 planned, no notes yet. All 34 topics are written.

## Where should I start?

| You are | Start at |
|---|---|
| Completely new to programming | Stage 1, and do every stage in order |
| Comfortable with JavaScript, new to backend | Stage 1, skim Stage 2, slow down at Stage 3 |
| Coming from Python, Go, Java or C# | Stage 1, skip Stage 2, use topic 18 beside Stage 3 |
| Able to build a CRUD API already | Stage 4, then everything after it |
| Preparing for interviews | Stages 6 and 9, then Stage 10 |

The whole course on one page:

```mermaid
flowchart TD
  subgraph build["Build something that works"]
    direction LR
    s1["1 · The internet"] --> s2["2 · One language"] --> s3["3 · An API"] --> s4["4 · A database"]
  end
  subgraph solid["Make it safe and strong"]
    direction LR
    s5["5 · Security and tests"] --> s6["6 · Fast and reliable"]
  end
  subgraph run["Go further, and run it"]
    direction LR
    s7["7 · Beyond REST"] --> s8["8 · Ship it and watch it"]
  end
  subgraph prove["Think big, and show it"]
    direction LR
    s9["9 · Whole systems"] --> s10["10 · Projects and the job"]
  end
  build --> solid --> run --> prove
```

## Stage 1: How computers talk to each other

You can't debug a request if you don't know what one is.

| # | Topic | Status |
|---|---|---|
| 01 | [How the Internet Works](./Foundations/01-how-the-internet-works/) | ✅ |
| 02 | [Terminal / Command Line Basics](./Foundations/02-terminal-command-line-basics/) | ✅ |
| 17 | [Git and GitHub](./Foundations/17-git-and-github/) | ✅ |

**Move on when you can:** explain what happens between pressing Enter on a URL and
seeing a page, and use `curl -v` to point at each part of the request and response.

## Stage 2: One language, properly

Pick one language and stay with it until Stage 5. This course uses JavaScript on
Node.js for its main path.

| # | Topic | Status |
|---|---|---|
| 03 | [JavaScript Fundamentals](./JavaScript/03-javascript-fundamentals/) | ✅ |
| 04 | [What is Node.js?](./Foundations/04-nodejs-core/) | ✅ |
| 05 | [Node.js Essentials](./Foundations/05-nodejs-essentials/) | ✅ |
| 06 | [Asynchronous JavaScript](./JavaScript/06-async-javascript/) | ✅ |
| 07 | [Built-in Node Modules](./Foundations/07-builtin-node-modules/) | ✅ |
| 08 | [npm](./npm/) | ✅ |
| 09 | [Essential Dev Tools](./Foundations/09-essential-dev-tools/) | ✅ |

**Move on when you can:** build a small HTTP server with no framework, and predict
the output order of a script that mixes `setTimeout`, a promise and plain code.

## Stage 3: Build an API

| # | Topic | Status |
|---|---|---|
| 10 | [Routing](./Express/10-routing/) | ✅ |
| 11 | [Middleware](./Express/11-middleware/) | ✅ |
| 12 | [RESTful API Design](./Express/12-restful-api-design/) | ✅ |
| 13 | [Calling and Debugging Your API](./Express/13-calling-and-debugging-your-api/) | ✅ |
| 18 | [One API, Five Languages](./Languages/18-one-api-five-languages/) (Node, Python, Go, Java, C#) | ✅ |

**Move on when you can:** design the URLs and status codes for a library system on
paper, then build it, and defend why each error returns the code it does.

## Stage 4: Store data without losing it

| # | Topic | Status |
|---|---|---|
| 14 | [Data Persistence Concepts](./Database/14-data-persistence-concepts/) | ✅ |
| 15b | [PostgreSQL + Prisma](./Database/15b-postgresql-prisma/) (do this one first) | ✅ |
| 15 | [MongoDB + Mongoose](./Database/15-mongodb-mongoose/) | ✅ |
| 16 | [Connecting Database to Express](./Express/16-database-to-express/) | ✅ |
| 22 | [Databases in Depth](./Database/22-databases-in-depth/): query plans, isolation, locking, pooling, safe migrations | ✅ |

**Move on when you can:** explain how two people can buy the last ticket at the
same moment, reproduce it, and fix it.

## Stage 5: Make it safe

| # | Topic | Status |
|---|---|---|
| 19 | [Authentication and Authorization](./Security/19-authentication-and-authorization/) | ✅ |
| 20 | [API Security](./Security/20-api-security/) | ✅ |
| 21 | [Testing a Backend](./Testing/21-testing/) | ✅ |

**Move on when you can:** log in as one user, try to read another user's data, and
have a failing test that proves whether it is possible.

## Stage 6: Make it fast and hard to break

| # | Topic | Status |
|---|---|---|
| 23 | [Caching](./Production/23-caching/) | ✅ |
| 24 | [Background Jobs and Queues](./Production/24-background-jobs-and-queues/) | ✅ |
| 25 | [Reliability](./Production/25-reliability/): timeouts, retries, idempotency | ✅ |

**Move on when you can:** switch off a service your API depends on and show that
the API slows down or degrades, but does not fall over.

## Stage 7: Beyond plain REST

| # | Topic | Status |
|---|---|---|
| 26 | [Real-time, Webhooks and Uploads](./BeyondREST/26-realtime-webhooks-uploads/) | ✅ |
| 27 | [GraphQL and gRPC](./BeyondREST/27-graphql-and-grpc/) | ✅ |

**Move on when you can:** say which of REST, GraphQL, gRPC, WebSockets and webhooks
you would choose for a given feature, and what that choice costs you.

## Stage 8: Ship it and keep it running

| # | Topic | Status |
|---|---|---|
| 28 | [Docker, CI/CD and Deployment](./Operations/28-docker-cicd-deployment/) | ✅ |
| 29 | [Observability](./Operations/29-observability/): logs, metrics, traces | ✅ |
| 30 | [Cloud and Kubernetes](./Operations/30-cloud-and-kubernetes/) | ✅ |

**Move on when you can:** deploy with no downtime, roll back, and find the cause of
a slow request without adding a new `console.log`.

## Stage 9: Design whole systems

| # | Topic | Status |
|---|---|---|
| 31 | [Architecture](./SystemDesign/31-architecture/): monoliths, services, events | ✅ |
| 32 | [System Design](./SystemDesign/32-system-design/) | ✅ |

**Move on when you can:** design a URL shortener out loud in 40 minutes, with
numbers, and name the first thing that would break as it grows.

## Stage 10: Prove it

| # | Topic | Status |
|---|---|---|
| 33 | [Projects That Show What You Know](./Projects/33-projects/) | ✅ |
| 34 | [Getting the Job](./Career/34-getting-the-job/): interviews, résumé, applying | ✅ |

**You're done when you can:** pass all 33 checks of the
[ticket shop](./Projects/33-projects/tickets/) with your own code, in your own language,
and explain what would happen if the server died at any line of it.

## The details most courses leave out

Tutorials usually stop when the happy path works. These are the questions that
come after, and where this course answers them.

| Question | Topic |
|---|---|
| The payment succeeded but the response was lost. Is it safe to retry? | [25](./Production/25-reliability/03-idempotency.md) |
| Why does the API freeze when the database pool runs out? | [22](./Database/22-databases-in-depth/04-connection-pools.md), [25](./Production/25-reliability/01-timeouts.md) |
| Why did adding a column lock the whole table? | [22](./Database/22-databases-in-depth/05-changing-tables-safely.md) |
| Two requests update the same row. Who wins? | [22](./Database/22-databases-in-depth/02-transactions-and-isolation.md) |
| Why does page 5,000 load so much slower than page 1? | [22](./Database/22-databases-in-depth/01-indexes-and-query-plans.md) |
| What happens to running requests when you deploy? | [28](./Operations/28-docker-cicd-deployment/02-deploying-while-people-use-it.md) |
| A popular cache key just expired. Why did the database fall over? | [23](./Production/23-caching/04-when-a-popular-key-expires.md) |
| The job ran twice. Was that a bug? | [24](./Production/24-background-jobs-and-queues/03-the-job-ran-twice.md) |
| How do you log a user out when the token is still valid? | [19](./Security/19-authentication-and-authorization/03-staying-logged-in.md) |
| Why is money stored as an integer and not a float? | [22](./Database/22-databases-in-depth/06-column-types-that-bite.md) |
| Which time zone do you store? | [22](./Database/22-databases-in-depth/06-column-types-that-bite.md) |
| How do you find one failed request among millions? | [29](./Operations/29-observability/01-logs-you-can-search.md) |

## The one-project path

If you want to see all of it in a single codebase, read the
[production-grade Express guide](./production-grade-expressjs-backend-guide.md)
once you finish Stage 4. It explains one complete TypeScript API file by file, and
[the project](./Projects/production-api/) is there for you to start, change and break.

If you would rather build it yourself, the
[ticket shop](./Projects/33-projects/tickets/) describes an API and comes with a test
that checks your version, whatever language you write it in.
