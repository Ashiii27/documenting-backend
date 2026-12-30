// Why the average lies, and how a metric is stored. The response times are made up. Run: node metrics.mjs
let seed = 7;
const random = () => { // mulberry32: the same "random" numbers on every run
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const percentile = (list, p) => list.toSorted((a, b) => a - b)[Math.ceil((p / 100) * list.length) - 1];
const average = (list) => list.reduce((a, b) => a + b) / list.length;
const ms = (n) => `${Math.round(n).toLocaleString('en')} ms`;

// 97 of 100 requests are quick, 3 are terrible.
const times = Array.from({ length: 10_000 }, () => (random() < 0.97 ? 40 + random() * 40 : 2000 + random() * 2000));
console.log('average', ms(average(times)), '  p50', ms(percentile(times, 50)), '  p95', ms(percentile(times, 95)), '  p99', ms(percentile(times, 99)));
const slow = (requests) => `${Math.round((1 - 0.97 ** requests) * 100)}%`;
console.log(`a page that makes 1 request is slow for ${slow(1)} of visitors, with 10 requests for ${slow(10)}, with 30 for ${slow(30)}`);

// You can't average percentiles.
const busy = Array.from({ length: 9000 }, () => 50 + random() * 50), quiet = Array.from({ length: 100 }, () => 900 + random() * 200);
console.log(`\nserver A p95 ${ms(percentile(busy, 95))}, server B p95 ${ms(percentile(quiet, 95))}`);
console.log(`  average of the two: ${ms(average([percentile(busy, 95), percentile(quiet, 95)]))}   the real p95 of all requests: ${ms(percentile([...busy, ...quiet], 95))}`);

// So servers count requests in buckets, because counts can be added up.
const BUCKETS = [50, 100, 250, 500, 1000, 2500, 5000];
console.log('\n# what Prometheus collects from /metrics');
for (const le of BUCKETS) console.log(`http_request_duration_ms_bucket{route="/orders",le="${le}"} ${times.filter((t) => t <= le).length}`);
console.log(`http_request_duration_ms_count{route="/orders"} ${times.length}`);

// Every combination of labels is a separate series, kept in memory.
const series = (labels) => Object.values(labels).reduce((a, b) => a * b).toLocaleString('en');
const labels = { routes: 40, statuses: 6, servers: 10, buckets: 8 };
console.log(`\n40 routes × 6 statuses × 10 servers × 8 buckets = ${series(labels)} series`);
console.log(`the same, plus a label with 50,000 user ids     = ${series({ ...labels, users: 50_000 })} series`);
