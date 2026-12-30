// Uploading a file: how much memory, how large, and is it really a picture?
// Run: node uploads.mjs
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readdir, rename, rm, unlink } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const MB = 1024 * 1024, LIMIT = 100 * MB;
const folder = await mkdtemp(path.join(tmpdir(), 'uploads-'));
const SECRET = 'for-learning-only';
const megabytes = (bytes) => `${Math.round(bytes / MB)} MB`;

const KINDS = { png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff], pdf: [0x25, 0x50, 0x44, 0x46] };
const kindOf = (start) => Object.keys(KINDS).find((kind) => KINDS[kind].every((byte, i) => start[i] === byte));

class Refused extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Stream to disk, counting and looking on the way. Nothing is kept in memory. */
async function save(input) {
  const temporary = path.join(folder, `${randomUUID()}.part`);
  const hash = createHash('sha256');
  let size = 0, kind;
  const inspect = new Transform({
    transform(chunk, _, next) {
      if (size === 0) { // a real one also handles a first piece of under 4 bytes
        kind = kindOf(chunk);
        if (!kind) return next(new Refused(415, 'not a PNG, JPEG or PDF'));
      }
      size += chunk.length;
      if (size > LIMIT) return next(new Refused(413, `more than ${megabytes(LIMIT)}`));
      hash.update(chunk);
      next(null, chunk);
    },
  });
  try {
    // Without destroyOnReturn: false, refusing a file also cuts the connection,
    // and the person never sees the message that explains why.
    await pipeline(input.iterator({ destroyOnReturn: false }), inspect, createWriteStream(temporary));
    if (size === 0) throw new Refused(400, 'empty file');
    const name = `${randomUUID()}.${kind}`; // never the name the user sent
    await rename(temporary, path.join(folder, name));
    return { name, size, sha256: hash.digest('hex') };
  } catch (err) {
    await unlink(temporary).catch(() => {});
    throw err;
  }
}

/** A link that allows one upload, for a short time. Whoever has it needs no login. */
const signature = (id, expires) => createHmac('sha256', SECRET).update(`PUT\n${id}\n${expires}`).digest('hex');
export const uploadLink = (id, seconds) => {
  const expires = Date.now() + seconds * 1000;
  return `/direct/${id}?expires=${expires}&signature=${signature(id, expires)}`;
};
function checkLink(url) {
  const id = url.pathname.split('/')[2], expires = Number(url.searchParams.get('expires'));
  const given = Buffer.from(url.searchParams.get('signature') ?? '', 'hex'), wanted = Buffer.from(signature(id, expires), 'hex');
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw new Refused(403, 'wrong signature');
  if (Date.now() > expires) throw new Refused(403, 'this link has expired');
}

let peak = 0;
const measure = () => { peak = Math.max(peak, process.memoryUsage().rss); };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/careless') {
      const chunks = [];
      for await (const chunk of req) { chunks.push(chunk); measure(); }
      return res.end(JSON.stringify({ size: Buffer.concat(chunks).length }));
    }
    if (url.pathname.startsWith('/direct/')) checkLink(url);
    req.on('data', measure);
    res.end(JSON.stringify(await save(req)));
  } catch (err) {
    res.writeHead(err.status ?? 500, { connection: 'close' }).end(err.status ? err.message : 'error');
    req.resume();
  }
}).listen(0);
await once(server, 'listening');

const PIECE = Buffer.alloc(64 * 1024, 7);
function* fakeFile(start, size) { // made up piece by piece, so that this script doesn't need the memory either
  yield Buffer.from(start);
  for (let sent = 0; sent < size; sent += PIECE.length) yield PIECE;
}
async function upload(url, start, size) {
  const req = http.request({ port: server.address().port, path: url, method: 'POST' });
  const answered = once(req, 'response');
  pipeline(Readable.from(fakeFile(start, size)), req).catch(() => {}); // the server may stop us halfway
  const [res] = await answered;
  let text = '';
  for await (const chunk of res) text += chunk;
  return `${res.statusCode} ${text}`;
}
async function withMemory(label, work) {
  globalThis.gc?.();
  const before = peak = process.memoryUsage().rss;
  await work();
  console.log(`${label.padEnd(26)} ${megabytes(peak - before).padStart(7)} more memory`);
}

console.log('three people upload 90 MB each, at the same time');
const three = (url) => Promise.all([1, 2, 3].map(() => upload(url, KINDS.png, 90 * MB)));
await withMemory('streamed to disk', () => three('/upload'));
await withMemory('collected in memory', () => three('/careless'));

console.log('\nwhat gets in?');
const show = (label, value) => console.log(`  ${label.padEnd(30)} ${value.replace(/"name":"[^"]*(\.\w+)"/, '"name":"…$1"').replace(/"sha256":"(.{8})[^"]*"/, '"sha256":"$1…"')}`);
show('a PNG', await upload('/upload', KINDS.png, MB));
show('HTML that says it is a PNG', await upload('/upload', Buffer.from('<script>alert(1)</script>'), 0));
show('150 MB', await upload('/upload', KINDS.png, 150 * MB));

console.log('\na link for one upload');
const link = uploadLink('avatar-81', 60);
show('with the link', await upload(link, KINDS.jpg, MB));
show('changed to someone else\'s id', await upload(link.replace('81', '82'), KINDS.jpg, MB));
show('after it expired', await upload(uploadLink('avatar-81', -1), KINDS.jpg, MB));
console.log('\nunfinished files left behind:', (await readdir(folder)).filter((name) => name.endsWith('.part')).length);
await rm(folder, { recursive: true });
server.closeAllConnections();
server.close();
