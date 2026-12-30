// A shop page needs reviews from another service. That service stops answering.
// Run: node degrade.mjs
import { once } from 'node:events';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

// --- the other service, which we can break ---
let broken = false, received = 0;
const reviews = http.createServer((req, res) => {
  received++;
  if (!broken) res.end('["Great tea!"]'); // when broken: accept the call, and never answer
}).listen(0);
await once(reviews, 'listening');
const REVIEWS = `http://localhost:${reviews.address().port}`;

/** At most `size` pieces of work at once. The rest wait, like requests for a database connection. */
export class Limit {
  #free; #queue = [];
  constructor(size) { this.#free = size; }
  async run(work) {
    if (this.#free > 0) this.#free--;
    else await new Promise((go) => this.#queue.push(go));
    try { return await work(); } finally {
      const next = this.#queue.shift();
      if (next) next(); else this.#free++;
    }
  }
}

/** After `failures` in a row, stop trying for `pause` ms. Then let one call through to look. */
export class Breaker {
  #failed = 0; #openUntil = 0; #testing = false;
  constructor({ failures = 3, pause = 500 } = {}) { this.failures = failures; this.pause = pause; }
  async run(work) {
    const isTest = this.#failed >= this.failures;
    if (isTest) {
      if (Date.now() < this.#openUntil || this.#testing) throw new Error('breaker is open');
      this.#testing = true;
    }
    try {
      const result = await work();
      this.#failed = 0;
      return result;
    } catch (err) {
      if (++this.#failed >= this.failures) this.#openUntil = Date.now() + this.pause;
      throw err;
    } finally { if (isTest) this.#testing = false; }
  }
}

// --- the careless shop: no time limit, and everything shares 10 workers ---
const shared = new Limit(10);
const careless = {
  page: () => shared.run(async () => (await fetch(REVIEWS, { signal: closing.signal })).json()),
  login: () => shared.run(async () => 'logged in'),
};

// --- the careful shop ---
const forReviews = new Limit(5), forTheRest = new Limit(10), breaker = new Breaker();
const careful = {
  page: async () => {
    try {
      // The breaker goes inside the queue: whoever waited in line checks it when their turn comes.
      return await forReviews.run(() => breaker.run(async () =>
        (await fetch(REVIEWS, { signal: AbortSignal.timeout(200) })).json()));
    } catch {
      return 'page without reviews';
    }
  },
  login: () => forTheRest.run(async () => 'logged in'),
};

const closing = new AbortController();
async function time(work, giveUp = 2000) {
  const start = performance.now();
  const result = await Promise.race([work(), sleep(giveUp, 'NO ANSWER')]);
  return `${JSON.stringify(result).padEnd(24)} ${(performance.now() - start).toFixed(0).padStart(5)} ms`;
}

for (const [name, shop] of Object.entries({ careless, careful })) {
  console.log(name);
  broken = false;
  console.log('  page, all well        ', await time(shop.page));
  broken = true;
  received = 0;
  for (let i = 0; i < 20; i++) shop.page().catch(() => {}); // 20 visitors open the page
  await sleep(50);
  console.log('  login, reviews broken ', await time(shop.login));
  console.log('  page, reviews broken  ', await time(shop.page));
  console.log('  page, once more       ', await time(shop.page));
  console.log('  calls to the broken service:', received);
}
broken = false;
await sleep(600);
console.log('careful, after it recovers');
console.log('  page                  ', await time(careful.page));
closing.abort();
reviews.closeAllConnections();
reviews.close();
