# Execution order (the middleware stack)

There is exactly one rule:

> **Middleware runs in the order it was registered.**

No priorities, no annotations, no dependency resolution. `app.use(a); app.use(b);`
means a then b, for every request that reaches them. Everything confusing about
Express ordering follows from this plus one more fact: **a middleware that sends a
response stops the chain** — unless it also calls `next()`.

> Verified on Express 5.3.0 / Node v22.22.3. The trails below are real responses.

## 1. A traced request

```js
const app = express();
const step = (name) => (req, res, next) => {
  req.trail = (req.trail || []).concat(name);
  next();
};

app.use(step('1-app-global'));                    // every request
app.use(['/api', '/admin'], step('2-prefix'));    // only under /api or /admin
app.use(express.json());
app.use('/api', step('3-mounted-at-api'));

const r = express.Router();
r.use(step('4-router-use'));
r.get('/users/:id', step('5-route-mw'), (req, res) => res.json({ trail: req.trail }));
app.use('/api', r);

app.use(step('6-after-router'));
app.use((req, res) => res.status(404).json({ trail: req.trail, note: '404' }));
```

Two requests to the same address, with different methods, take different ways out:

```mermaid
flowchart TD
  get["GET /api/users/7"] --> s1
  post["POST /api/users/7"] --> s1
  s1["1-app-global<br/>2-prefix<br/>3-mounted-at-api<br/>4-router-use"] --> q{{"a route for this<br/>method and path?"}}
  q -->|"GET: yes"| s5["5-route-mw"] --> ok["200, and the chain stops here"]
  q -->|"POST: no, keep going"| s6["6-after-router"] --> nf["404"]
  class ok good
  class nf bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

Verified results — the `trail` array is the execution order:

| Request | Which middleware ran | Responded with |
|---|---|---|
| `GET /api/users/7` | 1, 2, 3, 4, **5** | the route (200) |
| `POST /api/users/7` | 1, 2, 3, 4, **6** | 404 |
| `GET /api/nope` | 1, 2, 3, 4, **6** | 404 |
| `GET /admin/x` | 1, 2, **6** | 404 |
| `GET /other` | 1, **6** | 404 |

Read the first two rows carefully — they differ by **one HTTP method**:

```console
$ curl http://localhost:3495/api/users/7
{"trail":["1-app-global","2-prefix","3-mounted-at-api","4-router-use","5-route-mw"]}

$ curl -X POST http://localhost:3495/api/users/7
{"trail":["1-app-global","2-prefix","3-mounted-at-api","4-router-use","6-after-router"],"note":"404"}
```

The `POST` reached everything up to the route, found no matching handler (the route
is `.get`), and kept falling forward into the 404. Middleware matched before the
route in both cases; only the route itself differed.

And note what's **absent** from row 1: `6-after-router` never ran, because the route
sent a response. That's the whole mental model in one line — *the stack stops where
the response is sent*.

## 2. `use` vs route registration, in one picture

```
app.use(A)               A: all methods, all paths
app.use('/api', B)       B: all methods, paths starting with /api
app.get('/api/x', C)     C: GET only, exactly /api/x
app.use(D)               D: everything that hasn't responded yet

GET  /api/x      → A, B, C          (C responds, D never runs)
POST /api/x      → A, B, D          (no POST route → falls to D)
GET  /apix       → A, D             (/api prefix doesn't match /apix)
GET  /other      → A, D
```

## 3. The five ordering bugs

### (a) Body parser after the routes

```js
app.post('/early', (req, res) => res.json({ body: req.body ?? 'undefined' }));
app.use(express.json());                        // ← too late
```

```console
$ curl -X POST -H 'content-type: application/json' -d '{"a":1}' http://localhost:3486/early
{"body":"undefined","typeof":"undefined"}
```

Move the parser above the route and the identical request parses to `{"a":1}`.

### (b) 404 handler above the routes

```js
app.use((req, res) => res.status(404).json({ note: 'early 404 caught it' }));
app.get('/users', (req, res) => res.json({ users: [] }));
```

```console
$ curl http://localhost:3496/users
{"note":"early 404 caught it"}
```

Every endpoint in the app now returns 404 — including the ones that exist. Verified,
and verified fixed by moving the same line to the end:

```console
$ curl http://localhost:3497/users   →  {"users":[]}
$ curl http://localhost:3497/nope    →  {"note":"late 404"}
```

### (c) Error handler above the routes

```js
app.use('/after', (err, req, res, next) => res.status(500).json({ caught: true }));  // too early
app.get('/after/fail', (req, res, next) => next(new Error('uncaught')));
```

```console
$ curl http://localhost:3486/after/fail
status=500
<!DOCTYPE html> … <pre>Error: uncaught
```

The custom handler never ran; Express's default HTML page answered. Error handlers
must come **after** everything that can fail.

### (d) Auth middleware below a route in a router

```js
router.get('/admin', adminHandler);   // ← no auth, registered first
router.use(requireAuth);              // applies only to what comes after
router.get('/orders', ordersHandler);
```

`/admin` is now public. Nothing errors; nothing logs. This is the most dangerous
ordering bug because the symptom is silence.

### (e) Static files above the API routes

```js
app.use(express.static('public'));     // ← can shadow anything below it
app.get('/style.css', handler);
```

Verified the reverse: put the route first and the route wins.

```console
$ curl http://localhost:3490/style.css
route wins
```

`express.static` calls `next()` on a miss, so it only shadows paths that exist as
files — which is exactly the case you don't notice until a file named `api.json` ships
in `public/`.

## 4. The canonical order

```js
// 1 — infrastructure: must see every request, including failures
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());                    // headers on 404s and 500s too
app.use(requestId);                   // ids for logs and error responses
app.use(morgan(prod ? 'combined' : 'dev'));   // after requestId, so tokens work
app.use(cors(corsOptions));           // before routes and before the 404

