import { createServer } from 'node:http';
createServer((req, res) => {
  res.end(`Hello from Node.js! You asked for ${req.url}\n`);
}).listen(8080);
