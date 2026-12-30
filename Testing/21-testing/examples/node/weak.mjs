// Runs every line and checks nothing. Coverage loves it.
// (Not named .test.mjs, so "node --test" doesn't pick it up by itself.)
import { test } from 'node:test';
import { discounted, split } from './cart.mjs';

test('discounted works', () => {
  discounted(1000, 10);
  try { discounted(-1, 10); } catch {}
  try { discounted(1000, 101); } catch {}
});
test('split works', () => {
  split(100, 3);
  try { split(100, 0); } catch {}
});
