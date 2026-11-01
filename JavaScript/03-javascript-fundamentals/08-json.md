# JSON: `parse` and `stringify`

JSON is a **text format**, not a JavaScript object. The two look alike and are
different in ways that produce real bugs: JSON has no `undefined`, no comments,
no trailing commas, no dates, no functions, and only one number type.

```js
const obj = { name: 'Ada', admin: true };     // JS object (in memory)
const text = JSON.stringify(obj);             // '{"name":"Ada","admin":true}'  (string)
const back = JSON.parse(text);                // { name: 'Ada', admin: true }
```

Two functions, and a table of what gets silently mangled between them. That table
is the whole note.

## 1. `JSON.stringify(value, replacer, space)`

```js
JSON.stringify({ a: 1 });                  // '{"a":1}'
JSON.stringify({ a: 1 }, null, 2);         // pretty-printed, 2-space indent
JSON.stringify({ a: 1 }, null, '\t');      // tab indent
JSON.stringify([1, 'two', true, null]);    // '[1,"two",true,null]'
JSON.stringify('a string');                // '"a string"'
JSON.stringify(42);                        // '42'
JSON.stringify(null);                      // 'null'
JSON.stringify(undefined);                 // undefined ← not a string!
JSON.stringify(() => {});                  // undefined ← not a string!
```

That last pair is a trap: `JSON.stringify(undefined)` returns the *value*
`undefined`, not the string `"undefined"`. So this writes the literal text
"undefined" to a file or sends nothing on the wire:

```js
fs.writeFileSync('f.json', JSON.stringify(value));   // throws if value is undefined
JSON.parse(undefined);                                // SyntaxError
```

### The value-loss table (memorise this)

| Value | In an object | In an array |
|---|---|---|
| `undefined` | **key dropped** | becomes `null` |
| function | **key dropped** | becomes `null` |
| `Symbol` | **key dropped** | becomes `null` |
| `NaN`, `Infinity`, `-Infinity` | `null` | `null` |
| `BigInt` | **TypeError** | **TypeError** |
| `Date` | ISO string (via `toJSON`) | ISO string |
| `Map`, `Set` | `{}` (no own enumerable props) | `{}` |
| `Error` | `{}` (`message` is non-enumerable!) | `{}` |
| `RegExp` | `{}` | `{}` |
| class instance | plain object of own enumerable fields (prototype lost) | same |
| circular reference | **TypeError: Converting circular structure to JSON** | same |
| `-0` | `0` | `0` |
| getter | **invoked**, result serialised | same |

```js
JSON.stringify({ u: undefined, f: () => {}, s: Symbol(), n: NaN });
// '{"n":null}'   ← three keys silently gone

JSON.stringify([undefined, () => {}, Symbol(), NaN]);
// '[null,null,null,null]'

JSON.stringify({ when: new Date('2026-11-01T00:00:00Z') });
// '{"when":"2026-11-01T00:00:00.000Z"}'   ← timezone info is gone

JSON.stringify(new Map([['a', 1]]));
// '{}'    ← use Object.fromEntries(map) first

JSON.stringify(new Error('boom'));
// '{}'    ← message/stack are non-enumerable: log errors as objects, not JSON

JSON.stringify({ big: 10n });
// TypeError: Do not know how to serialize a BigInt
```

Each row above has caused a production incident: `undefined` fields vanishing from
API responses, `NaN` turning into `null`, errors logging as `{}` so nobody could
tell what happened, `Date` losing its timezone, and a `Map` serialising to an
empty object.

### `toJSON`

An object can define `toJSON()` to control its own serialisation. `Date`,
`Map`-less, and `Buffer` use it:

```js
class Money {
  constructor(cents, currency) { this.cents = cents; this.currency = currency; }
  toJSON() { return { amount: this.cents / 100, currency: this.currency }; }
}
JSON.stringify(new Money(1999, 'USD'));   // '{"amount":19.99,"currency":"USD"}'
```

This is the clean way to control what crosses the wire — far better than a
`replacer` for domain objects.

### The replacer

```js
// Function form: (key, value) => transformed value
JSON.stringify({ name: 'Ada', password: 'hunter2' }, (key, value) =>
  key === 'password' ? '[REDACTED]' : value);
// '{"name":"Ada","password":"[REDACTED]"}'

// Array form: an ALLOWLIST of keys (applies at every level)
JSON.stringify({ a: 1, b: 2, c: { a: 3, b: 4 } }, ['a']);
// '{"a":1}'   ← note: the nested object is gone entirely, because key "c"
//             wasn't in the allowlist either. The parent key must be listed
//             for its children to appear:
JSON.stringify({ a: 1, b: 2, c: { a: 3, b: 4 } }, ['a', 'c']);
// '{"a":1,"c":{"a":3}}'

// Common: strip undefined-ish and format numbers
const replacer = (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
```

Note the array form is an allowlist applied recursively, which surprises people
expecting a shallow filter.

### Pretty printing

```js
JSON.stringify(obj, null, 2);        // 2 spaces (industry default)
JSON.stringify(obj, null, '\t');     // tab
JSON.stringify(obj, null, 12);       // clamped to 10 — the max
```

