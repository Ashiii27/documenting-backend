// Puts everything together, but doesn't start anything. That way, tests can use it too.
import { randomUUID } from 'node:crypto';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { Redis } from 'ioredis';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.ts';
import { openapi } from './docs/openapi.ts';
import type { Db } from './lib/db.ts';
import { AppError } from './lib/errors.ts';
import { logger } from './lib/logger.ts';
import { measure } from './lib/metrics.ts';
import { createCache } from './lib/redis.ts';
import { authenticate } from './middlewares/authenticate.ts';
import { errorHandler } from './middlewares/errorHandler.ts';
import { limiter } from './middlewares/rateLimiter.ts';
import { authRoutes } from './modules/auth/auth.routes.ts';
import { createAuthService } from './modules/auth/auth.service.ts';
import { createTokens } from './modules/auth/tokens.ts';
import { createPostsService, postsRoutes } from './modules/posts/posts.ts';
import { usersRepository } from './modules/users/users.repository.ts';
import { usersRoutes } from './modules/users/users.routes.ts';
import { createUsersService } from './modules/users/users.service.ts';

type Deps = { db: Db; redis: Redis; loginLimit?: number; isStopping?: () => boolean };

export function createApp({ db, redis, loginLimit = 10, isStopping = () => false }: Deps) {
  const tokens = createTokens({ secret: env.JWT_SECRET, minutes: env.ACCESS_TOKEN_MINUTES });
  const auth = createAuthService({ db, tokens, days: env.REFRESH_TOKEN_DAYS });
  const users = createUsersService({ users: usersRepository(db), cache: createCache(redis) });
  const posts = createPostsService(db);
  const loggedIn = authenticate(tokens);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  // First what sees everything, also what's refused later on
  app.use(measure);
  app.use(pinoHttp({
    logger,
    genReqId(req, res) {
      const given = req.headers['x-request-id'];
      const id = typeof given === 'string' && /^[\w-]{8,64}$/.test(given) ? given : randomUUID();
      res.setHeader('x-request-id', id);
      return id;
    },
    customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
    serializers: { // without this, every line contains all the headers
      req: (req: { id: string; method: string; url: string }) => ({ id: req.id, method: req.method, url: req.url }),
      res: (res: { statusCode: number }) => ({ status: res.statusCode }),
    },
    autoLogging: { ignore: (req) => req.url?.startsWith('/health/') ?? false },
  }));

  // For Docker, Kubernetes and load balancers. Before the limits, or a busy minute gets us restarted
  app.get('/health/live', (_req, res) => { res.json({ status: 'ok' }); }); // the process answers. Asks nobody!
  app.get('/health/ready', async (_req, res) => { // may visitors come? Without the database: no. Without Redis: yes
    const [database, cache] = await Promise.all([
      db.$queryRaw`SELECT 1`.then(() => 'ok', () => 'down'),
      redis.ping().then(() => 'ok', () => 'down'),
    ]);
    res.status(database === 'ok' && !isStopping() ? 200 : 503).json({ database, cache, stopping: isStopping() });
  });

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true, maxAge: 600, exposedHeaders: ['x-request-id'] }));
  app.use(compression());
  app.get('/openapi.json', (_req, res) => { res.json(openapi); });
  if (env.NODE_ENV !== 'production') app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));

  const v1 = express.Router();
  v1.use(limiter(redis, 'all', 300, 1));
  v1.use(express.json({ limit: '100kb' }), cookieParser());
  v1.use('/auth', authRoutes(auth, {
    days: env.REFRESH_TOKEN_DAYS,
    secure: env.NODE_ENV === 'production',
    limitLogin: limiter(redis, 'login', loginLimit, 15, true), // only counts what failed
    limitRegister: limiter(redis, 'register', loginLimit, 60),
  }));
  v1.use('/users', loggedIn, usersRoutes(users));
  v1.use('/posts', loggedIn, postsRoutes(posts));
  app.use('/v1', v1);

  app.use((req) => { throw new AppError('not_found', `there is no ${req.method} ${req.path}`); });
  app.use(errorHandler);
  return app;
}
