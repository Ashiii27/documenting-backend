# 02. What Each Failure Means

> "It doesn't work" can be nine different problems. The error tells you which one, if you
> know how to read it.

> **Verification:** all output was captured by running [`examples/`](./examples/) on Node
> 26, Python 3.14, Go 1.27 and curl 8.24. For the "refused" row I used the address
> `[::1]`, for the reason explained under "The WSL surprise" below.

## How far did the request get?

Every failure is the request stopping at some point along the road:

```
 1. find the address     DNS failure
 2. connect              refused · timeout
 3. send, then wait      timeout · empty reply · reset
 4. receive the answer   cut off
 5. understand it        not the format you expected
 6. read the status      4xx · 5xx
```

The further it got, the more parts of the system you've proved are working.

## The same failure, four ways

| What happened | curl | Node `fetch` | Python `urllib` | Go `net/http` |
|---|---|---|---|---|
| Name doesn't exist | exit 6 | `ENOTFOUND` | `gaierror` | `no such host` |
| Nothing listening | exit 7 | `ECONNREFUSED` | `ConnectionRefusedError` | `connection refused` |
| No answer in time | exit 28 | `TimeoutError` | `TimeoutError` | `Client.Timeout exceeded` |
| Closed without answering | exit 52 | `UND_ERR_SOCKET` | `RemoteDisconnected` | `EOF` |
| Connection slammed shut | exit 56 | `ECONNRESET` | `ConnectionResetError` | `connection reset by peer` |
| Body cut off | exit 18 | `terminated` | `IncompleteRead` | `unexpected EOF` |
| HTML when you expected JSON | exit 0 | `SyntaxError` | `HTTPError` (it was a 502) | `invalid character '<'` |
| Status 500 | exit 0 | **no error** | **`HTTPError`** | **no error** |

The last row matters most. When the server answers 500:

- **Node and Go say nothing is wrong.** You have to check the status yourself.
- **Python's `urllib` raises an error.** The popular `requests` library doesn't, unless you
  call `raise_for_status()`.

Forgetting that check is one of the most common bugs in code that calls another service.

## What each one is telling you

### DNS failure: "I can't find that name"

Usually a typo, a missing environment variable (`http://undefined/users` is a classic), or
a container using a name that only exists on another network.

### Connection refused: "the machine is there, but nobody answered the door"

A quick, clear no. The app isn't running, crashed at startup, or is listening on a
different port or address. Look at the app's own log first.

### Timeout: "I waited and heard nothing"

The hardest one, because there are two very different kinds:

| | Timeout while connecting | Timeout after connecting |
|---|---|---|
| Meaning | packets are vanishing | the app accepted the request and is slow |
| Look at | firewall, cloud security group, wrong IP address | slow query, full connection pool, a call to another service |

The timing command in [note 01](./01-curl-properly.md) tells you which one you have. If
`connect` has a value, you got through and the app is slow.

### Empty reply or reset: "I was talking to someone and they hung up"

The app crashed while handling your request, was killed for using too much memory, or was
restarted by a deploy. It can also be a proxy closing a connection that had been idle.

### Body cut off: "the answer stopped halfway"

Notice what curl reports for this one: status **200**. The status line is sent first, so a
server can say "OK" and then crash while sending the rest. **A 200 doesn't prove you got
the whole answer.** Go shows the same thing: status `200`, then `unexpected EOF`.

### HTML instead of JSON: "you're talking to someone else"

`Unexpected token '<'` means you tried to read an HTML page as JSON. Your app didn't write
that page. It's usually a proxy's 502 page, a login page you were redirected to, or a 404
page because the URL is wrong. Print the first 200 characters of the body and you'll know.

## Is it safe to try again?

This is the question that separates a demo from a payment system. The error tells you what
happened to the **connection**. What you need to know is whether the server **did the
work**.

