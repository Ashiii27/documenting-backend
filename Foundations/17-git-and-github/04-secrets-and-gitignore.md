# 04. Secrets and `.gitignore`

> `.gitignore` stops a file from being added. It does nothing about a file that is
> already in the history, and that is how most passwords leak.

> **Verification:** the transcript below was captured from Git 2.53.0.

## The mistake, step by step

A beginner commits everything, including `.env`, then learns that secrets shouldn't be
in Git and adds it to `.gitignore`:

```console
$ git add .
$ git commit -m "First version"            # .env goes in, with a real password
$ echo '.env' > .gitignore
$ git add .gitignore
$ git commit -m "Ignore .env"
```

It looks fixed. Now change the password in the file:

```console
$ git status --short
 M .env
```

Git is still tracking it. **Ignore rules only apply to files Git isn't tracking yet.**
To stop tracking it and keep your local copy:

```console
$ git rm --cached .env
rm '.env'
$ git commit -m "Stop tracking .env"
$ git ls-files
.gitignore
app.txt
```

The file is out of the project. The password isn't:

```console
$ git log --oneline -- .env
90bf340 Stop tracking .env
9afccb5 First version
$ git show HEAD~2:.env
DB_PASSWORD=hunter2
```

Anyone who can clone the repository can run that last command.

## If you pushed a secret

Do these in order. The first step is the one that protects you.

1. **Replace the secret now.** Create a new key and turn off the old one. Bots watch
   public repositories and can find a key within minutes, so treat it as stolen even
   if you deleted it quickly.
2. **Check whether it was used.** Look at the provider's access logs and billing page.
3. **Stop tracking the file** with `git rm --cached`, and add it to `.gitignore`.
4. **Clean the history if you need to**, using
   [`git filter-repo`](https://github.com/newren/git-filter-repo). This changes every
   later commit id, so agree on it with your team first. Copies can survive in forks
   and in other people's clones, which is why this step can never replace step 1.

## The setup that prevents it

Before the first commit in any project:

```bash
echo '.env' >> .gitignore
```

Then commit a template with no real values, so a new teammate knows what to fill in:

```bash
# .env.example — copy to .env and fill in
DATABASE_URL=postgresql://user:password@localhost:5432/shop
PAYMENT_API_KEY=
```

In production, secrets don't come from a file in the repository at all. The platform
passes them in as environment variables, or the app reads them from a secret manager
such as AWS Secrets Manager or HashiCorp Vault.

Two safety nets worth having:

- **GitHub push protection** can block a push that contains a recognised kind of key.
  Look under the repository's security settings.
- **A pre-commit scanner** such as [gitleaks](https://github.com/gitleaks/gitleaks)
  checks on your machine, before anything leaves it.

## What else to ignore

The rule: **if a command can recreate it, don't commit it.**

| Language | Ignore | Commit |
|---|---|---|
| Node.js | `node_modules/`, `dist/`, `coverage/` | `package-lock.json` |
| Python | `.venv/`, `__pycache__/`, `.pytest_cache/` | `uv.lock` or pinned requirements |
| Go | compiled binaries | `go.sum` |
| Java | `target/`, `build/`, `.gradle/` | the Maven or Gradle wrapper |
| C# | `bin/`, `obj/` | `packages.lock.json`, if you use one |
| Any | `.env`, `*.log`, `.DS_Store` | `.env.example` |

Lock files surprise people. Commit them: they're what makes the server install the
same versions you tested. See [package-lock.json](../../npm/07-package-lock-json.md).

## How the patterns work

```gitignore
*.log            # any .log file, in any folder
/build           # only the build at the top of the repo
build/           # any folder called build
!keep.log        # an exception to an earlier rule
docs/**/*.tmp    # .tmp files anywhere under docs
```

An exception can't rescue a file inside an ignored folder, because Git never looks in
there. Ignore the contents (`logs/*`) and not the folder (`logs/`) if you want to keep
one file.

## "Why won't Git add my file?"

Ask it:

```bash
git check-ignore -v path/to/file
```

It prints the exact rule and the file that rule came from. That last part matters,
because rules can live in three places:

1. `.gitignore` in the project, shared with everyone
2. `.git/info/exclude`, for this clone only
3. a global file for your user, by default `~/.config/git/ignore`

The third one catches people out. If your global file ignores `.env`, you're protected
and your teammates aren't, and nothing in the project tells you so. Always put
important rules in the project's own `.gitignore`.

If `check-ignore` prints nothing for a file you're sure is listed, the file is probably
already tracked. That's the mistake at the top of this note.

## Pitfalls

- **Deleting the secret in a new commit** and calling it fixed. The old commit is still
  there.
- **Trusting a private repository.** People leave, laptops get stolen, and repositories
  are made public years later.
- **Secrets in other files.** Test data, screenshots, `docker-compose.yml` and CI logs
  leak keys as easily as `.env` does.
- **Reusing one key everywhere.** With separate keys per environment, a leaked test key
  can't touch production.

## Cheat sheet

```
.gitignore works only on files Git isn't tracking yet

git rm --cached <file>          stop tracking, keep the local copy
git check-ignore -v <file>      which rule ignores this?
git log --oneline -- <file>     was it ever committed?

leaked?   1 replace the key   2 check for use   3 untrack   4 clean the history
```

---

[← 03. Undoing mistakes](./03-undoing-mistakes.md) · [17 index](./README.md) · **Next:** [05. Working with others](./05-working-with-others.md) →
