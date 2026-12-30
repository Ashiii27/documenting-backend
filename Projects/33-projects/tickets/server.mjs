// One possible solution. Try it yourself first! Nothing to install: node server.mjs (Node 22.13+)
import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';

const SECRET = process.env.TOKEN_SECRET ?? randomBytes(32); // without one, everybody is logged out by a restart
const db = new DatabaseSync(process.env.DB_FILE ?? ':memory:');
db.exec(`
  PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, cents INTEGER NOT NULL CHECK (cents >= 0),
    seats_left INTEGER NOT NULL CHECK (seats_left >= 0));               -- the last line of defence
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users, event_id TEXT NOT NULL REFERENCES events,
    quantity INTEGER NOT NULL, cents INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'paid');
  CREATE TABLE IF NOT EXISTS idempotency_keys (
    user_id TEXT NOT NULL, key TEXT NOT NULL, request_hash TEXT NOT NULL, order_id TEXT NOT NULL REFERENCES orders,
    PRIMARY KEY (user_id, key));`);

class Problem extends Error {
  constructor(status, message, field) { super(message); Object.assign(this, { status, field }); }
}
const one = (sql, ...values) => db.prepare(sql).get(...values);
const run = (sql, ...values) => db.prepare(sql).run(...values).changes;
/** Everything inside happens, or nothing. The work must not contain an await. */
function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// --- people ---
const slowHash = promisify(scrypt), COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 2 ** 26 };
const hashPassword = async (password, salt = randomBytes(16)) => `${salt.toString('hex')}$${(await slowHash(password, salt, 32, COST)).toString('hex')}`;
async function passwordFits(password, saved) {
  const again = await hashPassword(password, Buffer.from(saved.split('$')[0], 'hex'));
  return timingSafeEqual(Buffer.from(again), Buffer.from(saved));
}
const DUMMY = await hashPassword('nobody has this password');

const mac = (text) => createHmac('sha256', SECRET).update(text).digest();
function makeToken(userId) {
  const claims = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + 3_600_000 })).toString('base64url');
  return `${claims}.${mac(claims).toString('base64url')}`;
}
function whoIs(req) {
  const [claims = '', signature = ''] = (req.headers.authorization ?? '').replace(/^Bearer /, '').split('.');
  const given = Buffer.from(signature, 'base64url'), wanted = mac(claims);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw new Problem(401, 'please log in');
  const { sub, exp } = JSON.parse(Buffer.from(claims, 'base64url'));
  if (exp < Date.now()) throw new Problem(401, 'please log in');
  return sub;
}

