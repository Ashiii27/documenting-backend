# 28. Docker, CI/CD and Deployment

> The best deploy is a boring one. It happens five times a day, nobody notices, and going back takes one click.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [Containers](./01-containers.md) | what a good Dockerfile does, and what a careless one gives away |
| 02 | [Deploying while people are using it](./02-deploying-while-people-use-it.md) | what happens to running requests |
| 03 | [Continuous integration](./03-ci.md) | a real pipeline, line by line: the one that checks this repository |
| 04 | [Releasing safely](./04-releasing-safely.md) | canaries, flags, migrations, and the way back |

## Try it

In [`examples/`](./examples/), with Node 22 or newer:

```bash
node deploy.mjs                 # replaces a running server three ways and counts failures
node --test                     # does the server finish its work before it stops?

docker build -t shop .          # the careful image
docker run --rm -p 127.0.0.1:3000:3000 shop
```

> **Verification:** the output in these notes came from these files, on Node 26 and Docker 28. The Compose file was checked with
> `docker compose config`, and not started. The workflow runs on GitHub for every push to this repository.

---

[← Operations](../README.md) · **Next:** [01. Containers](./01-containers.md) →
