// "JavaScript has only one thread, so two things can't get in each other's way." Really?
//
//   node two-at-once.mjs

import { setTimeout as wait } from 'node:timers/promises';

const database = { stock: 1 };
const readStock = async () => { await wait(10); return database.stock; };
const writeStock = async (value) => { await wait(10); database.stock = value; };

async function buy(name) {
  const stock = await readStock();
  if (stock < 1) return `${name}: sold out`;
  await writeStock(stock - 1);                          // between reading and writing, others have read, too
  return `${name}: bought it!`;
}

console.log((await Promise.all([buy('Ada'), buy('Bob')])).join('\n'));

// A queue: the next one begins when the one before has finished.
let last = Promise.resolve();
function oneAtATime(work) {
  const result = last.then(work);
  last = result.catch(() => {});                        // an error must not block the queue
  return result;
}

console.log('--- with a queue');
database.stock = 1;
console.log((await Promise.all([oneAtATime(() => buy('Ada')), oneAtATime(() => buy('Bob'))])).join('\n'));
