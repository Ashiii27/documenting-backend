// Data to play with. Can be run twice.
import argon2 from 'argon2';
import { env } from '../src/config/env.ts';
import { createDb } from '../src/lib/db.ts';

if (env.NODE_ENV === 'production') throw new Error('an admin with a well-known password? Not here');

const db = createDb();
await db.user.upsert({
  where: { email: 'admin@example.com' },
  update: {},
  create: { email: 'admin@example.com', name: 'Admin', role: 'admin', passwordHash: await argon2.hash('correct horse battery') },
});
await db.$disconnect();
