// Puts the parts together. The only file that knows all of them.
import express from 'express';
import { inTransaction } from './db.mjs';
import { errorHandler } from './errors.mjs';
import { loansRepository } from './loans/loans.repository.mjs';
import { loansRoutes } from './loans/loans.routes.mjs';
import { loansService } from './loans/loans.service.mjs';

export function createApp(pool) {
  const loans = loansService({
    repository: loansRepository(pool),
    transaction: (work) => inTransaction(pool, (client) => work(loansRepository(client))),
  });

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));
  app.use('/loans', loansRoutes(loans));
  app.use((req, res) => res.status(404).json({ code: 'no_such_address' }));
  app.use(errorHandler);
  return app;
}
