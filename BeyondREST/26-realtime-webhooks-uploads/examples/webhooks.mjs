// Receiving webhooks: is it really them, is it new, and have I seen it before?
// Run: node webhooks.mjs
import { createHmac, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';

const SECRET = 'for-learning-only';
const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE events (id TEXT PRIMARY KEY, body TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)');

export const sign = (time, body, secret = SECRET) => createHmac('sha256', secret).update(`${time}.${body}`).digest('hex');

export function check(headers, rawBody, now = Date.now()) {
  const time = Number(headers['x-timestamp']);
  if (!Number.isFinite(time) || Math.abs(now - time) > 5 * 60_000) return 'too old';
  const expected = Buffer.from(sign(time, rawBody), 'hex');
  const given = Buffer.from(String(headers['x-signature'] ?? ''), 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 'wrong signature';
  return null;
}

let down = 0; // answer the next few calls with an error
const server = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString(); // the exact text that arrived
  if (down-- > 0) return res.writeHead(503).end();
  const problem = check(req.headers, raw);
  if (problem) return res.writeHead(400).end(problem);
  // Write it down, answer, and do the work later. The primary key refuses the second copy.
  const isNew = db.prepare('INSERT INTO events (id, body) VALUES (?, ?) ON CONFLICT DO NOTHING').run(JSON.parse(raw).id, raw).changes;
  res.writeHead(200).end(isNew ? 'saved' : 'seen it before');
}).listen(0);
await once(server, 'listening');

async function post(body, { time = Date.now(), signature = sign(time, body) } = {}) {
  const res = await fetch(`http://localhost:${server.address().port}/`, {
    method: 'POST', body, headers: { 'x-timestamp': time, 'x-signature': signature } });
  return `${res.status} ${await res.text()}`.trim();
}
/** The sending side: keep trying, and wait longer each time. */
async function deliver(body, tries = 5) {
  for (let i = 0; i < tries; i++) {
    const answer = await post(body);
    console.log(`  try ${i + 1}: ${answer}`);
    if (answer.startsWith('2')) return;
    await sleep(20 * 2 ** i);
  }
}
const show = (label, value) => console.log(`${label.padEnd(38)} ${value}`);
const body = '{ "id": "evt_1", "type": "order.paid", "cents": 1050 }';
show('a real event', await post(body));
show('the same one again', await post(body));
show('someone changed the amount', await post(body.replace('1050', '1'), { signature: sign(Date.now(), body) }));
show('no signature', await post(body, { signature: '' }));
show('a real one, recorded an hour ago', await post(body, { time: Date.now() - 3_600_000 }));

const time = Date.now();
const reprinted = JSON.stringify(JSON.parse(body));
show('checked against the text that arrived', check({ 'x-timestamp': time, 'x-signature': sign(time, body) }, body) ?? 'ok');
show('checked against JSON.parse → stringify', check({ 'x-timestamp': time, 'x-signature': sign(time, body) }, reprinted) ?? 'ok');

console.log('the receiver is restarting:');
down = 2;
await deliver('{ "id": "evt_2", "type": "order.shipped" }');
show('events to process', db.prepare('SELECT count(*) AS n FROM events WHERE done = 0').get().n);
server.close();