// 2 — parsers: routes read the results
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false }));

// 3 — auth: after parsing (login needs a body), before routes
app.use('/api', requireAuth);

// 4 — routes
app.use('/api/v1', apiRouter);
app.get('/', homePage);
app.use('/assets', express.static('public/assets', { maxAge: '1y', immutable: true }));

// 5 — nothing matched
app.use((req, res) => res.status(404).json({ error: 'not found' }));

// 6 — errors from everything above
app.use(errorLogger);
app.use(errorResponder);
```

| Position | Why exactly there |
|---|---|
| helmet first | error responses need the headers too |
| requestId before morgan | log lines carry the id |
| cors before 404 | preflights must not hit your 404 |
| parsers before routes | `req.body` is `undefined` otherwise |
| auth after parsers | login/registration endpoints read the body |
| static after API routes | a stray file can't shadow an endpoint |
| 404 last-but-one | it *is* the fallback |
| errors last | they only catch what is registered above them |

## 5. Debugging order problems

**Symptom → likely position bug:**

| Symptom | Look at |
|---|---|
| `req.body` undefined | parser mounted after the route |
| every route 404s | a catch-all `app.use` above the routes |
| custom error handler ignored | mounted before the failing route |
| an endpoint has no auth | `router.use(auth)` below it |
| CORS preflight 404s | catch-all 404 above `cors()` |
| static file served instead of the API | `express.static` above the routes |
| `:id` token undefined in logs | `morgan` above the request-id middleware |

**Tracing technique** — add a step recorder temporarily:

```js
app.use((req, res, next) => {
  (req.trail ||= []).push('app-global');
  next();
});
// …and in suspicious middleware: req.trail.push('after-router');
// then expose it: res.json({ trail: req.trail })
```

The verified trails in §1 came from exactly this. It's faster than reading the file
when a stack has 15 mounts.

## 6. Order in a router vs order in the app

These compose:

```
app.use(A)                     A
app.use('/api', B)             B
app.use('/api', router)        router: C, then D, then route R
app.use(E)                     E (only if nothing responded above)

GET /api/x  →  A → B → C → D → R        (R responds; E never runs)
GET /api/y  →  A → B → C → D → E        (nothing matched → E)
```

Inside the router, the same rule applies recursively: `router.use(mw)` affects only
the routes registered after it. A router is just a sub-stack.

## 7. Async and order

Ordering is about *registration*, not about when an `await` resolves. Two consequences:

- A middleware that `await`s still holds its position in the chain — the next one
  starts when it calls `next()`.
- Parallelism is a separate decision. If you want two independent pieces of work
  concurrent, do it inside one middleware (`Promise.all`), not by relying on ordering.

```js
app.use(async (req, res, next) => {
  const [user, org] = await Promise.all([loadUser(req), loadOrg(req)]);   // concurrent
  req.user = user; req.org = org;
  next();                                                                 // then continue
});
```

## 8. Pitfalls

- **Mounting by "topic"** rather than by dependency ("all my middleware in
  alphabetical order") — ordering is a dependency graph, not a filing system.
- **Two catch-alls.** A 404 and an error handler both placed "somewhere in the
  middle" — anything below them is unreachable.
- **Copy-pasting middleware blocks between projects** without checking what they
  assume about `req` (`req.user`, `req.body`, `req.id`).
- **Assuming a route's middleware runs before app-level middleware** — app-level
  always comes first, in registration order.
- **Catch-all routes (`app.use(mw)` with no path) at the top** — they run for
  preflights, HEAD requests, and static assets too.
- **Relying on file order in `routes/*.js`** when the mounts are in `app.js` — mount
  order is what decides.

## 9. Cheat sheet

```
RUN ORDER = REGISTRATION ORDER
a response stops the chain; next() continues it

  1 helmet          headers everywhere
  2 requestId       context for logs
  3 morgan          access log
  4 cors            preflights
  5 parsers         req.body
  6 auth            after parsing, before routes
  7 routes / routers
  8 static          after API routes
  9 404 (3 args)
 10 error handlers (4 args)
```

```js
// trace it when in doubt
app.use((req, res, next) => { (req.trail ||= []).push('here'); next(); });
```
