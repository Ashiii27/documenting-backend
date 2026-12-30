// A server that misbehaves on purpose, so you can see what each failure looks like.
// Run: node server.mjs
import http from 'node:http';

const PORT = Number(process.env.PORT ?? 4310);

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

const routes = {
  '/ok': (req, res) => json(res, 200, { status: 'ok' }),
  '/error': (req, res) => json(res, 500, { error: 'internal server error' }),

  // What a proxy such as Nginx sends when your app is down: HTML, not JSON.
  '/html-error': (req, res) => {
    res.writeHead(502, { 'content-type': 'text/html' });
    res.end('<html><body>502 Bad Gateway</body></html>');
  },

  // Answers correctly, but takes 3 seconds.
  '/slow': (req, res) => setTimeout(() => json(res, 200, { status: 'finally' }), 3000),

  // Closes the connection politely without answering.
  '/empty': (req) => req.socket.destroy(),

  // Slams the connection shut (TCP reset), like a process that was killed.
  '/reset': (req) => req.socket.resetAndDestroy(),

  // Promises 1000 bytes, sends a few, then disappears.
  '/cut-off': (req, res) => {
    res.writeHead(200, { 'content-type': 'application/json', 'content-length': 1000 });
    res.write('{"items":[1,2,');
    setTimeout(() => req.socket.destroy(), 50);
  },
};

http
  .createServer((req, res) => {
    const pathname = URL.parse(req.url, 'http://localhost')?.pathname ?? '';     // new URL() would throw on nonsense
    const route = routes[pathname];
    if (route) route(req, res);
    else json(res, 404, { error: 'not found' });
  })
  .listen(PORT, () => console.log(`listening on http://localhost:${PORT}`));