| Failure | Did the server do the work? | Retry a payment? |
|---|---|---|
| DNS failure, refused | No, it never received the request | Yes |
| Timeout while connecting | No | Yes |
| Timeout while waiting | **You can't know** | Only with an idempotency key |
| Empty reply, reset | **You can't know** | Only with an idempotency key |
| Body cut off | Probably yes, since it had started answering | Only with an idempotency key |
| 500 | **You can't know**; it may have failed halfway | Only with an idempotency key |
| 400, 422 | No, it was rejected | No, it will fail the same way |

"The payment timed out, so I sent it again" is how customers get charged twice. An
**idempotency key** is a unique id you send with the request so the server can recognise a
repeat and return the first result. [Idempotency](../../Production/25-reliability/03-idempotency.md) builds one.

## Always set a timeout

Many clients wait far longer than you'd want by default:

| Client | Default limit for a whole request |
|---|---|
| Python `urllib`, `requests` | none |
| Go `http.Client{}` | none |
| Java `HttpClient` | none |
| C# `HttpClient` | 100 seconds |
| Node `fetch` | none overall; about 5 minutes waiting for headers |

Without a limit, one slow service can freeze yours: every request waits, connections run
out, and pages that never needed the slow service stop working as well.

```js
// Node
const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
if (!res.ok) throw new Error(`orders service answered ${res.status}`);
```

```python
# Python
with urllib.request.urlopen(url, timeout=2) as res:
    data = json.load(res)
```

```go
// Go: create one client and reuse it
client := &http.Client{Timeout: 2 * time.Second}
res, err := client.Get(url)
if err != nil {
    return err
}
defer res.Body.Close()
if res.StatusCode >= 400 {
    return fmt.Errorf("orders service answered %d", res.StatusCode)
}
```

How long should it be? Look at how long the service normally takes for its slowest 1% of
requests, and add some room. Two seconds is a reasonable start for a call inside your own
system.

## Read the cause, not the headline

Node's `fetch` says `fetch failed` for almost everything. The reason is one level down:

```js
try {
  await fetch(url);
} catch (err) {
  console.error(err.message);       // fetch failed       ← useless
  console.error(err.cause?.code);   // ECONNREFUSED       ← the answer
}
```

If your logs only record `err.message`, you'll see a thousand lines of `fetch failed` and
nothing you can act on. Log the cause as well. In Go, wrap errors with `%w` so
`errors.Is` can still find the original. In Python, `raise … from err` keeps it.

## The WSL surprise

On Windows with WSL in "mirrored" network mode, a closed port on `127.0.0.1` can give a
**timeout** when you'd expect "refused". It happened while writing this note:

```console
$ curl --max-time 4 http://127.0.0.1:4399/
curl: (28) Connection timed out after 4002 milliseconds
$ curl --max-time 4 "http://[::1]:4399/"
curl: (7) Failed to connect to ::1:4399 after 3 ms: Could not connect to server
```

It's the same closed port, giving two different errors. So on WSL, if a local server "times
out", first check that it's running at all. The bigger lesson is that a firewall or network
layer can turn a clear "no" into silence.

## Pitfalls

- **Catching every error and returning 500.** If a service you call is down, answer 502 or
  503. If it timed out, answer 504. Then whoever reads the dashboard knows where to look.
- **Retrying everything.** Retrying a 422 is pointless, and retrying a payment is dangerous.
- **Calling `res.json()` before checking the status**, so a clear 502 becomes a confusing
  `SyntaxError`.
- **Not closing the response body in Go**, which leaks connections until nothing works.

## Cheat sheet

```
DNS failure      the name is wrong
refused          nothing is listening → is the app running? right port?
connect timeout  packets vanish       → firewall, wrong address
wait timeout     app is slow          → database, pool, other services
empty / reset    app died mid-request → crash log, memory, deploy
cut off          died while answering, even though the status says 200
"<" in JSON      a proxy or login page answered, not your app

set a timeout · check the status · log the cause
retry freely only if the server can't have done the work
```

---

[← 01. curl, properly](./01-curl-properly.md) · [13 index](./README.md) · **Next:** [03. API clients](./03-api-clients.md) →
