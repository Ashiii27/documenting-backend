import { createApp } from './src/app.mjs';

const port = process.env.PORT ?? 3000;
createApp().listen(port, (err) => {
  if (err) throw err;
  console.log(`http://localhost:${port}/v1/tasks`);
});
