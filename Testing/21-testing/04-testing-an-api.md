# 04. Testing an API

> Start the real server, send real requests, look at what comes back. If you only write one kind of test for a
> backend, write this one.

> **Verification:** output from [`examples/node/api.test.mjs`](./examples/node/api.test.mjs) on Node 26, against
> the [login server from topic 19](../../Security/19-authentication-and-authorization/examples/server.mjs).

## Why these tests are such good value

One request passes through routing, middleware, validation, permissions, your logic, the database and the JSON at
the end. One test covers the lot. And since it only knows about HTTP, you can rewrite everything inside and the test
still works. You could even change language, as
[topic 18](../../Languages/18-one-api-five-languages/) does.

## The most valuable test in the building

```js
test("a user can't read someone else's note", async () => {
  const [ada, mallory] = await Promise.all([newUser(), newUser()]);
  const note = await (await call('POST', '/notes', { text: 'secret' }, ada)).json();
  assert.equal((await call('GET', `/notes/${note.id}`, null, ada)).status, 200);
  assert.equal((await call('GET', `/notes/${note.id}`, null, mallory)).status, 404);
});
```

```
✔ a user can't read someone else's note (9191.278716ms)
✔ nothing private opens without a token (92.060157ms)
```

Notice that it checks **both** sides. If you only test that Mallory gets a 404, the test also passes when the route is
broken for everyone.

With the ownership check taken out of the server, the first test fails and the second still passes. That's the
[most common serious hole in APIs](../../Security/19-authentication-and-authorization/04-who-may-do-what.md), caught by
five lines.

(Nine seconds is the price of four deliberately slow password hashes on a slow machine. In a large test suite, use
weaker hash settings **for tests only**.)

## Starting a server properly

```js
before(async () => {
  const port = await freePort();                     // 1
  server = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: port }, … });
  await once(server.stdout, 'data');                 // 2
});
after(() => server.kill());                          // 3
```

1. **Any free port**, never a fixed one. Otherwise two test runs on one machine collide.
2. **Wait until it says it's ready.** Don't sleep for two seconds and hope.
3. **Always stop it**, even when a test fails.

If your app can be imported without starting, it's quicker to run it inside the test. Keep `createApp()` and `listen()`
in separate files, and you can do both.

| Language | Tools |
|---|---|
| Node.js | `supertest`, or `app.listen(0)` with `fetch` |
| Python | FastAPI's `TestClient`, Django's test `Client`, Flask's `test_client()` |
| Go | `net/http/httptest`, which is built in |
| Java | `MockMvc`, `RestTestClient`, or `@SpringBootTest` with a random port |
| C# | `WebApplicationFactory` |

## Each test stands alone

```js
let count = 0;
async function newUser() {
  const user = { email: `user${++count}@example.com`, password: 'correct horse battery' };
  …
}
```

Every test makes its own user. No test needs another to run first, so you can run one by itself, or all of them at once,
in any order.

## What to check for each route

| | Check |
|---|---|
| ✅ It works | the status, the important fields, and that it was really **saved** (read it back) |
| 🚫 Bad input | 400 or 422, and that the message names the field |
| 🔒 No login | 401 |
| 🙅 Not yours | 404 or 403 |
| ❓ Not there | 404 |
| 🔁 Sent twice | no second payment |
| 🙈 Nothing leaks | no `passwordHash` in the answer |

A loop can cover many routes at once:

```js
for (const [method, path] of [['GET', '/me'], ['GET', '/notes/1'], ['POST', '/notes'], ['GET', '/admin/users']]) {
  assert.equal((await call(method, path)).status, 401, `${method} ${path}`);
}
```

Better still, take the list from your router or OpenAPI file. Then a new route that somebody forgot to protect is
caught without anyone remembering to add it.

## Testing two requests at once

Send them together and check the result, not the order:

```js
const answers = await Promise.all([buyLastTicket(ada), buyLastTicket(mallory)]);
assert.deepEqual(answers.map((a) => a.status).sort(), [201, 409]);
```

(This snippet shows the shape and wasn't run.) One pass proves little, because the bad timing may just not have happened.
Repeat it, or use more buyers. [The last ticket](../../Languages/18-one-api-five-languages/03-the-last-ticket.md) shows why.

## Pitfalls

- **Checking only the status.** A 200 with an empty body is still a 200.
- **Comparing the entire body** when three fields matter. Every new field then breaks forty tests.
- **Calling internal functions to check the result.** Use the API, as your users do.
- **Skipping the unhappy cases** because they're dull. Your users won't skip them.

## Cheat sheet

```
real server · free port · wait for "ready" · always stop it
every test makes its own data
both sides: the owner gets 200, the stranger gets 404
each route: works, bad input, no login, not yours, missing, twice, no leaks
```

---

[← 03. Fakes and real databases](./03-fakes-and-real-databases.md) · [21 index](./README.md) · **Next:** [05. Tests that fail sometimes](./05-tests-that-fail-sometimes.md) →
