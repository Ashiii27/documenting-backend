// Storing passwords. Nothing to install. Run: node passwords.mjs
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const COST = { N: 2 ** 17, r: 8, p: 1 }; // about 128 MB of memory for each guess

function derive(password, salt, { N, r, p }) {
  return scryptAsync(password.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 256 * N * r });
}

// The settings are saved with the hash, so you can raise them later and still
// check the passwords you stored before.
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password, stored) {
  const [, N, r, p, salt, expected] = stored.split('$');
  const key = await derive(password, Buffer.from(salt, 'base64url'), { N: +N, r: +r, p: +p });
  return timingSafeEqual(key, Buffer.from(expected, 'base64url'));
}

async function demo() {
  const sha256 = (text) => createHash('sha256').update(text).digest('hex');
  console.log('sha256, two people, same password:');
  console.log('  ', sha256('sunshine').slice(0, 32));
  console.log('  ', sha256('sunshine').slice(0, 32));

  const [first, second] = [await hashPassword('sunshine'), await hashPassword('sunshine')];
  console.log('scrypt, two people, same password:');
  console.log('  ', first);
  console.log('  ', second);
  console.log('right password:', await verifyPassword('sunshine', first));
  console.log('wrong password:', await verifyPassword('Sunshine', first));

  let guesses = 0;
  const stop = performance.now() + 1000;
  while (performance.now() < stop) for (let i = 0; i < 1000; i++, guesses++) sha256(`guess${guesses}`);
  const start = performance.now();
  for (let i = 0; i < 2; i++) await verifyPassword('guess', first);
  const each = (performance.now() - start) / 2;
  console.log(`guesses per second, one CPU core: sha256 ${guesses.toLocaleString('en')}, scrypt ${(1000 / each).toFixed(1)}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await demo();
