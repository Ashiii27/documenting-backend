# How the Internet Works

> Two programs, on two computers, want to talk. Everything in this topic answers one of three questions: **where** is
> the other one, **how** do the bytes get there, and **what** do they mean?

It's worth starting here, even though you want to build things. When something breaks later, "the site doesn't work"
can mean ten different things. People who know this topic find the right one in a minute.

## The post office picture

Sending a request is a lot like sending a letter:

| In the post | On the internet | Its job |
|---|---|---|
| What you wrote | **HTTP** | the actual question: "please give me user 42" |
| Registered mail | **TCP** | nothing gets lost, and pages arrive in order |
| Street and house number | **IP address** | which computer |
| Name on the letterbox | **port** | which program on that computer |
| The address book | **DNS** | turns a name into an address |
| A sealed envelope | **TLS** (the S in HTTPS) | nobody on the way can read or change it |
| The van, the plane, the bike | Wi-Fi, cable, 5G | one stretch of the way at a time |

Each part does its own job and doesn't care about the others. Your code works the same over Wi-Fi and over a cable. These
parts are called **layers**, and each one wraps the one above it:

```mermaid
flowchart LR
  subgraph wifi["Wi-Fi or cable: to the next device"]
    subgraph ip["IP: to the right computer"]
      subgraph tcp["TCP: to the right program, complete and in order"]
        subgraph tls["TLS: sealed"]
          http["HTTP<br/>GET /users/42"]
        end
      end
    end
  end
```

One thing surprises people: **there's no line reserved for you.** Your request is cut into small packets. Each finds its
own way, and they can arrive in the wrong order. TCP puts them back together, so your program never notices.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [What happens when you type a URL](./01-what-happens-when-you-type-a-url.md) | the whole trip, from Enter to page |
| 02 | [Client and server](./02-client-server-model.md) | who asks, who answers, and why that decides so much |
| 03 | [HTTP and HTTPS](./03-http-https-basics.md) | what the messages look like, and what the S protects |
| 04 | [Request and response](./04-request-response-cycle.md) | connections, time limits, and where the time goes |
| 05 | [IP addresses, ports and DNS](./05-ip-addresses-ports-dns.md) | how one program finds another |
| 06 | [Status codes](./06-status-codes.md) | 200, 404, 502, and who has to fix it |

**New to all this?** Read 01 and 02 completely. In 03 to 06, read the first half, and leave the parts marked
**For later** until you need them. You'll meet most of them again, with code, in later topics.

## Which step is broken?

Every problem with a request belongs to one step, and each step has its tool:

| Step | Question | Look with |
|---|---|---|
| 1. DNS | does the name have an address? | `dig` |
| 2. TCP | does anybody answer there? | `curl -v`, `nc` |
| 3. TLS | is the certificate right? | `curl -v`, `openssl s_client` |
| 4. HTTP | what was asked, and what came back? | `curl -v`, the browser's Network tab |
| 5. Your code | what took so long, or crashed? | your server's log |

> **Verification:** the examples in this topic were run on Node 26, Python 3.14, Go 1.27, Java 25 and .NET 10, with curl 8.24.
> Times depend on your network, so yours will be different.

---

[← Foundations](../README.md) · **Next:** [01. What happens when you type a URL](./01-what-happens-when-you-type-a-url.md) →
