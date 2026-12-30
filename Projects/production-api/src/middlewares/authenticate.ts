import type { Request, RequestHandler } from 'express';
import { AppError } from '../lib/errors.ts';
import type { Tokens } from '../modules/auth/tokens.ts';

export type Actor = { id: string; role: 'user' | 'admin' };

declare module 'express-serve-static-core' {
  interface Request { actor?: Actor }
}

export const authenticate = (tokens: Tokens): RequestHandler => (req, _res, next) => {
  const [kind, token] = (req.get('authorization') ?? '').split(' ');
  const actor = kind?.toLowerCase() === 'bearer' && token ? tokens.readAccess(token) : null;
  if (!actor) throw new AppError('not_logged_in', 'please log in');
  req.actor = actor;
  next();
};

/** Behind authenticate(), there's always somebody. If not, that's a mistake of ours, and it should be loud. */
export function actorOf(req: Request): Actor {
  if (!req.actor) throw new Error(`authenticate() is missing before ${req.method} ${req.path}`);
  return req.actor;
}
