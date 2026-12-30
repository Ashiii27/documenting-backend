// Private. Tomorrow this may be a database, and nobody outside needs to know.
const products = new Map([['tea', { cents: 350 }], ['cake', { cents: 495 }]]);
export const findProduct = (id) => products.get(id);
