# 17. Git and GitHub

> Git remembers every version of your project. GitHub is a website that stores a
> copy, so other people and servers can reach it.

You'll use Git every working day, and most courses give it ten minutes: `add`,
`commit`, `push`, done. Then something goes wrong and there's nothing to fall back
on. This topic covers what Git is doing underneath, so the scary moments (a
conflict, a lost commit, a password pushed by accident) have an obvious next step.

> **Verification:** all terminal output in these notes was captured from Git 2.53.0
> in a throwaway repository. Commands that talk to GitHub are shown without output.

## Notes

| # | Note | Answers |
|---|------|---------|
| 01 | [How Git thinks](./01-how-git-thinks.md) | what a commit, a branch and the staging area really are |
| 02 | [Everyday workflow](./02-everyday-workflow.md) | from an idea to a merged pull request |
| 03 | [Undoing mistakes](./03-undoing-mistakes.md) | getting work back, and finding the commit that broke things |
| 04 | [Secrets and `.gitignore`](./04-secrets-and-gitignore.md) | why ignoring a file isn't enough once it's committed |
| 05 | [Working with others](./05-working-with-others.md) | merge, rebase, conflicts and code review |

## Where backend developers use it

- **Deploying.** A push to `main` often starts the pipeline that ships your code.
- **Rolling back.** The version running in production is usually labelled with a
  commit id, so "go back to yesterday" means "deploy that commit".
- **Finding a cause.** "What changed at 14:10?" is a question for `git log`.
- **Knowing why.** `git blame` on a strange line leads to the commit that explains it.

## Practice

Create a repository you don't care about and do each of these on purpose:

1. Lose a commit with `git reset --hard`, then get it back.
2. Cause a merge conflict and resolve it.
3. Commit a fake password, remove it, then find it again in the history.

When the third one works, you'll understand why a leaked password has to be changed,
not just deleted.

---

[← Foundations](../README.md) · **Next:** [01. How Git thinks](./01-how-git-thinks.md) →
