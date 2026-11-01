# Callbacks & Callback Hell

A callback is a function you pass to another function, to be called later. It was
JavaScript's only concurrency primitive for its first twenty years, and it's still
the layer underneath promises — `await` is implemented with them.

## 1. Two kinds of callback

**Synchronous callbacks** run before the outer function returns:

```js
[1, 2, 3].forEach((n) => console.log(n));     // runs immediately, in order
arr.map((x) => x * 2);                        // same
arr.sort((a, b) => a - b);                    // comparator, called many times
```

**Asynchronous callbacks** run later, after the current stack unwinds:

```js
setTimeout(() => console.log('later'), 0);
fs.readFile('a.txt', (err, data) => { /* later */ });
server.listen(3000, () => console.log('listening'));
emitter.on('data', handler);
```

Both are "callbacks". Only the second kind is about concurrency, and that's where
the discipline matters.

## 2. The Node error-first convention

Node standardised `callback(error, result)`: the error is the **first** argument,
and is `null`/`undefined` on success.

```js
fs.readFile('config.json', 'utf8', (err, data) => {
  if (err) {
    console.error('read failed:', err.code);   // 'ENOENT'
    return;                                    // ← the return is essential
  }
  console.log(data);
});
```

Three rules that follow from it:

1. **Always check `err` first**, and `return` — otherwise you keep going with
   `data === undefined`.
2. **Always report errors.** A callback that ignores its error argument converts a
   failure into a silent wrong answer.
3. **Call the callback exactly once**, on every path. Forgetting it in one branch
   is how requests hang forever.

```js
function getUser(id, cb) {
  if (!id) return cb(new Error('id required'));   // error path: call it
  db.find(id, (err, user) => {
    if (err) return cb(err);                      // upstream error: call it
    cb(null, user);                               // success: call it
  });
}
```

## 3. Callback hell

Not "ugly indentation" — the real problems appear once you have three or more
dependent steps:

```js
fs.readFile('user.json', 'utf8', (err, userJson) => {
  if (err) return handle(err);
  const user = JSON.parse(userJson);

  fs.readFile('orders.json', 'utf8', (err, ordersJson) => {
    if (err) return handle(err);
    const orders = JSON.parse(ordersJson);

    db.query(`SELECT * FROM items WHERE uid = '${user.id}'`, (err, rows) => {
      if (err) return handle(err);

      fs.writeFile('report.json', JSON.stringify({ user, orders, rows }), (err) => {
        if (err) return handle(err);
        console.log('done');        // ← and now imagine 8 more levels
      });
    });
  });
});
```

What's actually wrong, in order of severity:

| Problem | Why it hurts |
|---|---|
| **Error handling repeated at every level** | 4 callbacks = 4 chances to forget a `return` |
| **No `try/catch` across async boundaries** | a `throw` inside a callback is a different stack — it crashes, it doesn't reach the caller |
| **Cannot `return` a value upward** | the outer function has already returned; you must thread a callback through |
| **Inversion of control** | you handed your continuation to third-party code that may call it 0, 1, or 5 times |
| **No composability** | can't `map`, `filter`, or `await` a callback-based flow |
| **Parallelism is manual** | running three steps concurrently needs a hand-rolled counter |
| **Hard to test** | you can't just `await` the result |

The indentation is a symptom. The disease is that control flow has been
distributed across functions that don't know about each other.

## 4. The fixes, in historical order

### 4a. Named functions (flatten, don't nest)

```js
function onItems(err, rows) {
  if (err) return fail(err);
  fs.writeFile('report.json', JSON.stringify(rows), onWritten);
}
function onWritten(err) {
  if (err) return fail(err);
  console.log('done');
}
fs.readFile('orders.json', 'utf8', onOrders);
```

Flatter, but dependencies must travel through module scope. Doesn't solve error
propagation.

### 4b. Parallelism with a manual counter

```js
let pending = 2, results = {};
function done(key) {
  return (err, data) => {
    if (err) return fail(err);
    results[key] = data;
    if (--pending === 0) finish(results);
  };
}
fs.readFile('a.json', 'utf8', done('a'));
fs.readFile('b.json', 'utf8', done('b'));
```

This is exactly the code `Promise.all` was invented to delete.

### 4c. Promises, then `async`/`await`

