// The cache nobody has to install: HTTP itself. Run: node http-cache.mjs
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';

let products = Array.from({ length: 500 }, (_, id) => ({ id, name: `product ${id}`, price: 100 + id }));

const server = http.createServer((req, res) => {
  const body = JSON.stringify(products);
  const etag = `"${createHash('sha256').update(body).digest('base64url').slice(0, 16)}"`;
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, no-cache'); // keep it, but ask me before using it
  if (req.headers['if-none-match'] === etag) return res.writeHead(304).end();
  res.setHeader('Content-Type', 'application/json');
  res.end(body);
}).listen(0);
await once(server, 'listening');
const url = `http://localhost:${server.address().port}/products`;

async function get(label, headers = {}) {
  const res = await fetch(url, { headers });
  const bytes = (await res.arrayBuffer()).byteLength;
  console.log(`${label.padEnd(34)} ${res.status}  ${String(bytes).padStart(6)} bytes  ETag ${res.headers.get('etag')}`);
  return res.headers.get('etag');
}
const etag = await get('first time');
await get('again, sending If-None-Match', { 'if-none-match': etag });
products[0].price = 1;
await get('again, after a price changed', { 'if-none-match': etag });
server.close();
