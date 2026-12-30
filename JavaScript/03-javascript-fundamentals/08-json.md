# JSON: `parse` and `stringify`

> An API sends the order number 1234567890123456789. Your program receives 1234567890123456800. No error, no warning. Only somebody else's order.

> **Verification:** [`big-numbers`](./examples/) was run in Node.js, Python and Go. All other results were printed by Node.js 26.15.

**New to this?** Read sections 1 to 3.

## 1. A text, not an object

Two programs want to exchange an order. One is written in JavaScript, the other in Java. They can't send each other objects, only **text**. JSON is the text that everybody has agreed on.

```mermaid
flowchart LR
  a["object<br/>in Node.js"] -->|"JSON.stringify"| t["text<br/>{ &quot;id&quot;: 1 }"] -->|"any language<br/>can read it"| b["object<br/>in Java"]
```

```js
JSON.stringify({ id: 1, tea: 'Assam' })     // '{"id":1,"tea":"Assam"}'
JSON.parse('{"id":1}')                      // { id: 1 }
JSON.stringify(data, null, 2)               // nicely indented, for people
```

It's stricter than JavaScript: names in **double** quotes, no comment, no comma after the last entry. If you see

```
SyntaxError: Unexpected token '<', "<!DOCTYPE html>" is not valid JSON
```

then you've received a web page instead of JSON. Usually it's an error page. Look at the status and the address, and not at the JSON.

## 2. ⚠️ What gets lost

`JSON.stringify` doesn't complain. It leaves things out, or changes them:

| You put in | What comes out |
|---|---|
| `undefined`, a function | **missing** (in a list: `null`) |
| `NaN`, `Infinity` | `null` |
| a date | a text: `"1970-01-01T00:00:00.000Z"` |
| `Map`, `Set` | `{}` |
| `new Error('boom')` | `{}` |
| private fields (`#x`) | missing |
| `10n` | `TypeError: Do not know how to serialize a BigInt` |

The most frequent consequence is the date. After `parse`, it's still a **text**. `order.createdAt.getFullYear()` works in your tests, where you've created the object yourself, and breaks in real life. Turn it back at the entrance: `new Date(order.createdAt)`.

And `undefined` matters when you **change** something. "Delete the phone number" is `{"phone": null}`. "I haven't said anything about the phone number" is `{}`. If your code treats both the same, saving a name deletes the phone number. That's what [PATCH](../../Express/12-restful-api-design/) is about.

## 3. Never trust what comes in

`JSON.parse` only checks the **form**. This is all valid JSON:

```js
JSON.parse('null')
JSON.parse('42')
JSON.parse('{"email": {"$gt": ""}}')        // an attack on MongoDB
```

So three steps, always in this order:

```js
let data;
try {
  data = JSON.parse(text);                  // 1. is it JSON at all?
} catch {
  throw new HttpError(400, 'that is not JSON');
}
const order = OrderSchema.parse(data);      // 2. does it have the right shape? (zod, for example)
                                            // 3. and is it allowed? (their order, enough in stock …)
```

**And before that, a size limit.** `JSON.parse` [stops everybody else](../../Foundations/04-nodejs-core/03-blocking-vs-non-blocking.md) while it's working. `express.json()` allows 100 KB, which is a good value.

## 4. ⚠️ Large numbers

JSON itself has no limit for numbers. But every language reads them in its own way:

```console
$ node big-numbers.mjs
JSON.parse:        1234567890123456800
$ python3 big-numbers.py
json.loads:    1234567890123456789
$ go run big-numbers.go
into map[string]any: 1234567890123456768
into a struct:       1234567890123456789
```

Three languages, three answers! Many large services had to learn this. Twitter, for example, has sent every id twice for years: `id` as a number, and `id_str` as text.

**If you design an API: send ids as text.** You don't calculate with them anyway. The same goes for exact amounts, if they aren't whole cents.

If you have to read somebody else's large numbers, newer versions of Node give you the original text:

```js
JSON.parse(text, (key, value, context) => (key === 'id' ? BigInt(context.source) : value));
```

## 5. Deciding what goes out

```js
class User {
  toJSON() { return { id: this.id, name: this.name }; }      // JSON.stringify asks for this
}
```

With `toJSON`, the password hash can't slip out, even if somebody writes `res.json(user)`. Another way is to keep a separate function for each answer. What you shouldn't do is delete fields one by one ("everything except the password"), because [you'll forget the next secret](./03-objects-and-arrays.md).

## 6. Large amounts of data (For later)

For a million rows, one huge JSON list is impractical. The receiver has to wait for the last `]` before it can begin. **One object per line** is better (it's called JSON Lines or NDJSON):

```
{"id":1,"tea":"Assam"}
{"id":2,"tea":"Sencha"}
```

You can read this line by line [with little memory](../../Foundations/07-builtin-node-modules/02-fs.md). Logs are usually written like this, too.

## 7. More surprises (For later)

- `{"a":1,"a":2}` is accepted, and the last one wins (`2`). Other programs take the first. Attackers use the difference: one program checks, another one executes.
- A file that was saved with "BOM" in a Windows editor fails at the very first character, and you can't see why. `text.replace(/^\uFEFF/, '')` removes it.
- `__proto__` as a name: see [note 3](./03-objects-and-arrays.md).
- For settings that people write, JSON is annoying, because it has no comments. That's why there's YAML, TOML and JSONC.

## In your language

| Language | Reading | Watch out |
|---|---|---|
| Node.js | `JSON.parse` | large numbers |
| Python | `json.loads` | writes `NaN`, which isn't valid JSON. `allow_nan=False` |
| Go | `json.Unmarshal` into a struct | unknown fields are ignored without a word. `DisallowUnknownFields()` |
| Java | Jackson: `readValue` | dates need a module (Spring sets it up for you) |
| C# | `JsonSerializer.Deserialize<T>` | by default, `name` and `Name` are different (not in ASP.NET Core) |

(Node, Python and Go numbers were run. The last column is from the documentation.)

## Cheat sheet

```
JSON.stringify(x, null, 2)       for people
Unexpected token '<'             you've received HTML
dates become text                new Date(…) at the entrance
undefined disappears             null stays
Map, Set, Error                  become {}
ids as text                      large numbers aren't safe
size limit → parse → shape → rules
one object per line              for large amounts
```

## Practice

You store the shopping cart as JSON: `JSON.stringify({ items: new Map([['tea', 2]]), expires: new Date(), coupon: undefined })`. What's in it after `JSON.parse`?

<details>
<summary>Answer</summary>

`{ items: {}, expires: '2026-…Z' }`. The cart is **empty**, the date is a text, and `coupon` is missing. Store `items: Object.fromEntries(map)` and make a `Map` again when reading, and turn `expires` back into a `Date`.

</details>

---

[← 07. Error handling](./07-error-handling.md) · [03 index](./README.md) · **Next topic:** [04. What is Node.js?](../../Foundations/04-nodejs-core/) →
