// Things that look right.
import mongoose from 'mongoose';
import { connect, fill } from './db.mjs';
import { Customer, Order, Product } from './models.mjs';

const count = (all) => `${all.filter((r) => r.status === 'fulfilled').length} succeeded`;
const say = (err) => `${err.name}${err.code ? ` ${err.code}` : ''}: ${err.message.slice(0, 160)}`;
const ten = (work) => Promise.allSettled(Array.from({ length: 10 }, work));

await connect();
let { tea, pot, ada, bob } = await fill();

console.log('1. a login gets an object instead of a text');
const body = JSON.parse('{ "email": { "$ne": null } }'); // that's what the visitor sent
console.log('   found:', (await Customer.findOne({ email: body.email }))?.name);
console.log('   sanitizeFilter:', await Customer.findOne({ email: body.email }).setOptions({ sanitizeFilter: true }).then((c) => c?.name ?? 'nobody', say));

console.log('2. a typing mistake in the filter');
console.log('   { emial }:', (await Customer.find({ emial: 'bob@example.com' })).length, 'found');
console.log('   { emial } with strictQuery true:', (await Customer.find({ emial: 'bob@example.com' }).setOptions({ strictQuery: true })).length, 'found');
console.log("   { emial } with strictQuery 'throw':", await Customer.find({ emial: 'x' }).setOptions({ strictQuery: 'throw' }).then((r) => r.length, say));
console.log('   { email: undefined }:', (await Customer.find({ email: undefined })).length, 'found');
console.log('   { city: null } (Bob has no city):', (await Customer.find({ city: null })).map((c) => c.name));

console.log('3. changing goes past the rules');
await Product.updateOne({ _id: tea._id }, { $set: { cents: -5, kind: 'car' } });
console.log('   without runValidators:', JSON.stringify(await Product.findById(tea._id).select('cents kind -_id').lean()));
console.log('   with runValidators:', await Product.updateOne({ _id: tea._id }, { $set: { cents: -5 } }, { runValidators: true }).then(() => 'went through', say));
console.log('   removing a required field, with runValidators:', await Product.updateOne({ _id: tea._id }, { $unset: { name: 1 } }, { runValidators: true }).then(() => 'went through', say));

console.log('4. ten people want the last pot');
const lookFirst = async () => { const p = await Product.findById(pot._id); if (p.stock < 1) throw new Error('sold out'); p.stock -= 1; await p.save(); };
const oneStep = async () => { if (!await Product.findOneAndUpdate({ _id: pot._id, stock: { $gt: 0 } }, { $inc: { stock: -1 } })) throw new Error('sold out'); };
const left = async () => (await Product.findById(pot._id)).stock;
console.log('   look first:', count(await ten(lookFirst)), ', stock', await left());
await Product.updateOne({ _id: pot._id }, { stock: 1 });
console.log('   in one step:', count(await ten(oneStep)), ', stock', await left());

console.log('5. the customer is deleted');
await Customer.deleteOne({ _id: bob._id });
const orphan = await Order.findOne({ customer: bob._id }).populate('customer', 'name');
console.log('   order of Bob, customer:', orphan.customer);

console.log('6. lean() skips everything');
const order = await Order.findOne({ customer: ada._id });
console.log('   total:', order.total, ' with lean():', (await Order.findOne({ customer: ada._id }).lean()).total);
console.log('   passwordHash: normal', (await Customer.findById(ada._id)).passwordHash, ' with +:', (await Customer.findById(ada._id).select('+passwordHash')).passwordHash, ' as JSON:', JSON.parse(JSON.stringify(await Customer.findById(ada._id).select('+passwordHash'))).passwordHash);

console.log('7. unique, but there are doubles already');
const Tag = mongoose.model('Tag', new mongoose.Schema({ name: String }));
await Tag.deleteMany({}); await Tag.create([{ name: 'a' }, { name: 'a' }]);
const Tag2 = mongoose.model('Tag2', new mongoose.Schema({ name: { type: String, unique: true } }, { collection: 'tags', autoIndex: false }));
console.log('   creating the index:', await Tag2.createIndexes().then(() => 'ok', say));
await Tag.collection.drop();

console.log('8. all or nothing');
const both = await mongoose.connection.transaction(async (session) => {
  await Product.updateOne({ _id: tea._id }, { $inc: { stock: -1 } }, { session });
  await Product.updateOne({ _id: pot._id }, { $inc: { stock: -1 } }); // ❌ without session
  throw new Error('changed my mind');
}).catch(say);
console.log('  ', both, ' tea:', (await Product.findById(tea._id)).stock, ' pot:', await left());
await mongoose.disconnect();
