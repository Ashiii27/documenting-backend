# Essential Dev Tools

> Restart the server. Forget a setting. Discuss semicolons. Overlook a typing mistake. Four small tools take these four jobs away from you.

> **Verification:** everything was run with Node.js 26.15, nodemon 3.1.15, dotenv 18.0.10, ESLint 10.17 and Prettier 3.10. The Python parts with Ruff 0.17.8, the Go parts with Go 1.27.

## Notes

| # | Note | Does what | The thing courses forget |
|---|---|---|---|
| 1 | [nodemon](./01-nodemon.md) | restarts the server when you save | Node can do it alone by now |
| 2 | [dotenv](./02-dotenv.md) | keeps settings and passwords out of your code | a `#` in your password cuts it off |
| 3 | [ESLint](./03-eslint.md) | finds mistakes without running anything | it doesn't see a missing `await`, unless you help it |
| 4 | [Prettier](./04-prettier.md) | makes all code look the same | your first use rewrites 500 files, and `git blame` |

**New to this?** Read 1 and 2 now. You'll need them on the first day of every project. Read 3 and 4 when you begin something that's going to last longer than a week.

## Who comes when?

```mermaid
flowchart LR
  s["save"] --> p["Prettier<br/>tidies up"] --> n["server<br/>restarts"] --> c["commit"] --> e["ESLint finds<br/>mistakes"] --> g["GitHub<br/>checks again"]
```

The last step is the important one. On your own computer, everybody can skip the checks. On GitHub, nobody can.

## Copy this into a new project

```json
{
  "type": "module",
  "scripts": {
    "dev": "node --watch --env-file=.env src/server.js",
    "start": "node src/server.js",
    "format": "prettier --write .",
    "lint": "eslint . --max-warnings 0",
    "check": "prettier --check . && npm run lint && node --test"
  }
}
```

```console
$ npm install --save-dev eslint @eslint/js globals prettier
```

`npm run check` is the only command you have to remember before you push. And GitHub runs exactly the same one, so there are no surprises. ([Topic 28](../../Operations/28-docker-cicd-deployment/) shows how.)

Notice what's **missing**: nodemon and dotenv. For most new projects, Node's own `--watch` and `--env-file` are enough. You should still know both, since you'll find them in nearly every existing project.

## The same four jobs in other languages

| | Restart | `.env` | Find mistakes | Formatting |
|---|---|---|---|---|
| **Node.js** | `node --watch` | `node --env-file=.env` | ESLint | Prettier |
| **Python** | `fastapi dev`, `uvicorn --reload` | `python-dotenv` | Ruff, and mypy for types | `ruff format` |
| **Go** | `air` (not built in) | `godotenv` | **`go vet`** (built in), staticcheck | **`gofmt`** (built in) |
| **Java** | Spring Boot DevTools | `application.properties` | SpotBugs, Error Prone | google-java-format |
| **C#** | **`dotnet watch`** (built in) | `dotnet user-secrets` | analyzers (built in) | **`dotnet format`** (built in) |

Go had the best idea of all. Its formatter came with the language from the beginning, and it has **no settings**. So all Go code in the world looks the same, and nobody discusses it.

---

[← 08. npm](../../npm/) · [Foundations](../README.md) · **Next:** [01. nodemon](./01-nodemon.md) →
