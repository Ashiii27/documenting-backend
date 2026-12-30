// What an EventEmitter does, and what it doesn't.     node events.mjs
import { EventEmitter } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

const shop = new EventEmitter();

shop.on('order', (order) => console.log(`  stock: one less of ${order.item}`));
shop.on('order', async (order) => {
  await wait(50);
  console.log(`  email sent for ${order.item}`);
});

console.log('before emit');
shop.emit('order', { item: 'tea' });
console.log('after emit');
await wait(100);

console.log('\na listener that fails:');
shop.prependListener('order', () => { throw new Error('no paper in the printer'); });
try {
  shop.emit('order', { item: 'cake' });
} catch (error) {
  console.log(`  emit threw "${error.message}", and stock and email never ran`);
}

console.log('\n"error" is special:');
try {
  shop.emit('error', new Error('disk full'));
} catch (error) {
  console.log(`  nobody listens to "error", so it's thrown: ${error.message}`);
}
