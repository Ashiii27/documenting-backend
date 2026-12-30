// A JWT made by hand, so you can see there's no magic. Run: node tokens.mjs
// In a real app use a maintained library such as `jose`.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString());
const hmac = (text, secret) => createHmac('sha256', secret).update(text).digest();

export function sign(claims, secret, seconds) {
  const now = Math.floor(Date.now() / 1000);
  const head = encode({ alg: 'HS256', typ: 'JWT' });
  const body = encode({ ...claims, iat: now, exp: now + seconds });
  return `${head}.${body}.${hmac(`${head}.${body}`, secret).toString('base64url')}`;
}

export function verify(token, secret) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('not a token');
  const [head, body, signature] = parts;
  // Decide the algorithm yourself. Never let the token choose it.
  if (decode(head).alg !== 'HS256') throw new Error('wrong algorithm');
  const given = Buffer.from(signature, 'base64url');
  const expected = hmac(`${head}.${body}`, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new Error('bad signature');
  const claims = decode(body);
  if (!(claims.exp > Date.now() / 1000)) throw new Error('expired');
  return claims;
}

function demo() {
  const secret = 'for-learning-only-never-commit-a-real-one';
  const attempt = (label, token) => {
    try {
      console.log(label.padEnd(30), JSON.stringify(verify(token, secret)));
    } catch (err) {
      console.log(label.padEnd(30), 'refused:', err.message);
    }
  };
  const token = sign({ sub: '7', role: 'user' }, secret, 900);
  const [head, , signature] = token.split('.');
  console.log(token, '\n');
  console.log('anyone can read it, no secret: ', JSON.stringify(decode(token.split('.')[1])), '\n');

  const admin = encode({ sub: '7', role: 'admin', exp: 9999999999 });
  attempt('genuine', token);
  attempt('changed to role: admin', `${head}.${admin}.${signature}`);
  attempt('alg: none, no signature', `${encode({ alg: 'none' })}.${admin}.`);
  attempt('signed with another secret', sign({ sub: '7', role: 'admin' }, 'guess', 900));
  attempt('expired a second ago', sign({ sub: '7' }, secret, -1));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) demo();
