# 02. Connecting with Mongoose

> The database is off. Your server starts cheerfully, reports "listening", and each visitor waits ten seconds for an error.

## 1. Right from the start

```js
import mongoose from 'mongoose';
import { createApp } from './app.mjs';

mongoose.set('strictQuery', 'throw');          // typing mistakes in filters: see note 4
mongoose.set('runValidators', true);           // rules also when changing: see note 5

await mongoose.connect(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 5000,              // instead of 30 seconds
  maxPoolSize: 10,
});

const server = createApp().listen(3000, (err) => {
  if (err) throw err;                          // in Express 5, the error arrives here
  console.log('http://localhost:3000');
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(async () => {
    await mongoose.disconnect();               // only when the last answers are out
  }));
}
```

The order is the important part:

```mermaid
flowchart LR
  a["connect to<br/>database"] --> b["accept<br/>visitors"] --> d["accept<br/>nobody new"] --> e["finish the<br/>running ones"] --> f["disconnect<br/>database"]
```

If the database isn't there, the `await` throws, and the program ends. That's **good**: whoever looks after your server (Docker, Kubernetes) notices and starts it again. A server that runs but can't do anything is worse.

⚠️ Many examples have `app.listen(3000, () => console.log('running'))`. In Express 5, this function is also called if the port is taken. Then it says "running", and nothing's running.

## 2. Why it takes ten seconds

Mongoose is patient. If you ask before it's connected, it keeps the question and waits:

```
MongooseError: Operation `users.find()` buffering timed out after 10000ms
```

This message hardly ever means "the database is slow". It means: **there was never a connection**. Either the `await` in front of `connect` is missing, or `connect` failed and nobody looked. Or, a popular one: there are two versions of `mongoose` in the project, one connected and the other one asked.

If you'd rather have the error at once: `mongoose.set('bufferCommands', false)`.

## 3. The address

```
mongodb://user:password@127.0.0.1:27018/shop?authSource=admin
                                        └─┬┘
                                       database
```

⚠️ **If you leave out the database**, MongoDB takes the one called `test`. No error, your data are simply "gone": they're in the wrong drawer. That's the first thing to check if a collection is surprisingly empty.

| Message | Means |
|---|---|
| `MongooseServerSelectionError` | not found: is it running? right port? with Atlas: is your IP allowed? |
| `Authentication failed` | wrong password, or `?authSource=admin` is missing |
| `querySrv ENOTFOUND` | typing mistake in the `mongodb+srv://` address, or your network doesn't let it through |
| `getaddrinfo ENOTFOUND` | the name exists only [between containers](../15b-postgresql-prisma/03-setting-up-postgresql.md) |
| waits, although it's running | a replica set reports the address `127.0.0.1:27017`, which is wrong from outside. Add `?directConnection=true` |

Never write the whole address to the log. The password is in it. `mongoose.connection.name` and `.host` are enough.

## 4. One for all

`mongoose.connect` opens a **pool**: up to `maxPoolSize` connections that all the requests share (100 if you don't say anything). Call it **once** at the start, never in a route.

Calculate: 5 servers × 100 = 500 connections. That's the limit of the free plan at Atlas. [More about this](../22-databases-in-depth/04-connection-pools.md).

## 5. Is it still there? (For later)

`mongoose.connection.readyState` is `1` when connected (`0` no, `2` just connecting, `3` just disconnecting). For a [health check](../../Operations/29-observability/) of the kind "may I send visitors?", that's right:

```js
app.get('/ready', (req, res) => {
  res.sendStatus(mongoose.connection.readyState === 1 ? 200 : 503);
});
```

⚠️ But not for "should I be restarted?". If the database is gone for a minute, a restart of all your servers helps nobody. They connect again by themselves.

## 6. Functions in the cloud (For later)

With Lambda, Vercel and the like, your program is started anew again and again. If you connect inside the function each time, you soon have thousands of connections. Remember the **promise**, outside:

```js
let connection;
export const connect = () => (connection ??= mongoose.connect(process.env.MONGODB_URI, { maxPoolSize: 5 })
  .catch((err) => { connection = undefined; throw err; }));     // otherwise it remembers the failure forever
```

The line with `catch` is missing in most examples. Without it, a single failed attempt means that this instance never works again.

## Cheat sheet

```
await connect, then listen        end: server.close, then disconnect
serverSelectionTimeoutMS: 5000
"buffering timed out"             never connected
data "gone"?                      no database name in the address → test
directConnection=true             a replica set in a container
one pool, once                    never connect in a route
strictQuery 'throw', runValidators true
```

---

[← 01. MongoDB basics](./01-mongodb-basics-and-setup.md) · [15 index](./README.md) · **Next:** [03. Schemas and models](./03-schemas-and-models.md) →
