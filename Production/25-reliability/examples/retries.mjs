// Retries: helpful in one place, a disaster in three. Run: node retries.mjs

export const RETRYABLE = new Set([408, 429, 502, 503, 504]);

/** "Full jitter": anywhere between 0 and the backoff, so clients spread out. */
export const backoff = (attempt, random = Math.random, base = 100, max = 10_000) =>
  random() * Math.min(max, base * 2 ** attempt);

// 1. Every layer is careful, and tries 3 times.
let calls = 0;
const database = async () => { calls++; throw new Error('down'); };
const retry = (work, times) => async () => {
  for (let i = 1; ; i++) {
    try { return await work(); } catch (err) { if (i === times) throw err; }
  }
};
const layers = ['orders service', 'gateway', 'mobile app'];
let call = database;
for (const _ of layers) call = retry(call, 3);
await call().catch(() => {});
console.log(`one tap, ${layers.length} layers with 3 tries each: ${calls} calls to a database that is already down`);

// 2. A thousand clients fail at the same moment. When do they come back?
let seed = 42; // our own random numbers (mulberry32), so that every run prints the same
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function busiest(wait) {
  const slots = new Map();
  for (let client = 0; client < 1000; client++) {
    let time = 0;
    for (let attempt = 0; attempt < 5; attempt++) {
      time += wait(attempt);
      const slot = Math.floor(time / 10);
      slots.set(slot, (slots.get(slot) ?? 0) + 1);
    }
  }
  return Math.max(...slots.values());
}
console.log('\n1,000 clients, 5 retries each. The most that arrive within 10 ms:');
console.log('  every 100 ms               ', busiest(() => 100));
console.log('  100, 200, 400… ms          ', busiest((n) => 100 * 2 ** n));
console.log('  random, up to 100, 200, 400…', busiest((n) => backoff(n, random)));
