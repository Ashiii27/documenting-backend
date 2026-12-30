import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { openapi } from '../src/docs/openapi.ts';
import type { Db } from '../src/lib/db.ts';
import { createRedis } from '../src/lib/redis.ts';
import { app, closeAll, db, PASSWORD, redis, register } from './helpers.ts';

afterAll(closeAll);

describe('who may do what', () => {
  it('shows Ada only the name of Bob', async () => {
    const [ada, bob] = await Promise.all([register('Ada'), register('Bob')]);
    const res = await request(app).get(`/v1/users/${bob.id}`).set(ada.auth);
    expect(res.body).toEqual({ id: bob.id, name: 'Bob', bio: null });
  });

  it('does not let Ada change, delete or list others', async () => {
    const [ada, bob] = await Promise.all([register('Ada'), register('Bob')]);
    expect((await request(app).patch(`/v1/users/${bob.id}`).set(ada.auth).send({ name: 'Eve' })).status).toBe(403);
    expect((await request(app).delete(`/v1/users/${bob.id}`).set(ada.auth)).status).toBe(403);
    expect((await request(app).get('/v1/users').set(ada.auth)).status).toBe(403);
  });

  it('does not let anybody become an admin', async () => {
    const ada = await register('Ada');
    expect((await request(app).patch(`/v1/users/${ada.id}`).set(ada.auth).send({ role: 'admin' })).status).toBe(422);
  });

  it('shows others the new name at once, although it was cached', async () => {
    const [ada, bob] = await Promise.all([register('Ada'), register('Bob')]);
    const look = async () => (await request(app).get(`/v1/users/${bob.id}`).set(ada.auth)).body.name;
    expect(await look()).toBe('Bob');
    await request(app).patch(`/v1/users/${bob.id}`).set(bob.auth).send({ name: 'Robert' }).expect(200);
    expect(await look()).toBe('Robert');
  });

  it('deletes an account so that nothing personal is left, and the email is free again', async () => {
    const bob = await register('Bob');
    await request(app).post('/v1/posts').set(bob.auth).send({ title: 'stays', body: 'here' }).expect(201);
    await request(app).delete(`/v1/users/${bob.id}`).set(bob.auth).expect(204);
    expect(JSON.stringify(await db.user.findUnique({ where: { id: bob.id } }))).not.toMatch(/bob/i);
    expect(await db.session.count({ where: { userId: bob.id } })).toBe(0);
    expect((await request(app).get('/v1/users/me').set(bob.auth)).status).toBe(404);
    expect((await request(app).post('/v1/auth/register').send({ name: 'Bob', email: bob.email, password: PASSWORD })).status).toBe(201);
  });
});

describe('posts', () => {
  const write = (auth: object, title: string, key?: string) =>
    request(app).post('/v1/posts').set({ ...auth, ...(key && { 'Idempotency-Key': key }) }).send({ title, body: 'text' });

  it('creates one post, even if it is sent five times at once', async () => {
    const ada = await register('Ada');
    const all = await Promise.all(Array.from({ length: 5 }, () => write(ada.auth, 'once', 'key-12345')));
    expect(all.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(all.map((r) => r.body.id)).size).toBe(1);
    expect(await db.post.count({ where: { authorId: ada.id } })).toBe(1);
    expect((await write(ada.auth, 'something else', 'key-12345')).body.code).toBe('key_reused');
    expect((await write((await register('Bob')).auth, 'once', 'key-12345')).body.id).not.toBe(all[0]?.body.id); // keys belong to a person
  });

  it('turns pages without skipping or repeating, although new posts arrive', async () => {
    const ada = await register('Ada');
    for (const title of ['1', '2', '3']) await write(ada.auth, title).expect(201);
    const page = (query: object) => request(app).get('/v1/posts').query(query).set(ada.auth);
    const first = await page({ limit: 2 });
    await write(ada.auth, 'new');
    const second = await page({ limit: 1, after: first.body.next });
    expect([...first.body.items, ...second.body.items].map((p) => p.title)).toEqual(['3', '2', '1']);
    expect((await page({ limit: 1000 })).status).toBe(422);
  });

  it('lets only the author delete', async () => {
    const [ada, bob] = await Promise.all([register('Ada'), register('Bob')]);
    const { id } = (await write(ada.auth, 'mine')).body;
    expect((await request(app).delete(`/v1/posts/${id}`).set(bob.auth)).status).toBe(403);
    expect((await request(app).delete(`/v1/posts/${id}`).set(ada.auth)).status).toBe(204);
    expect((await request(app).delete(`/v1/posts/${id}`).set(ada.auth)).status).toBe(404);
  });
});

