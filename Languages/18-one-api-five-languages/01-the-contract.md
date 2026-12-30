# 01. The Contract

> Before writing an API in any language, decide exactly how it behaves. Then write a test
> that checks it from the outside, the way a client would.

> **Verification:** the failing output at the end is real. It comes from two versions that
> were broken on purpose.

## What we're building

A list of books, kept in memory. It's small so the interesting parts stand out:

| Request | Success | Can fail with |
|---|---|---|
| `GET /health` | 200 `{"status":"ok"}` | |
| `GET /books?limit=20&offset=0` | 200 `{"data":[…],"total":n}` | 400 |
| `POST /books` | 201, the book, and a `Location` header | 400, 409, 422 |
| `GET /books/{id}` | 200 and the book | 400, 404 |
| `DELETE /books/{id}` | 204 with no body | 400, 404 |

A book has a `title`, an `author`, and a number of `pages` that is 1 or more. Two books
can't share a title.

There's no database yet, so everything disappears when the server restarts. That's on
purpose: it leaves only the parts where languages differ.

## One shape for every error

```json
{
  "error": {
    "code": "validation_failed",
    "message": "the book is not valid",
    "details": [
      { "field": "title", "message": "must not be empty" },
      { "field": "pages", "message": "must be 1 or more" }
    ]
  }
}
```

- **`code`** is for programs. It never changes, so the app can check for it.
- **`message`** is for people. You can reword it at any time.
- **`details`** lists every problem at once. Nobody likes a form that shows one mistake,
  waits for you to fix it, then shows the next.

Frameworks each have their own error format, and most teams forget to replace **all** of
them. The usual result is that your own errors look one way, while an unknown URL returns
an HTML page. A client then has to handle both.

## Choosing the status codes

| Situation | Code | Why |
|---|---|---|
| The JSON is broken | 400 | the server couldn't even read it |
| `/books/abc` | 400 | the URL itself makes no sense |
| Valid JSON, but `pages` is `0` | 422 | it was read and understood, then refused |
| A title that's already taken | 409 | the request is fine, but it clashes with what's stored |
| No book with that id | 404 | |

Some teams use 400 for the first three, and that's fine too. What matters is choosing once
and being consistent. More in [status codes](../../Express/12-restful-api-design/04-proper-status-codes.md).

## Details that are easy to miss

Each of these is a check in the test, because each is a bug that real APIs ship with:

- **An empty list is `[]`, not `null`.** Client code loops over it, and looping over `null`
  crashes.
- **`"300"` is not `300`.** Many frameworks convert it silently. That seems kind until
  someone sends `""` and it becomes `0`.
- **A page limit has a maximum.** Without one, `?limit=100000000` is an easy way to take
  your server down.
- **A body of `null` is valid JSON.** Code that reads `body.title` straight away crashes
  with a 500.
- **Two people can send the same request at the same instant.** [Note 03](./03-the-last-ticket.md)
  is about this one.

## Testing from the outside

[`contract_test.py`](./contract_test.py) sends real HTTP requests and checks the answers.
It doesn't know or care which language is behind the URL:

```bash
python3 contract_test.py http://localhost:3000
```

This is worth copying at work. When a team rewrites a service in another language, or
replaces a framework, a test like this proves the new version behaves the same **before**
customers find out that it doesn't.

### Does the test catch anything?

A test that has never failed might not be checking anything. So here it is against two
versions that were broken deliberately.

The Python version with `strict=True` removed:

```
FAIL  text is not accepted as a number ("300")
        got: (201, {'title': 'A', 'author': 'Frank Herbert', 'pages': 300, 'id': 2})
```

The Go version with a list declared as `var page []Book`, which looks perfectly normal:

```
FAIL  an empty list is [] and not null
        got: (200, {'data': None, 'total': 0})
```

Neither of these crashes or prints a warning. You'd find out from a user.

## Practice

Add `PATCH /books/{id}` to the contract, in this order:

1. Write down what it should do. What if the body is `{}`? What if the new title belongs to
   another book? What if it's the title the book already has?
2. Add those checks to `contract_test.py` and watch them fail.
3. Make them pass in your language.

---

[18 index](./README.md) · **Next:** [02. Reading the five versions](./02-reading-the-five-versions.md) →
