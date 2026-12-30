// A small to-do API with everything from topic 10. Start: npm install && npm start
// Try it: curl -i http://localhost:3000/tasks
import express from 'express';

const tasks = new Map([[1, { id: 1, title: 'buy tea', done: false }]]);
let nextId = 2;

const router = express.Router();

// Runs once for every address with :id in it. After this, handlers can trust it.
router.param('id', (req, res, next, raw) => {
  if (!/^[1-9]\d{0,8}$/.test(raw)) return res.status(400).json({ error: 'the id must be a number' });
  req.task = tasks.get(Number(raw));
  if (!req.task) return res.status(404).json({ error: 'no such task' });
  next();
});

// What may a client send? Only these two, and only with these types.
function readTask(body, { partial }) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return { error: 'send a JSON object' };
  const { title, done } = body;
  if (title === undefined && !partial) return { error: 'title is missing' };
  if (title !== undefined && (typeof title !== 'string' || !title.trim() || title.length > 200)) return { error: 'title must be a text of 1 to 200 characters' };
  if (done !== undefined && typeof done !== 'boolean') return { error: 'done must be true or false' };
  return { value: { ...(title !== undefined && { title: title.trim() }), ...(done !== undefined && { done }) } };
}

router.route('/')
  .get((req, res) => {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    let list = [...tasks.values()];
    if (req.query.done !== undefined) list = list.filter((t) => String(t.done) === req.query.done);
    res.json(list.slice(0, limit));
  })
  .post((req, res) => {
    const { error, value } = readTask(req.body, { partial: false });
    if (error) return res.status(400).json({ error });
    const task = { id: nextId++, done: false, ...value };
    tasks.set(task.id, task);
    res.status(201).location(`${req.baseUrl}/${task.id}`).json(task);
  })
  .all((req, res) => res.status(405).set('Allow', 'GET, HEAD, POST').json({ error: 'method not allowed' }));

router.get('/count', (req, res) => res.json({ count: tasks.size })); // before /:id !

router.route('/:id')
  .get((req, res) => res.json(req.task))
  .patch((req, res) => {
    const { error, value } = readTask(req.body, { partial: true });
    if (error) return res.status(400).json({ error });
    res.json(Object.assign(req.task, value));
  })
  .delete((req, res) => {
    tasks.delete(req.task.id);
    res.status(204).end();
  })
  .all((req, res) => res.status(405).set('Allow', 'GET, HEAD, PATCH, DELETE').json({ error: 'method not allowed' }));

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20kb' }));
app.use('/tasks', router);
app.use((req, res) => res.status(404).json({ error: 'not found' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status ?? 500;
  if (status >= 500) console.error(err); // for us
  res.status(status).json({ error: status < 500 ? 'that request makes no sense' : 'something went wrong' }); // for them
});

const port = process.env.PORT ?? 3000;
app.listen(port, (err) => {
  if (err) throw err; // Express 5 calls this even if it failed
  console.log(`http://localhost:${port}/tasks`);
});
