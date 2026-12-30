// The only file that reads process.env. If something's wrong, the program doesn't start.
import { z } from 'zod';

const number = (standard: number) => z.coerce.number().int().min(0).default(standard);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: number(4000),
  METRICS_PORT: number(9091),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z.string().default('').transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),
  TRUST_PROXY: number(0),
  DRAIN_SECONDS: number(0),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_POOL: number(10),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  JWT_SECRET: z.string().min(32, 'needs at least 32 characters. .env.example shows how to make one'),
  ACCESS_TOKEN_MINUTES: number(15),
  REFRESH_TOKEN_DAYS: number(14),
});

const result = schema.safeParse(process.env);
if (!result.success) {
  // Only names and reasons. Never the values: there are passwords among them
  const reasons = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  process.stderr.write(`The settings are wrong:\n${reasons.join('\n')}\n`);
  process.exit(1);
}
export const env = Object.freeze(result.data);
