# 01. Why Do It Later?

> A restaurant doesn't make you stand at the counter until your food is ready. It takes the order, gives you a
> number, and calls you.

> **Verification:** this note explains ideas. The experiments start in the next one.

## A slow sign-up

```js
app.post('/signup', async (req, res) => {
  const user = await saveUser(req.body);        //   20 ms
  await sendWelcomeEmail(user);                 //  800 ms
  await resizeProfilePicture(user);             // 1500 ms
  await tellTheSalesTeam(user);                 //  600 ms, and sometimes it's down
  res.status(201).json(user);
});
```

The user waits three seconds for things they don't care about. And if the sales tool is down, **nobody can sign up**.

Only the first line has to happen now:

```js
const user = await saveUser(req.body);
await addJob('welcome', { userId: user.id });   // a few ms
res.status(201).json(user);
```

A separate program, the **worker**, takes jobs from the queue and does them.

```mermaid
sequenceDiagram
  participant U as User
  participant A as API
  participant Q as Queue
  participant W as Worker
  U->>A: sign up
  Note over A: saves the user, 20 ms
  A->>Q: job: welcome, user 17
  A-->>U: 201, welcome!
  W->>Q: anything to do?
  Q-->>W: welcome, user 17
  Note over W: email, picture,<br/>sales tool: 2,900 ms
```

## What you get

- **A fast answer.**
- **Failures stay away from the user.** If email is down, the job waits and tries again.
- **Peaks get flattened.** If 10,000 orders arrive in a minute, the queue grows, and the workers catch up. Without
  one, your server falls over.
- **Separate scaling.** Ten workers for pictures, and one for email.

## What it costs

- The user sees "we're working on it", so you need a way to show progress.
- Things can happen twice, out of order, or much later than you expected.
- There's one more thing to run and watch.

If the work takes 30 ms and rarely fails, just do it in the request.

## Now or later?

| Now | Later |
|---|---|
| Check the password | Send the welcome email |
| Reserve the last ticket | Make the PDF ticket |
| Anything the answer depends on | Resize, convert, import, export |
| | Call a slow or unreliable partner |
| | Update search and reports |

## "I'll just leave out the await"

```js
sendWelcomeEmail(user);       // ❌ no await, no queue
res.status(201).json(user);
```

It's tempting, and it works on your laptop. But the work now lives only in the memory of one program:

- **Every deploy loses it.** So does every crash.
- **Errors go nowhere.** In Node, an unhandled one can even stop the whole server.
- **Nothing limits it.** A thousand sign-ups start a thousand emails at once.
- **On serverless platforms**, the function may be frozen as soon as you've answered.

The same goes for `BackgroundTasks` in FastAPI, `go sendEmail()` in Go and `Task.Run` in C#. They're fine for work you
can afford to lose, such as clearing a cache. For anything else, **write the job down first**, in a place that survives a
restart.

## Telling the user

For work the user is waiting for, answer with **202 Accepted** and an address to ask:

```
POST /exports            →  202   Location: /exports/81
GET  /exports/81         →  200   {"status": "running", "progress": 40}
GET  /exports/81         →  200   {"status": "done", "url": "…"}
```

Asking every few seconds is fine to begin with. Later you can push the news, or send an email.

## Cheat sheet

```
in the request     what the answer depends on
in a job           slow, may fail, or the user doesn't wait for it
never              "no await" for work that matters: a deploy loses it
long work          202 + an address that shows the status
```

---

[24 index](./README.md) · **Next:** [02. A queue in PostgreSQL](./02-a-queue-in-postgresql.md) →
