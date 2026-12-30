# 01. Storing Passwords

> Assume your database will be stolen one day. Store passwords so that the thief gets almost
> nothing.

> **Verification:** output from [`examples/passwords.mjs`](./examples/passwords.mjs) on Node 26.

## Three ways to get it wrong

**1. As plain text.** Whoever sees the table can log in as everyone. And because people reuse
passwords, they can get into their email as well.

**2. Encrypted.** Encryption can be undone by anyone who has the key, and the key usually sits on
the same server.

**3. With a fast hash.** A hash only goes one way: you can turn `sunshine` into `a941a4c4…` but not
back again. That sounds perfect, until you look closer:

```
sha256, two people, same password:
   a941a4c4fd0c01cddef61b8be963bf4c
   a941a4c4fd0c01cddef61b8be963bf4c
```

The same password always gives the same hash, so the thief can see who shares one, and can look
common ones up in ready-made lists. And SHA-256 was designed to be **fast**, which is exactly what
someone guessing passwords wants.

## What to do: a slow hash with a salt

A **salt** is a random value, different for every user, mixed in before hashing:

```
scrypt, two people, same password:
   scrypt$131072$8$1$es3_PTdDObROpdAV4AZPWw$jlB7sU4LE6ggpqBpxKhnjblHwrkm6AO-ItdYTs1caY8
   scrypt$131072$8$1$-uNs8mZ2gzNJKwTUyXjYBw$71K73Omna02qou85f7RbFI8NZ8PyWHVrHXLL3GfEibc
```

Same password, nothing in common. The salt isn't secret, which is why it's stored right there in
the text. Its job is to force the thief to attack each user separately.

**Slow** makes each guess expensive:

```
guesses per second, one CPU core: sha256 49,000, scrypt 0.3
```

That was measured on a slow, busy laptop, and yours will be quicker at both. What matters is the
gap: about 160,000 times. Real attackers use graphics cards that try **billions** of SHA-256 hashes
a second. Functions like scrypt and Argon2 also need a lot of memory for each guess, which graphics
cards are bad at.

A user logging in waits a fraction of a second. Someone trying a billion guesses waits years.

## Which one to use

| Algorithm | Settings to start with | Notes |
|---|---|---|
| **Argon2id** | 19 MiB of memory, 2 passes | first choice for new projects |
| **scrypt** | N = 2^17, r = 8, p = 1 | good, and built into Node and Python |
| **bcrypt** | cost 10 or more | fine, but ignores everything after 72 bytes |
| PBKDF2-SHA256 | 600,000 rounds | when you must follow certain government rules |

These follow the [OWASP password storage guide](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
Check it when you start a project, because the numbers rise as computers get faster.

| Language | Use |
|---|---|
| Node.js | the `argon2` package, or `crypto.scrypt`, which is built in |
| Python | `argon2-cffi`, or `hashlib.scrypt` |
| Go | `golang.org/x/crypto/argon2` or `bcrypt` |
| Java | Spring Security's `Argon2PasswordEncoder` or `BCryptPasswordEncoder` |
| C# | `PasswordHasher<T>` from ASP.NET Core Identity |

Notice the saved text begins with `scrypt$131072$8$1$`. Keeping the settings beside the hash lets
you raise them later. When someone logs in with an old hash, you have their password in memory for
a moment: check it, hash it again with the new settings, and save that.

## Checking a password

```js
const user = users.get(email);
const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
if (!user || !ok) throw new HttpError(401, 'wrong email or password');
```

Two details here:

**Don't say which part was wrong.** "No account with that email" lets anyone test who your
customers are. For a clinic or a dating site, that alone is a serious leak.

**Take the same time either way.** If you return immediately when the email doesn't exist, the speed
gives the answer away even though the message doesn't. So the server checks a dummy hash instead:

```
real email, wrong password (4157 ms)         401 "wrong email or password"
email that doesn't exist (3755 ms)           401 "wrong email or password"
```

(Both are very slow because the machine was busy. On an ordinary server, expect well under half a
second.) Sign-up and password reset can leak the same fact, as
[note 06](./06-the-flows-people-forget.md) explains.

## Rules for users

Older advice made passwords worse. Current guidance, including from the US standards body NIST,
says:

- **Length matters most.** Allow long passphrases, at least 64 characters, with spaces.
- **Don't demand symbols and capitals.** People write `Password1!`.
- **Don't force regular changes.** People go from `Summer25` to `Summer26`. Ask for a change when
  you have a reason to think it leaked.
- **Refuse passwords that are known to have leaked.** The
  [Pwned Passwords](https://haveibeenpwned.com/Passwords) service can check without you sending it
  the password.
- **Allow pasting**, so password managers work.

Set an upper limit too, such as 200 characters. Hashing a 50 MB "password" is an easy way to keep
your server busy.

## Slow hashing can hurt you too

Every login now uses real CPU time and memory. A thousand login attempts a second would take your
server down, so:

- limit attempts per account and per address
- use the version that doesn't block. In Node, `scryptSync` freezes every other request while it
  runs

## Pitfalls

- **Logging the request body** on the login route. The passwords are now in your logs in plain
  text. This has happened to very large companies.
- **Comparing hashes with `===`.** Use the constant-time function (`timingSafeEqual`,
  `hmac.compare_digest`).
- **Inventing your own scheme**, such as `sha256(sha256(password) + email)`.
- **Hashing in the browser and storing that.** The hash then *is* the password.

## Cheat sheet

```
store        Argon2id, scrypt or bcrypt, with a random salt per user
never        plain text · encryption · md5 / sha1 / sha256 alone
login        one message for both mistakes, the same time for both
users        long, not complicated · no forced changes · check leaked lists
upgrade      re-hash at the next successful login
```

---

[19 index](./README.md) · **Next:** [02. Sessions and tokens](./02-sessions-and-tokens.md) →
