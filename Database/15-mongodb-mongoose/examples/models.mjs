// The shop from topic 15b, this time as documents.
import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const customerSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true }, // unique is an index, not a check!
  passwordHash: { type: String, select: false }, // only comes along if you ask for it
  city: String,
}, { timestamps: true });

const productSchema = new Schema({
  name: { type: String, required: true, unique: true },
  cents: { type: Number, required: true, min: 1, validate: { validator: Number.isInteger, message: 'whole cents only' } },
  stock: { type: Number, default: 0, min: 0 },
  kind: { type: String, enum: ['drink', 'dishes'], default: 'dishes' },
  details: { type: Map, of: String }, // different for every product: colour, litres, …
});

const orderSchema = new Schema({
  customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true }, // reference: customers live on their own
  items: { // embedded: the lines of an order make no sense without the order
    type: [new Schema({
      product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
      name: { type: String, required: true }, // a copy, on purpose: that's what it was called
      cents: { type: Number, required: true }, // and that's what it cost on that day
      pieces: { type: Number, required: true, min: 1 },
    }, { _id: false })],
    validate: { validator: (items) => items.length > 0 && items.length <= 100, message: 'between 1 and 100 lines' },
  },
}, { timestamps: true });
orderSchema.virtual('total').get(function () { // not an arrow function: we need `this`.  ?. because select() may have left out the items
  return this.items?.reduce((sum, i) => sum + i.cents * i.pieces, 0);
});

// What the outside gets to see.
for (const schema of [customerSchema, productSchema, orderSchema]) {
  schema.set('toJSON', { virtuals: true, versionKey: false, transform: (doc, out) => { delete out._id; delete out.passwordHash; return out; } });
}

export const Customer = model('Customer', customerSchema);
export const Product = model('Product', productSchema);
export const Order = model('Order', orderSchema);
