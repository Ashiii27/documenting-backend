// Three questions to slow services: one after the other, or all at once?
//
//   node one-after-the-other.mjs

import { setTimeout as wait } from 'node:timers/promises';

async function ask(name, ms) {
  await wait(ms);
  return name;
}

async function measure(label, work) {
  const start = performance.now();
  await work();
  console.log(label.padEnd(20), `${Math.round((performance.now() - start) / 10) * 10} ms`);
}

await measure('one after the other', async () => {
  await ask('customer', 300);
  await ask('orders', 200);
  await ask('weather', 100);
});
await measure('all at once', () => Promise.all([ask('customer', 300), ask('orders', 200), ask('weather', 100)]));
