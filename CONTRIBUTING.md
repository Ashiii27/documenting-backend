# Contributing

Corrections, clearer explanations and examples in more languages are all welcome.

## What a note should contain

1. **The problem first.** Show what goes wrong without this thing, then introduce it.
2. **Code that runs.** Keep it small enough to type out by hand.
3. **Real output.** Paste what the program printed, not what you expect it to print.
4. **Where it is used.** Name a real situation: a checkout, a login, a news feed.
5. **Pitfalls.** The mistakes people make, with the symptom they will see.
6. **A cheat sheet** at the end for people coming back later.

## Say what you ran

Every note states what was executed and on which version. If you could not run
something, say so in the note. An honest "not run" is more useful to a reader than
output that was guessed.

## Other languages

The main path uses Node.js. When an idea is not specific to Node, show it in
Python, Go, Java or C# as well. Write each version the way someone who uses that
language would write it; do not translate the JavaScript line by line.

## Files and numbering

- One folder per topic, with a `README.md` as its index and one file per sub-topic.
- Topic numbers are permanent. Give a new topic the next free number and place it
  in the right stage of [ROADMAP.md](./ROADMAP.md).
- Don't rename or move existing folders, because other notes link to them.

## Diagrams

- **Boxes, arrows and conversations:** write them as [Mermaid](https://mermaid.js.org/) in a
  ` ```mermaid ` block. GitHub draws it, in light and dark mode. Look at the preview before you
  push, since a small typing mistake shows an error box in place of the picture.
- **Keep it small.** Seven boxes explain more than twenty. If it gets wide, the text shrinks.
- **Charts with numbers** come from `node scripts/draw_charts.mjs`, which uses the same numbers as
  the examples. Change the script and run it again; don't edit the images by hand.

## The website

The [website](https://ashiii27.github.io/learn-backend-development/) is built from these same files, so there's
nothing extra to do. To look at it on your computer first, see [`website/`](./website/).

## Before you push

```bash
python3 scripts/check_docs.py
```

It finds broken links, headings that no longer exist, unclosed code blocks, and
notes that nothing links to. It needs only Python 3 and Git.

## License

By contributing, you agree that your code is shared under the [MIT license](./LICENSE) and your
writing under [CC BY 4.0](./LICENSE-CC-BY-4.0.txt), like the rest of the repository.
