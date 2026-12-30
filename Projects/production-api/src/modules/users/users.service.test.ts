// The rules, without a database: the service gets a pretend one.
import { describe, expect, it, vi } from 'vitest';
import type { Cache } from '../../lib/redis.ts';
import type { UsersRepository } from './users.repository.ts';
import { createUsersService } from './users.service.ts';

const bob = { id: 'bob', name: 'Bob', bio: null, email: 'bob@example.com', role: 'user' as const, createdAt: new Date(0), deletedAt: null };
const ada = { id: 'ada', role: 'user' as const };
const admin = { id: 'root', role: 'admin' as const };

function setup() {
  const users = {
    find: vi.fn((id: string) => Promise.resolve(id === 'bob' ? bob : null)),
    change: vi.fn((_id: string, data: object) => Promise.resolve({ ...bob, ...data })),
    erase: vi.fn(() => Promise.resolve()),
    list: vi.fn(({ limit }: { limit: number }) => Promise.resolve(Array.from({ length: Math.min(limit, 3) }, (_, i) => ({ ...bob, id: `u${i}` })))),
  };
  const forget = vi.fn(() => Promise.resolve());
  const cache: Cache = { remember: (_key, _seconds, load) => load(), forget };
  return { users, forget, service: createUsersService({ users: users as unknown as UsersRepository, cache }) };
}

describe('users', () => {
  it('shows others the name, but not the email', async () => {
    expect(await setup().service.get(ada, 'bob')).toEqual({ id: 'bob', name: 'Bob', bio: null });
    expect(await setup().service.get({ id: 'bob', role: 'user' }, 'bob')).toMatchObject({ email: 'bob@example.com' });
  });

  it('does not let anybody change somebody else', async () => {
    const { service, users } = setup();
    await expect(service.change(ada, 'bob', { name: 'x' })).rejects.toMatchObject({ code: 'not_allowed' });
    await expect(service.remove(ada, 'bob')).rejects.toMatchObject({ code: 'not_allowed' });
    expect(users.change).not.toHaveBeenCalled();
    expect(users.erase).not.toHaveBeenCalled();
  });

  it('lets an admin, and throws the old version out of the cache', async () => {
    const { service, forget } = setup();
    expect(await service.change(admin, 'bob', { name: 'Robert' })).toMatchObject({ name: 'Robert' });
    expect(forget).toHaveBeenCalledWith('user:bob');
  });

  it('says whether there is another page', async () => {
    const { service } = setup(); // there are three
    expect(await service.list(admin, { limit: 2 })).toMatchObject({ items: [{ id: 'u0' }, { id: 'u1' }], next: 'u1' });
    expect(await service.list(admin, { limit: 3 })).toMatchObject({ next: null });
  });
});
