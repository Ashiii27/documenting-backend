// "First look, then write." 20 people want the last copy at the same moment.
import { readFile } from 'node:fs/promises';
import { createPool } from './src/db.mjs';

const pool = createPool();
let sql = await readFile(new URL('schema.sql', import.meta.url), 'utf8');
sql = sql.replace('CHECK (copies >= 0)', ''); // and the database doesn't know the rule either
await pool.query(sql);
await pool.query("INSERT INTO books (title, copies) VALUES ('Dune', 1)");
await pool.query("INSERT INTO members (name) SELECT 'member ' || n FROM generate_series(1, 20) n");

async function borrow(memberId) {
  const { rows: [book] } = await pool.query('SELECT copies FROM books WHERE id = 1');
  if (book.copies < 1) return 'none left';
  await pool.query('UPDATE books SET copies = copies - 1 WHERE id = 1');
  await pool.query('INSERT INTO loans (book_id, member_id, due_on) VALUES (1, $1, now())', [memberId]);
  return 'borrowed';
}

const all = await Promise.all(Array.from({ length: 20 }, (_, i) => borrow(i + 1)));
const { rows: [book] } = await pool.query('SELECT copies FROM books WHERE id = 1');
console.log(`1 copy, ${all.filter((a) => a === 'borrowed').length} loans, on the shelf: ${book.copies}`);
await pool.end();
