// Plays both a normal user and an attacker. Start the server first, then run:
//   node attack.mjs http://localhost:3000
const BASE = process.argv[2] ?? 'http://localhost:3000';

async function call(method, path, { body, token, refresh } = {}) {
  const start = performance.now();
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token && { authorization: `Bearer ${token}` }),
      ...(refresh && { cookie: `refresh=${refresh}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return {
    status: res.status,
    data: text ? JSON.parse(text) : null,
    refresh: res.headers.get('set-cookie')?.match(/refresh=([^;]*)/)?.[1],
    ms: Math.round(performance.now() - start),
  };
}
const show = (label, { status, data }) => console.log(`${label.padEnd(44)} ${status} ${JSON.stringify(data?.error ?? 'ok')}`);

const password = 'correct horse battery';
const ada = { email: 'ada@example.com', password };
const mallory = { email: 'mallory@example.com', password };

console.log('--- signing up');
show('Ada signs up', await call('POST', '/auth/register', { body: ada }));
show('Mallory signs up and asks to be admin', await call('POST', '/auth/register', { body: { ...mallory, role: 'admin' } }));

console.log('--- guessing');
const wrong = await call('POST', '/auth/login', { body: { ...ada, password: 'wrong password!' } });
const unknown = await call('POST', '/auth/login', { body: { email: 'nobody@example.com', password } });
show(`real email, wrong password (${wrong.ms} ms)`, wrong);
show(`email that doesn't exist (${unknown.ms} ms)`, unknown);

console.log('--- reaching for things that belong to others');
const a = await call('POST', '/auth/login', { body: ada });
const m = await call('POST', '/auth/login', { body: mallory });
const note = await call('POST', '/notes', { token: a.data.accessToken, body: { text: 'my secret' } });
show('Ada reads her note', await call('GET', `/notes/${note.data.id}`, { token: a.data.accessToken }));
show("Mallory reads Ada's note", await call('GET', `/notes/${note.data.id}`, { token: m.data.accessToken }));
show('Mallory opens the admin page', await call('GET', '/admin/users', { token: m.data.accessToken }));
const [head, body, signature] = m.data.accessToken.split('.');
const claims = JSON.parse(Buffer.from(body, 'base64url'));
const forged = [head, Buffer.from(JSON.stringify({ ...claims, role: 'admin' })).toString('base64url'), signature].join('.');
show('Mallory edits her token to say admin', await call('GET', '/admin/users', { token: forged }));

console.log('--- a stolen refresh token');
const stolen = a.refresh;
const renewed = await call('POST', '/auth/refresh', { refresh: a.refresh });
show('Ada refreshes, and gets a new token', renewed);
show('the thief uses the old one', await call('POST', '/auth/refresh', { refresh: stolen }));
show("Ada's new one has been cancelled too", await call('POST', '/auth/refresh', { refresh: renewed.refresh }));

console.log('--- logging out');
const again = await call('POST', '/auth/login', { body: ada });
show('Ada logs out', await call('POST', '/auth/logout', { refresh: again.refresh }));
show('her refresh token', await call('POST', '/auth/refresh', { refresh: again.refresh }));
show('her access token, until it expires', await call('GET', '/me', { token: again.data.accessToken }));
