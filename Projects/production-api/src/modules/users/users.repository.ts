import type { Db } from '../../lib/db.ts';

// Queries, and nothing but queries. No rules, no HTTP.
export const usersRepository = (db: Db) => ({
  find: (id: string) => db.user.findUnique({ where: { id, deletedAt: null } }),

  list: ({ after, limit }: { after?: string | undefined; limit: number }) =>
    db.user.findMany({
      where: { deletedAt: null, ...(after && { id: { gt: after } }) },
      orderBy: { id: 'asc' },
      take: limit,
    }),

  change: (id: string, data: { name?: string; bio?: string | null }) => db.user.update({ where: { id, deletedAt: null }, data }),

  /** The row stays, because posts point to it. Everything that says who it was goes. */
  async erase(id: string, when: Date) {
    await db.$transaction([
      db.session.deleteMany({ where: { userId: id } }),
      db.user.update({
        where: { id },
        data: { deletedAt: when, name: 'deleted', bio: null, email: `deleted-${id}@invalid`, passwordHash: '-' },
      }),
    ]);
  },
});
export type UsersRepository = ReturnType<typeof usersRepository>;
