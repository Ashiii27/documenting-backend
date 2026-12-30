// Logs, traces and metrics in about 80 lines, to show how they work.
// In real projects use pino for logs and OpenTelemetry for the rest.
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';

const context = new AsyncLocalStorage(); // follows one request through every await
const id = (bytes) => randomBytes(bytes).toString('hex');

// --- logs: one JSON object per line ---
export const lines = [];
const HIDE = /password|token|secret|authorization|card/i;
export function log(level, message, fields = {}) {
  const { traceId, service } = context.getStore() ?? {};
  const safe = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, HIDE.test(key) ? '[hidden]' : value]));
  lines.push(JSON.stringify({ time: new Date().toISOString(), level, service, traceId, message, ...safe }));
}

// --- traces: pieces of work, each knowing its parent ---
export const spans = [];
export async function span(name, work) {
  const parent = context.getStore();
  const me = { ...parent, spanId: id(8) };
  const start = performance.now();
  let error;
  try {
    return await context.run(me, work);
  } catch (err) {
    error = err.message;
    throw err;
  } finally {
    spans.push({ traceId: me.traceId, spanId: me.spanId, parentId: parent?.spanId, service: me.service, name, start, ms: performance.now() - start, error });
  }
}

/** Wraps a request handler. Continues the caller's trace, or starts a new one. */
export const traced = (service, handler) => (req, res) => {
  // The standard header: version - trace id - id of the caller's span - flags
  const [, traceId, parentId] = req.headers.traceparent?.match(/^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$/) ?? [null, id(16)];
  const route = `${req.method} ${req.url.replace(/\/\d+/g, '/:id')}`;
  context.run({ service, traceId, spanId: parentId }, () => span(route, async () => {
    res.setHeader('x-trace-id', traceId); // so that a customer can tell support which request it was
    try {
      await handler(req, res);
    } catch (err) {
      log('error', 'request failed', { route, error: err.message });
      res.writeHead(500).end();
    }
  }));
};

/** Pass the trace on to the next service. */
export const traceHeaders = () => {
  const { traceId, spanId } = context.getStore();
  return { traceparent: `00-${traceId}-${spanId}-01` };
};

/** Draw one trace as a picture. */
export function draw(traceId) {
  const own = spans.filter((s) => s.traceId === traceId).sort((a, b) => a.start - b.start);
  const from = own[0].start, scale = 40 / Math.max(...own.map((s) => s.start + s.ms - from));
  const depth = (s) => { const parent = own.find((p) => p.spanId === s.parentId); return parent ? 1 + depth(parent) : 0; };
  return own.map((s) => {
    const left = Math.round((s.start - from) * scale), width = Math.max(1, Math.round(s.ms * scale));
    const name = `${'  '.repeat(depth(s))}${s.service}: ${s.name}`;
    return `${name.padEnd(36)} ${(' '.repeat(left) + '█'.repeat(width)).padEnd(42)} ${s.ms.toFixed(0).padStart(4)} ms${s.error ? `  ✗ ${s.error}` : ''}`;
  }).join('\n');
}
