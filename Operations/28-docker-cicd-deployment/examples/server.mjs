// A small server that knows how to stop. GRACEFUL=no shows what happens without that.
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

const VERSION = process.env.VERSION ?? 'dev';
let stopping = false;

const server = http.createServer(async (req, res) => {
  if (req.url === '/live') return res.end('ok');
  if (req.url === '/ready') return res.writeHead(stopping ? 503 : 200).end(stopping ? 'stopping' : 'ok');
  await sleep(300); // the real work
  if (stopping) res.setHeader('connection', 'close'); // please don't use this connection again
  res.end(`hello from ${VERSION}\n`);
});
server.listen(process.env.PORT ?? 3000, () => console.log(`${VERSION} is ready on port ${server.address().port}`));

async function stop(signal) {
  if (stopping) return;
  stopping = true; // 1. /ready now says no, so the load balancer sends new people elsewhere
  console.log(`${VERSION} got ${signal}`);
  setTimeout(() => process.exit(1), 10_000).unref(); // 4. but don't wait forever
  await sleep(Number(process.env.DRAIN_MS ?? 1000)); // 2. it needs a moment to notice
  server.close(() => { // 3. finish what was started, then leave
    console.log(`${VERSION} finished its work and stopped`);
    process.exit(0); // a real app closes its database pool first
  });
}
if (process.env.GRACEFUL !== 'no') {
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
