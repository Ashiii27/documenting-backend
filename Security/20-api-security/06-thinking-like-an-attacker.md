# 06. Thinking Like an Attacker

> A checklist finds the holes other people had. A few good questions find yours.

> **Verification:** this note is a method, not a measurement.

## Four questions

Before building something that matters, spend twenty minutes with the team and a whiteboard:

1. **What are we building?** Draw the boxes and arrows.
2. **What could go wrong?** Go along each arrow.
3. **What will we do about it?**
4. **Did we do it well enough?**

This is **threat modelling**, and that's nearly all there is to it.

Look hardest where an arrow crosses from something you **don't** control into something you do: from the browser to the API, from a
webhook to your handler, from an uploaded file to your image library.

If you get stuck on question 2, use STRIDE as a reminder:

| | Ask | Example |
|---|---|---|
| **S**poofing | can someone pretend to be someone else? | a webhook with no signature |
| **T**ampering | can they change something they shouldn't? | sending the price from the browser |
| **R**epudiation | can they deny doing it? | no record of who approved a refund |
| **I**nformation disclosure | can they see too much? | other people's invoices |
| **D**enial of service | can they stop it working? | an export with no limit |
| **E**levation of privilege | can they gain power? | `"role": "admin"` at sign-up |

## An example: discount codes

"Customers type in a code and get money off." It sounds harmless. Now ask what could go wrong:

- Can I guess codes? `SAVE10`, `SAVE20`… → make them long and limit attempts
- Can I use a one-time code twice, by sending two requests at once? →
  [one SQL statement](../../Languages/18-one-api-five-languages/03-the-last-ticket.md)
- Can I use two codes together and pay less than nothing? → a minimum total of zero
- Can I buy with a code, return the item, and get the **full** price back? → refund what was paid
- Can I create fifty accounts, each with a "new customer" code? → limit per card or address
- Who can create codes, and would anyone notice one for 100%? → permissions and a log

None of these is a famous kind of attack, and no scanner would find them. They're **business logic** holes, and only someone who
understands the product can see them. That's you.

## The OWASP API Top 10

The [official list](https://owasp.org/API-Security/editions/2023/en/0x11-t10/), and where this course covers each one:

| # | Name | In plain words | See |
|---|---|---|---|
| 1 | Broken object level authorization | I can open your invoice | [19/04](../19-authentication-and-authorization/04-who-may-do-what.md) |
| 2 | Broken authentication | I can get in as you | [19](../19-authentication-and-authorization/) |
| 3 | Broken object property level authorization | I can see or set fields I shouldn't | [19/04](../19-authentication-and-authorization/04-who-may-do-what.md) |
| 4 | Unrestricted resource consumption | nothing has a limit | [04](./04-limits-and-abuse.md) |
| 5 | Broken function level authorization | I can use admin actions | [19/04](../19-authentication-and-authorization/04-who-may-do-what.md) |
| 6 | Unrestricted access to sensitive business flows | bots buy every ticket | [04](./04-limits-and-abuse.md) |
| 7 | Server-side request forgery | your server fetches what I say | [02](./02-when-your-server-makes-requests.md) |
| 8 | Security misconfiguration | debug mode is on in production | below |
| 9 | Improper inventory management | the old `/v1` nobody remembers | below |
| 10 | Unsafe consumption of APIs | you trust whatever a partner sends | [02](./02-when-your-server-makes-requests.md) |

Three of the top five are about **authorization**. Not clever hacking, just a missing check.

**Numbers 8 and 9** are about tidiness. Turn off debug pages. Don't leave a database or admin tool open to the internet. Keep a list of
every API, version and test server you run, and shut down the ones nobody uses. Attackers love `staging.example.com`: it often has real
data and weak passwords.

## Before you go live

**Accounts**
- [ ] Every route needs a login unless it's listed as public
- [ ] Every id from outside is checked against its owner
- [ ] A test proves that user B can't open user A's things

**Input**
- [ ] SQL uses placeholders, and sorting uses a list
- [ ] The fields accepted and returned are written out
- [ ] Size, count and time limits are on

**Settings**
- [ ] HTTPS everywhere, and secrets outside the code
- [ ] Errors show the user nothing about the inside
- [ ] The app's database user can't do more than it needs
- [ ] Nothing internal is reachable from the internet

**Watching**
- [ ] Logins, permission changes and exports are recorded
- [ ] Someone is told when failed logins jump
- [ ] **A backup has been restored, not just made**

## When it goes wrong

It happens to good teams. Write the plan before you need it:

1. **Stop the bleeding.** Turn off the feature, cancel the keys, end all sessions.
2. **Save the evidence.** Copy logs and disks **before** you clean up. Deleting the hacked server also deletes the story of what happened.
3. **Find out what they reached**, not what you hope they reached.
4. **Tell people.** Laws may give you very little time. Under the GDPR it can be 72 hours. Get legal help early.
5. **Fix the cause**, and look for the same mistake elsewhere.
6. **Write down what happened, without blaming anyone.** People who fear blame hide problems.

Also make it easy for kind strangers to warn you. Put a contact in `/.well-known/security.txt`, and thank them.

## Practice

Pick a feature from an app you use, such as sharing a photo album. Spend ten minutes writing down everything that could go wrong. Then
compare your list with STRIDE and see which letter you forgot. Most people forget **R**.

## Cheat sheet

```
what are we building → what could go wrong → what will we do → did we do it well?
look where outside meets inside
the best holes are in the business rules; no tool finds those
most real breaches: a missing ownership check, a leaked key, an old forgotten server
```

---

[← 05. Secrets and dependencies](./05-secrets-and-dependencies.md) · [20 index](./README.md)
