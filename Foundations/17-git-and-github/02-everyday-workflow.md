# 02. Everyday Workflow

> Branch, commit, push, ask for review, merge. The commands are easy. Making changes
> that other people can review quickly is the real skill.

> **Verification:** the commands here are standard Git. The ones that talk to GitHub
> are shown without output because they depend on your account.

## One-time setup

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
git config --global init.defaultBranch main
git config --global pull.ff only
```

Two things worth knowing here:

- **Your email becomes public** in every commit you push to a public repository.
  GitHub can give you a private `noreply` address: Settings → Emails.
- **`pull.ff only`** makes `git pull` stop and tell you when your branch and the
  server's have both moved, so it never creates a merge commit you didn't ask for.

## The loop

Say you're adding an endpoint that cancels an order.

```bash
# 1. Start from the latest main
git switch main
git pull

# 2. Make a branch named after the work
git switch -c cancel-order

# 3. Work, and commit each finished step
git add src/orders/cancel.js
git commit -m "Add order cancellation rules"
git add src/orders/routes.js tests/cancel.test.js
git commit -m "Expose POST /orders/:id/cancel"

# 4. Send the branch to GitHub (-u is only needed the first time)
git push -u origin cancel-order

# 5. Open a pull request on the website, or with GitHub's CLI
gh pr create
```

After it's merged:

```bash
git switch main
git pull
git branch -d cancel-order     # -d refuses if the work isn't merged yet
```

If the team squash-merges, `-d` may refuse even though the work is in `main`, because
the squashed commit has a new id. Check that the pull request says "Merged", then use
`-D`.

## Commit messages people can use

Someone will read your message at 3 a.m. while production is down. Help them.

| Weak | Useful |
|---|---|
| `fix` | `Fix double refund when a cancel request is retried` |
| `updates` | `Limit login attempts to 5 per minute` |
| `changed timeout` | `Raise payment timeout to 10s; provider's p99 is 7s` |

- **First line:** what the commit does, in about 50 to 70 characters, written like an
  instruction ("Fix", "Add", "Remove").
- **Body, after a blank line:** *why*. The code already shows what changed. It can't
  show that you tried the obvious solution and it failed.

```
Reserve stock before charging the card

Charging first meant a customer could pay for an item that had
just sold out, and we had to refund them by hand.
```

Some teams use prefixes such as `feat:`, `fix:` and `docs:`
([Conventional Commits](https://www.conventionalcommits.org/)), which lets tools write
the changelog. Follow whatever the project already does.

## Small commits, small pull requests

A 60-line pull request gets a careful review. A 2,000-line one gets "looks good to
me". To keep them small:

- **Separate moving code from changing it.** If you rename a file and edit it at once,
  the reviewer can't see the edit.
- **Send the database change first**, in its own pull request. That also makes the
  release safer.
- **Stage part of a file** with `git add -p`. Git shows each change and asks whether to
  include it.

## What to write in a pull request

```
What:  Adds POST /orders/:id/cancel.
Why:   Support handles about 40 cancellations a day by hand.
How:   Only orders that haven't shipped can be cancelled. Repeating the
       request is safe: it returns the same result and refunds once.
Test:  npm test, plus cancelled an order locally and checked the refund row.
Risk:  Adds a column. The old code ignores it, so rolling back is safe.
```

"Risk" is the line juniors leave out and seniors look for.

## How teams organise branches

| Style | How it works | Where you'll meet it |
|---|---|---|
| **GitHub Flow** | short branches off `main`, merged through pull requests | most web teams |
| **Trunk-based** | everyone merges to `main` at least daily, hiding unfinished work behind feature flags | teams that deploy many times a day |
| **Git Flow** | long-lived `develop` and `release` branches | products with numbered releases, such as mobile apps or installed software |

If you get to choose, use GitHub Flow. The longer a branch lives, the more it
conflicts.

## Pitfalls

- **Working on `main` by accident.** Nothing is lost. `git switch -c my-branch` takes
  your uncommitted changes with you.
- **A branch that lives for weeks.** Merge or rebase from `main` every day or two, or
  split the work.
- **Committing generated files** such as `node_modules` or `dist`. See
  [note 04](./04-secrets-and-gitignore.md).
- **Mixing formatting with logic.** Reformat in a separate commit.

## Cheat sheet

```
git switch main && git pull        start fresh
git switch -c <branch>             new branch
git add -p                         choose what to stage
git diff --staged                  review yourself first
git commit                         opens an editor, so you can write the why
git push -u origin <branch>        first push
git push                           later pushes
git branch -d <branch>             tidy up after the merge
```

---

[← 01. How Git thinks](./01-how-git-thinks.md) · [17 index](./README.md) · **Next:** [03. Undoing mistakes](./03-undoing-mistakes.md) →
