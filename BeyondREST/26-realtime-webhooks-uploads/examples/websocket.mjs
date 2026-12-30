// What a WebSocket really is, with nothing installed. For learning: in real projects use a library.
// Run: node websocket.mjs
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

const ALLOWED = new Set(['https://shop.example']);
const rooms = new Set();

/** One message: a byte for the kind, a byte for the length, then the data. (Short messages only.) */
function frame(kind, data = '') {
  const body = Buffer.from(data);
  if (body.length > 125) throw new RangeError('too long for this small example');
  return Buffer.concat([Buffer.from([0x80 | kind, body.length]), body]);
}
const TEXT = 1, CLOSE = 8, PING = 9, PONG = 10;

const server = http.createServer((req, res) => res.writeHead(404).end());
server.on('upgrade', (req, socket) => {
  // Browsers don't apply CORS to WebSockets. If you don't check this, any website can connect as your user.
  if (req.headers.origin && !ALLOWED.has(req.headers.origin)) {
    return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
  }
  const accept = createHash('sha1')
    .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
    + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);

  const client = { socket, alive: true };
  rooms.add(client);
  let buffer = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]); // one message can arrive in pieces, or several at once
    while (buffer.length >= 6) {
      const kind = buffer[0] & 0x0f, length = buffer[1] & 0x7f;
      if (length > 125) return socket.destroy();
      if (buffer.length < 6 + length) return;
      const mask = buffer.subarray(2, 6);
      const data = Buffer.from(buffer.subarray(6, 6 + length).map((byte, i) => byte ^ mask[i % 4]));
      buffer = buffer.subarray(6 + length);
      if (kind === TEXT) for (const other of rooms) other.socket.write(frame(TEXT, data));
      if (kind === PONG) client.alive = true;
      if (kind === PING) socket.write(frame(PONG, data));
      if (kind === CLOSE) return socket.end(frame(CLOSE, data));
    }
  });
  socket.on('error', () => {});
  socket.on('close', () => rooms.delete(client));
});
server.listen(0);
await once(server, 'listening');
const port = server.address().port;

/** Ask everyone "are you there?" Whoever didn't answer last time is gone. */
function checkWhoIsThere() {
  for (const client of rooms) {
    if (!client.alive) { client.socket.destroy(); continue; }
    client.alive = false;
    client.socket.write(frame(PING));
  }
}

const connect = async (name) => {
  const ws = new WebSocket(`ws://localhost:${port}/`);
  ws.onmessage = ({ data }) => console.log(`${name} received: ${data}`);
  await once(ws, 'open');
  return ws;
};
const ada = await connect('ada ');
const alan = await connect('alan');
ada.send('hello, both of you');
await sleep(100);

// A phone that lost its signal: the connection is open, but nobody is there to answer.
const phone = http.get({ port, headers: {
  connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': 13, 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' } });
const [, deadSocket] = await once(phone, 'upgrade');
deadSocket.on('error', () => {});
console.log(`connected: ${rooms.size} (one of them is a phone with no signal)`);
checkWhoIsThere();
await sleep(100);
checkWhoIsThere();
await sleep(100);
console.log(`after two checks: ${rooms.size}`);

const evil = http.get({ port, headers: {
  connection: 'Upgrade', upgrade: 'websocket', origin: 'https://evil.example', 'sec-websocket-version': 13, 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' } });
const [refused] = await once(evil, 'response');
console.log(`a page on evil.example tries to connect: ${refused.statusCode}`);
refused.resume();
ada.close();
alan.close();
await sleep(50);
server.close();
