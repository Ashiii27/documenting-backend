# 03. Staying Logged In, and Logging Out

> Short tokens are safe and annoying. Long tokens are convenient and dangerous. A refresh token
> gives you most of both.

> **Verification:** output from [`examples/attack.mjs`](./examples/attack.mjs) against
> [`examples/server.mjs`](./examples/server.mjs).

## Two tokens, two jobs

| | Access token | Refresh token |
|---|---|---|
| Used for | every API call | only to get a new access token |
| Lasts | 5 to 15 minutes | days or weeks |
| Kept on the server? | no | **yes**, as a hash |
| Can be cancelled? | no, you wait for it to expire | yes, immediately |

```
log in            →  access (5 min) + refresh (30 days)
call the API      →  access
access expires    →  send refresh  →  a new pair of both
log out           →  the server deletes the refresh token
```

The user sees none of this. They stay logged in for a month, but a stolen access token is only useful
for a few minutes.

## Noticing a stolen refresh token

Each refresh token works **once**. Using it gives you a new one, and the old one is finished. This is
called **rotation**, and it leads to a clever trick:

```
Ada refreshes, and gets a new token          200 "ok"
the thief uses the old one                   401 "log in again"
Ada's new one has been cancelled too         401 "log in again"
```

```mermaid
sequenceDiagram
  participant T as Thief
  participant S as Server
  participant Ada
  Note over T,Ada: the thief has copied token 1
  Ada->>S: refresh with token 1
  S-->>Ada: token 2 (token 1 is used up)
  T->>S: refresh with token 1
  Note over S: used twice!<br/>cancel the whole family
  S-->>T: 401 log in again
  Ada->>S: refresh with token 2
  S-->>Ada: 401 log in again
  Note over Ada: knows the password, and gets back in
```

Why punish Ada? Because the server has just seen one token used twice, so two people have it. It can't
tell which one is the thief. If the thief had been quicker, Ada would be the one holding the "old"
token. So it cancels the whole **family**, meaning every token that came from that login, and makes
both log in again. Only Ada knows the password.

```js
if (token.used) {
  endFamily(token.family);
  throw new HttpError(401, 'log in again');
}
```

This is also worth an alert or an email to the user.

**A real problem you'll meet:** a page with two tabs, or an app that fires five requests at once, may
try to refresh twice at the same moment, and an innocent user gets logged out. Make the client
refresh only once and share the result, or let the old token work for another 10 seconds or so.

## Store the fingerprint, not the token

```js
const fingerprint = (token) => createHash('sha256').update(token).digest('hex');
```

If someone gets hold of the table, hashes are no use to them. And here fast SHA-256 is fine, unlike
with passwords: the token is 32 random bytes, so there's nothing to guess.

## Where should the browser keep them?

| Place | If someone manages to run a script on your page |
|---|---|
| `localStorage` | they read the token and use it from anywhere, for as long as it lasts |
| `HttpOnly` cookie | they can't read it, though they can still act as the user while the page is open |

So put the refresh token in a cookie, with all of these:

```
Set-Cookie: refresh=…; HttpOnly; Secure; SameSite=Strict; Path=/auth; Max-Age=2592000
```

| Part | What it does |
|---|---|
| `HttpOnly` | JavaScript can't read it |
| `Secure` | only sent over HTTPS |
| `SameSite` | not sent when another website makes the request |
| `Path=/auth` | only sent to the login routes, not with every call |

The access token can live in a normal variable in the page. It disappears on reload, and the page
fetches a new one with the cookie.

On a phone, use the system's secure storage: Keychain on iOS, Keystore on Android.

## Cookies bring CSRF

Browsers attach cookies by themselves. So if a user is logged in to your bank and opens an evil page,
that page can submit a form to your bank **with the user's cookie**. This is **cross-site request
forgery**.

Your defences:

1. `SameSite=Lax` or `Strict` stops it in most cases.
2. For anything important, also check that the `Origin` header is your own site.
3. **Never change anything on a `GET`.** `Lax` still allows links, so
   `<a href="https://bank/transfer?to=…">` would work.

A token in an `Authorization` header doesn't have this problem, because browsers never add that
header on their own.

## What logging out really does

```
Ada logs out                                 204 "ok"
her refresh token                            401 "log in again"
her access token, until it expires           200 "ok"
```

Read the last line twice. **She has logged out, and the access token still works.** Nobody asks the
server's memory about it, so nobody can cancel it. Your choices:

- **Accept it.** With 5-minute tokens, this is fine for most apps.
- **Keep a short list of cancelled tokens** in Redis and check it on each request. You're now doing a
  lookup every time, which is what a session is.
- **Use sessions**, if logging out must be instant. Banks should.

Decide this on purpose. Many teams find out during a security review.

### "Log out everywhere"

Give people a list of their devices and a button to end them. Do it automatically when they:

- change their password. Otherwise a thief who's already in stays in
- turn on two-factor
- report something strange

In the example, delete every refresh token with that `userId`.

## Pitfalls

- **A refresh token that never changes** and lasts a year. It's just a long password stored in the
  open.
- **`SameSite=None`** added to make something work, without realising what it switches off.
- **Setting `Domain=.example.com`** on a login cookie, which shares it with every subdomain, including
  the old blog nobody has updated since 2019.
- **Clearing the cookie and not deleting the row** when logging out. A copied token still works.
- **Keeping the same session id after login.** Create a new one, or an attacker who planted the old
  id gets in with it. This is called session fixation.

## Cheat sheet

```
access   5–15 min, not stored, sent as Authorization: Bearer
refresh  days, stored as a hash, one use each, HttpOnly cookie
reuse    a token seen twice = stolen → cancel the whole family
logout   delete it on the server, then clear the cookie
         the access token lives on until it expires
password changed → end every other session
```

---

[← 02. Sessions and tokens](./02-sessions-and-tokens.md) · [19 index](./README.md) · **Next:** [04. Who may do what](./04-who-may-do-what.md) →
