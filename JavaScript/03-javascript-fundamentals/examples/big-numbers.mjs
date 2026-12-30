// The same JSON in three languages. Only the id arrives differently.
//
//   node big-numbers.mjs

const text = '{"id": 1234567890123456789, "price": 19.99}';

console.log('JSON.parse:       ', JSON.parse(text).id);

// The third argument of the function has the original text (Node.js 21+).
const exact = JSON.parse(text, (key, value, context) => (key === 'id' ? BigInt(context.source) : value));
console.log('with the original:', String(exact.id));

console.log('as a text:        ', JSON.parse('{"id": "1234567890123456789"}').id);
