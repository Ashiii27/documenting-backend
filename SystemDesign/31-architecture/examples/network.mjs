// What changes when a function call becomes a network call? Run: node network.mjs
import { once } from 'node:events';
import http from 'node:http';

const PRICES = new Map([['tea', 350], ['cake', 495]]);
const priceOf = (product) => PRICES.get(product);

let failOneIn = 0, calls = 0;
const server = http.createServer((req, res) => {
  if (failOneIn && ++calls % failOneIn === 0) return req.socket.destroy();
  res.end(JSON.stringify(priceOf(req.url.slice(1))));
}).listen(0);
await once(server, 'listening');
const overTheNetwork = async (product) => (await fetch(`http://localhost:${server.address().port}/${product}`)).json();

async function median(work, times) {
  const samples = [];
  for (let i = 0; i < times; i++) {
    const start = performance.now();
    await work();
    samples.push(performance.now() - start);
  }
  return samples.sort((a, b) => a - b)[times / 2] * 1000;
}
await median(() => overTheNetwork('tea'), 200); // warm up
let sum = 0; // using the result, or the engine notices that the work is pointless and skips it
const names = ['tea', 'cake'];
const inside = await median(() => { for (let i = 0; i < 1000; i++) sum += priceOf(names[i % 2]); }, 1000) / 1000;
const outside = await median(() => overTheNetwork('tea'), 1000);
console.log(`function call          ${inside.toFixed(3)} µs${sum > 0 ? '' : '?'}`);
console.log(`the same, over HTTP    ${outside.toFixed(0)} µs   (same machine: a real network adds to this)`);

failOneIn = 100;
let failed = 0;
for (let order = 0; order < 500; order++) {
  try {
    for (let step = 0; step < 5; step++) await overTheNetwork('tea'); // one order needs 5 calls
  } catch { failed++; }
}
console.log(`1 call in 100 fails, an order needs 5 calls: ${(failed / 5).toFixed(1)}% of orders fail`);
server.close();
