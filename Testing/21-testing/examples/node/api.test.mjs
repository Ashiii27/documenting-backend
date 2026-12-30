// Tests the login server from topic 19 through real HTTP. Run: node --test
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SERVER = fileURLToPath(new URL(
  '../../../../Security/19-authentication-and-authorization/examples/server.mjs', import.meta.url));
let server, base;

async function freePort() {
  const probe = net.createServer().listen(0);
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  return port;
}

before(async () => {
  const port = await freePort(); // never a fixed one: two test runs would collide
  base = `http://localhost:${port}`;
  server = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'inherit'] });
  await once(server.stdout, 'data'); // wait until it says it is ready, don't sleep
});
after(() => server.kill());

const call = (method, path, body, token) => fetch(base + path, {
  method,
  headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
  body: body && JSON.stringify(body),
});

// Each test makes its own users, so tests don't depend on each other or on their order.
let count = 0;
async function newUser() {
  const user = { email: `user${++count}@example.com`, password: 'correct horse battery' };
  await call('POST', '/auth/register', user);
  const { accessToken } = await (await call('POST', '/auth/login', user)).json();
  return accessToken;
}

test("a user can't read someone else's note", async () => {
  const [ada, mallory] = await Promise.all([newUser(), newUser()]);
  const note = await (await call('POST', '/notes', { text: 'secret' }, ada)).json();
  assert.equal((await call('GET', `/notes/${note.id}`, null, ada)).status, 200);
  assert.equal((await call('GET', `/notes/${note.id}`, null, mallory)).status, 404);
});

test('nothing private opens without a token', async () => {
  for (const [method, path] of [['GET', '/me'], ['GET', '/notes/1'], ['POST', '/notes'], ['GET', '/admin/users']]) {
    assert.equal((await call(method, path)).status, 401, `${method} ${path}`);
  }
});
