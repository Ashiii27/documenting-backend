// Create, read, change, delete. And what Mongoose really sends.
import mongoose from 'mongoose';
import { connect, fill } from './db.mjs';
import { Customer, Order, Product } from './models.mjs';

await connect();
const { ada, tea } = await fill();
let sent = [];
mongoose.set('debug', (collection, method, ...args) => sent.push(`${collection}.${method}(${args.filter((a) => a && Object.keys(a).length).map((a) => JSON.stringify(a)).join(', ').slice(0, 170)})`));
const show = async (label, work) => {
  sent = [];
  const result = await work().catch((err) => `${err.name} ${err.code ?? ''}: ${err.message}`);
  console.log(`\n## ${label}\n${JSON.stringify(result)}`);
  for (const s of sent) console.log('   sent:', s);
};

await show('create', () => Customer.create({ name: '  Cem ', email: ' CEM@Example.com' }));
await show('find one', () => Customer.findOne({ email: 'ada@example.com' }).select('name city').lean());
await show('list', () => Product.find({ cents: { $lt: 1000 } }).sort({ cents: -1 }).limit(20).select('name cents -_id').lean());
await show('inside a document', () => Order.find({ 'items.name': 'cup' }).select('items.name -_id').lean());
await show('with the customer', () => Order.find().select('customer').populate('customer', 'name'));
await show('with the total', async () => (await Order.findOne({ customer: ada })).total);
await show('change', () => Product.findByIdAndUpdate(tea._id, { $inc: { stock: -1 } }, { returnDocument: 'after' }).select('stock -_id').lean());
await show('change through save', async () => { const p = await Product.findById(tea._id); p.cents = 550; await p.save(); return p.cents; });
await show('change what is not there', () => Product.findByIdAndUpdate(new mongoose.Types.ObjectId(), { $set: { cents: 1 } }));
await show('wrong input', () => Product.create({ name: 'x', cents: 1.5, kind: 'car' }));
await show('exists already', () => Customer.create({ name: 'Eve', email: 'ADA@example.com' }));
await show('not an id', () => Product.findById('abc'));
await show('sum per product', () => Order.aggregate([{ $unwind: '$items' }, { $group: { _id: '$items.name', pieces: { $sum: '$items.pieces' } } }, { $sort: { _id: 1 } }]));
await mongoose.disconnect();
