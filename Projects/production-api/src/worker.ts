// A second program next to the server: sends what may take a while. The visitor doesn't wait for it.
import { setTimeout as sleep } from 'node:timers/promises';
import { Queue, Worker } from 'bullmq';
import { z } from 'zod';
import { env } from './config/env.ts';
import { createDb } from './lib/db.ts';
import { logger } from './lib/logger.ts';
import { relayOutbox } from './lib/outbox.ts';

const connection = { url: env.REDIS_URL };
const db = createDb();
const queue = new Queue('events', {
  connection: { ...connection, enableOfflineQueue: false }, // no Redis? Then an error, and try again in a second
  defaultJobOptions: { attempts: 8, backoff: { type: 'exponential', delay: 2_000, jitter: 0.5 }, removeOnComplete: { age: 86_400 }, removeOnFail: false },
});

const Welcome = z.object({ userId: z.uuid() });
const worker = new Worker('events', async (job) => {
  if (job.name !== 'welcome') throw new Error(`nobody knows how to do ${job.name}`);
  const { userId } = Welcome.parse(job.data);
  const user = await db.user.findUnique({ where: { id: userId, deletedAt: null } });
  if (!user) return; // deleted in the meantime
  // Here you'd call your email provider, with job.id as the idempotency key: a job can run twice!
  logger.info({ userId, jobId: job.id }, 'welcome email sent');
}, { connection, concurrency: 5 });

worker.on('failed', (job, err) => logger.error({ err, jobId: job?.id, attempt: job?.attemptsMade }, 'job failed'));
worker.on('error', (err) => logger.warn({ err: err.message }, 'queue'));
queue.on('error', () => undefined); // the worker reports it already

await queue.waitUntilReady();
let running = true;
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { running = false; });
logger.info('worker started');
while (running) {
  const sent = await relayOutbox(db, (events) => queue.addBulk(events.map((e) => ({ name: e.type, data: e.payload, opts: { jobId: e.id } }))))
    .catch((err: unknown) => { logger.error({ err }, 'outbox'); return 0; });
  if (sent === 0) await sleep(1_000);
}
await worker.close(); // finishes what it has started
await queue.close();
await db.$disconnect();
logger.info('worker stopped');
