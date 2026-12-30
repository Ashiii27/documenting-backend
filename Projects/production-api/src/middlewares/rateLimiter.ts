import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Redis } from 'ioredis';
import { RedisStore, type RedisReply } from 'rate-limit-redis';
import { AppError } from '../lib/errors.ts';
import { logger } from '../lib/logger.ts';

const warn = (err: unknown) => logger.warn({ err: err instanceof Error ? err.message : err }, 'rate limiter');

/** Counts in Redis, so that all copies of the server count together. */
export const limiter = (redis: Redis, name: string, limit: number, minutes: number, onlyFailures = false): RequestHandler =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: onlyFailures,
    passOnStoreError: true, // Redis is gone? Better no limit than no API
    logger: { error: warn, warn },
    store: new RedisStore({
      prefix: `limit:${name}:`,
      sendCommand: (command: string, ...args: string[]) => redis.call(command, ...args) as Promise<RedisReply>,
    }),
    handler: (_req, _res, next) => next(new AppError('too_many_requests', 'slow down, please, and try again later')),
  });