```js
try {
  const user = JSON.parse(await fsp.readFile('user.json', 'utf8'));
  const orders = JSON.parse(await fsp.readFile('orders.json', 'utf8'));
  const rows = await db.query('SELECT * FROM items WHERE uid = $1', [user.id]);
  await fsp.writeFile('report.json', JSON.stringify({ user, orders, rows }));
  console.log('done');
} catch (err) {
  handle(err);          // ONE handler for every step
}
```

Same logic, one error handler, sequential code that reads like prose. That's the
entire case for promises.

### 4d. Without rewriting the API: `promisify`

```js
import { promisify } from 'node:util';
const readFile = promisify(fs.readFile);

// verified
const buf = await readFile('big.dat');
console.log(buf.length);      // 20971520

// or for a whole module of error-first functions
import { promisify as p } from 'node:util';
const readdir = p(fs.readdir);
```

`promisify` only works for the `(err, result)` convention. For anything else,
wrap it by hand:

```js
const get = (url) => new Promise((resolve, reject) => {
  http.get(url, (res) => {
    let body = '';
    res.setEncoding('utf8');
    res.on('data', (c) => (body += c));
    res.on('end', () => resolve(body));
  }).on('error', reject);          // ← don't forget the error path
});
```

## 5. The four callback bugs you will actually write

### (1) Calling the callback twice

```js
function risky(cb) {
  db.find(id, (err, row) => {
    if (err) cb(err);
    cb(null, row);          // ❌ runs even after the error path
  });
}
```

Fix: `return cb(err)` — or `else`. Double-calling callbacks corrupts promise
adapters ("Promise resolved twice") and double-writes responses ("Cannot set
headers after they are sent").

### (2) Never calling it

```js
app.get('/x', (req, res, next) => {
  if (!req.query.id) {
    // forgot: return next(new Error('id required')) or res.status(400).end()
  }
  doWork(req.query.id, next);
});
```

The request hangs until the client times out. Nothing is logged, because nothing
failed. This is the most expensive bug in this list to diagnose.

### (3) Mixing sync and async invocation ("releasing Zalgo")

```js
function maybeCached(key, cb) {
  if (cache.has(key)) return cb(null, cache.get(key));   // SYNC
  db.get(key, cb);                                        // ASYNC
}
```

The caller now can't know whether the callback fires before or after the calling
function returns — so any code that runs after the call behaves differently on a
cache hit than a cache miss. Under load (cache warm) you get an
"already responded" error that never appears locally.

**Always defer**, so every path is asynchronous:

```js
function maybeCached(key, cb) {
  if (cache.has(key)) {
    const value = cache.get(key);
    return queueMicrotask(() => cb(null, value));
  }
  db.get(key, cb);
}
```

### (4) Throwing instead of reporting

```js
fs.readFile(path, (err, data) => {
  if (err) throw err;      // ⚠️ nobody can catch this — it becomes an
});                        // uncaughtException, and in Node the process dies
```

Inside an async callback you are at the top of a fresh stack; `try/catch` in the
calling function is long gone. Either call `cb(err)`/`reject(err)`, or let it
crash deliberately (which is what Node does) — but know which you chose.

## 6. Callbacks aren't obsolete

They're still the right shape for:

- **Event handlers** — called many times, by design: `server.on('request')`.
- **Streams** — `on('data')`, `on('end')`.
- **Hot paths in C++ addons** where promise allocation is measurable.
- **APIs designed before promises** (`fs` callback forms, `dns.lookup`).

And they remain the foundation: `async`/`await` compiles down to
`.then()`, whose callbacks are queued as microtasks by the same machinery.

## 7. Recognising hell in code review

Signals that a callback flow should become promises:

```js
// nested callbacks, 3+ deep
a((err, x) => { b(x, (err, y) => { c(y, (err, z) => { ... }) }) });

// hand-rolled parallelism counters
let pending = 0;

// error handling repeated verbatim
if (err) { logger.error(err); return cb(err); }   // …x4

// "async" logic with a manual state machine
step = step === 1 ? doSecond : doThird;

// callbacks passed just to signal completion of a chain
function finish() { ... }
```

All of these collapse into `await` + `try/catch` + `Promise.all`.

## 8. Summary

- Error-first `(err, result)` is the Node convention; always check and `return`.
- Callback hell's real cost is error handling and lost control flow, not indentation.
- Call exactly once, on every path; never mix sync and async invocation.
- `try/catch` cannot catch a `throw` from an async callback.
- `promisify` converts the convention; promises and `await` replace the pattern.
