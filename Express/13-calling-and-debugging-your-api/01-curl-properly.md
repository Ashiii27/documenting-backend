# 01. curl, Properly

> curl shows you the exact request and the exact response, with nothing hidden. When a
> browser, a phone app and a teammate all disagree, curl settles it.

> **Verification:** every response below came from a small server that reports back what
> it received. curl 8.24, Node 26. The `-v` output has its progress bar and `Date` line
> removed.

## Why learn it when Postman exists

- It's already installed on nearly every server you'll ever log in to.
- You can paste a curl command into a bug report and anyone can repeat the problem.
- API documentation is usually written in it.

## The requests you'll send most

```bash
curl http://localhost:3000/users                                   # GET
curl --json '{"name":"Ada"}' http://localhost:3000/users           # POST with JSON
curl -X PATCH --json '{"name":"Grace"}' http://localhost:3000/users/7
curl -X DELETE http://localhost:3000/users/7
curl -H 'Authorization: Bearer abc123' http://localhost:3000/me    # send a token
```

You don't need `-X POST` with `--json` or `-d`. Sending a body already makes it a POST.

## Four defaults that trip people up

### 1. `-d` doesn't send JSON

```console
$ curl -d '{"name":"Ada"}' http://localhost:4321/users
{"method":"POST","url":"/users","type":"application/x-www-form-urlencoded","body":"{\"name\":\"Ada\"}"}
```

The body looks like JSON, but the `Content-Type` says it's a form. `express.json()` skips
it, so `req.body` is `undefined`, and you spend an hour debugging your route. Use `--json`:

```console
$ curl --json '{"name":"Ada"}' http://localhost:4321/users
{"method":"POST","url":"/users","type":"application/json","body":"{\"name\":\"Ada\"}"}
```

`--json` needs curl 7.82 or newer. On an older one, write
`-H 'Content-Type: application/json' -d '…'`.

### 2. The shell eats your `&`

```console
$ curl http://localhost:4321/list?page=2&limit=10
{"method":"GET","url":"/list?page=2","body":""}
```

`limit=10` never arrived. To the shell, `&` means "run this in the background". **Always
put URLs in quotes.** For values with spaces or symbols, let curl encode them:

```console
$ curl -G --data-urlencode 'q=tea & cake' http://localhost:4321/search
{"method":"GET","url":"/search?q=tea+%26+cake","body":""}
```

### 3. An error status still counts as success

```console
$ curl http://localhost:4310/error; echo " exit $?"
{"error":"internal server error"} exit 0
$ curl -f http://localhost:4310/error; echo "exit $?"
exit 22
```

curl's job was to fetch a response, and it did, even though the response was a 500. In a
script or a health check, use `-f` (or `--fail-with-body`, which also prints the body).
Without it, your deploy script will report that a broken app is healthy.

### 4. Redirects can turn a POST into a GET

curl doesn't follow redirects unless you add `-L`. When it does, the kind of redirect
matters:

```console
$ curl -L -d 'a=1' http://localhost:4321/old          # server answers 301
{"method":"GET","url":"/new","body":""}
$ curl -L -d 'a=1' http://localhost:4321/old308       # server answers 308
{"method":"POST","url":"/new","type":"application/x-www-form-urlencoded","body":"a=1"}
```

After a 301, the POST became a GET and lost its body. Browsers do this too. A common way
to hit it is posting to `http://`, or to a URL missing its final slash, and being
redirected. The request "works" but nothing is saved. **If you redirect an API request,
use 307 or 308.**

It gets stranger if you force the method:

```console
$ curl -L -X POST -d 'a=1' http://localhost:4321/old
{"method":"POST","url":"/new","body":""}
```

Still a POST, but with an empty body. That's one more reason not to add `-X POST` out of
habit.

## Seeing everything: `-v`

```console
$ curl -v http://localhost:4310/ok
* Host localhost:4310 was resolved.
* IPv6: ::1
* IPv4: 127.0.0.1
*   Trying [::1]:4310...
* Established connection to localhost (::1 port 4310)
> GET /ok HTTP/1.1
> Host: localhost:4310
> User-Agent: curl/8.24.0-rc2
> Accept: */*
>
< HTTP/1.1 200 OK
< content-type: application/json
< Connection: keep-alive
< Keep-Alive: timeout=5
< Transfer-Encoding: chunked
<
{"status":"ok"}
```

- `*` is curl telling you what it's doing: looking up the name, connecting, encrypting
- `>` is what you sent
- `<` is what came back

Look at the two addresses. `localhost` is both `::1` and `127.0.0.1`, and curl tried the
first one. If your server listens on only one of them, `localhost` can fail in one program
and work in another. [Note 04](./04-a-method-for-debugging.md) shows this happening.

Use `-i` when you want just the response headers and the body.

## Where did the time go?

```console
$ curl -s -o /dev/null -w 'dns %{time_namelookup}
connect %{time_connect}
first byte %{time_starttransfer}
total %{time_total}
' http://localhost:4310/slow
dns 0.000202
connect 0.002063
first byte 3.030586
total 3.030887
```

Each number counts from the start of the request. The connection was ready after 2 ms and
the first byte arrived after 3 seconds, so the server spent that time thinking. This tells
you which part to investigate:

| Where the gap is | Likely cause |
|---|---|
| before `dns` | slow name lookup |
| between `dns` and `connect` | the server is far away or overloaded |
| between `connect` and `first byte` | HTTPS setup, or your code and its database queries |
| between `first byte` and `total` | a big response, or a slow network |

## Habits that save time

- **Always set a limit:** `curl --max-time 10 …`. By default curl can wait forever.
- **Use `-sS` in scripts:** no progress bar, but errors still show.
- **Pipe to `jq`** to read JSON: `curl -s … | jq '.data[0].id'`.
- **`-d @file` removes line breaks** from the file. Use `--data-binary @file` to send it
  unchanged.
- **"Copy as cURL"** in your browser's Network tab gives you the exact request the page
  made. It includes your login cookies, so remove them before sharing it.

## Cheat sheet

```
curl --json '{…}' URL              POST JSON
curl -X PATCH --json '{…}' URL     another method
curl -H 'Name: value' URL          add a header
curl -G --data-urlencode 'k=v' URL safe query string
curl -v URL                        show everything
curl -i URL                        response headers and body
curl -L URL                        follow redirects
curl -f URL                        fail on 4xx and 5xx
curl -sS --max-time 10 URL         for scripts
curl -s -o /dev/null -w '%{http_code}\n' URL     only the status
```

---

[13 index](./README.md) · **Next:** [02. What each failure means](./02-what-each-failure-means.md) →
