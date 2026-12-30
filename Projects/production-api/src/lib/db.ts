import { PrismaPg } from '@prisma/adapter-pg';
import { env } from '../config/env.ts';
import { PrismaClient } from '../generated/prisma/client.ts';

export function createDb() {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: env.DATABASE_URL,
      max: env.DATABASE_POOL,
      connectionTimeoutMillis: 5_000, // no connection free? Say so, instead of waiting forever
      statement_timeout: 10_000, // no query may take longer
    }),
    omit: { user: { passwordHash: true } }, // whoever needs it has to say so
  });
}

export type Db = ReturnType<typeof createDb>;
/** The same inside a transaction. */
export type Tx = Parameters<Parameters<Db['$transaction']>[0]>[0];
