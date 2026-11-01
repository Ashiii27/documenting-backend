# IP Addresses, Ports, and DNS

Three separate systems that are always discussed together:

- **IP address** — *which machine* (addressing + routing).
- **Port** — *which program* on that machine.
- **DNS** — the name → address mapping, so humans don't memorise numbers.

```
                    DNS                    IP + port
"api.example.com" ──────▶ 203.0.113.10 : 443 ──▶ a process on a host
   (name)                  (host)      (port)     (socket)
```

A **socket** is the combination `(protocol, src IP, src port, dst IP, dst port)`.
Two connections from your machine to the same server look like different sockets
because the source ports differ.

---

# 1. IP Addresses

## IPv4

32 bits, written as four octets: `203.0.113.10`. Total space: ~4.3 billion — and
it ran out at the IANA level in 2011, which is why NAT and IPv6 exist.

## IPv6

128 bits, eight groups of hex: `2001:0db8:85a3::8a2e:0370:7334`. `::` collapses
one run of zeros. Effectively unlimited, and it restores true end-to-end
addressability (no NAT needed).

Practical rules:

- In code and configs, **always handle both**. Use `getaddrinfo` / language APIs,
  not hand-rolled string parsing.
- Log IPv6 correctly — a naive `split(':')` breaks on every IPv6 address.
- Bind explicitly: `0.0.0.0` = all IPv4 interfaces, `::` = all IPv6 (and usually
  IPv4 too, depending on `IPV6_V6ONLY`). `127.0.0.1` = loopback only.

## Special ranges you must recognise

| Range | Meaning |
|-------|---------|
| `127.0.0.0/8` | Loopback (this machine) |
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | RFC 1918 private — not routable on the Internet |
| `169.254.0.0/16` | Link-local / APIPA — "DHCP failed" |
| `100.64.0.0/10` | CGNAT (carrier-grade NAT) |
| `224.0.0.0/4` | Multicast |
| `203.0.113.0/24`, `198.51.100.0/24`, `192.0.2.0/24` | Documentation (TEST-NET) — use these in examples |
| `::1` | IPv6 loopback |
| `fc00::/7` | IPv6 unique local |
| `fe80::/10` | IPv6 link-local |

Docker's defaults (`172.17.0.0/16`) come out of RFC 1918 too — which is why
`172.17.x.x` appearing in logs may be a container, not a customer.

## Public vs private, NAT, and why servers care

Most hosts don't have a globally routable address; a router translates private
addresses to one public IP (**NAT**) using ports to disambiguate.

Consequence for backends: **`req.ip` may be the proxy's IP, not the client's.**
Behind a load balancer you must read the forwarded header — and only trust it
from a known proxy, because clients can spoof it.

```
X-Forwarded-For: 203.0.113.7, 10.0.0.4, 10.0.0.9
                 ↑ real client  ↑ proxy1  ↑ proxy2 (closest)
```

The left-most value is the *claimed* original client (spoofable), the right-most
is the address your immediate peer saw. Configure your framework's "trusted
proxies" setting so it parses this correctly rather than trusting blindly.

## Subnets and CIDR (you will need this)

`203.0.113.10/24` — the `/24` is the number of leading network bits.

```
203.0.113.10/24  →  network 203.0.113.0, mask 255.255.255.0, 256 addresses
10.0.0.0/8       →  16,777,216 addresses
192.168.1.128/26 →  64 addresses
```

Concise mental model: `/N` leaves `2^(32-N)` addresses. Common values:

| CIDR | Addresses | Common use |
|------|-----------|-----------|
| /32 | 1 | one host |
| /24 | 256 | small subnet / VPC |
| /16 | 65,536 | VPC / office |
| /8 | 16.7M | private class A |

If you're writing an allowlist or a rate limiter keyed by IP, **you need CIDR
matching** (e.g. `ipaddress` in Python, `net` in Go, `ipaddr.js` in Node), and
you need to handle IPv4-mapped IPv6 (`::ffff:203.0.113.10`) — a top cause of
"my IP blocklist doesn't work".

---

# 2. Ports

A port is a 16-bit number (0–65535) identifying a **process/endpoint** on a host,
so one IP can serve many services.

## Ranges

