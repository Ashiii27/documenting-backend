# 05. Secrets and Dependencies

> Most of the code you run was written by strangers, and it has access to everything your app does.

> **Verification:** this note is about practices and tools. The commands are standard and weren't run here.

## Where secrets should live

| Place | Good enough for |
|---|---|
| In the code | nothing |
| `.env`, ignored by Git | your own machine |
| Environment variables set by the platform | small and medium apps |
| A secret manager (AWS Secrets Manager, Vault, Doppler…) | teams, and anything with rules to follow |
| **No secret at all** | the best option, when you can get it |

That last row is real. On AWS, Google Cloud and Azure, a server can have an **identity**, and the cloud gives it short-lived keys
by itself. GitHub Actions can get into your cloud the same way (search for "OIDC"). A key that doesn't exist can't leak.

If a secret has already been committed, see [secrets and .gitignore](../../Foundations/17-git-and-github/04-secrets-and-gitignore.md).
The short version: replace it first.

## Ways secrets escape

- **Logs.** `console.log(req.headers)` writes down everyone's tokens. Give your logger a list of fields to hide.
- **Error reports** that include every environment variable.
- **Frontend builds.** Anything named `VITE_…` or `NEXT_PUBLIC_…` is sent to every visitor.
- **Docker images.** A file you copied and later deleted is still in an earlier layer.
- **The command line.** Other users on the machine can see the arguments of running programs.
- **Addresses.** `?api_key=…` ends up in logs and browser history. Use a header.

### Being able to change them

Can you replace your database password today without going down? If not, you'll hesitate on the day it matters. The method is the
same everywhere: **allow two at once**, switch everything to the new one, then remove the old.

## Dependencies

Install one package and you may get a hundred. Each can run code on your machine, in your build and in production.

What goes wrong:

- **Known holes.** In 2021, Log4Shell let attackers take over Java servers just by getting them to log a piece of text. Teams spent
  weeks finding out **where they used it**.
- **A popular package is taken over.** Its author's account is stolen, and the next version steals keys.
- **Lookalike names.** One typing mistake installs somebody else's package.
- **Names suggested by AI tools that don't exist**, until an attacker registers them.

### Habits that help

1. **Commit the lock file, and use it.** `npm ci`, `uv sync --locked`, and `go.sum` all install exactly what you tested.
2. **Update often, in small steps.** Dependabot or Renovate opens the pull requests. A yearly update is a project, and a weekly one is
   a coffee break.
3. **Don't update on the first day.** Most hijacked versions are caught within days. Renovate and pnpm can both wait a set time before
   accepting a new release.
4. **Check for known holes in CI:** `npm audit`, `pip-audit`, `govulncheck`, `dotnet list package --vulnerable`, or OWASP
   Dependency-Check for Java.
5. **Read the result before panicking.** A hole in a tool that only runs on your laptop isn't the same as one in your web server.
   `govulncheck` even tells you whether you call the affected part.
6. **Block install scripts** unless you need them. Some package managers now do this by default.
7. **Ask if you need it.** Ten lines of your own can be better than a package with thirty dependencies of its own.

Before you add one, look at when it was last updated, how many people maintain it, what it depends on, and whether you've spelled the name
correctly.

## Your build is a target too

Whoever controls your CI controls production. So:

- Give each job only the permissions it needs.
- Pin third-party GitHub Actions to a full commit id. A tag such as `@v4` can be moved to different code.
- Be careful with pull requests from strangers. Their code shouldn't run where your secrets are.
- Scan your Docker images, and rebuild them regularly. Updates to the base image only arrive when you rebuild.

## Pitfalls

- **The same secret in test and production.**
- **A shared password in a chat message** that hundreds of people can search.
- **Someone leaves, and nobody knows which keys they had.** Keep a list.
- **`npm audit fix --force`** without reading. It can jump whole major versions.

## Cheat sheet

```
best secret            none: give the server an identity instead
rotate                 two valid at once → switch → remove the old
never                  in code, logs, URLs, frontend builds or image layers
install                from the lock file
update                 weekly and small, a few days after release
CI                     least permission · pinned actions · no secrets for strangers' code
```

---

[← 04. Limits and abuse](./04-limits-and-abuse.md) · [20 index](./README.md) · **Next:** [06. Thinking like an attacker](./06-thinking-like-an-attacker.md) →
