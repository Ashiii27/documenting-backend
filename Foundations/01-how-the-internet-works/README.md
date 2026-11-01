# How the Internet Works

The mental model: **the Internet is a packet-switched network of networks that
agrees on two things — an addressing scheme (IP) and a way to move bytes
reliably-ish between addresses (TCP/UDP).** Everything else (DNS, HTTP, TLS) is
software layered on top of those two primitives.

```
┌─────────────────────────────────────────────────────────────┐
│  Application layer    HTTP, HTTPS, DNS, SMTP, WebSocket      │  ← what you write
├─────────────────────────────────────────────────────────────┤
│  Transport layer      TCP, UDP, QUIC                         │  ← ports, reliability
├─────────────────────────────────────────────────────────────┤
│  Internet layer       IP (IPv4 / IPv6), ICMP                 │  ← addresses, routing
├─────────────────────────────────────────────────────────────┤
│  Link layer           Ethernet, Wi-Fi, cellular              │  ← one hop at a time
└─────────────────────────────────────────────────────────────┘
```

A key property: **no single wire exists.** Your request is chopped into packets,
each packet is routed independently, and they may take different paths and
arrive out of order. Anything that looks like a continuous stream (an HTTP
response, a video) is an illusion built by the layers above.

## Contents

1. [What happens when you type a URL](./01-what-happens-when-you-type-a-url.md)
   — the full end-to-end trace, from keystroke to paint.
2. [Client vs Server model](./02-client-server-model.md)
   — who initiates, who listens, and why the distinction is really about roles.
3. [HTTP/HTTPS basics](./03-http-https-basics.md)
   — message anatomy, methods, headers, and what TLS actually buys you.
4. [Request & Response cycle](./04-request-response-cycle.md)
   — connection lifecycle, keep-alive, pipelining, streaming, timeouts.
5. [IP addresses, Ports, DNS](./05-ip-addresses-ports-dns.md)
   — the addressing system, record types, recursive vs iterative resolution.
6. [Status codes](./06-status-codes.md)
   — the full family, with when to actually return each one.

## See it all at once

```
You type https://api.example.com/users/42
  │
  ├─ 1. URL parsed → scheme=https, host=api.example.com, path=/users/42
  ├─ 2. DNS: api.example.com → 203.0.113.10:443
  ├─ 3. TCP: 3-way handshake to 203.0.113.10:443
  ├─ 4. TLS: certificate check + key exchange (or folded into QUIC for HTTP/3)
  ├─ 5. HTTP: GET /users/42, with headers
  ├─ 6. Server: routes → auth → handler → DB → serialises response
  └─ 7. Response: 200 OK + JSON body → rendered
```

Every debugging session is asking: *which numbered step is broken?* If you can
name the step, you can name the tool (`dig` for 2, `nc`/`tcpdump` for 3,
`openssl s_client` for 4, `curl -v` for 5, server logs for 6).
