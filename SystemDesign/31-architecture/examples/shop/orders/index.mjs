import { priceOf } from '../catalog/index.mjs';
import { pay } from '../payments/index.mjs';

/** What an order costs. No database, no network, no clock: easy to test. */
export function total(lines, price = priceOf) {
  return lines.reduce((sum, { product, quantity }) => {
    const cents = price(product);
    if (cents === undefined) throw new Error(`no product called "${product}"`);
    return sum + cents * quantity;
  }, 0);
}
export const placeOrder = (lines) => pay(total(lines));
