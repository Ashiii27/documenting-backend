// A middleware measures how long a request takes. The handler needs 300 ms.
import { setTimeout as sleep } from 'node:timers/promises';
import express from 'express';

const app = express();
app.use((req, res, next) => {
  const start = performance.now();
  res.on('close', () => console.log(`on 'close':    ${Math.round(performance.now() - start)} ms`));
  next();
  console.log(`after next(): ${Math.round(performance.now() - start)} ms`);
});
app.get('/', async (req, res) => {
  await sleep(300);
  res.send('done');
});

const server = app.listen(0, async () => {
  await (await fetch(`http://localhost:${server.address().port}`)).text();
  server.close();
});
