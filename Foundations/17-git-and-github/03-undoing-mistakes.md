# 03. Undoing Mistakes

> If you committed it, you can almost certainly get it back. If you didn't, you might
> not. That one difference decides how careful you need to be.

> **Verification:** all output below was captured from Git 2.53.0.

## Find your situation

| What happened | Command | Can it lose work? |
|---|---|---|
| Edited a file and want the old version | `git restore <file>` | **Yes.** The edit is gone for good |
| Staged a file by accident | `git restore --staged <file>` | No |
| Typo in the last commit message, not pushed | `git commit --amend` | No |
| Committed too early, not pushed | `git reset --soft HEAD~1` | No, changes stay staged |
| Want the last commit and its changes gone, not pushed | `git reset --hard HEAD~1` | **Yes**, uncommitted edits go too |
| The bad commit is already pushed | `git revert <id>` | No |
| "I deleted my commits!" | `git reflog` | This is the rescue |
| Need to switch tasks with half-done work | `git stash` | No |

## Getting lost commits back

`reset --hard` looks like it destroys commits. It only moves the branch label:

```console
$ git log --oneline
3a58ddc Raise price to 15
4b4eb35 Raise price to 12
e36ff20 Add price
$ git reset --hard HEAD~2
HEAD is now at e36ff20 Add price
$ git log --oneline
e36ff20 Add price
```

Two commits have vanished from the log. Git also keeps a diary of everywhere `HEAD` has
been, called the **reflog**:

```console
$ git reflog
e36ff20 HEAD@{0}: reset: moving to HEAD~2
3a58ddc HEAD@{1}: commit: Raise price to 15
4b4eb35 HEAD@{2}: commit: Raise price to 12
e36ff20 HEAD@{3}: commit (initial): Add price
$ git reset --hard HEAD@{1}
HEAD is now at 3a58ddc Raise price to 15
$ git log --oneline
3a58ddc Raise price to 15
4b4eb35 Raise price to 12
e36ff20 Add price
```

Everything is back. Two limits to know about:

- The reflog exists **only on your machine**. A fresh clone doesn't have it.
- Lost commits are cleaned up eventually, by default after 30 days or more.

The lesson: **commit early and often**, even with an ugly message on your own branch. You
can tidy commits up later, but you can't recover something Git never saw.

## Undoing something you already pushed

Other people have that commit now, so don't remove it. Add a new commit that does the
opposite:

```console
$ git revert --no-edit HEAD
[main 742e3d6] Revert "Raise price to 15"
$ git log --oneline
742e3d6 Revert "Raise price to 15"
3a58ddc Raise price to 15
4b4eb35 Raise price to 12
e36ff20 Add price
$ cat app.txt
price = 12
```

The history still shows what happened, which helps whoever investigates later.

### Reverting code doesn't revert data

Suppose the release you're undoing also deleted a database column, or sent 10,000 emails.
`git revert` brings the code back and nothing else. Before reverting in production, ask
what the bad version **did** while it was running, not only what it changed in the code.

### Reverting a merge has a trap

`git revert -m 1 <merge-id>` undoes a merged branch. If you later fix that branch and
merge it again, Git sees the original commits as already merged and leaves them out. You
have to revert the revert first.

## Fixing the last commit

```console
$ git commit --amend -m "Change 16, better message"
$ git reflog -2
553c6aa HEAD@{0}: commit (amend): Change 16, better message
a833266 HEAD@{1}: reset: moving to HEAD
```

The id changed from `a833266` to `553c6aa`. As [note 01](./01-how-git-thinks.md) explains,
"editing" a commit really creates a new one. So amend freely before you push, and avoid it
after someone else has your commit.

Forgot a file? Stage it, then run `git commit --amend --no-edit`.

## Putting work aside

```console
$ git stash push -m "half-done idea"
Saved working directory and index state On main: half-done idea
$ git stash list
stash@{0}: On main: half-done idea
$ git stash pop
```

By default a stash leaves out **new files Git isn't tracking**. Add `-u` to include them.
For anything longer than an hour, a branch with a "wip" commit is safer, because stashes
are easy to forget and are never pushed.

## Finding the commit that broke something

It worked last week, it's broken today, and there are 200 commits in between. Checking
them one by one could take 200 tries. `git bisect` halves the range each time, so it
takes about 8.

Here a check passes until change 11 breaks it, somewhere among 16 commits:

```console
$ git bisect start HEAD HEAD~15        # bad commit, then a good one
Bisecting: 7 revisions left to test after this (roughly 3 steps)
[2f0b7b5e…] Change 8
$ git bisect run grep -qx ok result    # the test: exit 0 = good, 1 = bad
Bisecting: 3 revisions left to test after this (roughly 2 steps)
[0193bed4…] Change 12
Bisecting: 1 revision left to test after this (roughly 1 step)
[619e4241…] Change 10
Bisecting: 0 revisions left to test after this (roughly 0 steps)
[db32c410…] Change 11
db32c4104e8a2f31b8cd90992a51109204cf3f08 is the first bad commit
    Change 11
$ git bisect reset
```

In a real project the test would be something like `npm test -- orders` or
`go test ./orders`. You can also do it by hand: try the app, type `git bisect good` or
`git bisect bad`, and repeat.

### A wrong test gives a confident wrong answer

The first version of this example used `grep -q ok` as its test. Git reported that
**change 16** was the first bad commit, which is wrong by five commits.

The broken commits contain the word `broken`, and "br**ok**en" contains "ok". So the test
passed on every commit that failed. Adding `-x`, which matches the whole line, fixed it.

Before you trust a bisect, run your test on one commit you know is good and one you know
is bad, and check that it tells them apart. The same goes for every automated test you'll
ever write.

## Pitfalls

- **`git restore .` or `git checkout .` with uncommitted work.** There's no undo.
- **`git clean -fd`** deletes untracked files for good. Run `git clean -nd` first to see
  what it would remove.
- **`reset --hard` on a branch you've pushed**, then a forced push. Use `revert`.
- **Panicking and deleting the folder.** The rescue is in the hidden `.git` folder. Copy
  the whole project before you experiment.

## Cheat sheet

```
git restore <file>              throw away an edit (can't be undone)
git restore --staged <file>     unstage
git commit --amend              fix the last commit, before pushing
git reset --soft HEAD~1         undo the commit, keep the changes
git revert <id>                 undo a pushed commit
git reflog                      everywhere HEAD has been
git reset --hard HEAD@{n}       go back to one of those places
git stash push -u -m "…"        put work aside, new files included
git bisect start <bad> <good>   then: git bisect run <test command>
```

---

[← 02. Everyday workflow](./02-everyday-workflow.md) · [17 index](./README.md) · **Next:** [04. Secrets and .gitignore](./04-secrets-and-gitignore.md) →