| Range | Name | Notes |
|-------|------|-------|
| 0–1023 | System/well-known | Need root (or `CAP_NET_BIND_SERVICE`) to bind on Linux |
| 1024–49151 | Registered | Assigned to apps (e.g. 3306 MySQL, 5432 Postgres) |
| 49152–65535 | Ephemeral | Chosen by the OS for outbound connections |

## Well-known ports

| Port | Service |
|------|---------|
| 22 | SSH |
| 25 / 587 / 465 | SMTP (relay / submission+STARTTLS / implicit TLS) |
| 53 | DNS (UDP **and** TCP) |
| 80 | HTTP |
| 443 | HTTPS (and HTTP/2, HTTP/3 over UDP 443) |
| 3306 | MySQL / MariaDB |
| 5432 | PostgreSQL |
| 6379 | Redis |
| 27017 | MongoDB |
| 9200 | Elasticsearch |
| 11211 | Memcached |
| 9090 | Prometheus (customary) |

Ports aren't authentication. **Exposing 5432 or 6379 to the internet is how
databases get ransomed** — bind to private interfaces or a local socket, and use
a security group. This is the single most common infrastructure mistake.

## Ephemeral ports and the "too many connections" wall

Each outbound connection consumes one ephemeral port on the client side, and the
4-tuple must be unique. A busy node making thousands of short-lived connections
to the same upstream can exhaust ephemeral ports or the conntrack table, showing
up as `EADDRNOTAVAIL` / `cannot assign requested address` / connection timeouts.

Fixes: **connection pooling / reuse**, raising
`net.ipv4.ip_local_port_range`, and scaling horizontally. This is the real reason
HTTP keep-alive and DB pools exist — not just latency.

---

# 3. DNS

DNS is a distributed, hierarchical, cached database whose job is to answer
"what's the address for this name?"

## The hierarchy

```
                    . (root servers)          ← 13 named root server clusters
                    │
        ┌───────────┼───────────┐
       com         org         in            ← TLD nameservers
        │
    example.com                               ← authoritative nameservers
        │
   api.example.com                            ← the record you asked for
```

Nobody owns the whole thing; each level delegates the next with `NS` records.

## Resolution: recursive vs iterative

Two modes you should distinguish clearly:

**Recursive** (your resolver does the walking for you — a stub to a recursive
resolver, e.g. your ISP or `1.1.1.1`):

```
Stub resolver (your OS) ── "api.example.com?" ──▶ Recursive resolver
                                                     │
                                       ┌─────────────┴─────────────┐
                                       │ may iterate:              │
                                       │  1. ask root → .com NS    │
                                       │  2. ask .com → example.com NS │
                                       │  3. ask example.com NS → A record │
                                       └─────────────┬─────────────┘
Stub resolver ◀──── 203.0.113.10 ────────────────────┘
```

**Iterative** is what the recursive resolver does internally: each server answers
either the record or a referral to the next server ("I don't know, ask them").

## The full lookup path (with caches)

```
browser cache → OS cache (nscd/systemd-resolved) → /etc/hosts → recursive resolver cache
   → [root → TLD → authoritative] → response → cached per TTL at each hop
```

`/etc/hosts` wins over DNS on most systems — a classic source of "it works on my
machine".

## Record types

| Type | Purpose | Example value |
|------|---------|---------------|
| `A` | name → IPv4 | `203.0.113.10` |
| `AAAA` | name → IPv6 | `2001:db8::10` |
| `CNAME` | alias to another **name** | `api.example.com → lb.example.net` |
| `MX` | mail exchanger (+ priority) | `10 mail.example.com` |
| `TXT` | arbitrary text | SPF/DKIM/DMARC, domain verification |
| `NS` | delegation to authoritative servers | `ns1.example.com` |
| `SOA` | zone's primary authority, serial, timers | one per zone |
| `SRV` | service + port + priority/weight | used by SIP, some service discovery |
| `CAA` | which CAs may issue certs | `0 issue "letsencrypt.org"` |
| `PTR` | reverse: IP → name | `10.113.0.203.in-addr.arpa` |
| `ALIAS`/`ANAME` | vendor extension: CNAME-at-apex | Route 53, Cloudflare |

Rules that bite people:

- **CNAME cannot coexist with other records** at the same name (especially not
  at the zone apex, where `MX`/`NS`/`SOA` must live) — hence `ALIAS`/`ANAME` or
  Cloudflare's flattening.
- **CNAME chains cost extra lookups.** Keep them short.
- **PTR records must match** `A` records or mail providers will reject you.

