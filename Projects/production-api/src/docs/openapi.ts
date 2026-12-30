// The description is made from the same schemas that check the input. So it can't be wrong about them.
import { z } from 'zod';
import { Login, Register } from '../modules/auth/auth.schema.ts';
import { NewPost, Post } from '../modules/posts/posts.ts';
import { ChangeUser, Page } from '../modules/users/users.schema.ts';
import { OwnUser, PublicUser } from '../modules/users/users.view.ts';

const Problem = z.object({ code: z.string(), detail: z.string(), fields: z.array(z.object({ name: z.string(), problem: z.string() })).optional(), requestId: z.string() });
const LoggedIn = z.object({ user: OwnUser, access: z.string() });

const json = (schema: z.ZodType, io: 'input' | 'output') => {
  const { $schema: _unused, ...rest } = z.toJSONSchema(schema, { io });
  return { 'application/json': { schema: rest } };
};
type Route = { summary: string; body?: z.ZodType; query?: z.ZodObject; answer?: z.ZodType; status?: number; open?: boolean; id?: boolean };

const route = ({ summary, body, query, answer, status = 200, open, id }: Route) => ({
  summary,
  security: open ? [] : [{ bearer: [] }],
  parameters: [
    ...(id ? [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }] : []),
    ...Object.entries(query?.shape ?? {}).map(([name, schema]) => ({ name, in: 'query', required: false, schema: z.toJSONSchema(schema as z.ZodType, { io: 'input' }) })),
  ],
  ...(body && { requestBody: { required: true, content: json(body, 'input') } }),
  responses: {
    [status]: { description: 'OK', ...(answer && { content: json(answer, 'output') }) },
    default: { description: 'Something went wrong', content: json(Problem, 'output') },
  },
});
const list = (item: z.ZodType) => z.object({ items: z.array(item), next: z.uuid().nullable() });

export const openapi = {
  openapi: '3.1.0',
  info: { title: 'Production API', version: '1.0.0' },
  servers: [{ url: '/v1' }],
  components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  paths: {
    '/auth/register': { post: route({ summary: 'Create an account', body: Register, answer: LoggedIn, status: 201, open: true }) },
    '/auth/login': { post: route({ summary: 'Log in', body: Login, answer: LoggedIn, open: true }) },
    '/auth/refresh': { post: route({ summary: 'A new access token, with the cookie', answer: z.object({ access: z.string() }), open: true }) },
    '/auth/logout': { post: route({ summary: 'Log out', status: 204, open: true }) },
    '/users/me': { get: route({ summary: 'My account', answer: OwnUser }) },
    '/users': { get: route({ summary: 'All users (admin)', query: Page, answer: list(OwnUser) }) },
    '/users/{id}': {
      get: route({ summary: 'A user. The email only for yourself', answer: z.union([OwnUser, PublicUser]), id: true }),
      patch: route({ summary: 'Change', body: ChangeUser, answer: OwnUser, id: true }),
      delete: route({ summary: 'Delete the account', status: 204, id: true }),
    },
    '/posts': {
      get: route({ summary: 'Newest first', query: Page, answer: list(Post) }),
      post: route({ summary: 'Write a post. With an Idempotency-Key, it can be repeated', body: NewPost, answer: Post, status: 201 }),
    },
    '/posts/{id}': { delete: route({ summary: 'Delete a post', status: 204, id: true }) },
  },
};
