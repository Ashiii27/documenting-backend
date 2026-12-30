import mongoose from 'mongoose';
import { Customer, Order, Product } from './models.mjs';

export async function connect() {
  await mongoose.connect(process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27018/shop?directConnection=true', {
    serverSelectionTimeoutMS: 5000, // otherwise you wait 30 seconds if the database isn't there
    maxPoolSize: 10,
  });
}

export async function fill() {
  for (const m of [Customer, Product, Order]) await m.deleteMany({});
  await Promise.all([Customer, Product, Order].map((m) => m.init())); // wait until the indexes are there
  const [tea, cup, pot] = await Product.create([
    { name: 'tea', cents: 500, stock: 100, kind: 'drink', details: { taste: 'mint' } },
    { name: 'cup', cents: 900, stock: 100, details: { colour: 'green', litres: '0.3' } },
    { name: 'pot', cents: 2500, stock: 1 },
  ]);
  const [ada, bob] = await Customer.create([
    { name: 'Ada', email: 'ada@example.com', city: 'Bremen', passwordHash: 'secret' }, { name: 'Bob', email: 'bob@example.com' },
  ]);
  const line = (p, pieces) => ({ product: p._id, name: p.name, cents: p.cents, pieces });
  await Order.create([{ customer: ada, items: [line(tea, 2), line(cup, 1)] }, { customer: bob, items: [line(tea, 1)] }]);
  return { ada, bob, tea, cup, pot };
}
