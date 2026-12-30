// Create, read, change, delete. And the SQL behind it.
import { fill, prisma, queries, reset } from './db.mjs';

const show = async (label, work) => {
  reset();
  const result = await work().catch((err) => `${err.code}: ${JSON.stringify(err.meta?.driverAdapterError?.cause?.constraint ?? err.meta?.cause ?? err.meta?.modelName)}`);
  console.log(`\n## ${label}`);
  console.log(JSON.stringify(result));
  for (const q of queries) console.log('   SQL:', q.replaceAll('"public".', '').replaceAll('"', '').slice(0, 230));
};

await fill();
await show('create', () => prisma.customer.create({ data: { name: 'Cem', email: 'cem@example.com' }, select: { id: true, name: true } }));
await show('find one', () => prisma.customer.findUnique({ where: { email: 'ada@example.com' }, select: { id: true, city: true } }));
await show('find one that is not there', () => prisma.customer.findUnique({ where: { id: 99 } }));
await show('list', () => prisma.customer.findMany({ where: { name: { contains: 'a', mode: 'insensitive' } }, orderBy: { id: 'desc' }, take: 20, select: { name: true } }));
await show('with orders', () => prisma.customer.findMany({ select: { name: true, orders: { select: { items: { select: { pieces: true, product: { select: { name: true } } } } } } } }));
await show('change', () => prisma.product.update({ where: { id: 1 }, data: { stock: { decrement: 1 } }, select: { stock: true } }));
await show('email exists already', () => prisma.customer.create({ data: { name: 'Eve', email: 'ada@example.com' } }));
await show('change something that is not there', () => prisma.product.update({ where: { id: 99 }, data: { cents: 1 } }));
await show('order for nobody', () => prisma.order.create({ data: { customerId: 99 } }));
await show('delete a customer with orders', () => prisma.customer.delete({ where: { id: 1 } }));
await show('sum', () => prisma.orderItem.aggregate({ _sum: { cents: true }, _count: true }));
await show('SQL by hand', () => prisma.$queryRaw`SELECT c.name, sum(i.pieces * i.cents)::int AS cents FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items i ON i.order_id = o.id WHERE c.id = ${1} GROUP BY c.id`);
await prisma.$disconnect();
