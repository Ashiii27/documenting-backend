// One slow request. Does everybody else have to wait?     node blocked.mjs
import http from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

function calculate(ms) {                       // keeps the processor busy, like a big report
  const end = performance.now() + ms;
  while (performance.now() < end);
}

if (!isMainThread) {
  // The server. It has its own thread, so that the visitors below can measure it fairly.
  const server = http.createServer(async (req, res) => {
    if (req.url === '/calculate') calculate(500);
    if (req.url === '/wait') await wait(500);  // like waiting for a database
    res.end('ok');
  });
  server.listen(0, () => parentPort.postMessage(server.address().port));
} else {
  const worker = new Worker(new URL(import.meta.url));
  const port = await new Promise((resolve) => worker.once('message', resolve));

  const ask = async (path) => {
    const start = performance.now();
    await (await fetch(`http://localhost:${port}${path}`)).text();
    return Math.round(performance.now() - start);
  };

  await Promise.all([ask('/health'), ask('/health')]);   // open two connections first
  for (const slow of ['/wait', '/calculate']) {
    const other = ask(slow);
    await wait(50);
    console.log(`while somebody asks for ${slow.padEnd(10)}  /health takes ${await ask('/health')} ms`);
    await other;
  }
  await worker.terminate();
}
