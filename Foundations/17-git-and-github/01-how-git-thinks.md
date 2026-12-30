# 01. How Git Thinks

> Three ideas explain almost everything Git does: a commit is a snapshot, a branch
> is a label, and your changes pass through a waiting area before they are saved.

## The problem Git solves

Without it, projects end up like this:

```
app-final.js
app-final-2.js
app-final-2-WORKING.js
app-final-2-WORKING-dont-touch.js
```

You can't tell what changed, why, or who did it, and two people can't edit the same
file. Git keeps one `app.js` and remembers every version of it.

## A file lives in three places

```
 working directory        staging area            repository
 (files you edit)         (the next commit)       (saved history)

      app.txt  ── git add ──►  app.txt  ── git commit ──►  e36ff20
```

The middle step surprises people, so watch it happen:

```console
$ echo 'price = 10' > app.txt
$ git status --short
?? app.txt                  ← Git sees it but isn't tracking it
$ git add app.txt
$ git status --short
A  app.txt                  ← staged: it will be in the next commit
$ git commit -m "Add price"
[main (root-commit) e36ff20] Add price
 1 file changed, 1 insertion(+)
```

### `git add` copies the file as it is right now

This is the detail that gets skipped. Stage a file, then edit it again:

```console
$ echo 'price = 12' > app.txt
$ git add app.txt
$ echo 'price = 15' > app.txt
$ git status --short
MM app.txt
```

Two `M`s, because there are now two sets of changes. The left column is staged and
the right column is not. If you commit now, the commit contains 12, even though your
file says 15:

```console
$ git commit -m "Raise price to 12"
$ cat app.txt
price = 15
$ git show HEAD:app.txt
price = 12
```

So "I committed it, but the server still has the old code" often means the last edit
was never staged. These two commands show which is which:

| Command | Compares |
|---|---|
| `git diff` | your file with the staging area (what you have *not* staged) |
| `git diff --staged` | the staging area with the last commit (what you're about to commit) |

Make a habit of running `git diff --staged` before every commit. It catches leftover
debug lines, and it catches passwords.

### Why have a staging area at all?

Because real work is messy. You fix a bug, and on the way you correct a typo in
another file. Staging lets you save those as two separate commits. Then, if the bug
fix has to be undone, the typo stays fixed.

## A commit is a snapshot

You can print a commit and see everything inside it:

```console
$ git cat-file -p HEAD
tree 44df84a99b5af29ff17ad08c5795419a4adb565b
author Ada <ada@example.com> 1798634963 +0530
committer Ada <ada@example.com> 1798634963 +0530

Add price
```

A commit holds:

- a **tree**: the full list of files at that moment, not a list of changes
- who made it, and when
- the message
- its **parent**, the commit before it (this is the first commit, so it has none)

The commit's id is calculated from all of that. Change anything, even one letter of
the message, and you get a different id. That's why a commit can't be edited; Git can
only make a new one and forget the old one. Remember this when you reach rebase.

## A branch is a label

People imagine a branch as a copy of the project. It's far smaller than that:

```console
$ cat .git/HEAD
ref: refs/heads/main
$ cat .git/refs/heads/main
e36ff20765d25b6dc43353bc579a9dd2fc4fdd80
```

The branch `main` is a file holding one commit id. `HEAD` is a file saying which
branch you're on. When you commit, Git writes the new id into the branch file.

```
before                         after git commit

e36ff20                        e36ff20 ◄── 4b4eb35
   ▲                                          ▲
  main ◄── HEAD                              main ◄── HEAD
```

This explains a lot:

- **Creating a branch is instant**, however big the project is.
- **Deleting a branch doesn't delete commits.** It removes a label. The commits stay
  for a while, and [note 03](./03-undoing-mistakes.md) shows how to find them.
- **"Detached HEAD"** means `HEAD` points straight at a commit and not at a branch.
  You can look around safely. To keep work you do there, make a branch first:
  `git switch -c my-branch`.

Git may store these labels in other ways as a repository grows, so in scripts use
`git rev-parse main` and don't read the file directly.

## Where you'll see this at work

Many teams tag each build with its commit id, for example `shop-api:e36ff20`. If
errors begin after a release, you compare the two ids:

```bash
git log --oneline 4b4eb35..3a58ddc     # every commit between two releases
git diff 4b4eb35 3a58ddc -- src/       # what changed in the code
```

It works because an id always means exactly the same files.

## Pitfalls

- **Editing after `git add`** and expecting the commit to include the edit. Add again.
- **`git add .` without looking.** Run `git status` first, or you'll commit logs, build
  output and secrets.
- **`git commit -a` skips new files.** It stages changes only in files Git already
  tracks.
- **Empty folders aren't saved.** Git tracks files. People add an empty `.gitkeep`
  file when the folder has to exist.

## Cheat sheet

```
git status --short     left column = staged, right column = not staged
git add <file>         copy the file, as it is now, into the staging area
git diff               not staged yet
git diff --staged      about to be committed
git commit -m "…"      save a snapshot
git show <id>          what a commit changed
git show <id>:<file>   the file as it was in that commit

commit = snapshot + parent + message, can't be edited
branch = a label on one commit
HEAD   = where you are now
```

---

[← 17 index](./README.md) · **Next:** [02. Everyday workflow](./02-everyday-workflow.md) →
