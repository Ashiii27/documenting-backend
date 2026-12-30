// Four cache servers, 100,000 keys. A fifth is added. How many keys move? Run: node hashing.mjs
import { createHash } from 'node:crypto';

const hash = (text) => createHash('md5').update(text).digest().readUInt32BE(0); // spreading, not security
const keys = Array.from({ length: 100_000 }, (_, i) => `user:${i}`);

const modulo = (servers) => (key) => servers[hash(key) % servers.length];

/** Servers sit at many points on a circle. A key belongs to the next point. */
function ring(servers, points) {
  const circle = servers.flatMap((server) => Array.from({ length: points }, (_, i) => [hash(`${server}#${i}`), server])).sort((a, b) => a[0] - b[0]);
  return (key) => {
    const wanted = hash(key);
    let low = 0, high = circle.length;
    while (low < high) { const middle = (low + high) >> 1; if (circle[middle][0] < wanted) low = middle + 1; else high = middle; }
    return circle[low % circle.length][1];
  };
}
const four = ['A', 'B', 'C', 'D'], five = [...four, 'E'];
function compare(name, make) {
  const before = make(four), after = make(five);
  const moved = keys.filter((key) => before(key) !== after(key)).length / keys.length;
  const load = Object.fromEntries(four.map((s) => [s, 0]));
  for (const key of keys) load[before(key)]++;
  const share = Object.values(load).map((n) => `${Math.round(n / 1000)}%`).join(' ');
  console.log(`${name.padEnd(28)} moved ${String(Math.round(moved * 100)).padStart(3)}%    share of A B C D: ${share}`);
}
compare('hash % number of servers', modulo);
compare('ring, 1 point each', (s) => ring(s, 1));
compare('ring, 200 points each', (s) => ring(s, 200));
