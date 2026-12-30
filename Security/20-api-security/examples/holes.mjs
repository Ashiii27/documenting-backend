// Seven common holes. For each one: the attack, the careless code, the safe code.
// Everything runs on this machine, against itself. Run: node holes.mjs
import { exec, execFile } from 'node:child_process';
import dns from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';

const title = (text) => console.log(`\n=== ${text}`);
const line = (label, value) => console.log(`${label.padEnd(10)} ${value}`);
const attempt = async (work) => {
  try {
    return await work();
  } catch (err) {
    return `refused: ${err.message}`;
  }
};

title('1. SQL injection');
const db = new DatabaseSync(':memory:');
db.exec(`CREATE TABLE users (name TEXT, secret TEXT); CREATE TABLE products (name TEXT, price INT);
  INSERT INTO users VALUES ('ada', 'ada-api-key'), ('alan', 'alan-api-key');
  INSERT INTO products VALUES ('tea', 3), ('cake', 5);`);
const search = "x' UNION SELECT name, secret FROM users --";
line('attack', search);
line('careless', JSON.stringify(db.prepare(`SELECT name, price FROM products WHERE name = '${search}'`).all()));
line('safe', JSON.stringify(db.prepare('SELECT name, price FROM products WHERE name = ?').all(search)));

title('2. Sorting: a placeholder cannot help here');
const order = "(CASE WHEN (SELECT secret FROM users WHERE name = 'ada') LIKE 'a%' THEN price ELSE -price END)";
const names = (rows) => rows.map((row) => row.name).join(', ');
line('attack', order);
line('careless', `${names(db.prepare(`SELECT * FROM products ORDER BY ${order}`).all())}  ← the order answers "does the key start with a?"`);
const SORTS = { name: 'name', price: 'price' };
line('safe', `${names(db.prepare(`SELECT * FROM products ORDER BY ${SORTS[order] ?? 'name'}`).all())}  ← not on the list, so the default is used`);

title('3. Command injection');
const file = 'photo.png; echo YOU HAVE BEEN HACKED';
line('attack', file);
line('careless', (await promisify(exec)(`echo resizing ${file}`)).stdout.trim().replace('\n', ' / '));
line('safe', (await promisify(execFile)('echo', ['resizing', file])).stdout.trim());

title('4. Path traversal');
const UPLOADS = '/srv/app/uploads';
const wanted = '../../../etc/passwd';
line('attack', wanted);
line('careless', path.join(UPLOADS, wanted));
line('safe', await attempt(() => {
  const full = path.resolve(UPLOADS, wanted);
  if (!full.startsWith(UPLOADS + path.sep)) throw new Error('outside the uploads folder');
  return full;
}));

title('5. Making your server call itself (SSRF)');
const inside = http.createServer((req, res) => {
  if (req.url === '/hop') return res.writeHead(302, { location: '/' }).end();
  res.end('internal admin page');
});
await new Promise((ready) => inside.listen(0, '127.0.0.1', ready));
const port = inside.address().port;
const PRIVATE = new net.BlockList();
for (const [address, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]]) PRIVATE.addSubnet(address, bits);
for (const [address, bits] of [['::1', 128], ['::', 128], ['fc00::', 7], ['fe80::', 10], ['::ffff:0:0', 96]]) {
  PRIVATE.addSubnet(address, bits, 'ipv6');
}
async function carelessFetch(url) {
  if (url.includes('localhost') || url.includes('127.0.0.1')) throw new Error('blocked');
  return (await fetch(url)).text();
}
async function saferFetch(url) {
  const { protocol, hostname } = new URL(url);
  if (!['http:', 'https:'].includes(protocol)) throw new Error('only http and https');
  const found = await dns.lookup(hostname.replace(/^\[|\]$/g, ''), { all: true });
  if (found.some(({ address, family }) => PRIVATE.check(address, `ipv${family}`))) throw new Error('private address');
  return (await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(3000) })).text();
}
for (const url of [`http://127.0.0.1:${port}/`, `http://2130706433:${port}/`, `http://0x7f.1:${port}/`, `http://127.1:${port}/hop`]) {
  line('attack', url);
  line('  careless', await attempt(() => carelessFetch(url)));
  line('  safe', await attempt(() => saferFetch(url)));
}
inside.close();

title('6. A slow regular expression (ReDoS)');
const careless = /^(\w+\s?)+$/;
const safe = /^\w+(\s\w+)*$/;
const time = (regex, text) => {
  const start = performance.now();
  regex.test(text);
  return `${(performance.now() - start).toFixed(1)} ms`;
};
for (const length of [16, 20, 24]) {
  const text = `${'a'.repeat(length)}!`;
  line('attack', `${length} letters and a "!"   careless ${time(careless, text)}   safe ${time(safe, text)}`);
}

title('7. Prototype pollution');
const merge = (target, source) => {
  for (const key in source) {
    if (typeof source[key] === 'object') target[key] = merge(target[key] ?? {}, source[key]);
    else target[key] = source[key];
  }
  return target;
};
const settings = '{"theme":"dark","__proto__":{"isAdmin":true}}';
line('attack', settings);
merge({}, JSON.parse(settings));
line('careless', `a brand new empty object has isAdmin = ${{}.isAdmin}`);
delete Object.prototype.isAdmin;
const pick = ({ theme }) => ({ theme });
pick(JSON.parse(settings));
line('safe', `a brand new empty object has isAdmin = ${{}.isAdmin}`);
