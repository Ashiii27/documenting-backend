// Calls every broken endpoint and prints what Node reports.
// Run server.mjs first, then: node client.mjs
const BASE = 'http://localhost:4310';
const cases = {
  ok: `${BASE}/ok`,
  error: `${BASE}/error`,
  'html-error': `${BASE}/html-error`,
  slow: `${BASE}/slow`,
  empty: `${BASE}/empty`,
  reset: `${BASE}/reset`,
  'cut-off': `${BASE}/cut-off`,
  refused: 'http://localhost:4399/',
  dns: 'http://api.invalid/',
};

for (const [name, url] of Object.entries(cases)) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1000) });
    const body = await res.json();
    console.log(name.padEnd(11), res.status, JSON.stringify(body));
  } catch (err) {
    // fetch hides the useful part in err.cause
    console.log(name.padEnd(11), err.name, '|', err.message, '| cause:', err.cause?.code ?? '-');
  }
}
