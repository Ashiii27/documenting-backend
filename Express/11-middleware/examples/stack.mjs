// A complete middleware stack, in the order that you'd use for a real API.
// Start: npm install && npm start
import { randomUUID } from 'node:crypto';
import express, { Router } from 'express';
import helmet from 'helmet';

// An error that we throw on purpose. Its text may be shown to the client.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// 1. Every request gets a number, so that you can find it in the log.
function requestId(req, res, next) {
  const given = req.get('x-request-id');
  req.id = /^[\w-]{8,64}$/.test(given ?? '') ? given : randomUUID(); // don't trust foreign ones blindly
  res.set('x-request-id', req.id);
  next();
}

// 2. One line for each request, once it's over. 'close' also comes if the visitor has left.
function accessLog(req, res, next) {
  const start = performance.now();
  res.on('close', () => {
    console.log(JSON.stringify({
      id: req.id, method: req.method, path: req.originalUrl.split('?')[0], user: req.user?.name,
      status: res.writableFinished ? res.statusCode : 'visitor left', ms: Math.round(performance.now() - start),
    }));
  });
  next();
}

// 3. Who's there? (Only for this example. The real thing is in topic 19.)
const people = new Map([['token-ada', { name: 'ada', role: 'admin' }], ['token-bob', { name: 'bob', role: 'member' }]]);
function requireLogin(req, res, next) {
  req.user = people.get(req.get('authorization')?.replace(/^Bearer /, ''));
  if (!req.user) throw new HttpError(401, 'please log in');
  next();
}
const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) throw new HttpError(403, 'you may not do that');
  next();
};

const account = Router();
account.use(requireLogin); // for everything below. Before the body is read!
account.use(express.json({ limit: '20kb' }));
account.get('/', (req, res) => res.json(req.user));
account.post('/note', (req, res) => {
  if (typeof req.body?.text !== 'string') throw new HttpError(400, 'text is missing');
  res.status(201).json({ saved: req.body.text });
});
account.get('/admin', requireRole('admin'), (req, res) => res.json({ secret: 'cookies' }));

const app = express();
app.disable('x-powered-by');
app.use(requestId, accessLog, helmet());
app.get('/', (req, res) => res.json({ hello: 'world' }));
app.get('/broken', async () => { throw new Error('cannot reach the database at 10.0.0.7'); });
app.get('/payment', async () => { throw Object.assign(new Error('bad key sk_live_123'), { status: 401 }); }); // from a foreign library
app.use('/account', account);

// 4. Nobody was responsible.
app.use((req, res) => res.status(404).json({ error: 'not found', id: req.id }));

// 5. Something went wrong. Four parameters, and the last one of all.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err); // too late for a different answer: cut the connection
  const ours = err instanceof HttpError;
  const parser = err.status < 500 && (typeof err.type === 'string' || err instanceof URIError); // Express itself: broken JSON, /%zz …
  const status = ours || parser ? err.status : 500;
  if (status === 500) console.error(JSON.stringify({ id: req.id, error: err.stack ?? String(err) }));
  res.status(status).json({ error: ours ? err.message : parser ? 'that request makes no sense' : 'something went wrong', id: req.id });
});

const port = process.env.PORT ?? 3000;
app.listen(port, (err) => {
  if (err) throw err;
  console.log(`http://localhost:${port}`);
});
