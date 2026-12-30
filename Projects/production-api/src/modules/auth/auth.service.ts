import argon2 from 'argon2';
import type { z } from 'zod';
import type { Db } from '../../lib/db.ts';
import { AppError, dbCode } from '../../lib/errors.ts';
import { logger } from '../../lib/logger.ts';
import { ownView } from '../users/users.view.ts';
import type { Login, Register } from './auth.schema.ts';
import { fingerprint, newSecret, same, type Tokens } from './tokens.ts';

const DAY = 86_400_000;
const SECOND_TAB = 10_000; // two tabs may refresh at the same moment. That's no theft

type Deps = { db: Db; tokens: Tokens; days: number; now?: () => Date };

export function createAuthService({ db, tokens, days, now = () => new Date() }: Deps) {
  const nobody = argon2.hash('there is no such person'); // see login()
  const expires = () => new Date(now().getTime() + days * DAY);

  async function openSession(userId: string, userAgent?: string) {
    const secret = newSecret();
    const session = await db.session.create({
      data: {
        userId,
        tokenHash: fingerprint(secret),
        expiresAt: expires(),
        rotatedAt: now(),
        ...(userAgent && { userAgent: userAgent.slice(0, 200) }),
      },
    });
    return `${session.id}.${secret}`;
  }

  return {
    async register(input: z.output<typeof Register>, userAgent?: string) {
      const passwordHash = await argon2.hash(input.password); // before the transaction: this takes a while on purpose
      const user = await db.$transaction(async (tx) => {
        const created = await tx.user.create({ data: { name: input.name, email: input.email, passwordHash } });
        // Not the email itself, but the note that one has to go out. Both or neither
        await tx.outboxEvent.create({ data: { type: 'welcome', payload: { userId: created.id } } });
        return created;
      }).catch((err: unknown) => {
        if (dbCode(err) === 'P2002') throw new AppError('email_taken', 'there is already an account with this email');
        throw err;
      });
      return { user: ownView(user), access: tokens.access(user), refresh: await openSession(user.id, userAgent) };
    },

    async login(input: z.output<typeof Login>, userAgent?: string) {
      const user = await db.user.findUnique({ where: { email: input.email }, omit: { passwordHash: false } });
      // Also calculate if there's no such person. Otherwise the answer comes faster, and gives that away
      const right = await argon2.verify(user?.passwordHash ?? await nobody, input.password);
      if (!user || !right || user.deletedAt) throw new AppError('wrong_login', 'wrong email or password');
      return { user: ownView(user), access: tokens.access(user), refresh: await openSession(user.id, userAgent) };
    },

    /** Each refresh token works once. If an old one turns up, two people have it, and the session ends. */
    async refresh(token: string): Promise<{ access: string; refresh?: string }> {
      const [id = '', secret = ''] = token.split('.');
      const no = new AppError('not_logged_in', 'please log in again');
      if (!/^[0-9a-f-]{36}$/.test(id)) throw no;

      const next = newSecret();
      const hash = fingerprint(secret);
      const { count } = await db.session.updateMany({ // checking and exchanging in one step
        where: { id, tokenHash: hash, expiresAt: { gt: now() } },
        data: { tokenHash: fingerprint(next), previousHash: hash, rotatedAt: now(), expiresAt: expires() },
      });
      const session = await db.session.findUnique({ where: { id }, include: { user: true } });
      if (!session || session.expiresAt <= now() || session.user.deletedAt) throw no;

      if (count === 1) return { access: tokens.access(session.user), refresh: `${id}.${next}` };
      const isPrevious = session.previousHash !== null && same(session.previousHash, hash);
      const justNow = now().getTime() - session.rotatedAt.getTime() < SECOND_TAB;
      if (isPrevious && justNow) return { access: tokens.access(session.user) };

      await db.session.deleteMany({ where: { id } });
      logger.warn({ userId: session.userId, sessionId: id }, 'an old refresh token was used again. Session ended');
      throw no;
    },

    async logout(token: string) {
      const [id = '', secret = ''] = token.split('.');
      if (/^[0-9a-f-]{36}$/.test(id)) await db.session.deleteMany({ where: { id, tokenHash: fingerprint(secret) } });
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
