import { createServer } from 'node:http';
import type { RequestHandler } from 'express';
import { collectDefaultMetrics, Histogram, Registry } from '@prometheus-io/client';

const registry = new Registry();
collectDefaultMetrics({ register: registry });
const duration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'How long requests take',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
});

export const measure: RequestHandler = (req, res, next) => {
  const stop = duration.startTimer();
  res.on('close', () => { // not 'finish': visitors who gave up count as well
    const route = (req.route as { path?: string } | undefined)?.path;
    stop({
      method: req.method,
      route: route ? req.baseUrl + route : 'none', // /users/:id and not /users/42, or there are a million lines
      status: res.writableFinished ? String(res.statusCode) : 'aborted',
    });
  });
  next();
};

/** On a port of its own that isn't reachable from the internet. */
export const createMetricsServer = () =>
  createServer((_req, res) => {
    registry.metrics().then(
      (text) => res.writeHead(200, { 'content-type': registry.contentType }).end(text),
      () => res.writeHead(500).end(),
    );
  });
