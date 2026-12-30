// Draws the charts in the notes, from the same numbers as the examples. Run: node scripts/draw_charts.mjs
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

const THEMES = {
  light: { surface: '#ffffff', ink: '#191919', quiet: '#666666', grid: '#e7e7e7', rest: '#c9c9c9', data: '#257de0' },
  dark: { surface: '#191919', ink: '#efefef', quiet: '#9c9c9c', grid: '#303030', rest: '#575757', data: '#338ced' },
};
const text = (x, y, words, fill, extra = '') => `<text x="${x}" y="${y}" fill="${fill}" ${extra}>${words}</text>`;

function save(folder, name, width, height, draw) {
  mkdirSync(folder, { recursive: true });
  for (const [theme, colors] of Object.entries(THEMES)) {
    writeFileSync(`${folder}/${name}-${theme}.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="system-ui, sans-serif" font-size="13">
<rect width="${width}" height="${height}" rx="6" fill="${colors.surface}"/>
${draw(colors).join('\n')}
</svg>
`);
  }
}

// 1. When do 1,000 clients come back? The numbers are those of Production/25-reliability/examples/retries.mjs
let seed = 42;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function arrivals(wait) {
  const slots = new Map();
  for (let client = 0; client < 1000; client++) {
    let time = 0;
    for (let attempt = 0; attempt < 5; attempt++) {
      time += wait(attempt);
      const slot = Math.floor(time / 10);
      slots.set(slot, (slots.get(slot) ?? 0) + 1);
    }
  }
  return slots;
}
const ways = [
  ['Every 100 ms', arrivals(() => 100)],
  ['Waiting longer: 100, 200, 400… ms', arrivals((n) => 100 * 2 ** n)],
  ['Waiting longer, and random: up to 100, 200, 400… ms', arrivals((n) => random() * 100 * 2 ** n)],
];
const peaks = ways.map(([, slots]) => Math.max(...slots.values()));

save('Production/25-reliability/images', 'retries', 760, 470, (c) => {
  const left = 56, right = 740, high = 90, x = (ms) => left + (ms / 3200) * (right - left);
  const out = [text(left, 26, 'Calls arriving within 10 ms', c.ink, 'font-weight="600"')];
  ways.forEach(([name, slots], i) => {
    const base = 160 + i * 130, y = (n) => base - (n / 1000) * high;
    out.push(text(left, base - high - 14, name, c.ink));
    for (const n of [0, 500, 1000]) {
      out.push(`<line x1="${left}" x2="${right}" y1="${y(n)}" y2="${y(n)}" stroke="${c.grid}"/>`);
      out.push(text(left - 8, y(n) + 4, n.toLocaleString('en'), c.quiet, 'text-anchor="end" font-size="11"'));
    }
    for (const [slot, n] of slots) out.push(`<rect x="${x(slot * 10).toFixed(1)}" y="${y(n).toFixed(1)}" width="${i === 2 ? 2.1 : 4}" height="${((n / 1000) * high).toFixed(1)}" fill="${c.data}"/>`);
    const label = `${peaks[i].toLocaleString('en')} at once${i === 2 ? ' at most' : ', five times'}`;
    out.push(text(x([540, 1540, 120][i]), y(peaks[i]) + (i === 2 ? -4 : 14), label, c.ink, 'font-size="12"'));
  });
  for (let ms = 0; ms <= 3000; ms += 500) out.push(text(x(ms), 440, ms.toLocaleString('en'), c.quiet, 'text-anchor="middle" font-size="11"'));
  out.push(text((left + right) / 2, 460, 'milliseconds after the failure', c.quiet, 'text-anchor="middle" font-size="12"'));
  return out;
});

// 2. A fifth server joins the circle. The positions are those of SystemDesign/32-system-design/examples/hashing.mjs
const place = (name) => createHash('md5').update(name).digest().readUInt32BE(0) / 2 ** 32;
const circle = (points) => ['A', 'B', 'C', 'D', 'E'].flatMap((server) =>
  Array.from({ length: points }, (_, i) => ({ at: place(`${server}#${i}`), server }))).sort((a, b) => a.at - b.at);
const share = (dots) => dots.reduce((sum, dot, i) => sum + (dot.server === 'E' ? (dot.at - dots.at(i - 1).at + 1) % 1 : 0), 0);

save('SystemDesign/32-system-design/images', 'hash-ring', 760, 390, (c) => {
  const out = [];
  [[1, 200], [200, 560]].forEach(([points, cx]) => {
    const cy = 200, r = 112, dots = circle(points);
    const on = (at, radius) => [cx + radius * Math.sin(at * 2 * Math.PI), cy - radius * Math.cos(at * 2 * Math.PI)].map((n) => n.toFixed(2));
    out.push(text(cx, 30, points === 1 ? '1 point for each server' : `${points} points for each server`, c.ink, 'text-anchor="middle" font-weight="600"'));
    out.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${c.rest}" stroke-width="26"/>`);
    dots.forEach((dot, i) => {
      const from = dots.at(i - 1).at, size = (dot.at - from + 1) % 1;
      if (dot.server === 'E') out.push(`<path d="M ${on(from, r).join(' ')} A ${r} ${r} 0 ${size > 0.5 ? 1 : 0} 1 ${on(dot.at, r).join(' ')}" fill="none" stroke="${c.data}" stroke-width="26"/>`);
    });
    if (points === 1) dots.forEach((dot, i) => {
      const close = (other) => Math.abs(other.at - dot.at) < 0.04; // move the names of close neighbours apart
      const nudge = close(dots.at(i - 1)) ? 0.015 : close(dots[(i + 1) % dots.length]) ? -0.015 : 0;
      const [x, y] = on(dot.at, r), [lx, ly] = on(dot.at + nudge, r + 30);
      out.push(`<circle cx="${x}" cy="${y}" r="6" fill="${c.ink}" stroke="${c.surface}" stroke-width="2"/>`);
      out.push(text(lx, Number(ly) + 5, dot.server, c.ink, 'text-anchor="middle" font-weight="600" font-size="15"'));
    });
    out.push(text(cx, cy - 2, `${Math.round(share(dots) * 100)}%`, c.ink, 'text-anchor="middle" font-size="26" font-weight="600"'));
    out.push(text(cx, cy + 18, 'moves to E', c.quiet, 'text-anchor="middle"'));
  });
  out.push(`<rect x="214" y="362" width="12" height="12" rx="2" fill="${c.data}"/>`, text(232, 373, 'moves to the new server E', c.ink));
  out.push(`<rect x="424" y="362" width="12" height="12" rx="2" fill="${c.rest}"/>`, text(442, 373, 'stays where it is', c.ink));
  return out;
});

console.log(`retries: peaks ${peaks.join(', ')}`);
console.log(`hash ring: E gets ${[1, 200].map((points) => `${Math.round(share(circle(points)) * 100)}%`).join(' and ')}`);
