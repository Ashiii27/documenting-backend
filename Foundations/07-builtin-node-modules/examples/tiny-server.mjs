// A small API without any framework.     node tiny-server.mjs
import http from 'node:http';

const MAX_BODY = 100 * 1024;                    // 100 KB
const teas = [{ id: 1, name: 'Assam' }];

const routes = {
  'GET /teas': async () => ({ status: 200, data: teas }),
  'POST /teas': async (req) => {
    const { name } = await readJson(req);
    if (typeof name !== 'string' || name === '') throw new HttpError(422, 'name is missing');
    const tea = { id: teas.length + 1, name };
    teas.push(tea);
    return { status: 201, data: tea };
  },
};

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function readJson(req) {
  const pieces = [];
  let size = 0;
  for await (const piece of req) {
    size += piece.length;
    if (size > MAX_BODY) throw new HttpError(413, 'too large');
    pieces.push(piece);
  }
  try {
    return JSON.parse(Buffer.concat(pieces).toString('utf8'));
  } catch {
    throw new HttpError(400, 'that is not JSON');
  }
}

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
  res.end(body);
}

export const server = http.createServer(async (req, res) => {
  try {
    const url = URL.parse(req.url, 'http://localhost');         // null if it's nonsense
    if (!url) throw new HttpError(400, 'strange address');
    const route = routes[`${req.method} ${url.pathname}`];
    if (!route) throw new HttpError(404, 'not found');
    const { status, data } = await route(req);
    send(res, status, data);
  } catch (error) {
    if (!error.status) console.error(error);    // ours: write it down
    send(res, error.status ?? 500, { error: error.status ? error.message : 'something went wrong' });
  }
});

server.listen(process.env.PORT ?? 3000, () => console.log(`http://localhost:${server.address().port}`));

process.on('SIGTERM', () => server.close());    // finish what's running, then end
