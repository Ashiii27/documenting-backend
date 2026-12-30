# 02. Reading the Five Versions

> The same decisions, five spellings. Read the column for the language you know, then the
> one next to it.

> **Verification:** the snippets come from the runnable projects in this folder. Some are
> shortened.

Full code: [Node](./node/app.mjs) · [Python](./python/main.py) · [Go](./go/main.go) ·
[Java](./java/src/main/java/com/example/books/) · [C#](./csharp/Program.cs)

## A route with an id in the URL

```js
// Node, Express
app.get('/books/:id', (req, res) => {
  const book = books.get(parseNumber('id', req.params.id, { min: 0 }));
  if (!book) throw notFound('no such book');
  res.json(book);
});
```

```python
# Python, FastAPI
@app.get("/books/{book_id}")
async def get_book(book_id: int) -> Book:
    if book_id not in books:
        raise ApiError(404, "not_found", "no such book")
    return books[book_id]
```

```go
// Go, standard library
mux.Handle("GET /books/{id}", handler(func(w http.ResponseWriter, r *http.Request) error {
	id, err := pathID(r)
	if err != nil {
		return err
	}
	book, err := store.Get(id)
	if err != nil {
		return err
	}
	writeJSON(w, 200, book)
	return nil
}))
```

```java
// Java, Spring Boot
@GetMapping("/books/{id}")
Book get(@PathVariable long id) {
    return store.get(id);
}
```

```csharp
// C#, ASP.NET Core
app.MapGet("/books/{id}", (string id) => store.Get(Input.Id(id)));
```

Look at who turns the text `"7"` into the number `7`. In Node and Go you do it. In Python and
Java the framework sees the type you asked for and does it for you, along with the error if it
fails. That's convenient, and it's also a decision being made where you can't see it.

## Checking the body

Two styles:

**Describe the rules, and let the library check them** (Python, Java):

```python
class NewBook(BaseModel):
    title: Text
    author: Text
    pages: Annotated[int, Field(strict=True, ge=1)]
```

```java
public record NewBook(@NotBlank String title, @NotBlank String author, @NotNull @Min(1) Integer pages) {}
```

**Write the checks yourself** (Node, Go and C# here):

```go
if b.Pages < 1 {
	details = append(details, FieldError{"pages", "must be 1 or more"})
}
```

Describing is shorter, and it can also produce API documentation. FastAPI does that already:
start the Python version and open `/docs`. In Node, a library such as Zod gives you the same
style, as shown in [data validation](../../Express/16-database-to-express/04-data-validation-zod-joi.md).

### A missing number is not zero

Look at the Java type: `Integer`, not `int`. A Java `int` can't be empty, so a missing `pages`
would arrive as `0`, and you couldn't tell "they forgot it" from "they sent zero".

| Language | A missing number becomes | To notice it's missing |
|---|---|---|
| Node.js | `undefined` | check the type |
| Python (Pydantic) | an error, automatically | nothing to do |
| Go | `0` | use a pointer, `*int` |
| Java | `0` with `int` | use `Integer` and `@NotNull` |
| C# | `0` with `int` | use `int?` |

The Go version here gets away with a plain `int` because `0` isn't allowed anyway. If zero were
a valid value, such as a discount, it would have to be a pointer.

## Reporting an error from deep inside

The storage code finds out that a title is taken. How does that become a 409?

| Language | How it travels | Where it becomes a response |
|---|---|---|
| Node.js | `throw` | `app.use((err, req, res, next) => …)` |
| Python | `raise` | `@app.exception_handler(ApiError)` |
| Go | `return err`, through every function | the `handler` wrapper |
| Java | `throw` | `@RestControllerAdvice` |
| C# | `throw` | the first `app.Use(…)` |

Go is the odd one out. It has no exceptions for this, so an error is an ordinary value you pass
back by hand. People complain about how often `if err != nil` appears. In return, you can see
every place that can fail just by reading.

The other four share a danger: an exception you didn't expect also travels up to the same place.
So each version has a final case that **logs the full error** and tells the client only
`something went wrong`. Send the real message and you may hand a stranger your table names and
file paths.

## Protecting shared data

```go
s.mu.Lock()
defer s.mu.Unlock()        // runs when the function ends, however it ends
```

```java
public synchronized Book add(NewBook input) { … }
```

```csharp
lock (_lock) { … }
```

Node and Python (with `async def`) need nothing here, for reasons
[note 03](./03-the-last-ticket.md) explains.

There's a trap in the C# version worth a second look:

```csharp
lock (_lock) return (_books.Skip(offset).Take(limit).ToList(), _books.Count);
```

`Skip` and `Take` only *describe* the work. It happens when something reads the result. Without
`ToList()`, that would be later, while the response is being written and **after the lock has
been released**.

## Setting limits on the server

```go
server := &http.Server{
	ReadHeaderTimeout: 5 * time.Second,
	ReadTimeout:       10 * time.Second,
	WriteTimeout:      10 * time.Second,
}
```

Go has no time limits unless you set them. A client can open thousands of connections, send one
letter a minute, and use them all up. That's a real attack, called Slowloris. Many Go tutorials
use `http.ListenAndServe(":3000", nil)`, which sets none of these.

## How much code is it?

The Java version has the most files, and the Node, Python and C# versions fit on a few screens.
Don't read too much into that. Spring's structure feels heavy for five endpoints and helpful for
five hundred.

## Exercise

Pick the version in a language you **don't** know and find these without running it:

1. Where is the highest allowed `limit` set?
2. What happens to an error nobody planned for?
3. What stops two books having the same title?

If you can answer all three, you can read that language well enough to review a simple pull
request in it.

---

[← 01. The contract](./01-the-contract.md) · [18 index](./README.md) · **Next:** [03. The last ticket](./03-the-last-ticket.md) →
