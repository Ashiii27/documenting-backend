// The routes. They only translate between HTTP and the rest.
import { Router } from 'express';
import { ApiError } from './errors.mjs';
import { number, readList, readTask } from './input.mjs';

// `show` decides what a task looks like. Version 1 and 2 differ only in that.
export function taskRoutes(store, show) {
  const router = Router();
  const only = (allow) => (req, res) => {
    res.set('Allow', allow);
    if (req.method === 'OPTIONS') return res.status(204).end();
    throw new ApiError(405, 'wrong_method', `only ${allow}`);
  };

  router.param('id', (req, res, next, raw) => {
    req.task = store.find(number('id', raw, 1));
    if (!req.task) throw new ApiError(404, 'no_such_task', `there is no task ${raw}`);
    next();
  });

  // "Only change it if it still looks the way I last saw it."
  function unchanged(req, res, next) {
    const seen = req.get('if-match');
    if (seen && seen !== etag(req.task)) throw new ApiError(412, 'changed_meanwhile', 'somebody else has changed this task. Load it again');
    next();
  }
  const etag = (task) => `"${task.version}"`;
  const send = (res, task) => res.set('ETag', etag(task)).json(show(task));

  router.route('/')
    .get((req, res) => {
      const { after, limit, done } = readList(req.query);
      const { items, more } = store.list({ after, limit, done });
      let next = null;
      if (more) next = `${req.baseUrl}?${new URLSearchParams({ ...req.query, after: items.at(-1).id })}`;
      res.json({ items: items.map(show), next });
    })
    .post((req, res) => {
      const task = store.create({ done: false, ...readTask(req, { partial: false }) });
      res.status(201).location(`${req.baseUrl}/${task.id}`);
      send(res, task);
    })
    .all(only('GET, HEAD, POST'));

  router.route('/:id')
    .get((req, res) => send(res, req.task))
    .put(unchanged, (req, res) => send(res, store.update(req.task.id, { done: false, ...readTask(req, { partial: false }) })))
    .patch(unchanged, (req, res) => send(res, store.update(req.task.id, readTask(req, { partial: true }))))
    .delete(unchanged, (req, res) => {
      store.remove(req.task.id);
      res.status(204).end();
    })
    .all(only('GET, HEAD, PUT, PATCH, DELETE'));

  return router;
}
