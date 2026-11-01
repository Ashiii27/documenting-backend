# Template Literals

Template literals use **backticks** instead of quotes. They do three things
ordinary strings can't: interpolation, real multi-line strings, and tagged
templates.

```js
const name = 'Ada';
const greeting = `Hello, ${name}!`;      // 'Hello, Ada!'
```

## 1. Interpolation

```js
const user = { name: 'Ada', age: 36 };

`${user.name} is ${user.age}`            // 'Ada is 36'
`2 + 2 = ${2 + 2}`                       // '2 + 2 = 4' — expressions run
`${user.age >= 18 ? 'adult' : 'minor'}`  // full expressions, including ternaries
`${user.missing}`                        // 'undefined' — no error, it stringifies

// Nested templates are legal
`${`inner ${user.name}`}`                // 'inner Ada'

// Function calls and method chains work
`${'abc'.toUpperCase()}`
`${[1, 2].map(n => n * 2).join(',')}`    // '2,4'
```

### What gets stringified, and how

Inside `${}`, the value goes through `String()`-like conversion, which uses
`toString()` (or `Symbol.toPrimitive`) if present.

```js
`${[1, 2, 3]}`          // '1,2,3'      ← Array.toString joins with commas
`${{ a: 1 }}`           // '[object Object]'  ← useless; see below
`${null}`               // 'null'
`${undefined}`          // 'undefined'
`${NaN}`                // 'NaN'
`${Symbol('x')}`        // TypeError: Cannot convert a Symbol to a string
`${123n}`               // '123'  (bigint converts fine)
`${new Date()}`         // 'Tue Nov 01 2026 ...' — locale/TZ dependent!
```

`${{}}` is the one that catches people out in logs:

```js
// ❌ '[object Object]' — you learn nothing
logger.info(`user: ${user}`);

// ✅
logger.info(`user: ${JSON.stringify(user)}`);
// or in Node, pass the object separately — console handles inspection
console.log('user:', user);
```

## 2. Multi-line strings

```js
const html = `
  <div>
    <p>Hello, ${name}</p>
  </div>
`;
```

No `\n` concatenation, no `+`. Two consequences to be aware of:

1. **The leading newline and indentation are part of the string.** The example
   above starts with `\n` and every line carries two spaces. Use `.trim()` (or
   `trimStart`) if that matters, and be aware that indented HTML in a template is
   indented in the output too.
2. Long template literals still obey line length and still get copy-pasted badly.
   For SQL, HTML, and email bodies, a template literal is fine — but consider that
   line endings differ (`\n` vs `\r\n`) and that significant whitespace in HTML
   becomes real text nodes.

```js
const sql = `SELECT id, name
             FROM users
             WHERE active = $1`;
// Note: the whitespace inside the string is literal. That's fine for SQL,
// not fine if you're comparing the string to an expected value in a test.
```

## 3. Escaping

```js
`He said "hi" and 'bye'`          // no escaping needed — backticks win
`A backtick: \``                  // escape backticks with \
`A dollar: \$`                    // escape $ when you don't want interpolation
`Line one\nLine two`              // standard escapes still work: \n \t \\ \u{1F600}
`C:\path\to\file`                 // ⚠️ \p \t \f are escapes — see below
```

Backticks are the practical advantage: no more `\'` noise when building strings
containing quotes, which is 90% of dynamic SQL/HTML/JSON-in-JS pain.

Windows paths are the classic escape bug:

```js
`C:\temp\new`            // '\t' is TAB, '\n' is newline!
`C:\\temp\\new`          // correct
String.raw`C:\temp\new`  // correct — raw ignores escapes
```

## 4. Tagged templates

A tag is a function placed before a template. It receives the static strings and
the evaluated expressions separately:

```js
function tag(strings, ...values) {
  console.log(strings);   // ['Hello, ', '!']   — the literal parts (frozen array)
  console.log(values);    // ['Ada']            — the interpolated values
  return strings.reduce((out, s, i) => out + s + (values[i] ?? ''), '');
}

tag`Hello, ${name}!`;     // works like the template it wraps
```

This is how libraries implement **escaping** and **safe interpolation**. The
canonical example — an HTML escapetag:

```js
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function html(strings, ...values) {
  return strings.reduce(
    (out, str, i) => out + str + (i < values.length ? escapeHtml(values[i]) : ''),
    ''
  );
}

const userInput = '<img src=x onerror=alert(1)>';
html`<p>${userInput}</p>`;
// '<p>&lt;img src=x onerror=alert(1)&gt;</p>'  ← inert text, not markup
```

