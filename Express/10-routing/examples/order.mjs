// /users/:id is registered first, /users/me second. Who answers GET /users/me?
import express from 'express';

const app = express();
app.get('/users/:id', (req, res) => res.send(`the user with id "${req.params.id}"`));
app.get('/users/me', (req, res) => res.send('you'));

const server = app.listen(0, async () => {
  const url = `http://localhost:${server.address().port}/users/me`;
  console.log('GET    ', await (await fetch(url)).text());
  console.log('DELETE ', (await fetch(url, { method: 'DELETE' })).status);
  server.close();
});
