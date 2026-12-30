# IP Addresses, Ports, and DNS

> An IP address is the building, a port is the flat, and DNS is the address book. Most "it can't connect" problems are a mix-up between these three.

> **Verification:** the DNS answers, the four connection tests and the address checks were run with dig, Node 26, Python 3.14 and Go 1.27. Addresses such as `203.0.113.10` are
> reserved for examples and belong to nobody.

```mermaid
flowchart LR
  n["api.example.com<br/>a name, for people"] -->|"DNS"| ip["203.0.113.10<br/>which computer"] -->|"port 443"| p["your program<br/>which program on it"]
```

**New to this?** Read "What an address looks like", "Listening: the mistake everyone makes once", all of part 2 up to the table, and the first half of part 3. The rest is **for later**.

---

# 1. IP Addresses

## What an address looks like

**IPv4** is four numbers from 0 to 255: `203.0.113.10`. That allows about 4 billion addresses. The internet used them up in 2011.

**IPv6** is the answer: `2001:db8:85a3::8a2e:370:7334`. There are so many that we'll never run out. `::` stands for a row of zeros.

Both are in use, side by side. A real name often has several of each:

```console
$ dig +noall +answer example.com A
example.com.    171  IN  A     172.66.147.243
example.com.    171  IN  A     104.20.23.154
$ dig +noall +answer example.com AAAA
example.com.    300  IN  AAAA  2606:4700:10::ac42:93f3
example.com.    300  IN  AAAA  2606:4700:10::6814:179a
```

So never cut an address apart yourself. `address.split(':')` to get the port works with IPv4 and breaks with every IPv6 address. Use your language's tools.

## Listening: the mistake everyone makes once

A server chooses **which door** it listens at. The same program, twice, asked in two ways:

```
listening on 127.0.0.1   from this machine    answers
listening on 127.0.0.1   through the network  ECONNREFUSED
listening on 0.0.0.0     from this machine    answers
listening on 0.0.0.0     through the network  answers
```

- **`127.0.0.1`**, also called `localhost`, means "only this machine". Right for a database on your laptop.
- **`0.0.0.0`** means "every door". You need it inside a **container**, because there, requests come from outside. "It works on my machine and not in Docker" is very often
  exactly this.

## Addresses with a special meaning

| Range | Meaning |
|-------|---------|
| `127.0.0.0/8` | this machine |
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | private: used at home, in offices and by Docker. Can't be reached from the internet |
| `169.254.0.0/16` | "I got no address". In the cloud, `169.254.169.254` hands out keys: [be careful](../../Security/20-api-security/02-when-your-server-makes-requests.md) |
| `100.64.0.0/10` | many customers of a mobile provider share one address |
| `203.0.113.0/24`, `198.51.100.0/24`, `192.0.2.0/24` | for examples like these |
| `::1` | this machine, in IPv6 |
| `fc00::/7` | private, in IPv6 |
| `fe80::/10` | only within your own network, in IPv6 |

If you see `172.17.x.x` in a log, it's probably a Docker container and not a customer.

## One address for the whole house

Your phone and laptop have private addresses such as `192.168.1.20`. The world sees only one: your router's. It keeps a list of who asked for what, and passes each answer to the right
device. That's called **NAT**.

Two things follow:

- **Nobody can call your laptop from outside**, because the router wouldn't know whom to pass it to.
- **One address isn't one person.** A whole office, or thousands of phones, can share one. If you block an address after ten wrong passwords, you may lock out a university.

### Who is this visitor, really?

Behind a load balancer, every request seems to come from the load balancer. The real address travels in a header, and each stop adds the address that called it:

```mermaid
flowchart LR
  c["visitor<br/>203.0.113.7"] --> p1["CDN<br/>10.0.0.4"] -->|"X-Forwarded-For:<br/>203.0.113.7"| p2["load balancer<br/>10.0.0.9"] -->|"X-Forwarded-For:<br/>203.0.113.7, 10.0.0.4"| a["your app"]
```

**Anybody can send this header themselves.** A visitor who writes `X-Forwarded-For: 1.2.3.4` ends up as `1.2.3.4, 203.0.113.7, …`. So the **left** end can be invented. Only the entries that **your own**
machines added, on the right, are true. Tell your framework which proxies are yours, and it counts from the right:

| Framework | Setting |
|---|---|
| Express | `app.set('trust proxy', 2)` for two proxies. **Not `true`**: that believes the left end |
| FastAPI | `uvicorn --proxy-headers --forwarded-allow-ips=10.0.0.9` |
| Go | nothing built in. Take the entry yourself, counted from the right |
| Spring Boot | `server.forward-headers-strategy=native` |
| ASP.NET Core | `UseForwardedHeaders`, with `KnownProxies` |

