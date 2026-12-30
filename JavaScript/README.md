# JavaScript

> You don't need to know all of JavaScript to build a backend. But you do need to know the twenty things that surprise everybody.

| # | Topic | In one sentence |
|---|---|---|
| 03 | [JavaScript fundamentals](./03-javascript-fundamentals/) | values, functions, lists, errors, JSON |
| 06 | [Asynchronous JavaScript](./06-async-javascript/) | waiting for the database without standing still |

The numbers belong to the whole course ([roadmap](../ROADMAP.md)). Between the two come [04. What is Node.js?](../Foundations/04-nodejs-core/) and [05. Node.js essentials](../Foundations/05-nodejs-essentials/).

## Is it the language, or is it Node?

If something goes wrong, this question saves you a lot of searching:

| The error says | Look here |
|---|---|
| `Cannot read properties of undefined` | the language: [objects](./03-javascript-fundamentals/03-objects-and-arrays.md) |
| `x is not a function` | the language: [functions](./03-javascript-fundamentals/02-functions.md) |
| `Unexpected token '<' … is not valid JSON` | [JSON](./03-javascript-fundamentals/08-json.md). You've received a web page |
| `Promise { <pending> }` | [async](./06-async-javascript/03-async-await.md). An `await` is missing |
| `ECONNREFUSED`, `ENOENT`, `EADDRINUSE` | the world outside: [network](../Foundations/01-how-the-internet-works/), [files](../Foundations/07-builtin-node-modules/02-fs.md), [ports](../Foundations/09-essential-dev-tools/01-nodemon.md) |
| `Cannot find module` | [modules](../Foundations/05-nodejs-essentials/05-es-modules.md), [npm](../npm/) |

## You prefer another language?

Then read [topic 18](../Languages/18-one-api-five-languages/) first. It has the same API in Node.js, Python, Go, Java and C#. In the notes here, look for the tables "in your language". Money, time, text and errors cause the same trouble everywhere, and only the names are different.

---

[← Start page](../README.md) · [Roadmap](../ROADMAP.md) · **Next:** [03. JavaScript fundamentals](./03-javascript-fundamentals/) →
