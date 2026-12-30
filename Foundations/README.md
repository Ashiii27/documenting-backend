# Foundations

Notes on the fundamentals every backend engineer should know cold. These are the
"layer zero" topics — nothing here is framework-specific, and everything here is
something you'll be asked about in an interview or debug at 2 AM.

## Index

| # | Topic | Notes |
|---|-------|-------|
| 01 | How the Internet Works | [01-how-the-internet-works/](./01-how-the-internet-works/) |
| 02 | Terminal / Command Line Basics | [02-terminal-command-line-basics/](./02-terminal-command-line-basics/) |
| 04 | What is Node.js? | [04-nodejs-core/](./04-nodejs-core/) |
| 05 | Node.js Essentials | [05-nodejs-essentials/](./05-nodejs-essentials/) |
| 07 | Built-in Node Modules | [07-builtin-node-modules/](./07-builtin-node-modules/) |
| 09 | Essential Dev Tools | [09-essential-dev-tools/](./09-essential-dev-tools/) |
| 17 | Git and GitHub (read this early, after 02) | [17-git-and-github/](./17-git-and-github/) |

Topics 03 (JavaScript Fundamentals) and 06 (Asynchronous JavaScript) live in
[JavaScript/](../JavaScript/) instead — they're about the language itself, not the
network, the shell, or the Node runtime. Topic 08 (npm) has its own top-level
folder at [npm/](../npm/), and topic 10 (Routing with Express) lives in
[Express/](../Express/) since this folder is deliberately framework-free. Numbers
follow the master curriculum outline, which is why there are gaps here.

## How to read these notes

Each topic folder has its own `README.md` acting as an index, plus one file per
sub-topic. Files are numbered so the reading order is alphabetical in a file
browser.

Notation used throughout:

- `→` means "flows to" / "causes".
- `[brackets]` in a diagram are a note about what the component owns.
- Code blocks with `$` are commands you can run locally to see the thing
  yourself. Run them. Reading about DNS is not the same as watching `dig` answer.
