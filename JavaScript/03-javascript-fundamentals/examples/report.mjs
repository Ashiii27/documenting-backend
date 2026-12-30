// From a list of orders to a small report: filter, group, add up, sort.
//
//   node report.mjs

const orders = [
  { customer: 'Ada', paid: true, items: [{ name: 'Assam', cents: 450, quantity: 2 }] },
  { customer: 'Bob', paid: true, items: [{ name: 'Sencha', cents: 690, quantity: 1 }, { name: 'Cup', cents: 1200, quantity: 2 }] },
  { customer: 'Ada', paid: false, items: [{ name: 'Cup', cents: 1200, quantity: 9 }] },
  { customer: 'Ada', paid: true, items: [{ name: 'Sencha', cents: 690, quantity: 3 }] },
];

const total = (order) => order.items.reduce((sum, item) => sum + item.cents * item.quantity, 0);

const paid = orders.filter((order) => order.paid);
const perCustomer = Map.groupBy(paid, (order) => order.customer);

const report = [...perCustomer]
  .map(([customer, list]) => ({ customer, orders: list.length, cents: list.reduce((sum, order) => sum + total(order), 0) }))
  .toSorted((a, b) => b.cents - a.cents);

for (const row of report) {
  console.log(`${row.customer}  ${row.orders} orders  ${(row.cents / 100).toFixed(2)}`);
}
