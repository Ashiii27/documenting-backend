# 18. One API, Five Languages

> The same small API in Node.js, Python, Go, Java and C#, with one test that all five must
> pass.

Most tutorials teach a framework and call it backend development. Building the same thing five
times shows you which parts are *backend* and which parts are only *Express* or *Spring*. The
first kind of knowledge stays with you for your whole career.

You don't need to know all five languages. Read the one you know, and glance at one other.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [The contract](./01-the-contract.md) | what the API does, and how to test it from the outside |
| 02 | [Reading the five versions](./02-reading-the-five-versions.md) | the same decision, spelled five ways |
| 03 | [The last ticket](./03-the-last-ticket.md) | what happens when fifty people buy at once |
| 04 | [Where languages disagree](./04-where-languages-disagree.md) | the traps each one hides |
| 05 | [Choosing a language](./05-choosing-a-language.md) | which one to learn, and when to add a second |

## Run it

Each version listens on port 3000. Set `PORT` to change it.

**Node.js** 22 or newer

```bash
cd node && npm install && npm start
```

**Python** 3.12 or newer. Open `http://localhost:3000/docs` for documentation FastAPI writes for
you.

```bash
cd python
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 3000
```

**Go** 1.25 or newer, with nothing to install

```bash
cd go && go run .
```

**Java** 25

```bash
cd java && mvn spring-boot:run
```

**C#** with .NET 10

```bash
cd csharp && dotnet run
```

No Java or .NET on your machine? Use Docker, from this folder:

```bash
docker run --rm -it -p 3000:3000 -v "$PWD/java:/src:ro" -v books-m2:/root/.m2 \
  maven:3-eclipse-temurin-25-alpine \
  sh -c 'cp -r /src /tmp/app && cd /tmp/app && mvn -q package && java -jar target/books.jar'

docker run --rm -it -p 3000:3000 -v "$PWD/csharp:/src:ro" mcr.microsoft.com/dotnet/sdk:10.0-alpine \
  sh -c 'cp -r /src /tmp/app && cd /tmp/app && dotnet run -c Release'
```

The first run downloads a lot and can take several minutes. For Java, the `books-m2` volume
keeps those downloads for next time.

## Test it

With a version running, open a second terminal:

```bash
python3 contract_test.py http://localhost:3000
```

It needs only Python, whichever language you're testing. Restart the server before running it
again, because the tests expect to begin with an empty list.

## Prerequisites

- [RESTful API design](../../Express/12-restful-api-design/)
- [Status codes](../../Foundations/01-how-the-internet-works/06-status-codes.md)
- One programming language, at any level

---

[← Languages](../README.md) · **Next:** [01. The contract](./01-the-contract.md) →
