// Everything together, with a real PostgreSQL. Only this shows whether the SQL is right.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.mjs';
import { createPool } from '../src/db.mjs';

const pool = createPool();
let server;
let base;
before(async () => {
  await new Promise((ready, failed) => { server = createApp(pool).listen(0, (err) => (err ? failed(err) : ready())); });
  base = `http://localhost:${server.address().port}`;
});
after(async () => { server.closeAllConnections(); server.close(); await pool.end(); });
beforeEach(async () => {
  await pool.query(await readFile(new URL('../schema.sql', import.meta.url), 'utf8'));
  await pool.query("INSERT INTO books (title, copies) VALUES ('Dune', 1), ('Emma', 5), ('Ulysses', 5), ('Dracula', 5), ('Ivanhoe', 5), ('Kim', 5)");
  await pool.query("INSERT INTO members (name, internal_note) SELECT 'member ' || n, 'secret' FROM generate_series(1, 20) n");
});

async function call(method, path, body) {
  const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const count = (list) => list.reduce((sum, r) => ({ ...sum, [r.status]: (sum[r.status] ?? 0) + 1 }), {});
const copies = async (id) => (await pool.query('SELECT copies FROM books WHERE id = $1', [id])).rows[0].copies;

test('borrow, look at it, give it back, give it back again', async () => {
  const made = await call('POST', '/loans', { bookId: 1, memberId: 1 });
  assert.equal(made.status, 201);
  assert.equal(await copies(1), 0);
  const seen = await call('GET', `/loans/${made.body.id}`);
  assert.equal(seen.body.title, 'Dune');
  assert.ok(!JSON.stringify(seen.body).includes('secret'), 'internal_note must stay inside');
  assert.equal((await call('POST', `/loans/${made.body.id}/return`)).status, 200);
  assert.equal(await copies(1), 1);
  assert.equal((await call('POST', `/loans/${made.body.id}/return`)).body.code, 'already_returned');
  assert.equal(await copies(1), 1);
});

test('20 people want the last copy at the same moment', async () => {
  const all = await Promise.all(Array.from({ length: 20 }, (_, i) => call('POST', '/loans', { bookId: 1, memberId: i + 1 })));
  assert.deepEqual(count(all), { 201: 1, 409: 19 });
  assert.equal(await copies(1), 0);
});

test('one person asks for 5 books at once, 3 are allowed', async () => {
  const all = await Promise.all([2, 3, 4, 5, 6].map((bookId) => call('POST', '/loans', { bookId, memberId: 1 })));
  assert.deepEqual(count(all), { 201: 3, 409: 2 });
});

test('if saving the loan fails, the copy goes back to the shelf', async () => {
  await call('POST', '/loans', { bookId: 2, memberId: 1 });
  const again = await call('POST', '/loans', { bookId: 2, memberId: 1 });
  assert.equal(again.body.code, 'already_borrowed');
  assert.equal(await copies(2), 4); // 5 - 1, not 5 - 2
});

test('nonsense never gets to the database', async () => {
  assert.equal((await call('POST', '/loans', { bookId: '1', memberId: 1 })).status, 422);
  assert.equal((await call('POST', '/loans', { bookId: 1, memberId: 1, dueOn: '2099-01-01' })).status, 422);
  assert.equal((await call('GET', '/loans/abc')).status, 422);
  assert.equal((await call('GET', '/loans/99999999999')).status, 422);
  assert.equal((await call('POST', '/loans', { bookId: 99, memberId: 1 })).status, 404);
});
