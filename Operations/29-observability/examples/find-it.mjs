// 300 orders go through two services. One fails, and one is slow. Find out why.
// Run: node find-it.mjs
import { once } from 'node:events';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { draw, lines, log, span, spans, traced, traceHeaders } from './observe.mjs';

const plain = []; // what console.log would have given us

const payments = http.createServer(traced('payments', async (req, res) => {
  const order = Number(req.url.split('/')[2]);
  plain.push('charging card');
  log('info', 'charging card', { order, cardNumber: '4242 4242 4242 4242' });
  await span('bank', () => sleep(20));
  if (order === 217) {
    plain.push('Error: currency missing');
    log('error', 'bank refused', { order, reason: 'currency missing' });
    return res.writeHead(502).end();
  }
  res.end('paid');
})).listen(0);

const shop = http.createServer(traced('shop', async (req, res) => {
  const order = Number(req.url.split('/')[2]);
  plain.push('new order');
  log('info', 'new order', { order, customer: order % 40 });
  await span('load the cart', async () => {
    const items = order === 88 ? 12 : 1; // somebody wrote a loop
    for (let i = 0; i < items; i++) await span('SELECT product', () => sleep(10));
  });
  const answer = await span('pay', () => fetch(`http://localhost:${payments.address().port}/charge/${order}`, { method: 'POST', headers: traceHeaders() }));
  if (!answer.ok) {
    plain.push('payment failed');
    throw new Error(`payments answered ${answer.status}`);
  }
  plain.push('order done');
  log('info', 'order done', { order });
  res.end('thank you');
})).listen(0);
await Promise.all([once(payments, 'listening'), once(shop, 'listening')]);

const answers = [];
for (let first = 1; first <= 300; first += 30) {
  await Promise.all(Array.from({ length: 30 }, async (_, i) => {
    const start = performance.now();
    const res = await fetch(`http://localhost:${shop.address().port}/orders/${first + i}`, { method: 'POST' });
    answers.push({ status: res.status, trace: res.headers.get('x-trace-id'), ms: performance.now() - start });
  }));
}
payments.close();
shop.close();

console.log(`1. console.log: ${plain.length} lines. Around the error:`);
const at = plain.indexOf('Error: currency missing');
console.log(plain.slice(at - 2, at + 3).map((line) => `   ${line}`).join('\n'));

const failed = answers.find((a) => a.status === 500);
console.log(`\n2. structured logs, only trace ${failed.trace.slice(0, 8)}… (${lines.length} lines in total):`);
for (const line of lines.map((l) => JSON.parse(l)).filter((l) => l.traceId === failed.trace)) {
  const { time, traceId, ...rest } = line;
  console.log(`   ${JSON.stringify(rest)}`);
}

const slowest = answers.sort((a, b) => b.ms - a.ms)
  .find((a) => spans.filter((s) => s.traceId === a.trace).length > 8) ?? answers[0];
const orders = spans.filter((s) => s.service === 'shop' && s.name === 'POST /orders/:id').map((s) => s.ms).sort((a, b) => a - b);
const median = orders[Math.floor(orders.length / 2)];
console.log(`\n3. the trace of a slow one (half of all orders took less than ${median.toFixed(0)} ms):`);
console.log(draw(slowest.trace).split('\n').map((line) => `   ${line}`).join('\n'));
