# Error Handling: `try` / `catch`

> The support team writes: "It says 'something went wrong'." You look into the log. It says: "something went wrong".

> **Verification:** [`errors`](./examples/) was run in Node.js, Python and Go, with the same answers.

**New to this?** Read sections 1 to 4.

## 1. What happens with an error?

```js
throw new Error('the cup is broken');
```

From this line on, nothing continues normally. JavaScript leaves the function, and the function that called it, and so on, until somebody catches it. If nobody does, the **whole program ends**.

```js
try {
  pour(cup);
} catch (error) {
  console.error(error);        // you deal with it here
} finally {
  cup.clean();                 // always, with or without an error
}
```

Always throw an `Error`, and never just a text (`throw 'broken'`). Only an `Error` knows **where** it happened. That's the list of lines below the message, the *stack trace*. Read it from top to bottom, and look for the first line that's from your own code.

## 2. Two kinds of trouble

This is the most important idea in this note:

| | Part of normal life | A mistake in the program |
|---|---|---|
| Examples | the order doesn't exist, the card was refused, the name is missing | `undefined.name`, a wrong query, the database is gone |
| Whose job? | the visitor can do something about it | only you can |
| Answer | 400, 404, 409, 422 with a **clear message** | 500 with "something went wrong" |
| Log | not as an error | with everything you know |

Mixing them up hurts in both directions. If you tell the visitor `connect ECONNREFUSED 10.0.0.5:5432`, you're showing strangers what your network looks like. And if you tell them "something went wrong" because the email address is missing, they'll never find out.

## 3. Your own errors

```js
class NotFoundError extends Error {
  name = 'NotFoundError';
  status = 404;
}

throw new NotFoundError(`order ${id} does not exist`);
```

Now the code that catches it can tell them apart. Two or three of these classes are enough for most projects.

## 4. Where do I catch it?

**Not everywhere.** Catch an error only where you can do something about it. Otherwise, let it go up. In a backend, there's one place for it, near the top:

```mermaid
flowchart LR
  h["handler<br/>catches, answers"] --> s["findOrder<br/>adds what it knows"] --> d["database<br/>throws"]
  d -.->|"error"| s -.->|"error + cause"| h
```

```js
async function findOrder(id) {
  let order;
  try {
    order = await database.find(id);
  } catch (error) {
    throw new Error(`could not load order ${id}`, { cause: error });   // keep the reason!
  }
  if (!order) throw new NotFoundError(`order ${id} does not exist`);
  return order;
}
```

And at the top:

```js
} catch (error) {
  if (error.status) return { status: error.status, body: { error: error.message } };
  console.log(error);                                                   // for us
  return { status: 500, body: { error: 'something went wrong' } };      // for the visitor
}
```

```console
$ node errors.mjs
order 1: {"status":200,"body":{"id":1,"customer":"Ada"}}
order 2: {"status":404,"body":{"error":"order 2 does not exist"}}
  log:     could not load order 13 <- connect ECONNREFUSED 10.0.0.5:5432
order 13: {"status":500,"body":{"error":"something went wrong"}}
```

The `cause` is worth gold. Without it, the log says "could not load order 13", and you still don't know why.

In real projects, give each request a **number**, write it into the log, and send it to the visitor. "Something went wrong (number 7f3a)" lets the support team find the line in seconds. [Topic 29](../../Operations/29-observability/) shows how.

## 5. ⚠️ The four ways to lose an error

**Swallowed:**

```js
try { await save(order); } catch {}          // ❌ nobody will ever know
```

If you really don't care, write down why.

**Turned into text:**

```js
console.log('error: ' + error);              // ❌ only the message, without the place
console.log(JSON.stringify(error));          // ❌ {}
console.log('could not save', error);        // ✅ with stack and cause
```

The second one is mean. `JSON.stringify(new Error('boom'))` really gives `{}`. Whoever writes logs as JSON must take out `message`, `stack` and `cause` themselves, or use a logging library like `pino`, which does it.

**Overwritten:**

```js
try { throw new Error('lost'); } finally { return 'done'; }    // 'done'. No error!
```

Never `return` in a `finally`.

**Not waited for:**

```js
try { save(order); } catch (error) { … }     // ❌ without await, catch never sees it
```

And since nobody catches it, [the server ends](../06-async-javascript/02-promises.md).

## 6. Is it worth trying again? (For later)

| Error | Again? |
|---|---|
| connection lost, timeout, 503, 429 | yes, after a short wait |
| 400, 404, 422, wrong password | no. The answer will be the same |
| timeout **while paying** | careful! Maybe it did work |

How to do this without charging someone twice: [topic 25](../../Production/25-reliability/).

## 7. When nobody has caught it (For later)

```js
process.on('uncaughtException', (error) => {
  console.error(error);
  process.exit(1);                  // write it down, and end. Don't go on!
});
```

It's tempting to go on. But you don't know what's broken. Maybe a database connection hangs in the middle of a transaction. End the program and let [something restart it](../../Operations/28-docker-cicd-deployment/).

## In your language

| | Throw | Add the reason | Ask for the kind |
|---|---|---|---|
| Node.js | `throw new Error(…)` | `{ cause: error }` | `error instanceof NotFoundError` |
| Python | `raise ValueError(…)` | `raise … from error` | `except NotFoundError` |
| Go | `return nil, err` | `fmt.Errorf("…: %w", err)` | `errors.As`, `errors.Is` |
| Java | `throw new …` | `new RuntimeException("…", e)` | `catch (NotFoundException e)` |
| C# | `throw new …` | `new Exception("…", e)` | `catch (NotFoundException e)` |

Go does it differently: an error is a normal return value, and you have to look at it after each call. That's more typing. But you can see everywhere what can go wrong. In C#, write `throw;` to pass an error on, and not `throw e;`, or you'll lose the place where it began.

## Cheat sheet

```
throw new Error(…)            never a plain text
visitor's problem             4xx with a clear message
our problem                   500 "something went wrong", details in the log
new Error('…', { cause })     keep the reason
catch only where you can do something. One place at the top
JSON.stringify(error)         is {}
no return in finally, no empty catch, no missing await
```

## Practice

```js
async function charge(card, cents) {
  try {
    return await bank.charge(card, cents);
  } catch (error) {
    console.log('payment failed');
    return null;
  }
}
```

What's wrong here? Find at least three things.

<details>
<summary>Answer</summary>

1. The log has no reason, no order and no amount. `error` isn't even used.
2. All errors look the same: "card refused" (the customer should know) and "bank not reachable" (you should know).
3. `null` is easy to forget. The next line is `result.id`, and then it breaks **there**, with a message that has nothing to do with payments.
4. After a timeout, maybe the money **was** charged. `null` says "didn't work". That could be a lie.

</details>

---

[← 06. ES6+ features](./06-es6-features.md) · [03 index](./README.md) · **Next:** [08. JSON](./08-json.md) →
