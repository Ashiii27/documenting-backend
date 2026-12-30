import express from 'express';
import { errorHandler, notFound } from './errors.mjs';
import { createStore } from './store.mjs';
import { taskRoutes } from './tasks.mjs';

// The same task, seen from outside. Version 2 has a list of states instead of yes or no.
const v1 = ({ id, title, done, createdAt }) => ({ id, title, done, createdAt });
const v2 = ({ id, title, done, createdAt }) => ({ id, title, state: done ? 'done' : 'open', createdAt });

const OLD_SINCE = Date.UTC(2027, 0, 1) / 1000;
const GONE_ON = new Date(Date.UTC(2027, 6, 1)).toUTCString();

function outdated(req, res, next) {
  res.set({ Deprecation: `@${OLD_SINCE}`, Sunset: GONE_ON, Link: '</v2/tasks>; rel="successor-version"' });
  next();
}

export function createApp(store = createStore()) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50kb' }));
  app.use('/v1/tasks', outdated, taskRoutes(store, v1));
  app.use('/v2/tasks', taskRoutes(store, v2));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