Note that plain `` `<p>${userInput}</p>` `` does **not** escape: interpolation is
string concatenation, not sanitisation. If you build HTML by template literal
from user input, you have an XSS bug. Either use the tag above, or better, let a
framework do it.

### `String.raw`

The one built-in tag: identical to the literal but keeps backslashes raw.

```js
String.raw`C:\temp\new`          // 'C:\\temp\\new' → prints C:\temp\new
String.raw`\u{1F600}`            // '\u{1F600}' literally, not 😀
String.raw`a\nb`                 // 'a\\nb' (backslash + n)
```

Useful for regex sources and Windows paths.

### `strings.raw`

Inside a tag, `strings.raw` gives the un-escaped version:

```js
function show(strings) {
  return [strings[0], strings.raw[0]];
}
show`\n`;     // ['\n' (newline), '\\n' (backslash-n)]
```

## 5. Template literals vs other strings

| | `'single'` | `"double"` | `` `backtick` `` |
|---|---|---|---|
| Interpolation | ❌ | ❌ | ✅ `${}` |
| Multi-line | ❌ (`\n` only) | ❌ | ✅ |
| Tagged templates | ❌ | ❌ | ✅ |
| Escape inside | `\'` | `\"` | `` \` `` |
| Same thing at runtime | ✅ | ✅ | ✅ (all are `string`) |

Single vs double quotes is pure style — pick one and let a formatter enforce it
(Prettier defaults to double quotes in JS). **Use backticks when you interpolate
or span lines; use plain quotes otherwise**, so interpolation stands out when
scanning code.

## 6. Pitfalls

```js
// 1. Not a template — no interpolation with normal quotes
const bad = 'Hello, ${name}';        // literally 'Hello, ${name}'

// 2. Forgetting the closing brace
`Hello ${name`                        // SyntaxError

// 3. Command injection when building shell commands
const dir = userInput;                // e.g. "x; rm -rf /"
exec(`ls ${dir}`);                    // 💀 interpolating into a shell command
// fix: execFile('ls', [dir]) — never interpolate untrusted input into a shell

// 4. SQL injection — templates do NOT parameterise
db.query(`SELECT * FROM users WHERE id = ${id}`);   // 💀
db.query('SELECT * FROM users WHERE id = $1', [id]); // ✅

// 5. Objects stringify uselessly
`${obj}`                              // '[object Object]'

// 6. Trailing whitespace/newlines change comparisons
`${a}` === `${a}\n`                   // false — watch multi-line literals in tests
```

Pitfalls 3 and 4 are the ones with real consequences: a template literal is
**string concatenation**, never escaping, never parameter binding. Anywhere the
output is code (SQL, shell, HTML, LDAP), interpolating user input is an injection
vulnerability.

```js
// Good defaults
child_process.execFile('git', ['log', userBranch]);   // argv array, no shell
pool.query('... WHERE id = $1', [id]);                // bound parameters
```

## 7. Formatting numbers and dates inside templates

Templates don't format — the expression must.

```js
const amount = 1234.5;
`$${amount.toFixed(2)}`                       // '$1234.50' (no thousands separator)
`${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount)}`
                                              // '$1,234.50'

const when = new Date('2026-11-01T00:00:00Z');
`${when.toISOString()}`                       // '2026-11-01T00:00:00.000Z' — stable
`${when.toLocaleDateString('en-GB')}`         // '01/11/2026' — locale/TZ dependent

// Padding tables in console output
`${String(row.id).padStart(4)} ${row.name.padEnd(20)} ${row.status}`
```

Rule of thumb: `toISOString()` for logs and APIs (unambiguous, UTC);
`Intl.*` for anything a human reads. **Never** put a raw `Date` into a log line or
a test assertion — the output changes with locale and timezone, which is exactly
how "works on my machine, fails in CI" starts.

## 8. Cheat sheet

```js
`text ${expr} text`              // interpolation
`line1
line2`                            // multi-line (newlines & indent included)
`\``                              // escaped backtick
`\$`                              // escaped dollar
String.raw`C:\path\n`             // no escape processing
tag`a ${x} b`                     // tagged template → tag(strings, ...values)
`${JSON.stringify(obj)}`          // objects in logs
`${n.toFixed(2)}`                 // numbers
`${new Date().toISOString()}`     // dates
```
