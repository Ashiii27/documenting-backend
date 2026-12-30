// Sign-up, login, refresh, logout, and notes that belong to someone.
// Nothing to install. Run: node server.mjs
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import { hashPassword, verifyPassword } from './passwords.mjs';
import { sign, verify } from './tokens.mjs';

const SECRET = process.env.JWT_SECRET ?? randomBytes(32).toString('hex');
const ACCESS_SECONDS = Number(process.env.ACCESS_SECONDS ?? 300);
const REFRESH_SECONDS = 30 * 24 * 3600;

const users = new Map(); // email → { id, email, role, passwordHash }
const refreshTokens = new Map(); // hash → { userId, family, expires, used }
const notes = new Map(); // id → { id, ownerId, text }

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Used when the email is unknown, so that login takes the same time either way.
const DUMMY_HASH = await hashPassword(randomUUID());

// ---- tokens ----------------------------------------------------------------
const fingerprint = (token) => createHash('sha256').update(token).digest('hex');

function startSession(res, user, family = randomUUID()) {
  const refresh = randomBytes(32).toString('base64url');
  // Only the hash is stored. A stolen copy of this table is useless.
  refreshTokens.set(fingerprint(refresh), {
    userId: user.id, family, expires: Date.now() + REFRESH_SECONDS * 1000, used: false,
  });
  setRefreshCookie(res, refresh, REFRESH_SECONDS);
  return { accessToken: sign({ sub: user.id, role: user.role }, SECRET, ACCESS_SECONDS) };
}

function setRefreshCookie(res, value, maxAge) {
  // HttpOnly: page scripts can't read it. SameSite: other sites can't send it.
  // Secure: only sent over HTTPS (browsers make an exception for localhost).
  res.setHeader('set-cookie', `refresh=${value}; Max-Age=${maxAge}; Path=/auth; HttpOnly; Secure; SameSite=Strict`);
}

function readRefreshCookie(req) {
  const cookie = (req.headers.cookie ?? '').split('; ').find((c) => c.startsWith('refresh='));
  return cookie?.slice('refresh='.length) ?? '';
}

function endFamily(family) {
  for (const [key, token] of refreshTokens) if (token.family === family) refreshTokens.delete(key);
}

// ---- who are you, and are you allowed? -------------------------------------
function requireUser(req) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'log in first');
  try {
    return verify(token, SECRET);
  } catch {
    throw new HttpError(401, 'log in again');
  }
}

function requireOwnNote(id, user) {
  const note = notes.get(id);
  // 404 for both cases. A 403 would confirm that the note exists.
  if (!note || note.ownerId !== user.sub) throw new HttpError(404, 'no such note');
  return note;
}

// ---- routes ----------------------------------------------------------------
const routes = {
  'POST /auth/register': async (req, res, { email, password }) => {
    if (typeof email !== 'string' || !email.includes('@')) throw new HttpError(422, 'a valid email is needed');
    if (typeof password !== 'string' || password.length < 12 || password.length > 200) {
      throw new HttpError(422, 'the password must be 12 to 200 characters');
    }
    const key = email.trim().toLowerCase();
    const passwordHash = await hashPassword(password);
    if (users.has(key)) throw new HttpError(409, 'that email is taken');
    // The role is never taken from the request.
    users.set(key, { id: randomUUID(), email: key, role: 'user', passwordHash });
    return [201, { email: key }];
  },

  'POST /auth/login': async (req, res, { email, password }) => {
    const user = users.get(String(email).trim().toLowerCase());
    const ok = await verifyPassword(String(password).slice(0, 200), user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'wrong email or password'); // don't say which
    return [200, startSession(res, user)];
  },

  'POST /auth/refresh': async (req, res) => {
    const token = refreshTokens.get(fingerprint(readRefreshCookie(req)));
    if (!token || token.expires < Date.now()) throw new HttpError(401, 'log in again');
    if (token.used) {
      // Each token works once. A second use means someone has a copy, and we can't
      // tell who the thief is, so everyone holding this session is logged out.
      endFamily(token.family);
      throw new HttpError(401, 'log in again');
    }
    token.used = true;
    const user = [...users.values()].find((u) => u.id === token.userId);
    return [200, startSession(res, user, token.family)];
  },

  'POST /auth/logout': async (req, res) => {
    const token = refreshTokens.get(fingerprint(readRefreshCookie(req)));
    if (token) endFamily(token.family);
    setRefreshCookie(res, '', 0);
    return [204];
  },

  'GET /me': async (req) => [200, requireUser(req)],

  'POST /notes': async (req, res, { text }) => {
    const user = requireUser(req);
    const note = { id: String(notes.size + 1), ownerId: user.sub, text: String(text) };
    notes.set(note.id, note);
    return [201, note];
  },

  'GET /notes/:id': async (req, res, body, id) => [200, requireOwnNote(id, requireUser(req))],

  'GET /admin/users': async (req) => {
    if (requireUser(req).role !== 'admin') throw new HttpError(403, 'admins only');
    return [200, [...users.values()].map(({ id, email, role }) => ({ id, email, role }))];
  },
};

async function readJson(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 10_000) throw new HttpError(413, 'too large');
  }
  try {
    return (text && JSON.parse(text)) || {};
  } catch {
    throw new HttpError(400, 'the body is not valid JSON');
  }
}

http
  .createServer(async (req, res) => {
    const pathname = URL.parse(req.url, 'http://localhost')?.pathname ?? '';     // new URL() would throw on nonsense
    const id = pathname.match(/^\/notes\/([^/]+)$/)?.[1];
    const route = routes[`${req.method} ${id ? '/notes/:id' : pathname}`];
    let status, body;
    try {
      if (!route) throw new HttpError(404, 'no such URL');
      [status, body] = await route(req, res, await readJson(req), id);
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(err);
      [status, body] = [err.status ?? 500, { error: err.status ? err.message : 'something went wrong' }];
    }
    res.writeHead(status, body ? { 'content-type': 'application/json' } : {});
    res.end(body && JSON.stringify(body));
  })
  .listen(process.env.PORT ?? 3000, () => console.log(`listening on port ${process.env.PORT ?? 3000}`));