Use pretty output for files humans read; use compact for network payloads and log
lines. Pretty-printing roughly doubles size, and that cost is real at scale.

## 2. `JSON.parse(text, reviver)`

```js
JSON.parse('{"a":1}');                       // { a: 1 }
JSON.parse('null');                          // null — valid JSON
JSON.parse('"hello"');                       // 'hello'
JSON.parse('123');                           // 123
JSON.parse('[1,2,3]');                       // [1, 2, 3]

// Reviver: (key, value) => transformed, called bottom-up for every key
JSON.parse('{"when":"2026-11-01T00:00:00Z"}', (k, v) =>
  k === 'when' ? new Date(v) : v);
// { when: 2026-11-01T00:00:00.000Z }
```

The reviver runs for every key including nested ones and the root (`''`), and it
runs *after* children are transformed. It's the standard way to turn date strings
back into `Date` objects — because JSON itself has no date type, so every API sends
strings and every client has to decide.

```js
const isoDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const parseDates = (k, // e.g.
 v) => (typeof v === 'string' && isoDate.test(v) ? new Date(v) : v);
```

Careful: a reviver that auto-coerces anything matching a pattern will happily
convert a string field that merely *looks* like a date (a version number, an ID).
Explicit schema-based parsing is safer for big APIs.

### `JSON.parse` is strict

```js
JSON.parse('{a: 1}');            // SyntaxError — keys must be double-quoted
JSON.parse("{'a': 1}");          // SyntaxError — single quotes not allowed
JSON.parse('{"a": 1,}');         // SyntaxError — no trailing commas
JSON.parse('{"a": 1} // note');  // SyntaxError — no comments
JSON.parse('{"a": Infinity}');   // SyntaxError — no Infinity/NaN
JSON.parse('{"a": undefined}');  // SyntaxError — no undefined
JSON.parse('{"a": 01}');         // SyntaxError — no leading zeros
JSON.parse('');                  // SyntaxError — empty string
```

Anything with comments or trailing commas is **JSON5** or **JSONC** (used by
`tsconfig.json`, VS Code settings), not JSON — you need a dedicated parser.

Always wrap parsing of external input:

```js
function safeParse(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    return { ok: false, error: e };
  }
}
```

And remember: **a successful parse says nothing about shape.** `JSON.parse('{}')`
succeeds; your handler then reads `body.email` and gets `undefined`. Validate with
a schema (Zod, Ajv, Joi, `zod`-style validators) after parsing — parsing is
syntax, validation is semantics.

## 3. JSON is not JavaScript — the differences

| | JavaScript | JSON |
|---|---|---|
| Key quotes | optional | **required**, double only |
| Strings | `'`, `"`, `` ` `` | `"` only |
| Comments | ✅ | ❌ |
| Trailing commas | ✅ | ❌ |
| `undefined` | ✅ | ❌ |
| `NaN` / `Infinity` | ✅ | ❌ |
| Dates | `Date` object | string only |
| Functions, symbols | ✅ | ❌ |
| Numbers | one double + BigInt | one double-precision type |
| Typed arrays | ✅ | ❌ (arrays of numbers only) |
| Root value | anything | any JSON value, but not `undefined` |
| Duplicate keys | n/a | legal, last one wins (avoid) |

Consequences for APIs: send dates as ISO-8601 UTC strings, money as integer cents
or strings, and large IDs as **strings** (see next section).

## 4. Numbers: precision and interoperability

JSON's only number type is a double. That means:

```js
JSON.parse('{"id": 1234567890123456789}').id
// 1234567890123456800  ← silently corrupted (beyond 2^53)

JSON.parse('{"price": 19.99}').price
// 19.99 — fine, but 0.1 + 0.2 style errors still apply downstream

JSON.parse('{"n": 1e999}').n    // Infinity — parsed, then unrepresentable
JSON.stringify({ n: Infinity }) // '{"n":null}'
```

**Rule: any integer that can exceed `Number.MAX_SAFE_INTEGER` (9,007,199,254,740,991)
must be serialised as a string.** That's why Twitter/X, Stripe, and every big
system returns snowflake IDs as strings — the JS client would otherwise round
them, and you'd end up querying the wrong record. If you can't change the API,
use a BigInt-aware parser (`json-bigint`) rather than `JSON.parse`.

## 5. Circular structures

```js
const a = {}; a.self = a;
JSON.stringify(a);      // TypeError: Converting circular structure to JSON
```

Fixes, in order of preference:

```js
// 1. Don't put cycles in what you serialise (fix the domain object)
// 2. Implement toJSON to return a flat view
// 3. Use a replacer with a seen-set (for logging only)
const seen = new WeakSet();
JSON.stringify(a, (k, v) => {
  if (typeof v === 'object' && v !== null) {
    if (seen.has(v)) return '[Circular]';
    seen.add(v);
  }
  return v;
});
// 4. structuredClone handles cycles if you need a copy, not JSON
```

## 6. Security: prototype pollution and depth

