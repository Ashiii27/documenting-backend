// A JSON file against a database, twice. Nothing to install: SQLite is built into Node.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const folder = mkdtempSync(path.join(tmpdir(), 'shop-'));
const file = path.join(folder, 'shop.json');
const db = new DatabaseSync(path.join(folder, 'shop.db'));

// 1. 50 orders arrive at the same moment.
writeFileSync(file, '[]');
async function saveToFile(order) {
  const orders = JSON.parse(await readFile(file, 'utf8'));
  orders.push(order);
  await writeFile(file, JSON.stringify(orders));
}
db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, email TEXT, cents INTEGER CHECK (cents > 0))');
const insert = db.prepare('INSERT INTO orders (email, cents) VALUES (?, ?)');

const results = await Promise.allSettled(Array.from({ length: 50 }, (_, i) => saveToFile({ email: `a${i}@example.com`, cents: 500 })));
for (let i = 0; i < 50; i++) insert.run(`a${i}@example.com`, 500);
let kept;
try { kept = `${JSON.parse(readFileSync(file, 'utf8')).length} left`; } catch { kept = 'broken'; }
console.log(`50 orders at once    file: ${kept}, ${results.filter((r) => r.status === 'rejected').length} errors    database: ${db.prepare('SELECT count(*) AS n FROM orders').get().n} left`);

// 2. Find one order among 200,000.
const many = Array.from({ length: 200_000 }, (_, i) => ({ id: i + 100, email: `b${i}@example.com`, cents: 500 }));
writeFileSync(file, JSON.stringify(many));
db.exec('BEGIN');
for (const o of many) insert.run(o.email, o.cents);
db.exec('COMMIT');
const time = (label, work) => {
  work();
  const start = performance.now();
  const found = work();
  console.log(`${label.padEnd(26)} ${(performance.now() - start).toFixed(2).padStart(8)} ms   ${found.email}`);
};
const wanted = 'b150000@example.com';
const find = db.prepare('SELECT email FROM orders WHERE email = ?');
time('file: read and search', () => JSON.parse(readFileSync(file, 'utf8')).find((o) => o.email === wanted));
time('database: without index', () => find.get(wanted));
db.exec('CREATE INDEX orders_email ON orders (email)');
const indexed = db.prepare('SELECT email FROM orders WHERE email = ?');
time('database: with index', () => indexed.get(wanted));

// 3. Nonsense.
try { insert.run('ada@example.com', -500); } catch (err) { console.log('database refuses -500:', err.message); }
