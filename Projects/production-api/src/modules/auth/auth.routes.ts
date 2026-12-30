import { type CookieOptions, type RequestHandler, type Response, Router } from 'express';
import { AppError } from '../../lib/errors.ts';
import { parse } from '../../lib/validate.ts';
import { Login, Register } from './auth.schema.ts';
import type { AuthService } from './auth.service.ts';

type Options = { days: number; secure: boolean; limitLogin: RequestHandler; limitRegister: RequestHandler };

export function authRoutes(auth: AuthService, { days, secure, limitLogin, limitRegister }: Options) {
  const cookie: CookieOptions = { httpOnly: true, secure, sameSite: 'strict', path: '/v1/auth' };
  const setCookie = (res: Response, token: string) => res.cookie('refresh', token, { ...cookie, maxAge: days * 86_400_000 });
  const router = Router();

  router.post('/register', limitRegister, async (req, res) => {
    const { refresh, ...body } = await auth.register(parse(Register, req.body), req.get('user-agent'));
    setCookie(res, refresh).status(201).json(body);
  });
  router.post('/login', limitLogin, async (req, res) => {
    const { refresh, ...body } = await auth.login(parse(Login, req.body), req.get('user-agent'));
    setCookie(res, refresh).json(body);
  });
  router.post('/refresh', async (req, res) => {
    const token = (req.cookies as Record<string, unknown>).refresh;
    if (typeof token !== 'string') throw new AppError('not_logged_in', 'please log in');
    const { refresh, access } = await auth.refresh(token);
    if (refresh) setCookie(res, refresh);
    res.json({ access });
  });
  router.post('/logout', async (req, res) => {
    const token = (req.cookies as Record<string, unknown>).refresh;
    if (typeof token === 'string') await auth.logout(token);
    res.clearCookie('refresh', cookie).sendStatus(204);
  });
  return router;
}
