import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.mjs';

let server;
let base;
before(async () => {
  await new Promise((ready, failed) => { server = createApp().listen(0, (err) => (err ? failed(err) : ready())); });
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

async function call(method, path, { body, headers = {} } = {}) {
  const json = body === undefined ? {} : { 'content-type': 'application/json' };
  const res = await fetch(base + path, { method, headers: { ...json, ...headers }, body: typeof body === 'object' ? JSON.stringify(body) : body });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}
const create = async (title) => (await call('POST', '/v1/tasks', { body: { title } })).body;

test('create, read, change, delete', async () => {
  const made = await call('POST', '/v1/tasks', { body: { title: ' buy tea ' } });
  assert.equal(made.status, 201);
  assert.equal(made.body.title, 'buy tea');
  const address = made.headers.get('location');
  assert.deepEqual((await call('GET', address)).body, made.body);
  assert.equal((await call('PATCH', address, { body: { done: true } })).body.title, 'buy tea');
  assert.equal((await call('PUT', address, { body: { title: 'buy milk' } })).body.done, false); // PUT resets what is missing
  assert.equal((await call('DELETE', address)).status, 204);
  assert.equal((await call('GET', address)).status, 404);
});

test('every mistake gets its own status, and all have the same shape', async () => {
  const { id } = await create('x');
  const cases = [
    [400, 'broken_json', 'POST', '/v1/tasks', { body: '{"title":' }],
    [400, 'bad_number', 'GET', '/v1/tasks/abc'],
    [400, 'unknown_filter', 'GET', '/v1/tasks?stauts=open'],
    [400, 'broken_address', 'GET', '/v1/tasks/%zz'],
    [404, 'no_such_task', 'GET', '/v1/tasks/999'],
    [404, 'no_such_address', 'GET', '/v1/nope'],
    [405, 'wrong_method', 'PUT', '/v1/tasks', { body: { title: 'x' } }],
    [413, 'too_large', 'POST', '/v1/tasks', { body: { title: 'x'.repeat(60_000) } }],
    [415, 'json_please', 'POST', '/v1/tasks', { body: 'title=x', headers: { 'content-type': 'application/x-www-form-urlencoded' } }],
    [422, 'invalid', 'POST', '/v1/tasks', { body: {} }],
    [422, 'invalid', 'POST', '/v1/tasks', { body: { title: 'x', isAdmin: true } }],
    [422, 'invalid', 'PATCH', `/v1/tasks/${id}`, { body: {} }],
  ];
  for (const [status, code, method, path, options] of cases) {
    const res = await call(method, path, options);
    assert.deepEqual([res.status, res.body.status, res.body.code], [status, status, code], `${method} ${path}`);
    assert.match(res.headers.get('content-type'), /^application\/problem\+json/);
    assert.equal(typeof res.body.detail, 'string');
  }
});

test('turning pages finds everything exactly once, even if a task disappears', async () => {
  const made = [];
  for (let i = 0; i < 7; i++) made.push((await create(`page ${i}`)).id);
  const seen = [];
  let address = `/v1/tasks?limit=3&after=${made[0] - 1}`;
  while (address) {
    const { body } = await call('GET', address);
    seen.push(...body.items.map((t) => t.id));
    if (seen.length === 3) await call('DELETE', `/v1/tasks/${made[0]}`); // while we're on page 1
    address = body.next;
  }
  assert.deepEqual(seen, made);
});

test('two people change the same task: the second one is told', async () => {
  const { id } = await create('shared');
  const etag = (await call('GET', `/v1/tasks/${id}`)).headers.get('etag');
  const ada = await call('PATCH', `/v1/tasks/${id}`, { body: { title: 'from ada' }, headers: { 'if-match': etag } });
  const bob = await call('PATCH', `/v1/tasks/${id}`, { body: { title: 'from bob' }, headers: { 'if-match': etag } });
  assert.deepEqual([ada.status, bob.status], [200, 412]);
  assert.equal((await call('GET', `/v1/tasks/${id}`)).body.title, 'from ada');
});

test('version 1 and 2 show the same task differently', async () => {
  const { id } = await create('both');
  const one = await call('GET', `/v1/tasks/${id}`);
  const two = await call('GET', `/v2/tasks/${id}`);
  assert.equal(one.body.done, false);
  assert.equal(two.body.state, 'open');
  assert.match(one.headers.get('deprecation'), /^@\d+$/);
  assert.equal(two.headers.get('deprecation'), null);
});
