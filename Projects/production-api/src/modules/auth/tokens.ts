import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { Actor } from '../../middlewares/authenticate.ts';

const Payload = z.object({ sub: z.uuid(), role: z.enum(['user', 'admin']) });
const ISSUER = 'production-api';

/** Two kinds of tokens. The short one is only calculated, the long one is looked up in the database. */
export function createTokens({ secret, minutes }: { secret: string; minutes: number }) {
  return {
    access: (actor: Actor) =>
      jwt.sign({ role: actor.role }, secret, { subject: actor.id, expiresIn: minutes * 60, issuer: ISSUER, algorithm: 'HS256' }),

    readAccess(token: string): Actor | null {
      try {
        const { sub, role } = Payload.parse(jwt.verify(token, secret, { issuer: ISSUER, algorithms: ['HS256'] })); // never let the token choose
        return { id: sub, role };
      } catch {
        return null; // expired, forged, nonsense: for the visitor, it's all the same
      }
    },
  };
}
export type Tokens = ReturnType<typeof createTokens>;

export const newSecret = () => randomBytes(32).toString('base64url');
/** SHA-256 is enough here: nobody can guess 32 random bytes. For passwords, it would be far too fast. */
export const fingerprint = (secret: string) => createHash('sha256').update(secret).digest('hex');
export const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
