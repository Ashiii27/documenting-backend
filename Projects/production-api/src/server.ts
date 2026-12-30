import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { createApp } from './app.ts';
import { env } from './config/env.ts';
import { createDb } from './lib/db.ts';
import { logger } from './lib/logger.ts';
import { createMetricsServer } from './lib/metrics.ts';
import { createRedis } from './lib/redis.ts';

// After an error that nobody expected, nobody knows what still works. Write it down and end.
// Docker or Kubernetes starts a fresh one.
process.on('uncaughtException', (err) => { // rejected promises arrive here as well
  logger.fatal({ err }, 'uncaught');
  process.exit(1);
});

const db = createDb();
await db.$queryRaw`SELECT 1`; // no database, no start
const redis = await createRedis(); // it may come later, or go away: then it's slower, but it works

let stopping = false;
const server = createServer(createApp({ db, redis, isStopping: () => stopping }));
server.keepAliveTimeout = 65_000; // longer than the load balancer's (AWS: 60 s), or there are odd 502s
server.requestTimeout = 30_000; // nobody may take longer than this to send a request
server.listen(env.PORT, () => logger.info({ port: env.PORT }, 'listening')); // http: only called if it worked

const metrics = createMetricsServer().listen(env.METRICS_PORT);

async function stop(signal: string) {
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, 'finishing what is running');
  setTimeout(() => { // less than the 30 seconds that Kubernetes gives us
    logger.error('took too long');
    process.exit(1);
  }, 20_000).unref();

  await sleep(env.DRAIN_SECONDS * 1000); // 1. /health/ready says no. Work on until it's noticed
  await new Promise((done) => server.close(done)); // 2. nobody new, finish the rest
  metrics.close();
  await db.$disconnect(); // 3. only now the database
  redis.disconnect();
  logger.info('done');
}
process.on('SIGTERM', () => void stop('SIGTERM')); // Docker, Kubernetes
process.on('SIGINT', () => void stop('SIGINT')); // Ctrl+C
