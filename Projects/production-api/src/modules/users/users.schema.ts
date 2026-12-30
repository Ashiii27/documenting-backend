import { z } from 'zod';

export const Id = z.object({ id: z.uuid() });

// No role in here: strictObject turns { "role": "admin" } into an error
export const ChangeUser = z.strictObject({
  name: z.string().trim().min(1).max(100).optional(),
  bio: z.string().trim().max(500).nullable().optional(),
}).refine((v) => Object.keys(v).length > 0, 'send at least one field');

export const Page = z.object({
  after: z.uuid().optional(), // the last id of the page before
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
