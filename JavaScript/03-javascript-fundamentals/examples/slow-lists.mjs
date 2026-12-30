// Two innocent-looking lines that get slower and slower with more data.
//
//   node slow-lists.mjs

function measure(label, work) {
  const start = performance.now();
  work();
  console.log(label.padEnd(44), `${Math.round(performance.now() - start)} ms`);
}

const makeOrders = (n) => Array.from({ length: n }, (_, i) => ({ id: `order-${i}` }));

for (const n of [5_000, 20_000]) {
  const orders = makeOrders(n);
  const shipped = orders.map((order) => order.id).reverse();
  console.log(`--- which of ${n} orders are shipped?`);
  measure('list.includes(id)', () => orders.filter((order) => shipped.includes(order.id)));
  measure('set.has(id)', () => {
    const known = new Set(shipped);
    orders.filter((order) => known.has(order.id));
  });
}

for (const n of [1_000, 4_000]) {
  const orders = makeOrders(n);
  console.log(`--- find ${n} orders by id later`);
  measure('reduce with { ...all, [id]: order }', () => orders.reduce((all, order) => ({ ...all, [order.id]: order }), {}));
  measure('new Map(…)', () => new Map(orders.map((order) => [order.id, order])));
}
