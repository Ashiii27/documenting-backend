// The same calculation, on the main thread and in a worker.     node worker.mjs
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

function countPrimes(max) {
  let found = 0;
  for (let n = 2; n < max; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (prime) found++;
  }
  return found;
}

if (!isMainThread) {
  parentPort.postMessage(countPrimes(workerData));
} else {
  const MAX = 300_000;
  const inWorker = () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: MAX });
    worker.once('message', resolve);
    worker.once('error', reject);
  });

  for (const [name, run] of [['main thread', async () => countPrimes(MAX)], ['in a worker', inWorker]]) {
    const delay = monitorEventLoopDelay({ resolution: 5 });
    delay.enable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const start = performance.now();
    const primes = await run();
    const took = performance.now() - start;
    await new Promise((resolve) => setTimeout(resolve, 20));
    console.log(`${name}   ${primes} primes in ${took.toFixed(0)} ms   others had to wait up to ${(delay.max / 1e6).toFixed(0)} ms`);
    delay.disable();
  }
}