// --- input ---
async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    if ((size += chunk.length) > 100_000) throw new Problem(413, 'too large');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch { /* the same answer as below */ }
  throw new Problem(400, 'the body must be a JSON object');
}
function text(body, field, { min = 1, max = 200 } = {}) {
  const value = body[field];
  if (typeof value !== 'string' || value.trim().length < min || value.length > max) throw new Problem(422, `must be text of ${min} to ${max} characters`, field);
  return value.trim();
}
function whole(body, field, min, max) {
  const value = body[field];
  if (!Number.isInteger(value) || value < min || value > max) throw new Problem(422, `must be a whole number from ${min} to ${max}`, field);
  return value;
}
const email = (body) => {
  const value = text(body, 'email', { min: 3 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(value)) throw new Problem(422, 'must be an email address', 'email');
  return value;
};

// --- what it can do ---
const showEvent = (row) => ({ id: row.id, name: row.name, cents: row.cents, seatsLeft: row.seats_left });
const showOrder = (row) => ({ id: row.id, eventId: row.event_id, quantity: row.quantity, cents: row.cents });

function placeOrder(userId, eventId, quantity, key) {
  const hash = createHash('sha256').update(JSON.stringify([eventId, quantity])).digest('hex');
  return transaction(() => {
    const before = one('SELECT * FROM idempotency_keys WHERE user_id = ? AND key = ?', userId, key);
    if (before) {
      if (before.request_hash !== hash) throw new Problem(422, 'this key was used for a different order');
      return one('SELECT * FROM orders WHERE id = ?', before.order_id);
    }
    const event = one('SELECT * FROM events WHERE id = ?', eventId);
    if (!event) throw new Problem(404, 'no such event');
    // Check and take in one statement. This stays correct with many servers on a shared database.
    if (!run('UPDATE events SET seats_left = seats_left - ? WHERE id = ? AND seats_left >= ?', quantity, eventId, quantity)) {
      throw new Problem(409, 'not enough seats left');
    }
    const id = randomUUID();
    run('INSERT INTO orders (id, user_id, event_id, quantity, cents) VALUES (?, ?, ?, ?, ?)', id, userId, eventId, quantity, quantity * event.cents);
    run('INSERT INTO idempotency_keys VALUES (?, ?, ?, ?)', userId, key, hash, id);
    return one('SELECT * FROM orders WHERE id = ?', id);
  });
}

function cancelOrder(userId, id) {
  transaction(() => {
    const order = one('SELECT * FROM orders WHERE id = ? AND user_id = ?', id, userId);
    if (!order) throw new Problem(404, 'no such order');
    // Only the first one changes the status, so only the first one gives the seats back.
    if (run("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'paid'", id)) {
      run('UPDATE events SET seats_left = seats_left + ? WHERE id = ?', order.quantity, order.event_id);
    }
  });
}

const routes = {
  'GET /health': () => [200, { status: 'ok' }],
  'POST /users': async (req) => {
    const body = await readJson(req);
    const address = email(body), password = text(body, 'password', { min: 10 });
    const id = randomUUID();
    if (!run('INSERT INTO users VALUES (?, ?, ?) ON CONFLICT DO NOTHING', id, address, await hashPassword(password))) throw new Problem(409, 'that email is taken');
    return [201, { id, email: address }];
  },
  'POST /sessions': async (req) => {
    const body = await readJson(req);
    const user = one('SELECT * FROM users WHERE email = ?', email(body));
    const fits = await passwordFits(text(body, 'password'), user?.password ?? DUMMY);
    if (!user || !fits) throw new Problem(401, 'wrong email or password');
    return [201, { token: makeToken(user.id) }];
  },
  'POST /events': async (req) => {
    whoIs(req);
    const body = await readJson(req);
    const id = randomUUID();
    run('INSERT INTO events (id, name, cents, seats_left) VALUES (?, ?, ?, ?)', id, text(body, 'name'), whole(body, 'cents', 0, 10_000_000), whole(body, 'seats', 1, 100_000));
    return [201, showEvent(one('SELECT * FROM events WHERE id = ?', id))];
  },
  'GET /events/:id': (req, id) => {
    const event = one('SELECT * FROM events WHERE id = ?', id);
    if (!event) throw new Problem(404, 'no such event');
    return [200, showEvent(event)];
  },
  'POST /events/:id/orders': async (req, id) => {
    const userId = whoIs(req), key = req.headers['idempotency-key'];
    if (!key || key.length > 200) throw new Problem(400, 'send an Idempotency-Key header');
    return [201, showOrder(placeOrder(userId, id, whole(await readJson(req), 'quantity', 1, 10), key))];
  },
  'GET /orders/:id': (req, id) => {
    const order = one('SELECT * FROM orders WHERE id = ? AND user_id = ?', id, whoIs(req));
    if (!order) throw new Problem(404, 'no such order');
    return [200, showOrder(order)];
  },
  'DELETE /orders/:id': (req, id) => {
    cancelOrder(whoIs(req), id);
    return [204];
  },
};

const server = http.createServer(async (req, res) => {
  const [, first, id, last] = req.url.split('?')[0].split('/');
  const route = routes[`${req.method} /${first}${id === undefined ? '' : '/:id'}${last === undefined ? '' : `/${last}`}`];
  let status, body;
  try {
    if (!route) throw new Problem(404, 'no such address');
    [status, body] = await route(req, id);
  } catch (err) {
    if (!(err instanceof Problem)) console.error(err); // for us, not for the user
    status = err.status ?? 500;
    body = { error: err.status ? err.message : 'something went wrong', ...(err.field && { field: err.field }) };
  }
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(body && JSON.stringify(body));
});
server.listen(process.env.PORT ?? 3000, () => console.log(`listening on port ${server.address().port}`));
process.on('SIGTERM', () => server.close(() => { db.close(); process.exit(0); }));
