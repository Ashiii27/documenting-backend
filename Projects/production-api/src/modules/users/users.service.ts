import type { z } from 'zod';
import { AppError } from '../../lib/errors.ts';
import type { Cache } from '../../lib/redis.ts';
import type { Actor } from '../../middlewares/authenticate.ts';
import type { UsersRepository } from './users.repository.ts';
import type { ChangeUser, Page } from './users.schema.ts';
import { ownView, publicView } from './users.view.ts';

// The rules. No HTTP and no SQL, so they can be tested without either.
export function createUsersService({ users, cache, now = () => new Date() }: { users: UsersRepository; cache: Cache; now?: () => Date }) {
  const cacheKey = (id: string) => `user:${id}`;
  const maySeeAll = (actor: Actor, id: string) => actor.id === id || actor.role === 'admin';

  async function mustFind(id: string) {
    const user = await users.find(id);
    if (!user) throw new AppError('not_found', 'there is no such user');
    return user;
  }

  return {
    /** Others see the name. The email only yourself, and an admin. */
    async get(actor: Actor, id: string) {
      if (maySeeAll(actor, id)) return ownView(await mustFind(id));
      return cache.remember(cacheKey(id), 60, async () => publicView(await mustFind(id)));
    },

    async list(actor: Actor, page: z.output<typeof Page>) {
      if (actor.role !== 'admin') throw new AppError('not_allowed', 'only for admins');
      const found = await users.list({ ...page, limit: page.limit + 1 }); // one too many: is there another page?
      const items = found.slice(0, page.limit);
      return { items: items.map(ownView), next: found.length > page.limit ? items.at(-1)?.id ?? null : null };
    },

    async change(actor: Actor, id: string, input: z.output<typeof ChangeUser>) {
      if (!maySeeAll(actor, id)) throw new AppError('not_allowed', 'you can only change your own profile');
      await mustFind(id);
      const user = await users.change(id, input);
      await cache.forget(cacheKey(id));
      return ownView(user);
    },

    async remove(actor: Actor, id: string) {
      if (!maySeeAll(actor, id)) throw new AppError('not_allowed', 'you can only delete your own account');
      await mustFind(id);
      await users.erase(id, now());
      await cache.forget(cacheKey(id));
    },
  };
}
export type UsersService = ReturnType<typeof createUsersService>;
