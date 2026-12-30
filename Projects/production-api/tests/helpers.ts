import request from 'supertest';
import { createApp } from '../src/app.ts';
import { createDb } from '../src/lib/db.ts';
import { createRedis } from '../src/lib/redis.ts';

export const db = createDb();
export const redis = await createRedis();
export const app = createApp({ db, redis, loginLimit: 1000 });

export const PASSWORD = 'a sentence is fine';
let number = 0;

/** A new person for each test. So tests don't get in each other's way, and nothing has to be deleted in between. */
export async function register(name: string, using = app) {
  const email = `${name.toLowerCase()}-${Date.now()}-${++number}@example.com`;
  const res = await request(using).post('/v1/auth/register').send({ name, email, password: PASSWORD });
  if (res.status !== 201) throw new Error(`register: ${res.status} ${res.text}`);
  return { id: res.body.user.id as string, email, auth: { authorization: `Bearer ${res.body.access}` }, cookie: cookieOf(res), body: res.body };
}

export const cookieOf = (res: request.Response) =>
  (res.get('Set-Cookie') ?? []).find((c) => c.startsWith('refresh='))?.split(';')[0] ?? '';

export const refresh = (cookie: string) => request(app).post('/v1/auth/refresh').set('Cookie', cookie);

export async function closeAll() {
  await db.$disconnect();
  redis.disconnect();
}
