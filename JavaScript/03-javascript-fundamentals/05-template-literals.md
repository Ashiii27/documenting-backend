# Template Literals

> Putting text together is the easiest thing in the world. It's also how most of the famous break-ins of the last 25 years began.

> **Verification:** all results were printed by Node.js 26.15.

## 1. Text with holes

```js
const name = 'Ada';
`Hello ${name}, you have ${items.length} items.`
```

Backticks instead of quotes, and `${…}` for the holes. You can put any calculation in there. But if it gets long, give it a name one line above.

They may also go over several lines. Watch out: spaces at the beginning of a line are part of the text.

```js
`${{ a: 1 }}`          // '[object Object]'. Use JSON.stringify
`${undefined}`         // 'undefined'
```

The second one is the reason why customers get mails that start with "Dear undefined".

## 2. ⚠️ Where it gets dangerous

Look at these three lines. What do they have in common?

```js
db.query(`SELECT * FROM users WHERE name = '${name}'`);
res.send(`<h1>Hello ${name}</h1>`);
exec(`convert ${file} small.jpg`);
```

In each of them, you build **a text that another program will read as commands**: the database, the browser, the shell. And a piece of it comes from a stranger. If they write something that looks like a command, it becomes one.

```mermaid
flowchart LR
  n["name =<br/>x' OR '1'='1"] --> t["`… name = '${name}'`"] --> q["… name = 'x'<br/>OR '1'='1'"] --> d["all users"]
  class d bad
  classDef bad fill:#fde2e1,stroke:#c0392b,color:#5b1a14
```

| Goes to | Attack | The right way |
|---|---|---|
| a database | [SQL injection](../../Security/20-api-security/01-injection.md) | `db.query('… WHERE name = $1', [name])` |
| a browser | [XSS](../../Security/20-api-security/03-the-browsers-rules.md) | a template engine that escapes, or send JSON |
| the shell | command injection | `execFile('convert', [file, 'small.jpg'])` |
| an address | | [`URLSearchParams`](../../Foundations/07-builtin-node-modules/04-url.md) |
| a log | faked lines, with a line break in the name | log an object, not a text |

**The rule: a template literal is for people to read. If a machine reads it as commands, there's a better way.**

## 3. Tagged templates: a function before the backticks (For later)

Some libraries make the short way of writing safe:

```js
const users = await sql`SELECT * FROM users WHERE name = ${name}`;
```

It looks like the dangerous line, but it isn't. `sql` is a **function**. It gets the fixed parts and the holes separately, and sends them to the database separately. That's how `postgres.js` and Prisma's `$queryRaw` work.

This is how you'd write one for HTML yourself:

```js
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const html = (parts, ...values) => String.raw({ raw: parts }, ...values.map(escape));

html`<p>${'<script>alert(1)</script>'}</p>`
// <p>&#60;script&#62;alert(1)&#60;/script&#62;</p>
```

The browser shows the text, and doesn't run it.

Be careful when you read code. `` sql`…${name}` `` is safe, and `` sql(`…${name}`) `` isn't. Two brackets are the whole difference.

## 4. ⚠️ `replace` and the dollar sign

Templates for mails often look like this: `'Dear NAME'.replace('NAME', name)`. There are two traps in it:

```js
'a-b-c'.replace('-', '+')            // 'a+b-c'   only the first one!
'a-b-c'.replaceAll('-', '+')         // 'a+b+c'

'price: X'.replace('X', '$& 5')      // 'price: X 5'
```

In the second text, `$&` has a special meaning: "what was found". If a customer's text contains `$&` or `$'`, something strange comes out. With a function, nothing is interpreted:

```js
text.replaceAll('NAME', () => name)  // ✅
```

## 5. Numbers and dates for people

```js
new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(1234.5)     // $1,234.50
new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(1234.5)     // 1.234,50 €
new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(1234567.5)  // ₹12,34,567.50
```

Don't build this yourself. Even the place of the comma is different. In an API, send the raw number (`123450` cents) and the currency, and let the app that shows it do the formatting.

## In your language

| Language | Text with holes | The safe way to a database |
|---|---|---|
| Node.js | `` `Hello ${name}` `` | `$1` or `?`, with a list of values |
| Python | `f"Hello {name}"` | `cur.execute("… = %s", (name,))` |
| Go | `fmt.Sprintf("Hello %s", name)` | `db.Query("… = $1", name)` |
| Java | `"Hello %s".formatted(name)` | `PreparedStatement` with `?` |
| C# | `$"Hello {name}"` | `@name` with parameters |

An f-string in Python's `execute` is exactly as dangerous as a template literal in Node.

## Cheat sheet

```
`Hello ${name}`                 for people to read
never for SQL, HTML, shell      use parameters
sql`…${x}`                      a function that keeps them apart. Safe
sql(`…${x}`)                    not safe!
replaceAll('X', () => value)    no surprises with $
Intl.NumberFormat, DateTimeFormat
```

---

[← 04. Array methods](./04-array-methods.md) · [03 index](./README.md) · **Next:** [06. ES6+ features](./06-es6-features.md) →
