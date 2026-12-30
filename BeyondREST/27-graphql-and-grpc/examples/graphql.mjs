// GraphQL: one address, and the client says what it wants. Run: npm install && node graphql.mjs
import { DatabaseSync } from 'node:sqlite';
import { buildSchema, graphql, parse, validate, Kind } from 'graphql';

const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT, cents INT, author_id INT)');
for (let i = 1; i <= 10; i++) db.prepare('INSERT INTO authors VALUES (?, ?)').run(i, `author ${i}`);
for (let i = 1; i <= 50; i++) db.prepare('INSERT INTO books VALUES (?, ?, ?, ?)').run(i, `book ${i}`, 1000 + i, 1 + (i % 10));
let queries = 0;
const sql = (text, ...values) => { queries++; return db.prepare(text).all(...values); };

const schema = buildSchema(`
  type Author { id: ID!, name: String!, books: [Book!]! }
  type Book   { id: ID!, title: String!, cents: Int!, author: Author! }
  type Query  { books(first: Int = 50): [Book!]!, book(id: ID!): Book }
`);

/** Collects all ids asked for in this moment, then fetches them together. (Use the "dataloader" package.) */
function loader(fetchMany) {
  let waiting = new Map();
  return (id) => {
    if (waiting.size === 0) {
      queueMicrotask(() => process.nextTick(() => {
        const batch = waiting;
        waiting = new Map();
        const found = fetchMany([...batch.keys()]);
        for (const [key, { resolve }] of batch) resolve(found.get(key));
      }));
    }
    if (!waiting.has(id)) waiting.set(id, Promise.withResolvers());
    return waiting.get(id).promise;
  };
}

function api({ batched }) {
  const loadAuthor = loader((ids) => new Map(
    sql(`SELECT * FROM authors WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids).map((a) => [a.id, a])));
  const book = (row) => ({ ...row, author: async () => author(
    batched ? await loadAuthor(row.author_id) : sql('SELECT * FROM authors WHERE id = ?', row.author_id)[0]) });
  const author = (row) => ({ ...row, books: () => sql('SELECT * FROM books WHERE author_id = ?', row.id).map(book) });
  return {
    books: ({ first }) => sql('SELECT * FROM books LIMIT ?', Math.min(first, 100)).map(book),
    book: ({ id }) => sql('SELECT * FROM books WHERE id = ?', id).map(book)[0] ?? null,
  };
}

async function run(source, options = { batched: true }) {
  queries = 0;
  const start = performance.now();
  const result = await graphql({ schema, source, rootValue: api(options) });
  return { ...result, queries, ms: performance.now() - start, bytes: JSON.stringify(result.data ?? null).length };
}

console.log('1. ask for exactly what you need');
console.log('  ', JSON.stringify((await run('{ book(id: 7) { title author { name } } }')).data));

console.log('2. fifty books, each with its author');
const list = '{ books { title author { name } } }';
console.log('   one query per book:', (await run(list, { batched: false })).queries, 'database queries');
console.log('   with a loader:     ', (await run(list)).queries, 'database queries');

console.log('3. an unfriendly question');
const nested = (depth) => `{ books { ${'author { books { '.repeat(depth)} id ${'} }'.repeat(depth)} } }`;
for (const depth of [0, 1, 2]) {
  const { bytes, ms } = await run(nested(depth));
  console.log(`   ${String(nested(depth).length).padStart(3)} characters → ${bytes.toLocaleString('en').padStart(9)} bytes, ${ms.toFixed(0)} ms`);
}

/** Refuse questions that go too deep, before running them. */
function depthOf(node) {
  const children = node.selectionSet?.selections ?? [];
  // A real limit must also follow fragments. Refusing them keeps this example short.
  if (children.some((child) => child.kind !== Kind.FIELD)) return Infinity;
  return (node.kind === Kind.FIELD ? 1 : 0) + Math.max(0, ...children.map(depthOf));
}
const allowed = (source, max = 4) => {
  const document = parse(source);
  if (validate(schema, document).length) return 'not valid';
  return Math.max(...document.definitions.map(depthOf)) <= max ? 'allowed' : 'refused before running';
};
console.log('   with a depth limit of 4:', [0, 1, 2].map((d) => allowed(nested(d))).join(', '));

console.log('4. mistakes');
console.log('   a field that does not exist:', (await run('{ book(id: 7) { titel } }')).errors[0].message);
console.log('   a book that does not exist: ', JSON.stringify((await run('{ book(id: 999) { title } }')).data));