(Settings from each framework's documentation. Not run here.) Get this wrong, and your [rate limiter](../../Security/20-api-security/04-limits-and-abuse.md) can be avoided by changing one header.

## `/24`, and what it means (For later)

Firewalls and clouds talk about **groups** of addresses, written like `203.0.113.0/24`. The number after the slash says how much of the address is fixed. The rest is free:

```
203.0.113.10/24  →  network 203.0.113.0, mask 255.255.255.0, 256 addresses
10.0.0.0/8       →  16,777,216 addresses
192.168.1.128/26 →  64 addresses
```

The larger the number, the smaller the group: `/N` leaves `2^(32-N)` addresses.

| CIDR | Addresses | Common use |
|------|-----------|-----------|
| /32 | 1 | exactly one computer |
| /24 | 256 | one part of a network |
| /16 | 65,536 | a company's network in the cloud |
| /8 | 16.7 million | all of `10.…` |
| /0 | everything | `0.0.0.0/0` means **the whole world** |

To check whether an address is in a group, don't compare text. Every language has a tool:

```js
import net from 'node:net';
const internal = new net.BlockList();
internal.addSubnet('10.0.0.0', 8);
internal.check('10.4.2.1');                    // true
internal.check('::ffff:10.4.2.1', 'ipv6');     // true
```

```python
import ipaddress
ipaddress.ip_address("10.4.2.1") in ipaddress.ip_network("10.0.0.0/8")   # True
```

```go
_, internal, _ := net.ParseCIDR("10.0.0.0/8")
internal.Contains(net.ParseIP("10.4.2.1"))     // true
```

The second line in the Node example is a trap. **An IPv4 address can arrive in IPv6 clothes**: `::ffff:10.4.2.1`. If your blocklist compares text, it lets that one through.

---

# 2. Ports

One computer runs many programs. The **port**, a number from 0 to 65535, says which one you want.

Only one program can have a port. Start a second one, and you get one of the most common errors there is:

```
EADDRINUSE: address already in use :::3000
```

Usually it's your own server from before, still running in another terminal. Find it with `lsof -i :3000`.

## Three groups

| Range | Name | Notes |
|-------|------|-------|
| 0–1023 | well known | on Linux, only an administrator may use them. That's why you develop on 3000 or 8080 |
| 1024–49151 | registered | for your apps, databases and so on |
| 49152–65535 | temporary | the system picks one for each connection **you** open (Linux starts at 32768) |

## Ports worth knowing

| Port | Service |
|------|---------|
| 22 | SSH |
| 587, 465 | sending email |
| 53 | DNS |
| 80 | HTTP |
| 443 | HTTPS |
| 3306 | MySQL / MariaDB |
| 5432 | PostgreSQL |
| 6379 | Redis |
| 27017 | MongoDB |
| 3000, 5000, 8000, 8080 | what people use while developing |

**Never let the internet reach 5432, 6379 or 27017.** Machines search the whole internet for open databases, day and night. They find yours within hours, delete the data, and leave a note asking for money.

## Running out of ports (For later)

Every connection **you** open needs a temporary port on your side, and it stays reserved for about a minute after closing. A busy server that opens a new connection for each call runs out of them. The error is
`EADDRNOTAVAIL`, or "cannot assign requested address".

The cure is to [reuse connections](./04-request-response-cycle.md). That's the second reason for connection pools, besides being quicker.

---

# 3. DNS

You know the name, and you need the number. No single computer has the whole list. It's split up like a company: at the top, they only know the departments, and each department knows its own people.

## Who gets asked?

Names are read **from right to left**. `www.example.com` means: in `com`, look for `example`, and there, look for `www`.

```mermaid
sequenceDiagram
  participant Y as Your computer
  participant R as Resolver
  participant Root as Root
  participant Com as .com
  participant Ex as example.com
  Y->>R: example.com?
  R->>Root: example.com?
  Root-->>R: ask the ones for .com
  R->>Com: example.com?
  Com-->>R: ask its own server
  R->>Ex: example.com?
  Ex-->>R: 104.20.23.154
  R-->>Y: 104.20.23.154
```

The **resolver** belongs to your internet provider, or it's a public one such as `1.1.1.1`. You can watch it happen. `dig +trace` plays the resolver, and asks each one itself:

```console
$ dig +trace example.com
;; Received 836 bytes from 198.97.190.53#53(h.root-servers.net) in 283 ms
example.com.   172800  IN  NS  elliott.ns.cloudflare.com.
;; Received 359 bytes from 192.12.94.30#53(e.gtld-servers.net) in 259 ms
example.com.   300     IN  A   104.20.23.154
;; Received 72 bytes from 162.159.44.228#53(elliott.ns.cloudflare.com) in 51 ms
```

(Shortened.) Almost 600 ms, if nobody remembers anything. That's why **everybody** remembers.

## Everybody remembers

```
browser → your computer (first /etc/hosts, then its memory) → resolver → root → .com → example.com's server
```

`/etc/hosts` is a file on your own computer, and it wins over DNS. Handy for testing (`127.0.0.1 shop.test`), and a classic reason for "it only works on my machine", when a line from last year is still in there.

## What can be stored under a name

| Type | Purpose | Example value |
|------|---------|---------------|
| `A` | name → IPv4 | `203.0.113.10` |
| `AAAA` | name → IPv6 | `2001:db8::10` |
| `CNAME` | "look under this other **name**" | `www.github.com → github.com` |
| `MX` | who takes the email | `10 mail.example.com` |
| `TXT` | any text. "Prove that this domain is yours", and which servers may send your email | |
| `NS` | "ask this server about it" | `ns1.example.com` |
| `CAA` | who may make certificates for you | `0 issue "letsencrypt.org"` |
| `PTR` | the other way round: number → name | used by mail servers |

**The rule that catches people:** the bare domain (`example.com`, without `www`) can't have a `CNAME`, because it already has other records, and a `CNAME` must be alone. If your hosting company gives you a name and not a
number, use what your DNS provider calls `ALIAS`, `ANAME` or "flattening".

## How long do they remember? (TTL)

Each answer says for how many seconds it may be kept. In the output above it's the number in the second column: 300.

So when you move your site to a new server, some people go to the old one until their copy runs out. **"DNS takes 24 hours" isn't a law.** It only means that the TTL was 24 hours.

How to move without trouble:

1. **A day before**, set the TTL to 60 seconds, and wait until the old, long one has run out everywhere.
2. Start the new server, and leave the old one running.
3. Change the address.
4. Watch the old server's log. When nobody comes any more, switch it off. Some networks remember longer than they should, so give it a day or two.
5. Set the TTL back to an hour.

**"Not found" is remembered too.** If you open the new name in your browser *before* you create it, your computer may insist for minutes that it doesn't exist. Create first, look afterwards.

## In your code

You rarely ask DNS yourself, since every HTTP client does it. If you do need to, ask the way the system asks (including `/etc/hosts`):

| Language | Look up a name |
|---|---|
| Node.js | `await dns.promises.lookup('example.com', { all: true })` |
| Python | `socket.getaddrinfo("example.com", 443)` |
| Go | `net.LookupHost("example.com")` |
| Java | `InetAddress.getAllByName("example.com")` |
| C# | `await Dns.GetHostAddressesAsync("example.com")` |

(The first three were run, and gave the same four addresses.)

**Programs remember as well, sometimes for too long.** Nginx looks up the servers behind it **once, when it starts**. After a move, it keeps sending people to the old address until you reload it. And a connection pool stays with
the address it knows for as long as its connections live.

## Sending people to the right place (For later)

- **Several addresses for one name:** clients pick one. Simple, but nobody checks whether that server is still alive.
- **By place:** someone in India gets the server in Mumbai.
- **By health:** if one stops answering, its address is taken out.
- **Anycast:** the *same* address exists in hundreds of places, and the network leads you to the nearest. That's how `1.1.1.1` is quick everywhere.

## What can go wrong on purpose

- **The forgotten entry.** You try out a service, point `demo.yourshop.com` at it, and later cancel the service, but not the entry. Now somebody else can register that name there, and show their pages on **your** domain. This is
  called **subdomain takeover**, and it happens to large companies. Delete the entry first, then the service.
- **Your provider sees every name you look up**, unless you use encrypted DNS (DoH or DoT).
- **Lose the domain, lose everything.** Whoever controls your DNS can get certificates and receive your email. Protect that account with two-factor, and turn on automatic renewal.

## Useful commands

```bash
dig +short example.com         # only the address
dig +noall +answer example.com # with type and TTL
dig +trace example.com         # walk from the root yourself
dig @1.1.1.1 example.com       # ask a different resolver: does it agree?
getent hosts example.com       # what your programs get, including /etc/hosts
```

If `dig` and `getent` disagree, look in `/etc/hosts`.

## Names inside Docker and Kubernetes

- In Docker Compose, **the name of the service is its address**: your app reaches the database at `db:5432`. And `localhost` in a container means **that container**, not your computer. After "address in use", this is the most common question about
  Docker.
- In Kubernetes, a service called `orders` is reachable as `orders`, or in full as `orders.shop.svc.cluster.local`.

---

# What is broken?

| Question | Answered by | If it goes wrong |
|----------|-----------------|-----------------|
| Which computer? | IP address | timeout, "no route to host" |
| Which program? | port | `ECONNREFUSED`: nobody's listening there |
| What's its number? | DNS | `ENOTFOUND`, `NXDOMAIN` |
| Is my port free? | your computer | `EADDRINUSE`: something is already there |

## Cheat sheet

```
127.0.0.1     only this machine            0.0.0.0     everyone, and needed in a container
10… 192.168…  private                      /24  256 addresses     /32  one     0.0.0.0/0  the world
real visitor  X-Forwarded-For, counted from the RIGHT, only for proxies that are yours
moving        TTL down a day before → change → watch the old one → TTL up
delete        first the DNS entry, then the service behind it
```

## Practice

Your app runs in Docker Compose together with PostgreSQL. It says `connect ECONNREFUSED 127.0.0.1:5432`. On your laptop, without Docker, the same settings worked. What's wrong?

<details>
<summary>Answer</summary>

Inside the container, `127.0.0.1` is the app's **own** container, and no database is running in there. Use the name of the service: `postgres://…@db:5432/…`. "Refused" was the hint: it did reach a computer, only the wrong one.

</details>

---

[← 04. Request and response](./04-request-response-cycle.md) · [01 index](./README.md) · **Next:** [06. Status codes](./06-status-codes.md) →
