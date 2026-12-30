// Eight passwords to hash, and only four helpers.
//   node pool.mjs          UV_THREADPOOL_SIZE=1 node pool.mjs
import { pbkdf2 } from 'node:crypto';

const start = performance.now();
const finished = [];

const hash = () => new Promise((resolve) => {
  pbkdf2('password', 'salt', 150_000, 32, 'sha256', () => {
    finished.push(Math.round(performance.now() - start));
    resolve();
  });
});

await Promise.all(Array.from({ length: 8 }, hash));
console.log(`helpers: ${process.env.UV_THREADPOOL_SIZE ?? '4 (normal)'}   finished after ${finished.join(', ')} ms`);
