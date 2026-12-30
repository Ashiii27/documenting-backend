import { z } from 'zod';

// What the world gets to see. A new column in the database doesn't get out by accident.
export const PublicUser = z.object({ id: z.uuid(), name: z.string(), bio: z.string().nullable() });
export const OwnUser = PublicUser.extend({ email: z.email(), role: z.enum(['user', 'admin']), createdAt: z.iso.datetime() });

type Row = { id: string; name: string; bio: string | null; email: string; role: 'user' | 'admin'; createdAt: Date };

export const publicView = (user: Row): z.output<typeof PublicUser> => ({ id: user.id, name: user.name, bio: user.bio });
export const ownView = (user: Row): z.output<typeof OwnUser> =>
  ({ ...publicView(user), email: user.email, role: user.role, createdAt: user.createdAt.toISOString() });
