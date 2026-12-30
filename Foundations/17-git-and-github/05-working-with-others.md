# 05. Working With Others

> Conflicts are normal, rebase is safe if you follow one rule, and code review is where
> most of the learning on a team happens.

> **Verification:** the conflict, merge and rebase output below was captured from Git
> 2.53.0.

## What a conflict is

Two branches changed the same lines, and Git won't guess which one you want:

```console
$ git merge discount
Auto-merging app.txt
CONFLICT (content): Merge conflict in app.txt
Automatic merge failed; fix conflicts and then commit the result.
$ cat app.txt
<<<<<<< HEAD
price = 20
=======
price = 8
>>>>>>> discount
```

Everything above `=======` comes from the branch you're on. Everything below comes from
the branch you're merging in.

To resolve it:

1. Open the file and make it **correct**. That may be one side, the other, or something
   new. Here the right answer could be `price = 16`: the new price with the discount
   applied.
2. Delete the three marker lines.
3. Run the tests. A file with no markers can still be wrong.
4. Stage and commit:

```console
$ git add app.txt
$ git commit --no-edit
[main 766ecf1] Merge branch 'discount'
```

If you get lost, `git merge --abort` puts everything back as it was before the merge.

### The conflict Git can't see

You rename `getUser` to `findUser`. A teammate adds a new call to `getUser` in another
file. Different lines and different files, so Git merges it happily, and the app crashes.
This is why tests should run on the merged result, not only on each branch.

## Merge or rebase?

Both bring two lines of work together. They leave a different history.

`A` and `B` are on `main`, and `X` is your work. The green commit is the new one:

```mermaid
flowchart LR
  subgraph merge["Merge: both lines stay, and a new commit joins them"]
    direction LR
    a1((A)) --> b1((B)) --> m1((M))
    a1 --> x1((X)) --> m1
  end
  subgraph rebase["Rebase: your commit is made again, on top"]
    direction LR
    a2((A)) --> b2((B)) --> x2(("X′"))
  end
  merge ~~~ rebase
  class m1,x2 good
  classDef good fill:#dff3e4,stroke:#2e7d4f,color:#123d25
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

**Merge** keeps what happened and adds a commit that joins the two:

```console
$ git log --oneline --graph
*   766ecf1 Merge branch 'discount'
|\
| * ec89534 Discount
* | 71a870e Premium price
|/
* 90bf340 Stop tracking .env
```

**Rebase** replays your commits on top of the other branch, as if you had started from
there. Watch the id of the same commit:

```console
$ git log --oneline -2             # before
88034e3 Add a
742e3d6 Revert "Raise price to 15"
$ git rebase main
$ git log --oneline -2             # after
75bfaca Add a
7fae6dd Ignore .env
```

`88034e3` became `75bfaca`. The change is the same but its parent isn't, so it's a new
commit. That leads to the one rule:

> **Don't rebase commits that other people are building on.** They still have the old
> ones, and the two histories no longer match.

| Situation | Use |
|---|---|
| Updating your own branch with the latest `main` | rebase (tidy), or merge (simpler) |
| Putting a finished branch into `main` | the pull request button |
| A branch several people push to | merge |

After rebasing a branch you had already pushed, the server refuses a normal push. Use:

```bash
git push --force-with-lease
```

Plain `--force` overwrites whatever is there, including a teammate's commit you never
saw. `--force-with-lease` refuses if the branch has moved since you last fetched it.

## The three merge buttons on GitHub

| Button | Result in `main` | Good when |
|---|---|---|
| Create a merge commit | every commit, plus a joining commit | the individual commits matter |
| Squash and merge | one commit per pull request | commits are "wip", "fix", "fix again" |
| Rebase and merge | every commit, in a straight line | each commit is clean and works on its own |

## Protecting `main`

On a team, nobody should be able to break `main` with one command. In the repository's
settings you can require a pull request, passing tests and an approval, and block force
pushes. Turn it on for your own projects too; it's good practice, and employers do look
at how a repository is run.

## Code review

**When your code is reviewed**

- Read your own diff first. You'll find the leftover `console.log`.
- A question means the code wasn't clear. Improve the code or add a comment, because
  the next reader will have the same question.
- Comments are about the code, not about you.

**When you review someone else's**, look in this order:

1. **Is it correct?** What if the input is empty, huge, or sent twice?
2. **Is it safe?** Can one user reach another user's data?
3. **What if it fails halfway?** The card was charged and saving the order failed. Then
   what?
4. **Can it be rolled back?**
5. **Is it readable?**
6. Leave style to the formatter.

Say how much each comment matters: "Blocking: this can charge twice" or "Optional: I'd
rename this". Without that, the author has to guess.

## Pitfalls

- **Taking "ours" or "theirs" for a whole file** to make a conflict go away. That
  silently deletes someone's work.
- **`ours` and `theirs` swap during a rebase.** Your commits are the ones being
  replayed, so your work is "theirs". Read the contents, not the label.
- **Committing the markers.** Search for `<<<<<<<` before you commit.
- **Plain `--force` on a shared branch.**

## Cheat sheet

```
git merge <branch>               join, keeping history as it happened
git merge --abort                never mind
git rebase main                  replay my commits on the latest main
git rebase --continue / --abort  after fixing a conflict / give up
git push --force-with-lease      after rebasing my own branch
git blame <file>                 which commit last changed each line

never rebase what others are building on
```

---

[← 04. Secrets and .gitignore](./04-secrets-and-gitignore.md) · [17 index](./README.md)
