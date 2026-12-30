# 21. Testing a Backend

> Tests aren't there to prove the code is right. They're there so you can change it on a Friday and
> still enjoy your weekend.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [What to test](./01-what-to-test.md) | where a test is worth its cost, and where it isn't |
| 02 | [Tests that notice](./02-tests-that-notice.md) | why 100% coverage can mean nothing |
| 03 | [Fakes and real databases](./03-fakes-and-real-databases.md) | what a mock can't tell you |
| 04 | [Testing an API](./04-testing-an-api.md) | the tests that catch the most for the least work |
| 05 | [Tests that fail sometimes](./05-tests-that-fail-sometimes.md) | the usual causes, and how to fix each |
| 06 | [Beyond pass and fail](./06-beyond-pass-and-fail.md) | load tests, CI, old code, testing in production |

## Try it

```bash
cd examples/node
node --test                 # 14 tests: two small functions, and a real server
node mutants.mjs            # breaks the code on purpose; do the tests notice?

cd ../go
go test ./...

cd ../python
python3 flaky.py            # three reasons tests fail only sometimes
```

The database tests need a throwaway PostgreSQL:

```bash
docker run --rm -d --name test-db -e POSTGRES_PASSWORD=learn -p 127.0.0.1:5440:5432 postgres:17-alpine

python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
DATABASE_URL=postgresql://postgres:learn@127.0.0.1:5440/postgres .venv/bin/pytest -v

docker stop test-db
```

**One of those database tests fails on purpose.** Finding out why is the exercise in
[note 03](./03-fakes-and-real-databases.md).

> **Verification:** all output in this topic came from these files, on Node 26, Python 3.14 with
> pytest 9.2, Go 1.27 and PostgreSQL 17. The Java and C# snippets weren't run.

## Prerequisites

- [One API in five languages](../../Languages/18-one-api-five-languages/), which has a contract test
- [Authentication and authorization](../../Security/19-authentication-and-authorization/), whose
  server is tested here

---

[← Testing](../README.md) · **Next:** [01. What to test](./01-what-to-test.md) →
