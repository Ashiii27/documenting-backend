# 04. Who May Do What

> The most common serious hole in APIs is also the simplest. You're logged in as yourself, you change
> a number in the URL, and you see somebody else's data.

> **Verification:** output from [`examples/attack.mjs`](./examples/attack.mjs).

## Change the number

```
GET /invoices/1041     ← yours
GET /invoices/1042     ← someone else's, and it works
```

The code behind it looks fine at a glance:

```js
app.get('/invoices/:id', requireLogin, async (req, res) => {
  res.json(await db.invoices.find(req.params.id));       // ❌ whose invoice?
});
```

It checks that you're logged in. It never checks that the invoice is **yours**. This is called
**broken object level authorization** (BOLA, or IDOR in older texts), and it's number one on the
[OWASP API Security Top 10](https://owasp.org/API-Security/editions/2023/en/0x11-t10/). It keeps
happening because nothing looks broken: every page works, every test passes, and the hole only shows
when you ask for something you shouldn't have.

## Put the owner in the query

```sql
SELECT * FROM invoices WHERE id = $1 AND owner_id = $2
```

Written this way you can't forget the check, because the query simply finds nothing:

```
Ada reads her note                           200 "ok"
Mallory reads Ada's note                     404 "no such note"
```

### Why 404 and not 403?

"403 Forbidden" says *it exists, but you can't have it*. Someone can then count your customers, or
confirm that a certain document is real. A 404 gives nothing away. Use 403 when the person already
knows the thing exists, such as a team member without edit rights.

All the answers in one picture:

```mermaid
flowchart TD
  r["a request for /invoices/1042"] --> a{{"who are you?"}}
  a -->|"don't know"| u["401"]
  a -->|"Ada"| o{{"does it exist, and<br/>may she know about it?"}}
  o -->|"no"| n["404"]
  o -->|"yes"| p{{"may she do this with it?"}}
  p -->|"no"| f["403"]
  p -->|"yes"| y["200"]
  class y good
  class u,n,f bad
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

### Check every way in

People protect `GET /invoices/:id` and forget the rest:

- `PATCH` and `DELETE` on the same thing
- `GET /invoices/:id/pdf`
- lists: `GET /invoices?customer=42`
- **ids inside a body**: `POST /payments {"invoiceId": 1042}`
- exports, search results, and WebSocket messages

Random ids (UUIDs) make guessing harder, and they're worth having. But ids leak through links,
screenshots and logs, so they never replace the check.

## Don't let people choose their own role

When Mallory signed up, she added a field:

```json
{ "email": "mallory@example.com", "password": "…", "role": "admin" }
```

```
Mallory signs up and asks to be admin        201 "ok"
Mallory opens the admin page                 403 "admins only"
```

She got an account and nothing more, because the server picks out the fields it wants. This version
would have made her an admin:

```js
const user = await User.create(req.body);       // ❌ saves whatever was sent
```

It's called **mass assignment**. List the fields you accept, always. Validation libraries that drop
unknown fields do it for you.

It works in the other direction too. `res.json(user)` can send out the password hash, internal notes
and phone number, even if your page only shows a name. **List the fields you send as well.**

## Ways to organise permissions

**Roles (RBAC).** Users have a role, and a role has permissions:

```js
const can = {
  viewer: ['invoice:read'],
  editor: ['invoice:read', 'invoice:write'],
  admin:  ['invoice:read', 'invoice:write', 'user:manage'],
};
```

In your code, check the **permission**, not the role. `if (can('invoice:write'))` still works when
someone invents an "accountant" next month. `if (role === 'admin')` in fifty places doesn't.

**Rules about the thing itself (ABAC).** "Editors can change a document until it's published." These
depend on the data, so they belong in the service layer, close to it.

**Relationships (ReBAC).** "You can see this file because it's in a folder that was shared with your
team." Google Drive works this way. Tools such as OpenFGA and SpiceDB exist for it.

Start with roles plus ownership. That covers most products.

## Many customers in one database

If your product serves many companies, the worst thing that can happen is company A seeing company B's
data. One forgotten `WHERE` is enough. Add a second lock:

- **Take the company id from the login, never from the request.** `GET /reports?companyId=7` is an
  invitation.
- **Let the database enforce it.** PostgreSQL's row-level security adds the condition to every query,
  even when a developer forgets:

```sql
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_company ON invoices
  USING (company_id = current_setting('app.company_id')::int);
```

Two warnings. The table's owner skips these rules unless you add `FORCE ROW LEVEL SECURITY`, so
connect as a different database user. And with a connection pool, set the value with `SET LOCAL`
inside a transaction, or the next request may inherit it.

## Say no by default

```js
app.use(requireLogin);              // everything below needs a login…
app.get('/health', …)               // …so put the public routes above this line
```

If you protect routes one at a time, the one somebody adds on a Friday afternoon will be open. Turn it
around, so that forgetting leaves a route **locked**.

## Test it with two users

You need at least two accounts to see this hole. For every route that takes an id:

```js
test("a user can't read someone else's note", async () => {
  const note = await createNote(ada);
  const res = await get(`/notes/${note.id}`, { as: mallory });
  assert.equal(res.status, 404);
});
```

This is the most valuable security test you can write. [`attack.mjs`](./examples/attack.mjs) does it by
hand.

## Pitfalls

- **Hiding a button and calling it security.** The API is still there, and curl doesn't have buttons.
- **Checking in the frontend only.**
- **Trusting headers such as `X-User-Id`** without making sure outsiders can't send them.
- **Background jobs that skip the check.** "Email me this report" must check permission as well.
- **Admin tools without a log.** Record who looked at or changed what.

## Cheat sheet

```
logged in  ≠  allowed
every id from outside     WHERE id = $1 AND owner_id = $2
someone else's thing      404
fields in and fields out  list them; never save or send the whole object
check permissions, not role names
company id                from the login, never from the request
new routes                locked unless you open them
test                      two users, every route with an id
```

---

[← 03. Staying logged in](./03-staying-logged-in.md) · [19 index](./README.md) · **Next:** [05. Log in with Google](./05-log-in-with-google.md) →
