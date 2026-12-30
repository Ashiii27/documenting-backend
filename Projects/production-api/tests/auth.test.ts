import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { relayOutbox } from '../src/lib/outbox.ts';
import { createApp } from '../src/app.ts';
import { app, closeAll, cookieOf, db, PASSWORD, redis, refresh, register } from './helpers.ts';

afterAll(closeAll);
const login = (body: object, using = app) => request(using).post('/v1/auth/login').send(body);
const me = (auth: { authorization: string }) => request(app).get('/v1/users/me').set(auth);

describe('registering and logging in', () => {
  it('creates an account, and never shows the password hash', async () => {
    const ada = await register('Ada');
    expect(ada.body.user).toMatchObject({ name: 'Ada', role: 'user' });
    expect(JSON.stringify(ada.body)).not.toMatch(/argon2|password/i);
    expect((await me(ada.auth)).body.email).toBe(ada.email);
  });

  it('puts the refresh token into a cookie that scripts cannot read', async () => {
    const res = await login({ email: (await register('Ada')).email, password: PASSWORD });
    expect(res.get('Set-Cookie')?.[0]).toMatch(/HttpOnly; SameSite=Strict/);
    expect(res.body).not.toHaveProperty('refresh');
  });

  it('gives an email to one person, even if two ask at the same moment', async () => {
    const body = { name: 'Bob', email: `twice-${Date.now()}@example.com`, password: PASSWORD };
    const all = await Promise.all([body, { ...body, email: ` ${body.email.toUpperCase()}` }].map((b) => request(app).post('/v1/auth/register').send(b)));
    expect(all.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('says what is wrong, and refuses fields it does not know', async () => {
    const res = await request(app).post('/v1/auth/register').send({ name: 'Eve', email: 'nope', password: 'short', role: 'admin' });
    expect(res.status).toBe(422);
    expect((res.body.fields as { name: string }[]).map((f) => f.name).sort()).toEqual(['email', 'password', 'role']);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const { email } = await register('Ada');
    const answers = await Promise.all([login({ email, password: 'wrong' }), login({ email: 'nobody@example.com', password: 'wrong' })]);
    expect(answers.map((r) => [r.status, r.body.code, r.body.detail])).toEqual(Array(2).fill([401, 'wrong_login', 'wrong email or password']));
  });

  it('stops somebody who tries passwords, whatever address they claim to have', async () => {
    await redis.del(...['127.0.0.1', '::1', '::ffff:127.0.0.1', '::/56'].map((ip) => `limit:login:${ip}`));
    const strict = createApp({ db, redis, loginLimit: 3 });
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await login({ email: 'ada@example.com', password: 'x' }, strict).set('X-Forwarded-For', `9.9.9.${i}`)).status);
    expect(codes).toEqual([401, 401, 401, 429, 429]);
  });
});

describe('staying logged in', () => {
  const later = (id: string) => db.session.updateMany({ where: { userId: id }, data: { rotatedAt: new Date(Date.now() - 11_000) } });

  it('exchanges the refresh token each time', async () => {
    const ada = await register('Ada');
    const res = await refresh(ada.cookie);
    expect(cookieOf(res)).not.toBe(ada.cookie);
    expect((await me({ authorization: `Bearer ${res.body.access}` })).status).toBe(200);
    expect((await refresh(cookieOf(res))).status).toBe(200);
  });

  it('survives five tabs that refresh at the same moment', async () => {
    const ada = await register('Ada');
    const all = await Promise.all(Array.from({ length: 5 }, () => refresh(ada.cookie)));
    expect(all.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect(all.filter(cookieOf)).toHaveLength(1); // but only one of them gets a new refresh token
  });

  it('ends the session if an old token turns up later', async () => {
    const ada = await register('Ada');
    const current = cookieOf(await refresh(ada.cookie));
    await later(ada.id);
    expect((await refresh(ada.cookie)).status).toBe(401); // the thief
    expect((await refresh(current)).status).toBe(401); // and Ada, who can log in again
  });

  it('ends one session when logging out, and not the one on the phone', async () => {
    const ada = await register('Ada');
    const phone = cookieOf(await login({ email: ada.email, password: PASSWORD }));
    await request(app).post('/v1/auth/logout').set('Cookie', ada.cookie).expect(204);
    expect((await refresh(ada.cookie)).status).toBe(401);
    expect((await refresh(phone)).status).toBe(200);
  });

  it.each(['', 'refresh=', 'refresh=x', 'refresh=x.y', "refresh=' OR 1=1"])('refuses nonsense: %s', async (cookie) => {
    expect((await refresh(cookie)).status).toBe(401);
  });

  it.each(['', 'Bearer', 'Bearer x', 'Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJhIn0.', 'Basic YTpi'])('refuses a forged access token: %s', async (authorization) => {
    const res = await me({ authorization });
    expect([res.status, res.get('WWW-Authenticate')]).toEqual([401, 'Bearer']);
  });
});

describe('the welcome email', () => {
  it('is noted together with the account, and handed over once', async () => {
    const ada = await register('Ada');
    const mine = (events: { payload: unknown }[]) => events.filter((e) => (e.payload as { userId: string }).userId === ada.id);
    const until = async (send: (events: { payload: unknown }[]) => Promise<void>) => { while (await relayOutbox(db, send)) { /* more */ } };

    await expect(relayOutbox(db, () => Promise.reject(new Error('Redis is gone')))).rejects.toThrow('Redis is gone');
    let sent = 0;
    await until((events) => { sent += mine(events).length; return Promise.resolve(); });
    await until((events) => { sent += mine(events).length; return Promise.resolve(); });
    expect(sent).toBe(1); // not lost by the failure, and not sent twice
  });
});
