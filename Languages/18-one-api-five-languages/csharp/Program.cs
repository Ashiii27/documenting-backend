using System.Text.Json;
using System.Text.Json.Serialization;

var app = WebApplication.CreateBuilder(args).Build();
var store = new BookStore();

var json = new JsonSerializerOptions(JsonSerializerDefaults.Web)
{
    NumberHandling = JsonNumberHandling.Strict, // the web default accepts "300" as a number
    DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull, // leave out empty fields
};

// Every error in the app ends up here, so they all have the same shape.
app.Use(async (context, next) =>
{
    try
    {
        await next(context);
    }
    catch (Exception caught) when (!context.Response.HasStarted)
    {
        if (caught is not ApiException error)
        {
            app.Logger.LogError(caught, "unexpected error");
            error = new ApiException(500, "internal_error", "something went wrong");
        }
        context.Response.StatusCode = error.Status;
        await context.Response.WriteAsJsonAsync(new { error = new { error.Code, error.Message, error.Details } }, json);
    }
});

app.MapGet("/health", () => new { status = "ok" });

app.MapGet("/books", (string? limit, string? offset) =>
{
    var (page, total) = store.List(
        Input.Number("limit", limit ?? "20", 1, 100),
        Input.Number("offset", offset ?? "0", 0, 1_000_000));
    return new { data = page, total };
});

app.MapPost("/books", async (HttpRequest request) =>
{
    var book = store.Add(await Input.ReadBook(request, json));
    return Results.Created($"/books/{book.Id}", book);
});

// `{id}` and not `{id:long}`: with the constraint, /books/abc would be a 404.
app.MapGet("/books/{id}", (string id) => store.Get(Input.Id(id)));

app.MapDelete("/books/{id}", (string id) =>
{
    store.Delete(Input.Id(id));
    return Results.NoContent();
});

app.MapFallback(void () => throw ApiException.NotFound("no such URL"));

app.Run($"http://0.0.0.0:{Environment.GetEnvironmentVariable("PORT") ?? "3000"}");

record Book(long Id, string Title, string Author, int Pages);

// Nullable on purpose: a missing field arrives as null and we can report it.
record NewBook(string? Title, string? Author, int? Pages);

record FieldError(string Field, string Message);

class ApiException(int status, string code, string message, List<FieldError>? details = null) : Exception(message)
{
    public int Status => status;
    public string Code => code;
    public List<FieldError>? Details => details;

    public static ApiException BadRequest(string message) => new(400, "bad_request", message);
    public static ApiException NotFound(string message) => new(404, "not_found", message);
    public static ApiException Invalid(List<FieldError> details) =>
        new(422, "validation_failed", "the book is not valid", details);
}

class BookStore
{
    // Requests run on many threads at once, so every method takes the lock.
    private readonly Lock _lock = new();
    private readonly List<Book> _books = [];
    private long _nextId = 1;

    public Book Add(NewBook input)
    {
        lock (_lock) // held for the check and the save, so nobody can get in between
        {
            if (_books.Any(b => b.Title == input.Title))
                throw new ApiException(409, "conflict", $"a book called \"{input.Title}\" already exists");
            var book = new Book(_nextId++, input.Title!, input.Author!, input.Pages!.Value);
            _books.Add(book);
            return book;
        }
    }

    public Book Get(long id)
    {
        lock (_lock) return _books.Find(b => b.Id == id) ?? throw ApiException.NotFound("no such book");
    }

    public void Delete(long id)
    {
        lock (_lock)
        {
            if (_books.RemoveAll(b => b.Id == id) == 0) throw ApiException.NotFound("no such book");
        }
    }

    public (List<Book> Page, int Total) List(int limit, int offset)
    {
        // ToList matters: without it the query would run later, outside the lock.
        lock (_lock) return (_books.Skip(offset).Take(limit).ToList(), _books.Count);
    }
}

static class Input
{
    public static long Id(string text) =>
        long.TryParse(text, out var id) ? id : throw ApiException.BadRequest("id must be a number");

    public static int Number(string name, string text, int min, int max) =>
        int.TryParse(text, out var n) && n >= min && n <= max
            ? n
            : throw ApiException.BadRequest($"{name} must be a number from {min} to {max}");

    public static async Task<NewBook> ReadBook(HttpRequest request, JsonSerializerOptions json)
    {
        JsonDocument document;
        try { document = await JsonDocument.ParseAsync(request.Body); }
        catch (JsonException) { throw ApiException.BadRequest("the body is not valid JSON"); }

        using (document)
        {
            NewBook? input;
            try { input = document.Deserialize<NewBook>(json); }
            catch (JsonException e) // valid JSON, but a field has the wrong type
            {
                var field = e.Path is null or "$" ? "body" : e.Path.TrimStart('$', '.');
                throw ApiException.Invalid([new(field, "has the wrong type")]);
            }

            var problems = new List<FieldError>();
            if (string.IsNullOrWhiteSpace(input?.Title)) problems.Add(new("title", "must not be empty"));
            if (string.IsNullOrWhiteSpace(input?.Author)) problems.Add(new("author", "must not be empty"));
            if (input?.Pages is not >= 1) problems.Add(new("pages", "must be 1 or more"));
            if (problems.Count > 0) throw ApiException.Invalid(problems);
            return input! with { Title = input.Title!.Trim(), Author = input.Author!.Trim() };
        }
    }
}
