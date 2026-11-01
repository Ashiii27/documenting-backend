# 02. Connecting with Mongoose

> One connection per process, opened at startup, closed on shutdown. Almost
> every production Mongoose problem is a violation of that sentence.

## Install

```bash
npm install mongoose
```

Mongoose bundles its own `mongodb` driver; you do not install `mongodb`
separately.

## The minimal connection

```js
// src/db/connect.mjs
import mongoose from 'mongoose';

export async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) throw new Error('MONGODB_URI is not set');

  mongoose.set('strictQuery', true);     // drop unknown fields in filters
  mongoose.connection.on('error', (err) => console.error('[mongo] error', err));
  mongoose.connection.on('disconnected', () => console.warn('[mongo] disconnected'));

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,      // fail fast instead of hanging forever
    maxPoolSize: 10,
  });

  console.log(`[mongo] connected to ${mongoose.connection.name}`);
}
```

```js
// src/server.mjs
import mongoose from 'mongoose';
import { connectDB } from './db/connect.mjs';
import { app } from './app.mjs';

await connectDB();

const server = app.listen(3000, () => console.log('api on 3000'));

async function shutdown(signal) {
  console.log(`${signal} received, closing`);
  server.close();                              // stop accepting requests
  await mongoose.connection.close();           // flush + release sockets
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
```

**Do not** call `mongoose.connect()` inside a route handler or per request. The
first call opens a pool; later calls are resolved to the same connection, but
you have now made startup order non-deterministic and error handling scattered.

## `.env` and the `dotenv` line

```bash
# .env
MONGODB_URI=mongodb://localhost:27017/shop
# or
# MONGODB_URI=mongodb+srv://user:pass@cluster0.xxx.mongodb.net/shop?retryWrites=true&w=majority
```

```js
import 'dotenv/config';   // Node 20.6+ also supports: node --env-file=.env
```

Never commit `.env`. Commit `.env.example` with the keys and no values.

## Connection states

`mongoose.connection.readyState` is a number:

| Value | State | Meaning |
|---|---|---|
| 0 | disconnected | nothing open |
| 1 | connected | normal |
| 2 | connecting | in progress |
| 3 | disconnecting | shutting down |
| 99 | uninitialized | `mongoose.connect` never called |

Useful in a health endpoint:

```js
app.get('/health', (req, res) => {
  const ok = mongoose.connection.readyState === 1;
  res.status(ok ? 200 : 503).json({ mongo: ok ? 'up' : 'down' });
});
```

## Buffering — the confusing default

By default, Mongoose **buffers** operations while disconnected: a `find()` issued
before the connection is ready waits (up to `bufferTimeoutMS`, default 10 s) and
then runs. That is often convenient, and occasionally terrible:

```js
// silently waits 10s, then throws MongooseError: Operation `tasks.find()`
// buffering timed out after 10000ms
const tasks = await Task.find();
```

Recommendations:

- `await connectDB()` **before** `app.listen()` — then buffering never matters
- set `serverSelectionTimeoutMS` so a bad URI fails in seconds, not minutes
- if you want hard failures, `mongoose.set('bufferCommands', false)`

## Serverless (Lambda, Vercel, Netlify functions)

Each cold start is a new process. A naive `mongoose.connect()` per invocation
opens a pool per invocation and exhausts the server's connection limit. The
standard fix is to cache the *promise* on the global object:

```js
let cached = globalThis.__mongoose;
if (!cached) cached = globalThis.__mongoose = { conn: null, promise: null };

export async function connectDB() {
  if (cached.conn) return cached.conn;
  cached.promise ??= mongoose.connect(process.env.MONGODB_URI, {
    maxPoolSize: 5,                     // small: many instances share the limit
    serverSelectionTimeoutMS: 5000,
  });
  cached.conn = await cached.promise;
  return cached.conn;
}
```

The same pattern applies to a `pg` Pool and to Prisma's `PrismaClient`.

## Error handling that actually helps

Connection failures are *classes* of error, and they deserve different messages:

| Error | Usual cause |
|---|---|
| `MongooseServerSelectionError` | server not running, wrong host, Atlas IP allowlist, Docker port not published |
| `MongoServerError: Authentication failed` | bad credentials, wrong `authSource` |
| `querySrv ENOTFOUND` | `mongodb+srv` needs DNS SRV — corporate DNS or VPN often blocks it |
| `buffering timed out` | you queried before connecting, and the connection never came up |
| `MongoNetworkTimeoutError` | network path/firewall |

```js
try {
  await connectDB();
} catch (err) {
  console.error('DB connection failed:', err.message);
  process.exit(1);          // fail loudly at boot, not per request later
}
```

Exit non-zero on startup failure. A server that starts without a database and
returns 500s to every user is worse than a server that never started.

## Connecting to a replica set (needed for transactions)

```bash
docker run -d --name mongo-rs -p 27017:27017 mongo:7 --replSet rs0
docker exec -it mongo-rs mongosh --eval 'rs.initiate()'
```

```
MONGODB_URI=mongodb://localhost:27017/shop?replicaSet=rs0&directConnection=true
```

Without a replica set, `session.startTransaction()` throws *Transaction numbers
are only allowed on a replica set member or mongos*.

## Pitfalls

- **Connecting in a module's top level and importing it everywhere** — works,
  but import order decides when it happens. Prefer an explicit
  `await connectDB()` in `server.mjs`.
- **No graceful shutdown** — SIGTERM during a deploy kills in-flight writes.
  Close the server, then the connection.
- **Opening a connection per request in serverless** — see the cache pattern.
- **`maxPoolSize` higher than the server can take** — Atlas M0 allows ~500
  connections total; 20 functions × 20 pool = failure.
- **Logging the URI** — it contains the password. Log `mongoose.connection.name`
  and host, never the URI.
- **`process.exit()` without `connection.close()`** in tests — leaves handles
  open and hangs Jest for 30 s.

## Cheat sheet

```
npm i mongoose

await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, maxPoolSize: 10 })
mongoose.connection.readyState   // 0 disc, 1 conn, 2 connecting, 3 disconnecting

Order in server.mjs:
  connectDB()  →  app.listen()  →  on SIGINT/SIGTERM: server.close() + connection.close()

Serverless:
  cache the connect *promise* on globalThis, small maxPoolSize

Errors:
  ServerSelectionError → is mongod running? Atlas IP allowlisted?
  Authentication failed → credentials / authSource
  buffering timed out → queried before connecting
```

---

[← 01. MongoDB Basics & Setup](./01-mongodb-basics-and-setup.md) · [15 index](./README.md) · **Next:** [03. Schemas & Models](./03-schemas-and-models.md) →
