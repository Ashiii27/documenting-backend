// A small module may live in one file. When it grows, split it up like users/.
import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../../lib/db.ts';
import { AppError, dbCode } from '../../lib/errors.ts';
import { parse } from '../../lib/validate.ts';
import { type Actor, actorOf } from '../../middlewares/authenticate.ts';
import { Id, Page } from '../users/users.schema.ts';

export const NewPost = z.strictObject({ title: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(20_000) });
const Key = z.object({ 'Idempotency-Key': z.string().min(8).max(100).optional() });

export const Post = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string(),
  author: z.object({ id: z.uuid(), name: z.string() }),
  createdAt: z.iso.datetime(),
});
const withAuthor = { author: { select: { id: true, name: true } } };
type Row = { id: string; title: string; body: string; author: { id: string; name: string }; createdAt: Date };
const view = ({ id, title, body, author, createdAt }: Row): z.output<typeof Post> =>
  ({ id, title, body, author, createdAt: createdAt.toISOString() });

export function createPostsService(db: Db) {
  return {
    /** With a key, sending it again doesn't create a second post. The database makes sure of that. */
    async create(actor: Actor, input: z.output<typeof NewPost>, key?: string) {
      try {
        const data = { ...input, authorId: actor.id, ...(key && { idempotencyKey: key }) };
        return view(await db.post.create({ data, include: withAuthor }));
      } catch (err) {
        if (!key || dbCode(err) !== 'P2002') throw err;
        const first = await db.post.findUniqueOrThrow({
          where: { authorId_idempotencyKey: { authorId: actor.id, idempotencyKey: key } },
          include: withAuthor,
        });
        const isSame = first.title === input.title && first.body === input.body;
        if (!isSame) throw new AppError('key_reused', 'this key belongs to a different post');
        return view(first);
      }
    },

    async list({ after, limit }: z.output<typeof Page>) {
      const found = await db.post.findMany({
        where: after ? { id: { lt: after } } : {},
        orderBy: { id: 'desc' }, // newest first
        take: limit + 1,
        include: withAuthor,
      });
      const items = found.slice(0, limit);
      return { items: items.map(view), next: found.length > limit ? items.at(-1)?.id ?? null : null };
    },

    async remove(actor: Actor, id: string) {
      const post = await db.post.findUnique({ where: { id } });
      if (!post) throw new AppError('not_found', 'there is no such post');
      if (post.authorId !== actor.id && actor.role !== 'admin') throw new AppError('not_allowed', 'this post is not yours');
      await db.post.deleteMany({ where: { id } }); // deleteMany: if somebody was faster, it's gone, and that's fine
    },
  };
}

export function postsRoutes(posts: ReturnType<typeof createPostsService>) {
  const router = Router();
  router.get('/', async (req, res) => { res.json(await posts.list(parse(Page, req.query))); });
  router.post('/', async (req, res) => {
    const key = parse(Key, { 'Idempotency-Key': req.get('idempotency-key') })['Idempotency-Key'];
    const post = await posts.create(actorOf(req), parse(NewPost, req.body), key);
    res.status(201).location(`${req.baseUrl}/${post.id}`).json(post);
  });
  router.delete('/:id', async (req, res) => {
    await posts.remove(actorOf(req), parse(Id, req.params).id);
    res.sendStatus(204);
  });
  return router;
}
