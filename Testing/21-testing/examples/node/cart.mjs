// Two small functions with real money in them.

/** The price after a percentage discount, in cents. */
export function discounted(cents, percent) {
  if (!Number.isInteger(cents) || cents < 0) throw new RangeError('cents must be a whole number, 0 or more');
  if (!(percent >= 0 && percent <= 100)) throw new RangeError('percent must be from 0 to 100');
  return Math.round((cents * (100 - percent)) / 100);
}

/** Split a bill so that the parts always add up to the total. */
export function split(cents, people) {
  if (!Number.isInteger(people) || people < 1) throw new RangeError('people must be 1 or more');
  const base = Math.floor(cents / people);
  const extra = cents % people; // hand out the leftover cents one at a time
  return Array.from({ length: people }, (_, i) => base + (i < extra ? 1 : 0));
}
