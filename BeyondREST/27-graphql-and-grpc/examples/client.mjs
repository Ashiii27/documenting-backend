// A Node.js client for the Python server. They share one file: shop.proto.
// Run: node client.mjs 127.0.0.1:50051
import { promisify } from 'node:util';
import grpc from '@grpc/grpc-js';
import protoLoader from '@grpc/proto-loader';

const file = new URL('shop.proto', import.meta.url).pathname;
const { shop } = grpc.loadPackageDefinition(protoLoader.loadSync(file, { keepCase: true, longs: String }));
const client = new shop.Shop(process.argv[2] ?? '127.0.0.1:50051', grpc.credentials.createInsecure());
const getPrice = promisify(client.GetPrice.bind(client));

async function ask(product, milliseconds) {
  const start = performance.now();
  try {
    const answer = await getPrice({ product }, new grpc.Metadata(), { deadline: Date.now() + milliseconds });
    return JSON.stringify(answer);
  } catch (err) {
    return `${grpc.status[err.code]}: ${err.details} (after ${Math.round((performance.now() - start) / 100) / 10} s)`;
  }
}
console.log('tea       ', await ask('tea', 5000));
console.log('soup      ', await ask('soup', 5000));
console.log('slow      ', await ask('slow', 500));

process.stdout.write('order 81   ');
for await (const { status } of client.FollowOrder({ order_id: 81 })) process.stdout.write(`${status} · `);
console.log('end');
client.close();
