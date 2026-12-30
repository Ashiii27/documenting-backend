# `express.Router()` → modular routes

> Your `app.js` has 900 lines. Two people change it on the same day. The rest of the day, they're solving conflicts.

**New to this?** Read sections 1, 2 and 4.

## 1. One file for each thing

A router is a small app without a server. It has routes, and you hang it somewhere:

```js
// tasks.routes.js
import { Router } from 'express';
export const tasks = Router();

tasks.get('/', list);           // GET /tasks
tasks.get('/:id', show);        // GET /tasks/7
```

```js
// app.js
import { tasks } from './tasks.routes.js';
app.use('/tasks', tasks);
```

In the router, `/tasks` isn't mentioned any more. Express cuts it off:

```mermaid
flowchart LR
  r["GET /tasks/7"] --> a["app.use('/tasks', …)<br/>takes away /tasks"] --> t["router sees<br/>GET /7"] --> h["'/:id' fits"]
```

| For `GET /users/7/posts?x=1` | in a router at `/users/:userId/posts` |
|---|---|
| `req.originalUrl` | `/users/7/posts?x=1`. **This one goes into your log** |
| `req.baseUrl` | `/users/7/posts` |
| `req.path` | `/` |

For links to your own things, use `req.baseUrl` and not a fixed text. Then it's still right after you've moved the router to `/v1`.

## 2. Protecting an area

```js
const admin = Router();
admin.use(requireLogin, requireAdmin);     // for everything below this line
admin.get('/stats', stats);
admin.delete('/users/:id', removeUser);
app.use('/admin', admin);
```

That's the best reason for routers. Whoever adds a new route next year **can't forget the protection**.

⚠️ "Below this line" is meant literally. A route above `admin.use` is open to everyone.

## 3. Routers in routers (For later)

```js
const api = Router();
api.use('/tasks', tasks);
api.use('/users', users);
app.use('/v1', api);              // GET /v1/tasks/7
```

If a router needs something from the address **above** it, you have to say so:

```js
const posts = Router({ mergeParams: true });
users.use('/:userId/posts', posts);        // in posts: req.params.userId
```

Without `mergeParams`, `req.params` is empty there. No error, just `undefined`. If your query says "all posts of user `undefined`", that's where it comes from.

## 4. The start that lies

Nearly every tutorial has this line:

```js
app.listen(3000, () => console.log('listening on 3000'));
```

I started it while the port was already taken:

```console
$ node server.js
listening on 3000
$ echo $?
0
```

It says that it's running. It isn't. And it even reports success (`0`), so the system that should restart it thinks everything's fine. **Express 5 calls your function even if something went wrong**, and hands you the error. You have to look at it:

```js
app.listen(3000, (err) => {
  if (err) throw err;
  console.log('listening on 3000');
});
```

```
Error: listen EADDRINUSE: address already in use :::3000
```

Much better. (How to find out who has the port: [topic 9](../../Foundations/09-essential-dev-tools/).)

## 5. `app` and `listen` in two files

```js
// app.js      builds the app and exports it
export const app = express();

// server.js   starts it
import { app } from './app.js';
app.listen(process.env.PORT ?? 3000, (err) => { if (err) throw err; });
```

Then a test can take the app without a port being opened. [Topic 21](../../Testing/21-testing/04-testing-an-api.md) needs this.

## 6. By type or by subject?

```
routes/  controllers/  services/        by type
tasks/   users/   billing/              by subject
```

At the beginning, both are the same. With 20 subjects, you have three folders with 20 files each, and for one change you jump between all three. I'd sort by subject from the start: everything about billing is in `billing/`. [Topic 31](../../SystemDesign/31-architecture/) goes further into this.

## Things people get wrong

| | |
|---|---|
| `app.use('/users', users)` before `app.use('/users/me', me)` | the first one [gets it](./02-route-parameters.md), if something in it fits |
| 404 function above the routers | nothing is found any more. It belongs at the end |
| two files that import each other | something is [`undefined`](../../Foundations/05-nodejs-essentials/06-how-module-system-works.md) at the start |
| `/Tasks/` works, too | yes. Upper case and a slash at the end don't matter to Express, unless you set `strict` and `caseSensitive`. Your cache sees two addresses, though |

## In your language

| | A group of routes |
|---|---|
| Express | `Router()`, `app.use('/tasks', r)` |
| FastAPI | `APIRouter(prefix="/tasks", dependencies=[Depends(login)])` |
| Go | `mux.Handle("/tasks/", http.StripPrefix(…))`, or `chi` with `r.Route("/tasks", …)` |
| Spring | a class with `@RequestMapping("/tasks")` |
| ASP.NET | `app.MapGroup("/tasks").RequireAuthorization()` |

## Cheat sheet

```
const r = Router(); app.use('/tasks', r)
r.use(requireLogin)                at the top: nobody can forget it
Router({ mergeParams: true })      sees placeholders from above
req.originalUrl                    for logs
app.listen(p, (err) => { if (err) throw err; … })     always!
app.js builds, server.js starts    for tests
```

---

[← 05. Several methods, one address](./05-route-chaining.md) · [10 index](./README.md) · **Next topic:** [11. Middleware](../11-middleware/) →
