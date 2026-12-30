import { once } from 'node:events';
import { Redis } from 'ioredis';
import { env } from '../config/env.ts';
import { logger } from './logger.ts';

/** Waits a moment for the connection. If there's none, we start all the same. */
export async function createRedis() {
  const redis = new Redis(env.REDIS_URL, {
    enableOfflineQueue: false, // Redis is gone? Then an error at once, and no waiting
    maxRetriesPerRequest: 1,
    commandTimeout: 500,
  });
  redis.on('error', (err) => logger.warn({ err: err.message }, 'Redis'));
  await once(redis, 'ready', { signal: AbortSignal.timeout(3_000) }).catch(() => undefined);
  return redis;
}

export interface Cache {
  remember<T>(key: string, seconds: number, load: () => Promise<T>): Promise<T>;
  forget(key: string): Promise<void>;
}

/** A cache may fail. It then gets slower, but nothing breaks. */
export function createCache(redis: Redis): Cache {
  return {
    async remember<T>(key: string, seconds: number, load: () => Promise<T>) {
      const found = await redis.get(key).catch(() => null);
      if (found !== null) return JSON.parse(found) as T; // so only store what survives JSON: no Date!
      const value = await load();
      redis.set(key, JSON.stringify(value), 'EX', seconds).catch(() => undefined);
      return value;
    },
    async forget(key) {
      await redis.del(key).catch((err: unknown) => logger.warn({ err, key }, 'could not delete from the cache'));
    },
  };
}
