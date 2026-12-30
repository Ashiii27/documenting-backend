# 06. The Flows People Forget

> The login page gets all the attention. Attackers go for "Forgot password?"

> **Verification:** this note describes designs. The code is a pattern to follow and wasn't run here.

Every way of getting **into** an account is a login page, whatever it's called. A strong login with a
weak password reset is a weak login.

## Resetting a password

```
1. "Forgot password" → ask for the email
2. Always answer: "If that address has an account, we've sent a link"
3. Create a random token and store its HASH, with the user and a 30-minute limit
4. Email the link
5. On the new password: check it, use it up, save, and end every session
6. Email them: "Your password was changed"
```

The details that matter:

- **Give the same answer whether or not the account exists**, in the same amount of time. Sending the
  email from a background job takes care of the timing.
- **The token must be random**: at least 16 bytes from a secure generator. Not the user's id, not a
  timestamp, not four digits.
- **Store it hashed**, as with refresh tokens. Otherwise anyone who can read the database can take over
  any account.
- **It works once.** Use it up in one statement, so two clicks at the same moment can't both succeed:

```sql
UPDATE password_resets SET used_at = now()
WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
RETURNING user_id;
```

- **End all the other sessions.** People reset their password *because* someone else is in their account.
- **Build the link from your settings**, not from the request's `Host` header. An attacker can send a
  false `Host`, and your email would then point to their website.
- **Email scanners click links.** Company mail systems open every link to check it. So the link should
  show a page with a button, and only the button uses up the token.

## Changing an email address

Whoever controls the email controls the account, because of the reset flow above.

1. Ask for the password again.
2. Send a confirmation link to the **new** address. Change nothing until it's clicked.
3. Tell the **old** address, with a way to undo it for a few days.

Step 3 is the one that's left out. It's often the only warning the real owner will get.

## Confirming an email at sign-up

If you skip it, people can sign up with someone else's address, and your emails go to strangers and are
marked as spam. Let new users look around straight away, and require confirmation before anything
important.

And when somebody signs up with an address that's already registered? "That email is taken" tells
strangers who your users are. For a sensitive service, show the same "check your inbox" page and send the
owner an email saying "you already have an account". For an ordinary shop, a clear message is probably
worth the small leak. Decide which you are.

## Two-factor login

A second step means a stolen password isn't enough.

| Method | Strength | Weakness |
|---|---|---|
| SMS code | better than nothing | phone numbers can be stolen by tricking the phone company |
| Authenticator app (TOTP) | good | a fake login page can ask for the code and use it at once |
| **Passkey or security key** | **best** | tied to your real website address, so a fake page gets nothing |

What tutorials leave out:

- **Recovery codes.** Give ten one-use codes when it's switched on, and store them hashed. Phones get
  lost.
- **Limit the guesses.** A six-digit code has a million possibilities. Without a limit, a script gets
  there.
- **Each code works once**, even within its 30 seconds.
- **The step in between.** After the password and before the code, the user is *half* logged in. Make sure
  that state can't open anything else.
- **Support staff.** "I lost my phone, please switch it off" is how many accounts are really stolen. Write
  down the rules before the first call comes.

**Passkeys** replace the password completely. The device holds a private key, your server keeps the
public one, and there's nothing for anyone to steal from your database. Use a library that supports
WebAuthn.

## Too many wrong guesses

You want to stop attackers without locking out the real owner.

- **Locking an account after 5 mistakes** lets anyone lock out anyone, just by typing badly on purpose.
- **Slowing down** is better: wait 1 second, then 2, then 4, counted for the account **and** the address.
- **The common attack today is credential stuffing**: trying passwords leaked from other sites, once
  each, across thousands of accounts and addresses. Limits per account don't notice it. Checking for
  leaked passwords and offering two-factor both help.

Count failed logins across the whole system and set an alert. A sudden jump is often the first sign of an
attack.

## Asking again

For dangerous actions, such as changing the password, adding a passkey, exporting everything or deleting
the account, ask for the password or passkey again, even if they're logged in. It protects someone who left
a laptop open.

## Deleting an account

- Ask again who they are, and say exactly what will be removed.
- Wait a week or two before deleting for good, so a mistake or a thief can be undone.
- Privacy laws such as the GDPR may require you to delete personal data. Tax law may require you to
  **keep** invoices. Usually you remove the name and keep the record.
- Remember the copies: search indexes, analytics, files, backups, and every service you sent data to.

## API keys

For other programs that use your API:

- Show the key **once** and store its hash.
- Start it with a recognisable prefix, such as `shop_live_…`. People can see what it is, and scanners can
  find it if it leaks.
- Allow **two keys at a time**, so customers can change over without stopping.
- Let each one be limited: read-only, or one project.
- Show when it was last used, so old ones can be removed safely.

## Checklist

```
[ ] reset: same answer for everyone, random, hashed, 30 minutes, one use
[ ] reset and password change end the other sessions and send an email
[ ] email change: password first, confirm the new one, warn the old one
[ ] two-factor: recovery codes, limited guesses, no access halfway
[ ] failed logins: slow down, count, alert
[ ] dangerous actions ask who you are again
[ ] API keys: shown once, hashed, prefixed, can overlap, last used
```

---

[← 05. Log in with Google](./05-log-in-with-google.md) · [19 index](./README.md)
