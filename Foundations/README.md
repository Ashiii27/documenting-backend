# Foundations

> What happens when you press Enter? Where does your program run? How do you undo a mistake? The things everybody expects you to know, and nobody explains.

You don't need anything for this part except a computer. No framework, no database.

## Topics

Read them in this order. The numbers are only names ([why they jump](../ROADMAP.md)).

| # | Topic | Afterwards you can |
|---|---|---|
| 01 | [How the internet works](./01-how-the-internet-works/) | explain what happens between a click and the answer |
| 02 | [The terminal](./02-terminal-command-line-basics/) | find, move and search without a mouse, also on a server |
| 17 | [Git and GitHub](./17-git-and-github/) | work with others, and get back what you've lost |
| | [03. JavaScript](../JavaScript/03-javascript-fundamentals/) | *(in its own folder)* |
| 04 | [What is Node.js?](./04-nodejs-core/) | say why one slow line stops everybody |
| 05 | [Node.js essentials](./05-nodejs-essentials/) | split a program into files, and give it settings |
| | [06. Waiting for things: async](../JavaScript/06-async-javascript/) | *(in its own folder)* |
| 07 | [Built-in modules](./07-builtin-node-modules/) | read files and build a small web server without a package |
| | [08. npm](../npm/) | *(in its own folder)* |
| 09 | [Tools for every day](./09-essential-dev-tools/) | let the computer find your typing mistakes |

```mermaid
flowchart LR
  a["01, 02, 17<br/>workplace"] --> b["03<br/>language"] --> c["04, 05<br/>Node.js"] --> d["06, 07<br/>waiting, files"] --> e["08, 09<br/>tools"] --> f["Express<br/>first API"]
```

**You work with Python, Go, Java or C#?** 01, 02 and 17 are the same for everybody. In 04 to 09, look for the tables "in other languages", and read the ideas, not the commands. What a blocked server is, or why you check settings at the start, is true everywhere.

## How the notes work

- They begin with a **problem**. If you've never had it, read on anyway. You will.
- Parts marked **(For later)** are for your second visit.
- A box **"Verification"** at the top says what was really run. Outputs are copied, not invented.
- `$` at the beginning of a line means: type this into your terminal, without the `$`.
- Most notes end with a **cheat sheet** and an exercise. Try the exercise before you open the answer.

Type the examples yourself instead of copying them. It feels slow. It's how it stays in your head.

---

[← Start page](../README.md) · [Roadmap](../ROADMAP.md) · **Next:** [01. How the internet works](./01-how-the-internet-works/) →
