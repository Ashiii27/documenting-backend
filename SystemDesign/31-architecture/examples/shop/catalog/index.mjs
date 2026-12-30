// The front door of "catalog". Others may use what is exported here, and nothing else.
import { findProduct } from './storage.mjs';

export const priceOf = (id) => findProduct(id)?.cents;