## TTL and caching — the operational heart of DNS

`TTL` (seconds) tells resolvers how long to cache a record.

- **High TTL** (e.g. 86400) → fewer lookups, faster for users, but changes
  propagate slowly (worst case, the duration of the old TTL).
- **Low TTL** (60) → fast failover and migration, more query volume.

**The migration playbook**: lower the TTL to ~60 *at least one old-TTL period
before* the change, make the change, verify, then raise it back. Skipping the
first step is the classic "DNS migration took 24 hours" incident.

Also: many resolvers and ISPs **ignore TTLs** and cache longer; negative
responses cache too (`SOA MINIMUM` / NSEC negative TTL). Plan for it.

## TTL 0 doesn't mean uncached

`TTL 0` means "don't cache", but every hop may still cache briefly. There is no
way to force-flush the Internet. Design for propagation delay.

## DNS-based traffic management

- **Round-robin**: multiple `A` records, clients pick one. Crude — no health
  awareness, and clients cache.
- **Weighted records**: send a share of traffic to a canary.
- **GeoDNS**: answer differently by resolver location (latency routing, data
  residency).
- **Failover / health checks**: health-check endpoints and withdraw bad records.
- **Anycast**: the *same* IP announced from many locations; BGP routes each user
  to the nearest. This is how `1.1.1.1` and root servers work, and it's what makes
  DNS itself fast. Note: anycast is BGP, not DNS — but this is where people usually
  meet it.

## Negative caching and error semantics

`NXDOMAIN` = the name doesn't exist. `NODATA`/`NXRRSET` = the name exists but has
no record of that type. They are cached differently and behave differently in
clients — "no AAAA" is not "no such host".

## DNS security

- **Spoofing/cache poisoning**: forged responses poisoning a resolver's cache.
- **DNSSEC**: cryptographic signatures on records (`RRSIG`, `DNSKEY`, `DS`). It
  authenticates data, it does **not** encrypt. Deployment is patchy.
- **DNS over HTTPS (DoH) / DNS over TLS (DoT)**: encrypts the *query* path,
  preventing snooping and on-path tampering — but pushes resolution to a few
  big providers, which is its own privacy/centralisation trade-off.
- **Dangling CNAME / subdomain takeover**: a `CNAME` pointing at a deprovisioned
  SaaS host lets an attacker claim it and serve pages on *your* domain. Audit
  DNS records and remove stale ones.

## Useful commands

```bash
dig example.com                     # full answer, including TTL and section flags
dig +short example.com              # just the answer
dig example.com A +noall +answer    # clean answer section
dig AAAA example.com
dig MX example.com
dig +trace example.com              # walk root → TLD → authoritative yourself
dig @1.1.1.1 example.com            # ask a specific resolver
dig -x 203.0.113.10                 # reverse lookup (PTR)
dig ANY example.com                 # usually restricted these days

host example.com
nslookup example.com
getent hosts example.com            # what the OS resolver actually returns (honours /etc/hosts)

# See which resolver is configured
cat /etc/resolv.conf
resolvectl status                   # systemd-resolved systems

# Watch DNS queries live
sudo tcpdump -i any -n port 53
```

`dig +trace` is the single best way to *understand* the hierarchy — run it once
and watch delegation happen.

## DNS in containers and services

- Docker's embedded DNS resolves service names on user-defined networks;
  `localhost` inside a container is the container, not the host.
- Kubernetes: **CoreDNS**, Services get cluster-internal names like
  `my-svc.my-namespace.svc.cluster.local`. `search` domains in
  `/etc/resolv.conf` expand short names.
- **`ndots`** in Kubernetes (default 5) makes short external names try several
  cluster suffixes first — a real latency source. Use FQDNs (trailing dot) or
  tune `ndots`.
- Missing `resolver` config in Nginx (it resolves upstream names **once at
  startup** unless you use a variable) means a bounced DNS record never takes
  effect until reload. This breaks blue/green rollouts constantly.

---

# Summary table

| Question | Answering system | Failure symptom |
|----------|-----------------|-----------------|
| Which host? | IP address | Unreachable / timeout / no route |
| Which program? | Port | Connection refused |
| Which name? | DNS | NXDOMAIN / name not resolved |
| Which conversation? | Socket (4-tuple) | Port exhaustion, conntrack full |
