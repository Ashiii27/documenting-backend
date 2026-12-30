// Six things that look right.
import { fill, prisma, queries, reset } from './db.mjs';

const count = (results) => `${results.filter((r) => r.status === 'fulfilled').length} succeeded`;
const stock = async (id) => (await prisma.product.findUnique({ where: { id } })).stock;
const code = (err) => err.code ?? err.name;

await fill();
console.log('1. undefined means "no condition"');
const { emial } = { email: 'bob@example.com' }; // a typing mistake
console.log('   searched for Bob, found:', (await prisma.customer.findFirst({ where: { email: emial } })).name);
reset();
await prisma.orderItem.deleteMany({ where: { orderId: undefined } });
console.log('   lines left after deleteMany({ where: { orderId: undefined } }):', await prisma.orderItem.count());

await fill();
console.log('2. ten people want the last pot');
const lookFirst = async () => {
  const pot = await prisma.product.findUnique({ where: { id: 3 } });
  if (pot.stock < 1) throw new Error('sold out');
  await prisma.product.update({ where: { id: 3 }, data: { stock: pot.stock - 1 } });
};
const oneStep = async () => {
  const { count } = await prisma.product.updateMany({ where: { id: 3, stock: { gt: 0 } }, data: { stock: { decrement: 1 } } });
  if (count === 0) throw new Error('sold out');
};
console.log('   look first:', count(await Promise.allSettled(Array.from({ length: 10 }, lookFirst))), ', stock', await stock(3));
await fill();
console.log('   in one step:', count(await Promise.allSettled(Array.from({ length: 10 }, oneStep))), ', stock', await stock(3));

console.log('3. the same inside $transaction? That does not help by itself');
await fill();
const inTransaction = () => prisma.$transaction(async (tx) => {
  const pot = await tx.product.findUnique({ where: { id: 3 } });
  if (pot.stock < 1) throw new Error('sold out');
  await tx.product.update({ where: { id: 3 }, data: { stock: pot.stock - 1 } });
});
console.log('   look first, in a transaction:', count(await Promise.allSettled(Array.from({ length: 10 }, inTransaction))), ', stock', await stock(3));

console.log('4. prisma instead of tx');
await fill();
await prisma.$transaction(async (tx) => {
  await tx.product.update({ where: { id: 1 }, data: { stock: 1 } });
  await prisma.product.update({ where: { id: 2 }, data: { stock: 1 } }); // ❌ outside
  throw new Error('changed my mind');
}).catch(() => {});
console.log('   tea (tx):', await stock(1), ' cup (prisma):', await stock(2));

console.log('5. one query for each customer');
await prisma.customer.createMany({ data: Array.from({ length: 100 }, (_, i) => ({ name: `c${i}`, email: `c${i}@example.com` })) });
reset();
for (const c of await prisma.customer.findMany()) c.orders = await prisma.order.findMany({ where: { customerId: c.id } });
console.log('   loop:', queries.length, 'queries');
reset();
await prisma.customer.findMany({ include: { orders: true } });
console.log('   include:', queries.length, 'queries');

console.log('6. who sees the password?');
console.log('   without select, everything comes along:', Object.keys(await prisma.customer.findFirst()).join(', '));
console.log('   with omit:', Object.keys(await prisma.customer.findFirst({ omit: { email: true } })).join(', '));
await prisma.$disconnect();
