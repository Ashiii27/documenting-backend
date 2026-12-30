// Who comes first?
//
//   node order.mjs

setTimeout(() => console.log('5. setTimeout'), 0);
Promise.resolve().then(() => console.log('3. then'));
queueMicrotask(() => console.log('4. queueMicrotask'));

async function make() {
  console.log('1. until the first await, everything runs at once');
  await null;
  console.log('   after the await');
}
make();
console.log('2. the rest of the file');
