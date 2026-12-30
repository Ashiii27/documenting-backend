// Short codes for a URL shortener: how long, and how often do two collide? Run: node shortcodes.mjs
import { randomInt } from 'node:crypto';

const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export function encode(number) { // like writing a number, with 62 digits
  let text = '';
  do { text = LETTERS[Number(number % 62n)] + text; number /= 62n; } while (number > 0n);
  return text;
}
const random = (length) => Array.from({ length }, () => LETTERS[randomInt(62)]).join('');

console.log('length   possible codes');
for (const length of [5, 6, 7, 8]) console.log(`${length}        ${(62 ** length).toLocaleString('en')}`);
console.log('\nrandom codes: how many of 300,000 were already taken?');
for (const length of [4, 5, 6, 7]) {
  const seen = new Set();
  let taken = 0;
  for (let i = 0; i < 300_000; i++) { const code = random(length); if (seen.has(code)) taken++; else seen.add(code); }
  console.log(`${length} characters   ${taken.toLocaleString('en')}`);
}
console.log('\ncounting up: ', [1_000_000n, 1_000_001n, 1_000_002n].map(encode).join(', '), ' ← never collide, and anyone can guess the next');
