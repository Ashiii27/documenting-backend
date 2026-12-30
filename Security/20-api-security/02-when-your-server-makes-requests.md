# 02. When Your Server Makes Requests

> "Paste a link and we'll show a preview." Your server now visits any address a stranger chooses, from
> inside your network.

> **Verification:** output from [`examples/holes.mjs`](./examples/holes.mjs).

## The problem

Behind your firewall there are things the internet can't reach: databases, admin pages, other services.
Your server **can** reach them. If a user can choose where it connects, they can use it to reach them too.
This is **server-side request forgery**, or SSRF.

```mermaid
sequenceDiagram
  participant A as Attacker
  participant S as Your server
  participant I as Internal address
  A-xI: directly? blocked by the firewall
  A->>S: preview this link, please:<br/>http://169.254.169.254/…
  S->>I: allowed: it comes<br/>from inside
  I-->>S: the cloud keys
  S-->>A: here's your preview
```

Features that often have this hole:

- link previews and "import from URL"
- webhooks, where the customer types in the address
- fetching a profile picture from a link
- turning a web page into a PDF
- logging in with a company's own identity server

### Why it's so serious in the cloud

On cloud servers, the address `169.254.169.254` answers questions about the machine, and may hand out
**temporary keys to your cloud account**. In 2019, someone used exactly this against Capital One and took the
data of about 100 million people.

AWS now has a safer version, IMDSv2, that needs an extra step most SSRF attacks can't do. Require it on every
machine.

## Blocking words doesn't work

The first idea is always to refuse `localhost` and `127.0.0.1`:

```
attack     http://127.0.0.1:31749/
  careless refused: blocked
attack     http://2130706433:31749/
  careless internal admin page
attack     http://0x7f.1:31749/
  careless internal admin page
attack     http://127.1:31749/hop
  careless internal admin page
```

All four are the same address. `2130706433` is `127.0.0.1` written as a single number, and `0x7f.1` is a mix
of number systems. There are dozens of spellings, and an attacker can also register a normal domain name that
points to `127.0.0.1`.

The last one shows another way around it. Any address can answer with a **redirect** to somewhere private, and
most clients follow it without asking.

## Check the address, not the text

```js
async function saferFetch(url) {
  const { protocol, hostname } = new URL(url);
  if (!['http:', 'https:'].includes(protocol)) throw new Error('only http and https');
  const found = await dns.lookup(hostname, { all: true });
  if (found.some(({ address, family }) => PRIVATE.check(address, `ipv${family}`))) {
    throw new Error('private address');
  }
  return fetch(url, { redirect: 'error', signal: AbortSignal.timeout(3000) });
}
```

It turns the name into the real address, checks that against the private ranges, refuses redirects and sets a
time limit. All four attacks get `refused: private address`.

### It still has a gap

The name is looked up twice: once by the check, and again by `fetch`. An attacker who controls the domain can
answer with a public address the first time and a private one the second. This is **DNS rebinding**. It's
[check-then-act](../../Languages/18-one-api-five-languages/03-the-last-ticket.md) again.

To close it, connect to the exact address you checked. Many languages have a library that does this. Search for
"SSRF" and your HTTP client, and read how it handles redirects and rebinding.

## What to do, strongest first

1. **Don't accept addresses.** If you support three partners, offer three choices.
2. **Allow only certain domains**, compared as a whole. `url.includes('example.com')` accepts
   `example.com.evil.net`.
3. **Send these requests from a separate place** that has no access to your internal network. Then a mistake in
   your code can't reach anything. Large companies do this with an outgoing proxy, such as Stripe's Smokescreen.
4. **Check the address in code**, as above.
5. **Put a password on internal services too.** "It's inside, so it's safe" is what turns one small hole into a
   disaster.

And whatever you fetch, limit how long you wait, how much you download, and what you show to the user. Error
details can tell an attacker which internal addresses exist.

## Webhooks: when others call you

It works the other way as well. Payment providers call **your** address to say "this order was paid". Anyone can
send that message, so check who it's from.

The provider signs each one with a secret you share:

```js
const expected = createHmac('sha256', SECRET).update(`${timestamp}.${rawBody}`).digest();
const given = Buffer.from(signature, 'hex');
if (given.length !== expected.length || !timingSafeEqual(given, expected)) return res.status(400).end();
```

- **Use the raw body**, exactly as it arrived. If you parse the JSON and turn it back into text, spaces and order
  change, and the signature won't match. This is everybody's first webhook bug.
- **Check the timestamp**, and refuse anything older than five minutes, or an old message can be sent again.
- **Expect the same message twice.** Save its id, and ignore repeats.
- **Answer quickly** and do the work in the background, or they'll assume it failed and send it again.

## Cheat sheet

```
user chooses the URL      → treat it as SSRF until proven otherwise
blocking text             doesn't work: 127.1, 2130706433, redirects, DNS
check                     resolve the name → check the IP → connect to that IP
no redirects, a time limit, a size limit
cloud                     require IMDSv2; block 169.254.169.254
incoming webhooks         signature over the raw body · timestamp · ignore repeats
```

---

[← 01. Injection](./01-injection.md) · [20 index](./README.md) · **Next:** [03. The browser's rules](./03-the-browsers-rules.md) →
