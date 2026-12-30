import { Router } from 'express';
import { parse } from '../../lib/validate.ts';
import { actorOf } from '../../middlewares/authenticate.ts';
import { ChangeUser, Id, Page } from './users.schema.ts';
import type { UsersService } from './users.service.ts';

// From HTTP to the service and back. If there's an `if` in here, it's probably in the wrong place.
export function usersRoutes(users: UsersService) {
  const router = Router();
  router.get('/me', async (req, res) => { res.json(await users.get(actorOf(req), actorOf(req).id)); }); // before /:id!
  router.get('/', async (req, res) => { res.json(await users.list(actorOf(req), parse(Page, req.query))); });
  router.get('/:id', async (req, res) => { res.json(await users.get(actorOf(req), parse(Id, req.params).id)); });
  router.patch('/:id', async (req, res) => {
    res.json(await users.change(actorOf(req), parse(Id, req.params).id, parse(ChangeUser, req.body)));
  });
  router.delete('/:id', async (req, res) => {
    await users.remove(actorOf(req), parse(Id, req.params).id);
    res.sendStatus(204);
  });
  return router;
}
