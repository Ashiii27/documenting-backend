import { pino } from 'pino';
import { env } from '../config/env.ts';

// Always JSON, always to stdout. `npm run dev` makes it pretty with a pipe, so the program doesn't have to know.
export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'production-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  // A second net, in case somebody logs a whole object after all
  redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]', '*.password', '*.passwordHash'],
});
