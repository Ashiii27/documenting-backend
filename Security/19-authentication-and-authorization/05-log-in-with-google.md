# 05. Log In With Google

> OAuth lets one app use another on your behalf without giving it your password. OpenID Connect builds
> on it to answer "who is this person?"

> **Verification:** this note explains a protocol between your server and another company's. The
> requests are shown for understanding and weren't run here.

## The problem

In the early days, an app that wanted your contacts asked for your **email password**. It could then
read everything, forever, and the only way to stop it was to change the password.

OAuth replaced that with something like a hotel key card: it opens certain doors, for a limited time,
and the front desk can cancel it.

## Two names that get mixed up

- **OAuth 2.0** is about **permission**: "this app may read your calendar".
- **OpenID Connect (OIDC)** is about **identity**: "this is Ada, and Google confirms it". It's a layer
  on top of OAuth.

A "Log in with Google" button is OIDC. Using plain OAuth for login is a classic mistake: an access
token proves that someone gave *some* app permission, not that they're logging in to *yours*.

## What happens when you click

```mermaid
sequenceDiagram
  participant B as Ada's browser
  participant S as Your server
  participant G as Google
  S-->>B: 1. go to Google<br/>client_id, state, code_challenge
  B->>G: 2. Ada logs in and agrees
  Note over B,G: your site never sees her password
  G-->>B: 3. go back to /callback, with code=abc and state
  B->>S: code=abc and state
  S->>G: 4. swap the code<br/>client_secret, code_verifier
  Note over S,G: the browser isn't involved
  G-->>S: 5. an ID token, a JWT about Ada
  Note over S: 6. check it, find or<br/>create her account
  S-->>B: your OWN session
```

**Why the extra step with the code?** Because whatever is in the browser's address bar ends up in
history, logs and other places. A code is useless without the secret in step 4, works once, and
expires in a minute or so.

Step 6 is where people go wrong. After login, Google's part is over. Use your own session or tokens
from here, as in [note 03](./03-staying-logged-in.md). Don't use Google's token as yours.

## The protective pieces

| Piece | Without it |
|---|---|
| `state`: a random value you check when they return | an attacker can log the victim in to the **attacker's** account, then read whatever the victim saves there |
| PKCE (`code_challenge`, `code_verifier`) | someone who intercepts the code can use it |
| `nonce` | an old ID token can be replayed |
| an exact `redirect_uri` | codes can be sent to someone else's site |

Use PKCE always, even on a server with a secret. A good library handles all four. Check that it does,
and don't turn anything off to "make it work".

## Checking the ID token

It's a JWT, so the rules from [note 02](./02-sessions-and-tokens.md) apply. Check:

1. the signature, using Google's public keys
2. `iss` is Google
3. **`aud` is your own client id**, so it was made for you
4. `exp` hasn't passed
5. `nonce` is the one you sent

## Which account is this?

The ID token contains a `sub` (Google's permanent id for the person) and an `email`.

**Save `sub`, and use it to find the account.** Emails change, and companies hand an old employee's
address to a new one.

**Be careful when linking by email.** Ada has a password account with `ada@example.com`. Now someone
arrives through another provider with that same email. Is it Ada? Only if that provider **verified**
the address. If it didn't, anyone could register there with Ada's email and walk into her account at
yours.

- Link automatically only when `email_verified` is true and you trust the provider.
- Otherwise, ask them to log in the old way first, and then connect the two.
- The reverse attack exists too. Someone signs up on your site with Ada's email and a password **before**
  she does, then waits for her to arrive through Google. So don't link to an account whose own email was
  never confirmed.

## When you're the one using someone's data

For reading a calendar or posting to Slack, you do want OAuth's access and refresh tokens:

- **Ask for as little as possible.** "Read your calendar" gets accepted. "Read, change and delete
  everything" gets closed.
- **Encrypt refresh tokens** before storing them. You need them back later, so a hash won't work here.
- **Expect to be cut off.** People cancel access, and then your token stops working. Handle it kindly.

For one of your servers calling another, with no person involved, there's a simpler version called
**client credentials**.

## Things to avoid

- The **implicit flow** (`response_type=token`) and the **password grant**. Old tutorials use them, and
  current guidance is to stop.
- Offering **only** social login. People lose their Google accounts. Give them another way in.
- Putting `client_secret` in a mobile app or a web page. Anyone can take it out.

## Use a library

| Language | Look at |
|---|---|
| Node.js | `openid-client`, Auth.js, Passport |
| Python | Authlib |
| Go | `golang.org/x/oauth2` with `coreos/go-oidc` |
| Java | Spring Security OAuth2 Client |
| C# | ASP.NET Core's OpenID Connect handler |

## Cheat sheet

```
OAuth   may this app do X for me?       OIDC   who is this person?

browser gets a code → server swaps it for tokens → check the ID token → your own session
always    PKCE · state · nonce · exact redirect_uri
check     signature, iss, aud = you, exp
find by   sub, never email
link      only when both sides verified the email
```

---

[← 04. Who may do what](./04-who-may-do-what.md) · [19 index](./README.md) · **Next:** [06. The flows people forget](./06-the-flows-people-forget.md) →
