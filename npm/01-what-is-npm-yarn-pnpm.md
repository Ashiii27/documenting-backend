# What is npm / yarn / pnpm

> You need a date as "2 days ago". Somebody has written that already. In fact, forty people have. Which one do you let into your house?

## 1. What is a package?

A folder with code and a `package.json`, which somebody has put on the internet. More than three million of them are at [npmjs.com](https://www.npmjs.com). "npm" is the name of this place, and also of the program that fetches them.

```console
$ npm install express
added 68 packages in 3s
```

You wanted one, and got 68. Express needs other packages, and those need others again:

```mermaid
flowchart LR
  y["your app"] --> e["express"]
  e --> d["debug"] --> m["ms"]
  e --> s["send"] --> m
  e --> o["… 64 more"]
```

`npm ls ms --all` shows you who has brought a package along. It's called a **transitive** dependency: you've never asked for it, but it runs with all the rights of your app.

## 2. Do I need it at all?

Each package saves you work today, and makes some later: updates, security holes, and one day it isn't maintained any more. So first look at what Node can do already:

| Old package | Today built in |
|---|---|
| `axios`, `node-fetch` | `fetch` |
| `uuid` | `crypto.randomUUID()` |
| `dotenv`, `nodemon` | [`--env-file`, `--watch`](../Foundations/09-essential-dev-tools/) |
| `rimraf`, `mkdirp` | `fs.rm`, `fs.mkdir` with `recursive` |
| `lodash` for `cloneDeep`, `groupBy` | `structuredClone`, `Map.groupBy` |

On the other hand, there are things that you should **never** write yourself: passwords, encryption, database drivers, time zones. There, thousands of people have already found the mistakes that you'd still have to make.

## 3. Is it a good one? Two minutes that are worth it

On its page at npmjs.com and on GitHub, look at:

| | Good sign | Bad sign |
|---|---|---|
| **The name** | exactly the one from the official documentation | one letter different |
| Last version | some months ago | five years ago, with 200 open problems |
| Downloads | many, and for years | 40, or a sudden jump |
| Its own dependencies | none, or few | 80 for a small task |
| Who? | several people, or a company | one account, since last week |

The name is in bold for a reason. Attackers publish `expres` or `loadsh` and wait for typing mistakes. This is called **typosquatting**. Newer: names that an AI assistant has invented. Somebody notices which names are often invented, and publishes something under them. So look up a package before you install it, no matter who has recommended it.

## 4. npm, yarn or pnpm?

They all fetch from the same place and read the same `package.json`. The difference is how they put things on your disk.

| | npm | pnpm | yarn |
|---|---|---|---|
| Comes with Node | **yes** | no | no |
| Lock file | `package-lock.json` | `pnpm-lock.yaml` | `yarn.lock` |
| Disk space with many projects | each has its own copy | **shared** | depends on the version |
| Uses undeclared packages | allows it | **refuses** | depends on the version |

What does the last row mean? I installed a package that brings along `tea-helper`. My own `package.json` doesn't mention that one. And still:

```console
$ node phantom.mjs
not in my package.json, but it works: ☕
```

npm puts everything next to each other, so your code can reach it by accident. If the first package throws it out one day, **your** app breaks. pnpm only shows you what you've asked for.

**My advice:** npm to learn. In a team, take what's there already (you can tell by the lock file). For large projects with many parts, look at pnpm. And **never two in the same project**, or you'll have two lock files that say different things.

> If you read somewhere that you should type `corepack enable`: this helper came with Node for some years, but not any more. In Node 26 it's missing. Install pnpm as its [website](https://pnpm.io/installation) says.

## Cheat sheet

```
built in already?             fetch, randomUUID, --watch, --env-file …
exact name from the docs      one wrong letter can be an attack
last version, who, how many dependencies?
npm ls <name> --all           who brought this along?
one tool per project          the lock file tells you which
```

---

[← npm index](./README.md) · **Next:** [02. `package.json`](./02-npm-init-package-json.md) →
