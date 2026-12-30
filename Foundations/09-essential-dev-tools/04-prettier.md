# Prettier (code formatting)

> "Please put a space here." "We use single quotes." Half of the comments in a review, and not one of them makes the program better.

> **Verification:** all outputs come from Prettier 3.10.3 and Git 2.53.

## 1. What it does

It reads your code, throws your formatting away, and prints it again in its own style:

```js
const x={a:1,b:2,c:[1,2,3]}
function   greet( name ){return `hello ${name}`}
if(x.a==1){console.log(greet('world'))}
```

```js
const x = { a: 1, b: 2, c: [1, 2, 3] };
function greet(name) {
  return `hello ${name}`;
}
if (x.a == 1) {
  console.log(greet("world"));
}
```

The `==` is still there. **Prettier only changes how it looks, never what it does.** For the rest there's [ESLint](./03-eslint.md).

You may not like the style. Nobody likes all of it. That's fine, because it isn't about beautiful code. It's about **never talking about it again**.

## 2. Setting it up

```console
$ npm install --save-dev --save-exact prettier
$ npx prettier --write .          # tidy everything up
$ npx prettier --check .          # only look. For GitHub
```

`--save-exact`, because a new version may format differently. Everybody in the team needs the same one, or two people change the same file back and forth forever.

Then in your editor: install the extension, and switch on **"format on save"**. That's when it gets really good. You type anything, save, and everything jumps into place. If it **doesn't**, you've made a typing mistake.

The settings are few on purpose. A file with this is enough, or none at all:

```json
{ "singleQuote": true, "printWidth": 100 }
```

It must be a file in the project (`.prettierrc.json`), and not a setting in your editor. Otherwise it's only true for you. Prettier also respects an [`.editorconfig`](https://editorconfig.org), which other editors and languages understand too.

| `--check` says | Exit code | |
|---|---|---|
| `All matched files use Prettier code style!` | 0 | |
| `[warn] ugly.js` | 1 | run `--write` |
| `[error] broken.js: SyntaxError` | 2 | your code is broken, not its formatting |

And a `.prettierignore` for files that aren't written by people: `dist/`, `coverage/`.

## 3. It shows you hidden mistakes

Many people write JavaScript without semicolons. That works, except when a line begins with `[` or `(`:

```js
const total = 5
[1, 2].forEach((n) => console.log(n))
```

This looks like two lines. Prettier turns it into:

```js
const total = (5)[(1, 2)].forEach((n) => console.log(n));
```

Now you see what JavaScript **really** understands: one line! And it fails with `Cannot read properties of undefined (reading 'forEach')`. If Prettier does something strange to your code, don't be annoyed. Look closer.

## 4. An existing project: do it in one go

The first `--write` in an old project changes hundreds of files. Some rules for that day:

1. **One commit with only the formatting.** Never mixed with real changes, because nobody could find those in there.
2. On a quiet day. Every open branch will have [conflicts](../17-git-and-github/).
3. Afterwards, `git blame` says that **you** wrote every line. You can prevent that:

```console
$ git rev-parse HEAD >> .git-blame-ignore-revs
$ git config blame.ignoreRevsFile .git-blame-ignore-revs
```

I tried it in a small repository. Before, both lines belonged to the commit "format everything". Afterwards, Git showed the original one again. GitHub reads this file by itself, if it has exactly this name.

## 5. Automatically before each commit (For later)

Git can run a program before a commit, and refuse if it fails. Nothing to install:

```bash
#!/bin/sh
# .githooks/pre-commit   (chmod +x)
npm run check
```

```console
$ git config core.hooksPath .githooks
```

Everybody has to run that last line once. (The packages `husky` and `lint-staged` do it automatically, and only look at the changed files. That's faster in large projects.)

A hook is a **convenience**, and not a protection. `git commit --no-verify` skips it. What counts is the check on GitHub. And keep it below a few seconds, or people will do exactly that.

## 6. In other languages

| Language | Tool | |
|---|---|---|
| Go | `gofmt -w .` | built in, no settings. `gofmt -l .` lists files that aren't tidy |
| Python | `ruff format` | hardly any settings. `--diff` shows what it would do |
| Java | google-java-format, Spotless | |
| C# | `dotnet format` | built in, follows `.editorconfig` |

Prettier itself also takes care of JSON, YAML, CSS, HTML and Markdown.

## Things people get wrong

| Mistake | Better |
|---|---|
| Prettier in the editor, but no `--check` on GitHub | then it's only a wish |
| ESLint rules for spaces and quotes | they argue with Prettier. Leave them out. ESLint's `recommended` has none |
| A long discussion about settings | take the defaults. That was the idea |
| Files with different line endings (Windows) | a file `.gitattributes` with `* text=auto` |

## Cheat sheet

```
npx prettier --write .        change
npx prettier --check .        only look: 0 fine, 1 untidy, 2 broken code
.prettierrc.json              few settings, in the project
"format on save"              in your editor
.git-blame-ignore-revs        for the big first commit
core.hooksPath                checks before each commit. Can be skipped!
```

## Practice

Your colleague's pull request has 40 changed files, but only one real change. What happened, and what do you suggest?

<details>
<summary>Answer</summary>

Their editor formats with other settings, or with another version of Prettier. Suggest three things: the settings and the exact version belong to the project, `prettier --check` belongs to the checks on GitHub, and the formatting of the 39 other files goes into its own pull request. Until then, `?w=1` at the end of the address on GitHub hides changes that are only spaces.

</details>

---

[← 03. ESLint](./03-eslint.md) · [09 index](./README.md) · **Next topic:** [10. Routing](../../Express/10-routing/) →
