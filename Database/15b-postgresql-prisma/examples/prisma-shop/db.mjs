import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.ts'; // Node 24 and newer can read TypeScript

const connectionString = process.env.DATABASE_URL ?? 'postgresql://postgres:learn@127.0.0.1:5443/prisma_shop';

// One for the whole program. It holds a pool of connections.
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: 10 }),
  log: [{ emit: 'event', level: 'query' }],
});

export let queries = []; // so that we see what Prisma really asks
prisma.$on('query', (e) => queries.push(e.query));
export const reset = () => { queries = []; };

export async function fill() {
  await prisma.$executeRaw`TRUNCATE customers, products, orders, order_items RESTART IDENTITY`;
  await prisma.product.createMany({ data: [
    { name: 'tea', cents: 500, stock: 100 }, { name: 'cup', cents: 900, stock: 100 }, { name: 'pot', cents: 2500, stock: 1 },
  ] });
  await prisma.customer.create({ data: { name: 'Ada', email: 'ada@example.com', city: 'Bremen',
    orders: { create: { items: { create: [{ productId: 1, pieces: 2, cents: 500 }, { productId: 2, pieces: 1, cents: 900 }] } } } } });
  await prisma.customer.create({ data: { name: 'Bob', email: 'bob@example.com' } });
}