describe('when something goes wrong', () => {
  const post = (type: string, body: string) => request(app).post('/v1/auth/login').set('Content-Type', type).send(body);

  it('blames the right one', async () => {
    expect((await post('application/json', '{"a":')).status).toBe(400);
    expect((await post('application/json; charset=foo', '{}')).status).toBe(415);
    expect((await post('application/json', JSON.stringify('x'.repeat(200_000)))).status).toBe(413);
    expect((await post('text/plain', 'hello')).status).toBe(422);
    expect((await request(app).get('/v1/users/%E0%A4%A').set((await register('Ada')).auth)).status).toBe(400);
    expect((await request(app).get('/nothing')).status).toBe(404);
  });

  it('keeps details to itself, and gives a number to ask about', async () => {
    const post = { findMany: () => Promise.reject(new Error('host=10.0.0.3 password=learn')) };
    const broken: Db = new Proxy(db, { get: (real, name): unknown => (name === 'post' ? post : Reflect.get(real, name)) });
    const res = await request(createApp({ db: broken, redis })).get('/v1/posts').set((await register('Ada')).auth).set('X-Request-Id', 'from-the-test');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ code: 'internal', detail: 'something went wrong', requestId: 'from-the-test' });
  });

  it('keeps working without Redis, only slower', async () => {
    const gone = await createRedis();
    gone.disconnect();
    const without = createApp({ db, redis: gone });
    const ada = await register('Ada', without);
    expect((await request(without).get(`/v1/users/${ada.id}`).set((await register('Bob')).auth)).body.name).toBe('Ada');
    expect((await request(without).get('/health/ready')).body).toMatchObject({ database: 'ok', cache: 'down' });
  });
});

describe('health', () => {
  it('says no when stopping, but goes on answering', async () => {
    const stopping = createApp({ db, redis, isStopping: () => true });
    expect((await request(stopping).get('/health/ready')).status).toBe(503);
    expect((await request(stopping).get('/health/live')).status).toBe(200);
    expect((await request(stopping).get('/v1/posts').set((await register('Ada')).auth)).status).toBe(200);
  });
});

describe('for browsers and other programs', () => {
  it('only lets the websites on the list read the answers', async () => {
    const from = (origin: string) => request(app).options('/v1/posts').set({ Origin: origin, 'Access-Control-Request-Method': 'POST' });
    expect((await from('https://shop.example')).get('Access-Control-Allow-Origin')).toBe('https://shop.example');
    expect((await from('https://evil.example')).get('Access-Control-Allow-Origin')).toBeUndefined();
  });

  it('describes only routes that exist', async () => {
    const { auth } = await register('Ada');
    for (const [path, methods] of Object.entries(openapi.paths)) {
      for (const method of Object.keys(methods) as ('get' | 'post' | 'patch' | 'delete')[]) {
        const res = await request(app)[method](`/v1${path.replace('{id}', '00000000-0000-7000-8000-000000000000')}`).set(auth);
        expect(res.body.detail ?? '', `${method} ${path}`).not.toMatch(/^there is no (GET|POST|PATCH|DELETE)/);
      }
    }
  });
});
