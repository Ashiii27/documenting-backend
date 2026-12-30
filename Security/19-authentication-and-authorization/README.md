# 19. Authentication and Authorization

> **Authentication** asks "who are you?" **Authorization** asks "are you allowed to do this?" Most
> courses teach the first. Most real break-ins happen through the second.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Storing passwords](./01-storing-passwords.md) | how to keep passwords so that a stolen database is nearly useless |
| 02 | [Sessions and tokens](./02-sessions-and-tokens.md) | which one to use, and what a JWT really is |
| 03 | [Staying logged in, and logging out](./03-staying-logged-in.md) | refresh tokens, stolen tokens, cookies |
| 04 | [Who may do what](./04-who-may-do-what.md) | roles, ownership, and the most common API hole |
| 05 | [Log in with Google](./05-log-in-with-google.md) | OAuth and OpenID Connect without the fog |
| 06 | [The flows people forget](./06-the-flows-people-forget.md) | password reset, email change, two-factor, being locked out |

## Try it

The [`examples/`](./examples/) folder has a complete login server in about 200 lines and a script
that attacks it. They need Node 22 or newer and nothing else:

```bash
cd examples
node server.mjs                              # leave this running
node attack.mjs http://localhost:3000        # in a second terminal
```

Then break the server on purpose. Remove the `note.ownerId !== user.sub` check, restart it, run the
attack again, and see which line changes.

> **Verification:** all output in this topic came from these files, on Node 26, Python 3.14 and
> Go 1.27.

## Should you build this yourself?

Build it once, to learn. For a real product, prefer something already tested by thousands of
others: your framework's own system (Django, Rails, Laravel, Spring Security, ASP.NET Core
Identity), a library such as Better Auth or Auth.js, or a service such as Auth0, Clerk or Keycloak.

You still need everything in this topic. A service can tell you **who** someone is. Only your code
knows **which orders belong to them**.

## Prerequisites

- [HTTP basics](../../Foundations/01-how-the-internet-works/03-http-https-basics.md), especially
  headers and cookies
- [Middleware](../../Express/11-middleware/)

---

[← Security](../README.md) · **Next:** [01. Storing passwords](./01-storing-passwords.md) →
