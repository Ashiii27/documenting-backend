# 02. Sessions and Tokens

> HTTP forgets you after every request. There are two ways to prove who you are the next time, and
> the popular one isn't always the right one.

> **Verification:** output from [`examples/tokens.mjs`](./examples/tokens.mjs), `verify.py` and
> `verify.go`.

## Two ways to be remembered

**A session is like a coat-check ticket.** The ticket only has a number. The coat, meaning
everything about you, stays behind the counter.

```
browser sends   session=9f8e7d…      →  server looks it up  →  "that's Ada"
```

**A signed token is like a concert wristband.** Everything needed is printed on it, and staff can
check that it's genuine without calling anyone.

```
app sends       Bearer eyJhbGci…     →  server checks the signature  →  "it says Ada"
```

Side by side. Whoever isn't asked also can't say "she has logged out":

```mermaid
sequenceDiagram
  participant B as Browser or app
  participant S as Server
  participant DB as Session store
  rect rgba(128, 128, 128, 0.15)
    Note over B,DB: Session: ask the store every time
    B->>S: session=9f8e7d…
    S->>DB: who is 9f8e7d?
    DB-->>S: Ada
    S-->>B: here you are
  end
  rect rgba(128, 128, 128, 0.15)
    Note over B,DB: Token: nobody is asked
    B->>S: Bearer eyJhbGci…
    Note over S: is the signature right?<br/>has it expired?
    S-->>B: here you are
  end
```

| | Session | Signed token (JWT) |
|---|---|---|
| Where the facts live | on the server | inside the token |
| Work per request | one lookup | one calculation |
| **Log someone out right now** | delete the row | **not possible by itself** |
| Someone's role changes | takes effect at once | the old role works until it expires |
| Several services checking it | they need the shared store | they only need the key |

## Which should you choose?

**For a normal website with its own backend, use sessions.** They're simpler, and logging out really
logs out. The lookup takes about a millisecond, and you're probably going to the database anyway.

**Tokens earn their place** when several services need to check a user without all calling one
central place, or when a mobile app or another company calls your API.

"JWTs scale better" is repeated a lot and is rarely a good reason. Very large websites run on
sessions kept in Redis.

## What a JWT really is

Three pieces with dots between them:

```
eyJhbGciOiJIUzI1NiIs…  .  eyJzdWIiOiI3Iiwicm9s…  .  uhLdSQjtzuYrZipchaWE…
        header                     claims                    signature
```

The first two are only JSON written in Base64. **They aren't encrypted:**

```
anyone can read it, no secret:  {"sub":"7","role":"user","iat":1798639337,"exp":1798640237}
```

So never put anything private in a JWT. Paste one into any decoder and there it is.

The third part is what makes it trustworthy. It's calculated from the first two **and a secret**.
Change one letter of the claims and it no longer matches:

```
genuine                        {"sub":"7","role":"user","iat":1798639337,"exp":1798640237}
changed to role: admin         refused: bad signature
alg: none, no signature        refused: wrong algorithm
signed with another secret     refused: bad signature
expired a second ago           refused: expired
```

It works the same in every language, because it's only arithmetic on text. A token made by Node:

```
python accepts it: {'sub': '7', 'role': 'user', 'iat': 1798639339, 'exp': 1798640239}
go accepts it: {Subject:7 Role:user Expires:1798640239}
```

## The `alg` trap

Look at the third line of that list again. The token's header says which algorithm was used, and an
early mistake in many libraries was to believe it. An attacker would write `"alg": "none"`, remove
the signature, and be let in.

The rule: **your server decides the algorithm. The token never does.** Every good library lets you
say so, and you should always do it:

```js
// Node, jose
await jwtVerify(token, key, { algorithms: ['HS256'], issuer: 'https://api.example.com', audience: 'web' });
```

```python
# Python, PyJWT
jwt.decode(token, key, algorithms=["HS256"], issuer="https://api.example.com", audience="web")
```

(These two lines show the libraries' options and weren't run here.)

`issuer` and `audience` matter once you have more than one service. Without them, a token made for
your newsletter service could be used on your billing service.

## One key or two?

- **HS256** uses one secret to sign and to check. Anyone who can check a token can also **make**
  one. Fine when it's one app.
- **RS256, ES256 and EdDSA** use a private key to sign and a public key to check. Use these when other
  services check your tokens. You can hand out the public key to anyone.

An HS256 secret must be long and random. Attackers can take any token and test guesses on their own
computer, as fast as they like, without touching your server. Make one with:

```bash
openssl rand -hex 32
```

## Pitfalls

- **Tokens that last for weeks.** You can't take them back. Keep access tokens to 5–15 minutes.
  [Note 03](./03-staying-logged-in.md) shows how people stay logged in anyway.
- **`jwt.decode()` where you meant `verify()`.** In many libraries, decode doesn't check the
  signature at all.
- **Putting the whole user in the token.** It's sent with every request, and it's out of date the
  moment something changes.
- **Relying on the role in the token** for something serious, such as deleting an account. Look the
  user up.

## Cheat sheet

```
own website             session cookie
many services, mobile   short access token + refresh token

a JWT is signed, not encrypted: anyone can read it
always check: signature · algorithm you chose · exp · iss · aud
HS256 one shared secret       RS256/ES256/EdDSA private signs, public checks
```

---

[← 01. Storing passwords](./01-storing-passwords.md) · [19 index](./README.md) · **Next:** [03. Staying logged in](./03-staying-logged-in.md) →
