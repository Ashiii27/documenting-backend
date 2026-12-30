// Money without rounding surprises: whole cents, never 19.99.
//
//   node money.mjs

/** "19.99" -> 1999. Works on the text, so nothing gets rounded on the way. */
export function toCents(text) {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new TypeError(`not an amount: "${text}"`);
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export const show = (cents) => `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;

/** Share an amount between some people. Nobody loses a cent, and nobody finds one. */
export function split(cents, people) {
  const each = Math.floor(cents / people);
  const left = cents % people;                       // these cents go to the first ones
  return Array.from({ length: people }, (_, i) => each + (i < left ? 1 : 0));
}

if (import.meta.main) {
  console.log('0.1 + 0.2      =', 0.1 + 0.2);
  console.log('19.99 * 100    =', 19.99 * 100);
  console.log('toCents(19.99) =', toCents('19.99'));
  console.log('10.00 for 3    =', split(toCents('10.00'), 3).map(show).join(' + '));
  for (const bad of ['19,99', '-5', '1e3', '']) {
    try { toCents(bad); } catch (error) { console.log(error.message); }
  }
}
