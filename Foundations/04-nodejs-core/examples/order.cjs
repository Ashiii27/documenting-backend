// What runs first?     node order.cjs
setTimeout(() => console.log('5 or 6  setTimeout 0'), 0);
setImmediate(() => console.log('5 or 6  setImmediate'));
Promise.resolve().then(() => console.log('4  promise'));
process.nextTick(() => console.log('3  nextTick'));
console.log('1  normal code');
console.log('2  still normal code');
