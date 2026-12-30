// Run: node --test
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { discounted, split } from './cart.mjs';

describe('discounted', () => {
  // A table: adding a case costs one line, so people add them.
  for (const [cents, percent, expected] of [
    [1000, 0, 1000], // no discount
    [1000, 10, 900],
    [1000, 100, 0], // free
    [0, 50, 0],
    [999, 50, 500], // half a cent rounds up
  ]) {
    test(`${percent}% off ${cents} is ${expected}`, () => assert.equal(discounted(cents, percent), expected));
  }

  for (const percent of [-1, 101, NaN, '10%', undefined]) {
    test(`refuses ${percent} percent`, () => assert.throws(() => discounted(1000, percent), RangeError));
  }
});

describe('split', () => {
  test('the leftover cent goes to the first person', () => assert.deepEqual(split(100, 3), [34, 33, 33]));

  // Don't check one answer. Check something that must be true for every answer.
  test('the parts always add up, and nobody pays much more than anyone else', () => {
    for (let i = 0; i < 2000; i++) {
      const cents = Math.floor(Math.random() * 100_000);
      const people = 1 + Math.floor(Math.random() * 20);
      const parts = split(cents, people);
      const label = `split(${cents}, ${people})`; // so a failure can be repeated
      assert.equal(parts.reduce((a, b) => a + b), cents, label);
      assert.ok(Math.max(...parts) - Math.min(...parts) <= 1, label);
    }
  });
});
