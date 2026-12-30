#:sdk Microsoft.NET.Sdk.Web
var app = WebApplication.CreateBuilder(args).Build();
app.MapGet("/{*path}", (HttpRequest request) => $"Hello from C#! You asked for {request.Path}\n");
app.Run("http://+:8080");
