// The same shop, once as tables and once as documents. SQLite is built into Node.
import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync(':memory:');
db.exec(`
  CREATE TABLE people (id INTEGER PRIMARY KEY, name TEXT);
  CREATE TABLE orders (id INTEGER PRIMARY KEY, person_id INTEGER REFERENCES people, item TEXT, cents INTEGER);
  INSERT INTO people VALUES (1, 'Ada'), (2, 'Bob'), (3, 'Cem');
  INSERT INTO orders VALUES (1, 1, 'tea', 500), (2, 1, 'cup', 900), (3, 2, 'tea', 500);
`);
const documents = [ // one document per person, with their orders inside
  { _id: 1, name: 'Ada', orders: [{ item: 'tea', cents: 500 }, { item: 'cup', cents: 900 }] },
  { _id: 2, name: 'Bob', orders: [{ item: 'tea', cents: 500 }] },
  { _id: 3, name: 'Cem', orders: [] },
];
const show = (rows) => rows.map((r) => ({ ...r }));

console.log('Question 1: everything about Ada');
console.log('  tables:   ', show(db.prepare('SELECT p.name, o.item FROM people p LEFT JOIN orders o ON o.person_id = p.id WHERE p.id = 1').all()));
console.log('  documents:', JSON.stringify(documents.find((d) => d._id === 1)));

console.log('Question 2: how much tea was sold?');
console.log('  tables:   ', show(db.prepare("SELECT count(*) AS pieces, sum(cents) AS cents FROM orders WHERE item = 'tea'").all()));
const tea = documents.flatMap((d) => d.orders).filter((o) => o.item === 'tea'); // every person has to be unpacked
console.log('  documents:', { pieces: tea.length, cents: tea.reduce((sum, o) => sum + o.cents, 0) });
