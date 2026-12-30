import { readFile } from 'node:fs/promises';
import { createApp } from './app.mjs';
import { createPool } from './db.mjs';

const pool = createPool();
pool.on('error', (err) => console.error('a resting connection broke:', err.message)); // without this line, that ends the program

if (process.argv.includes('--reset')) {
  await pool.query(await readFile(new URL('../schema.sql', import.meta.url), 'utf8'));
  await pool.query("INSERT INTO books (title, copies) VALUES ('Dune', 1), ('Emma', 5), ('Ulysses', 5), ('Dracula', 5)");
  await pool.query("INSERT INTO members (name, internal_note) VALUES ('Ada', 'always late'), ('Bob', NULL)");
}

const port = process.env.PORT ?? 3000;
const server = createApp(pool).listen(port, (err) => {
  if (err) throw err;
  console.log(`http://localhost:${port}/loans`);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(async () => { // first finish what's running
    await pool.end(); // and only then the database
  }));
}