```js
const parsed = JSON.parse('{"__proto__": {"isAdmin": true}}');
```

`JSON.parse` creates `__proto__` as a **plain own property**, so parsing alone
doesn't pollute `Object.prototype`. The danger is what you do next:

```js
// ❌ a naive recursive merge can walk __proto__ into the global prototype
function merge(target, source) {
  for (const key in source) {
    if (typeof source[key] === 'object') merge(target[key] ??= {}, source[key]);
    else target[key] = source[key];
  }
}
merge({}, parsed);        // historically: Object.prototype.isAdmin === true
```

Defences: never merge untrusted JSON into objects recursively without an
allowlist of keys; reject `__proto__`, `constructor`, `prototype`; prefer
`Map`/`Object.create(null)` for dictionaries; validate with a schema that
declares every allowed key.

Other JSON-input hazards:

- **Huge payloads** — a 500 MB array will happily parse and exhaust memory. Cap
  request body size at the proxy (`client_max_body_size`), not just in app code.
- **Deep nesting** — thousands of levels can blow the stack in recursive
  consumers. Most parsers handle it, your code may not.
- **`JSON.parse` is not a sanitiser.** Values that reach HTML, SQL, or a shell
  still need escaping for *that* context.
- **Never `eval()` a JSON string.** `JSON.parse` is faster and safe; `eval` runs
  arbitrary code.

## 7. JSON in practice

### HTTP APIs

```js
// Client
const res = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const data = await res.json();        // parses AND validates nothing

// Check the content type before parsing (a 500 HTML page parses as a SyntaxError)
const type = res.headers.get('content-type') ?? '';
const body = type.includes('application/json') ? await res.json() : await res.text();
```

The classic bug: calling `res.json()` on an error response that's actually an HTML
error page, producing `SyntaxError: Unexpected token '<'` — which tells you nothing
about the real failure. Check `res.status` first, always.

On the server side, respond with the right header and a serialisable object:

```js
res.setHeader('Content-Type', 'application/json; charset=utf-8');
res.end(JSON.stringify(result));
// or res.json(result) in Express — same thing, plus headers
```

### Config files

```js
import { readFile } from 'node:fs/promises';
const config = JSON.parse(await readFile('config.json', 'utf8'));
// No comments allowed → if you need them, use JSONC/JSON5/YAML/TOML
```

### Storage and logs

- **Storing JSON in a database column** (`jsonb` in Postgres) is excellent for
  flexible data and terrible for anything you filter on frequently. Index what you
  query.
- **Structured logs** are JSONL (one JSON object per line). Never pretty-print log
  JSON — multi-line entries break line-based collectors. Also never log a raw
  `Error` with `JSON.stringify` (it gives `{}`); use
  `{ message: e.message, stack: e.stack }` or your logger's error serializer.
- **NDJSON / JSON Lines** is the streaming format: one document per line, so you
  can process it incrementally. `JSON.parse` handles one line at a time.

### Deep copying — the right way now

```js
// Old idiom — silently loses Dates, undefined, Map/Set; throws on cycles
const copy = JSON.parse(JSON.stringify(obj));

// Modern
const copy = structuredClone(obj);
```

`structuredClone` preserves `Date`, `Map`, `Set`, `RegExp`, `ArrayBuffer`, and
cycles, and rejects functions with a clear `DataCloneError` rather than silently
dropping them. Use it.

## 8. Alternatives worth knowing

| Format | Use when |
|---|---|
| **JSON** | APIs, config, ubiquitous interop |
| **JSONC/JSON5** | config that humans edit (comments, trailing commas) |
| **YAML** | ops config (Kubernetes, CI) — indentation-sensitive, `1.0` vs `1` typing surprises |
| **TOML** | Rust/Python project config — explicit types |
| **MessagePack / CBOR** | binary JSON, smaller/faster, no schema needed |
| **Protocol Buffers / Avro** | schema'd, versioned, compact service-to-service |
| **NDJSON** | streaming records |
| **CSV** | tabular export — no nesting, encoding/quoting nightmares |

JSON's real advantage is that it is debuggable by a human with a `curl` and it
works everywhere. Reach for binary formats when payload size or parse time is
measurably a problem, not preemptively.

## 9. Cheat sheet

```js
JSON.stringify(value)                  // compact string
JSON.stringify(value, null, 2)         // pretty
JSON.stringify(value, ['a', 'b'])      // key allowlist (all depths)
JSON.stringify(value, (k, v) => v)     // replacer function
obj.toJSON = () => ({ ... })           // custom serialisation

JSON.parse(text)                       // throws SyntaxError on bad input
JSON.parse(text, (k, v) => v)          // reviver (dates, etc.)

// Landscape
undefined → dropped / null in arrays
NaN, Infinity → null
Date → ISO string
BigInt → TypeError
Map/Set/Error → {}
circular → TypeError

// Replacements
structuredClone(x)                     // deep copy
Object.fromEntries(map)                // Map → object
{ message: e.message, stack: e.stack } // log an Error
String(bigInt)                         // BigInt → string for JSON
```
