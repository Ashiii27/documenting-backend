# 02. Separating Routes → Controllers → Models

> You've got the folders: `routes/`, `controllers/`, `services/`, `models/`. And in the controller there's still an SQL command. Folders don't separate anything.

## 1. The only rule: who may know whom?

```mermaid
flowchart LR
  a["routes"] --> b["service"] --> c["repository"] --> d[("database")]
  b -.-x|"never"| a
  c -.-x|"never"| b
```

Knowledge only goes in one direction. The service doesn't know that there's HTTP. The repository doesn't know that there are rules.

You can see whether it's true in the first lines of each file, and nowhere else:

| File | May import | May not import |
|---|---|---|
| routes | express, zod | `pg` |
| service | its own errors | **express, `pg`** |
| repository | | express, the service |

If your service says `res.status(409)`, or has `SELECT` in it, the wall has a hole. [Topic 31](../../SystemDesign/31-architecture/) has a small script that checks this automatically.

## 2. The four parts

**Routes: translate.** Everything's read out of HTTP, passed on, and turned back into HTTP:

```js
router.post('/', validate({ body: NewLoan }), async (req, res) => {
  const loan = await service.borrow(req.input.body);
  res.status(201).location(`${req.baseUrl}/${loan.id}`).json(show(loan));
});
```

If there's an `if` in here, it's probably in the wrong place. (Do you need an extra "controller" file next to it? With three lines per route: no. If your team has one, that's fine too.)

**Service: decide.** That's [note 3](./03-service-layer.md).

**Repository: fetch and store.**

```js
export const loansRepository = (db) => ({
  async countOpen(memberId) {
    const { rows } = await db.query(
      'SELECT count(*)::int AS n FROM loans WHERE member_id = $1 AND returned_at IS NULL', [memberId]);
    return rows[0].n;
  },
  …
});
```

The names come from the library, not from the database: `countOpen`, not `selectCountFromLoans`. And always with `$1`, never with `${…}`: [SQL injection](../../Security/20-api-security/01-injection.md).

**App: put together.**

```js
const loans = loansService({
  repository: loansRepository(pool),
  transaction: (work) => inTransaction(pool, (client) => work(loansRepository(client))),
});
app.use('/loans', loansRoutes(loans));
```

The service doesn't fetch its database. It **gets it handed over**. That's all there is behind the big word "dependency injection". You don't need a framework for it. And in the test, you simply hand over something else.

## 3. By subject

```
src/
├── app.mjs
├── db.mjs
├── errors.mjs
├── validate.mjs
└── loans/
    ├── loans.routes.mjs
    ├── loans.service.mjs
    └── loans.repository.mjs
```

Whoever changes something about loans finds everything in one folder. In five years, `members/`, `reminders/` and `fines/` will be next to it, and not 60 files in `controllers/`.

## 4. The start and the end

```js
pool.on('error', (err) => console.error('a resting connection broke:', err.message));
```

⚠️ This line is missing in nearly every tutorial. If the database restarts while a connection is just resting, the pool reports an error. If nobody listens, **your whole program ends**.

```js
process.on('SIGTERM', () => server.close(async () => {   // first finish what's running
  await pool.end();                                      // and only then the database
}));
```

The order matters. The other way round, the last visitors get a 500 because the database is gone already.

And one pool **for the whole program**, never one per request. [Why](../../Database/22-databases-in-depth/04-connection-pools.md).

## Practice

A colleague wants to send an email after each loan. Where does it go: route, service or repository? And what if the mail server is down?

<details>
<summary>Answer</summary>

It's a rule ("whoever borrows gets an email"), so it belongs to the service, and the sending itself into its own part that's handed over to it.

But not inside the transaction! Otherwise a slow mail server holds a database connection, and if the transaction is undone afterwards, the mail is out already. So: store a **job** for the mail in the same transaction, and have a worker send it later. If the mail server is down, it tries again. [Topic 24](../../Production/24-background-jobs-and-queues/) builds exactly that.

</details>

## Cheat sheet

```
routes → service → repository → database, never backwards
look at the imports: no express in the service, no pg in the routes
hand over (repository, clock), don't fetch
folders by subject
pool.on('error', …)            or a restart of the database ends your program
server.close, then pool.end
```

---

[← 01. MVC](./01-mvc-pattern.md) · [16 index](./README.md) · **Next:** [03. The service layer](./03-service-layer.md) →
