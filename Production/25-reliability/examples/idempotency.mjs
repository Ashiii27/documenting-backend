// "Pay" was pressed once. The answer got lost. Is it safe to press again?
// Run: node idempotency.mjs   (Node 22.13 or newer, nothing to install)
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';

const db = new DatabaseSync(':memory:');
db.exec(`
  CREATE TABLE charges (id TEXT PRIMARY KEY, customer TEXT NOT NULL, cents INTEGER NOT NULL);
  CREATE TABLE idempotency_keys (
    customer TEXT NOT NULL, key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    status INTEGER, body TEXT,          -- empty while the first request is still running
    PRIMARY KEY (customer, key)
  );`);

async function charge(customer, cents) {
  await sleep(50); // the bank takes a moment
  const id = randomUUID();
  db.prepare('INSERT INTO charges VALUES (?, ?, ?)').run(id, customer, cents);
  return { status: 201, body: JSON.stringify({ id, cents }) };
}

async function chargeOnce(customer, key, rawBody) {
  if (!key) return { status: 400, body: '{"error":"send an Idempotency-Key header"}' };
  const hash = createHash('sha256').update(rawBody).digest('hex');
  // One statement decides who is first. "Look, then insert" would let two through.
  const first = db.prepare('INSERT INTO idempotency_keys (customer, key, request_hash) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
    .run(customer, key, hash).changes === 1;
  if (!first) {
    const saved = db.prepare('SELECT * FROM idempotency_keys WHERE customer = ? AND key = ?').get(customer, key);
    if (saved.request_hash !== hash) return { status: 422, body: '{"error":"this key was used for a different request"}' };
    if (saved.status === null) return { status: 409, body: '{"error":"still working on it, try again soon"}' };
    return { status: saved.status, body: saved.body, replayed: true };
  }
  const answer = await charge(customer, JSON.parse(rawBody).cents);
  db.prepare('UPDATE idempotency_keys SET status = ?, body = ? WHERE customer = ? AND key = ?')
    .run(answer.status, answer.body, customer, key);
  return answer;
}

let loseNextAnswer = false;
const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const customer = 'ada'; // in real life: from the login, never from the request
  const answer = req.url === '/careless'
    ? await charge(customer, JSON.parse(raw).cents)
    : await chargeOnce(customer, req.headers['idempotency-key'], raw);
  if (loseNextAnswer) {
    loseNextAnswer = false;
    return req.socket.destroy(); // the work is done, but the client will never hear about it
  }
  res.writeHead(answer.status, { 'content-type': 'application/json', ...(answer.replayed && { 'idempotent-replayed': 'true' }) });
  res.end(answer.body);
}).listen(0);
await once(server, 'listening');

const base = `http://localhost:${server.address().port}`;
async function pay(path, key, cents = 500) {
  try {
    const res = await fetch(base + path, {
      method: 'POST', body: JSON.stringify({ cents }), headers: key ? { 'idempotency-key': key } : {},
    });
    const replayed = res.headers.has('idempotent-replayed') ? ' (saved answer, sent again)' : '';
    const { error = '' } = await res.json();
    return `${res.status} ${error}${replayed}`.trim();
  } catch {
    return 'no answer: the connection broke';
  }
}
const charges = () => db.prepare('SELECT count(*) AS n FROM charges').get().n;
const show = (label, value) => console.log(`  ${label.padEnd(34)} ${value}`);

console.log('careless');
loseNextAnswer = true;
show('pay', await pay('/careless'));
show('try again', await pay('/careless'));
show('times charged', charges());

db.exec('DELETE FROM charges');
console.log('with an Idempotency-Key');
const key = randomUUID();
loseNextAnswer = true;
show('pay', await pay('/charges', key));
show('try again, same key', await pay('/charges', key));
show('same key, different amount', await pay('/charges', key, 900));
show('times charged', charges());

db.exec('DELETE FROM charges');
console.log('a double click: two at the same moment');
const click = randomUUID();
const [a, b] = await Promise.all([pay('/charges', click), pay('/charges', click)]);
show('first', a);
show('second', b);
show('times charged', charges());
server.close();
