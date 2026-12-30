# 03. API Clients

> curl is best for one request. An API client is best for forty requests that you and your
> team send every week.

> **Verification:** this note describes tools with a graphical interface, so there's no
> captured output. Menus change between versions; the ideas don't.

## What they add

- **Collections:** saved requests, grouped into folders
- **Environments:** one request that runs against local, staging or production by swapping
  variables such as `{{baseUrl}}`
- **Chaining:** log in once, keep the token, and use it in every other request
- **Checks:** "the status is 201 and the body has an `id`"

## Which one

| Tool | Requests are stored | Good when |
|---|---|---|
| **Postman** | in a cloud account | your team already uses it, or you publish API docs with it |
| **Bruno** | as text files in your repository | you want requests reviewed and versioned with the code |
| **Insomnia** | locally or in the cloud | you want something simpler than Postman |
| **`.http` files** | as text in your repository | you live in your editor (VS Code extension, or built into JetBrains IDEs) |

Where requests are stored matters more than features. If they sit in the repository, a
change to an endpoint and to its example request can go in the same pull request. If they
sit in one person's account, they're out of date by the next month.

## A `.http` file

Plain text, so it's easy to read and to review:

```http
@baseUrl = http://localhost:3000

### List tasks
GET {{baseUrl}}/api/v1/tasks?done=false

### Create a task
POST {{baseUrl}}/api/v1/tasks
Content-Type: application/json

{ "title": "write docs", "priority": 2 }

### This one should fail with 422
POST {{baseUrl}}/api/v1/tasks
Content-Type: application/json

{ "title": "" }
```

Notice the last request. Save the failing cases as well as the successful ones, because
they document what your API refuses.

## A useful order for a new endpoint

1. Send a normal request and check the status, the body and the headers.
2. Leave out each required field.
3. Send the wrong type: `"priority": "high"`.
4. Ask for something that doesn't exist.
5. Send no token, then **another user's** token.
6. Send the same create request twice.

Steps 5 and 6 find the serious bugs: reading other people's data, and creating things
twice. Once they pass by hand, turn them into automated tests.

## Keep secrets out

Shared collections are a common way for keys to leak.

- Put tokens in the client's **secret** or **local** variables, never in the request
  itself.
- Before you publish or share a workspace, search it for `Bearer`, `key` and `password`.
- Don't save production credentials in a tool where one wrong click sends a `DELETE`. If
  you must have a production environment, use a read-only account.

## They can hide problems

A client is not a browser, and it tries to be helpful. So "it works in Postman" doesn't
prove your frontend will work:

| Difference | What happens |
|---|---|
| **CORS isn't enforced** | works in Postman, blocked in the browser. See [CORS](../11-middleware/06-third-party-middleware.md) |
| Headers added for you | works there, fails in curl because `Content-Type` is missing |
| Cookies saved between requests | you seem to be logged in when a new user wouldn't be |

When results differ, export the request as curl from both places and compare the text.

## Cheat sheet

```
one request, or a bug report      curl
a set the team reuses             Bruno or .http files, in the repo
company already on Postman        Postman, with secrets in local variables

save the failing requests too
"works in Postman" says nothing about CORS
```

---

[← 02. What each failure means](./02-what-each-failure-means.md) · [13 index](./README.md) · **Next:** [04. A method for debugging](./04-a-method-for-debugging.md) →
