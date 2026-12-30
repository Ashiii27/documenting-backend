// Three kinds of trouble, and what each of them should become.
//
//   node errors.mjs

class NotFoundError extends Error {
  name = 'NotFoundError';
  status = 404;
}

const database = {
  async find(id) {
    if (id === 13) throw new Error('connect ECONNREFUSED 10.0.0.5:5432');
    return id === 1 ? { id: 1, customer: 'Ada' } : undefined;
  },
};

async function findOrder(id) {
  let order;
  try {
    order = await database.find(id);
  } catch (error) {
    throw new Error(`could not load order ${id}`, { cause: error });   // keep the reason!
  }
  if (!order) throw new NotFoundError(`order ${id} does not exist`);
  return order;
}

async function handle(id) {
  try {
    return { status: 200, body: await findOrder(id) };
  } catch (error) {
    if (error.status) return { status: error.status, body: { error: error.message } };
    console.log('  log:    ', error.message, '<-', error.cause?.message);        // for us
    return { status: 500, body: { error: 'something went wrong' } };             // for the visitor
  }
}

for (const id of [1, 2, 13]) console.log(`order ${id}:`, JSON.stringify(await handle(id)));
