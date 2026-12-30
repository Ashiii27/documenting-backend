// Server-sent events: a normal HTTP answer that never ends. Run: node sse.mjs
// The client loses its connection in the middle, and misses nothing.
import { once } from 'node:events';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

const history = []; // in real life: a table or a Redis stream
const listeners = new Set();

function publish(text) {
  const event = { id: history.length + 1, text };
  history.push(event);
  for (const res of listeners) send(res, event);
}
const send = (res, { id, text }) => res.write(`id: ${id}\ndata: ${JSON.stringify(text)}\n\n`);

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
  // A browser sends this header by itself when it reconnects.
  const last = Number(req.headers['last-event-id'] ?? history.length);
  res.write(': hello\n\n');
  for (const event of history.slice(last)) send(res, event);
  listeners.add(res);
  const heartbeat = setInterval(() => res.write(': still here\n\n'), 15_000); // proxies cut silent connections
  res.on('close', () => { clearInterval(heartbeat); listeners.delete(res); });
}).listen(0);
await once(server, 'listening');

// A browser gives you all of this with: new EventSource('/events')
let lastId;
async function listen(name, signal) {
  const res = await fetch(`http://localhost:${server.address().port}/`, { signal, headers: lastId ? { 'last-event-id': lastId } : {} });
  let buffer = '';
  try {
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      buffer += chunk;
      const events = buffer.split('\n\n');
      buffer = events.pop(); // the last piece may be only half an event
      for (const event of events) {
        const id = event.match(/^id: (.*)$/m)?.[1];
        if (id) console.log(`${name} got event ${lastId = id}: ${event.match(/^data: (.*)$/m)[1]}`);
      }
    }
  } catch (err) {
    if (err.name !== 'AbortError') throw err;
  }
}

const tunnel = new AbortController();
listen('phone', tunnel.signal);
await sleep(100);
publish('order received');
publish('being packed');
await sleep(50);
tunnel.abort();
console.log('--- the train enters a tunnel ---');
await sleep(50);
publish('handed to the courier');
publish('out for delivery');
console.log(`--- back online, and asking for everything after event ${lastId} ---`);
const online = new AbortController();
listen('phone', online.signal);
await sleep(100);
publish('delivered');
await sleep(50);
online.abort();
server.closeAllConnections();
server.close();
