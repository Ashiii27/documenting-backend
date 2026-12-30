# JavaScript Fundamentals

> `19.99 * 100` is `1998.9999999999998`. An empty list is "true". Sorting 10, 9, 1 gives 1, 10, 9. JavaScript isn't broken. It only has opinions.

> **Verification:** every result in these notes was printed by Node.js 26.15. The [examples](./examples/) with `.py` and `.go` were run with Python 3.14 and Go 1.27, and give the same output.

## Notes

| # | Note | The thing courses forget |
|---|---|---|
| 1 | [Variables, types, operators](./01-variables-data-types-operators.md) | never store money as 19.99 |
| 2 | [Functions](./02-functions.md) | why `this` is suddenly `undefined` |
| 3 | [Objects and arrays](./03-objects-and-arrays.md) | your "copy" isn't one |
| 4 | [Array methods](./04-array-methods.md) | a popular line that takes 5 seconds for 4,000 orders |
| 5 | [Template literals](./05-template-literals.md) | the most dangerous string in a backend |
| 6 | [ES6+ features](./06-es6-features.md) | `Map` instead of `{}`, if the names come from strangers |
| 7 | [Error handling](./07-error-handling.md) | what the visitor sees, and what only you see |
| 8 | [JSON](./08-json.md) | what gets lost without any warning |

**New to programming?** Take your time, and read them in order. Two notes a day is plenty. Type the examples into a file and run it with `node test.mjs`.

**You already know another language?** Read the tables and the parts marked ⚠️.

## Five sentences to remember

1. Use `const`. If that doesn't work, `let`. Never `var`.
2. Use `===`. Never `==`.
3. Objects and lists are **shared**, not copied.
4. `??` for missing values, and not `||`.
5. Money in whole cents.

## What we need it for

```mermaid
flowchart LR
  a["text<br/>comes in"] --> b["JSON.parse"] --> c["check it"] --> d["calculate"] --> e["JSON.stringify"] --> f["text<br/>goes out"]
```

That's most of what a backend does with JavaScript, all day long. All eight notes belong to one of these boxes.

---

[← 17. Git and GitHub](../../Foundations/17-git-and-github/) · [JavaScript](../README.md) · **Next:** [01. Variables, types, operators](./01-variables-data-types-operators.md) →
