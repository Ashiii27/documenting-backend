# 01. Injection

> If you build an instruction by gluing text together, whoever writes the text writes the
> instruction.

> **Verification:** output from [`examples/holes.mjs`](./examples/holes.mjs) and
> [`examples/holes.py`](./examples/holes.py).

## SQL injection

A product search:

```js
db.prepare(`SELECT name, price FROM products WHERE name = '${search}'`)
```

Someone searches for this:

```
x' UNION SELECT name, secret FROM users --
```

The quote ends the text early, and the rest becomes SQL. The page that lists products now lists
everybody's API keys:

```
careless   [{"name":"ada","price":"ada-api-key"},{"name":"alan","price":"alan-api-key"}]
safe       []
```

The safe version sends the instruction and the data separately, so the data can never become an
instruction:

```js
db.prepare('SELECT name, price FROM products WHERE name = ?').all(search)
```

| Language | Write |
|---|---|
| Node.js, `pg` | `db.query('… WHERE name = $1', [name])` |
| Python, psycopg | `db.execute("… WHERE name = %s", (name,))` |
| Go | `db.Query("… WHERE name = $1", name)` |
| Java, JDBC | `prepareStatement("… WHERE name = ?")`, then `setString(1, name)` |
| C#, Npgsql | `new NpgsqlCommand("… WHERE name = @name")`, plus a parameter |

In Python, look closely: `execute("… %s", (name,))` is safe and `execute("… %s" % name)` isn't. One
character apart.

**ORMs protect you until you leave them.** Every one has a way to write raw SQL, and that's where
injection comes back. In Prisma, `$queryRaw` with a template is safe and `$queryRawUnsafe` is what it
says.

### The part a placeholder can't do

Placeholders only work for **values**. They can't stand in for a column name or `ASC`/`DESC`, so people
glue those in:

```
careless   tea, cake  ← the order answers "does the key start with a?"
safe       cake, tea  ← not on the list, so the default is used
```

No data appeared on the page, and it still leaked. By asking one yes-or-no question at a time and
watching the order change, a script can read an entire secret. The fix is a list of what's allowed:

```js
const SORTS = { newest: 'created_at DESC', cheapest: 'price ASC' };
const order = SORTS[req.query.sort] ?? SORTS.newest;
```

### The second lock

Give the app's database user only what it needs. If it can't drop tables or read `payroll`, an
injection can't either.

### NoSQL isn't immune

With MongoDB, a login body of `{"password": {"$ne": null}}` turns "equals this password" into "isn't
empty", which is true for everyone. Check that a password is **text** before using it.

## Command injection

```
attack     photo.png; echo YOU HAVE BEEN HACKED
careless   resizing photo.png / YOU HAVE BEEN HACKED
safe       resizing photo.png; echo YOU HAVE BEEN HACKED
```

`exec` starts a shell, and to a shell `;` means "and then run this too". `execFile` starts one program
and hands it a list of arguments:

```js
execFile('convert', [file, '-resize', '100x100', out]);   // ✅ no shell involved
```

| Language | Safe | Dangerous |
|---|---|---|
| Node.js | `execFile`, `spawn` | `exec`, or `shell: true` |
| Python | `subprocess.run([…])` | `shell=True`, `os.system` |
| Go | `exec.Command(name, args…)` | `exec.Command("sh", "-c", text)` |
| Java | `new ProcessBuilder(list)` | passing `sh -c` and text |

One trap is left: a file named `-rf` or `--output=/etc/x` is read as an **option**. Put `--` before file
names if the program supports it, or make up the file names yourself. Better still, use a library and
don't start a program at all.

## Path traversal

```
attack     ../../../etc/passwd
careless   /etc/passwd
safe       refused: outside the uploads folder
```

Work out the full path first, then check that it's still where it should be:

```js
const full = path.resolve(UPLOADS, wanted);
if (!full.startsWith(UPLOADS + path.sep)) throw new Error('outside the uploads folder');
```

The `+ path.sep` matters. Without it, `/srv/app/uploads-private` also "starts with" `/srv/app/uploads`.

Python has its own surprise, because joining with an absolute path throws away the first part:

```
Path("/srv/app/uploads") / "/etc/passwd"   →   /etc/passwd
```

The best answer is to never use a name from outside. Save the file under a random id, and keep the
original name in the database.

## Slow regular expressions

This pattern checks for words separated by spaces, and looks harmless:

```
/^(\w+\s?)+$/

16 letters and a "!"       63.7 ms
20 letters and a "!"      128.4 ms
24 letters and a "!"    2,270.7 ms
```

Eight more characters made it 35 times slower, and it keeps growing like that. When the match fails, the
engine tries every possible way to split the letters into groups. In Node, **one request like this freezes
the whole server**. A single bad regular expression took Cloudflare down worldwide in 2019.

The warning sign is a repeat inside a repeat: `(a+)+`, `(\w+\s?)+`, `(.*)*`. This version accepts nearly
the same text and took under 1 ms:

```
/^\w+(\s\w+)*$/
```

Also limit the length of anything before testing it. Go and Rust use an engine that can't behave this way.
In .NET you can set a time limit.

## Loading data that contains code

Python's `pickle` can run code while it loads:

```
pickle, careless:  this ran just because the data was loaded
```

So can Java's built-in object loading, PHP's `unserialize`, and `yaml.load` in some libraries. Many
serious break-ins came through these. **Use JSON for anything from outside**, or `yaml.safe_load` for YAML.

## Prototype pollution (JavaScript only)

```
attack     {"theme":"dark","__proto__":{"isAdmin":true}}
careless   a brand new empty object has isAdmin = true
```

Every object in the program now has `isAdmin: true`, including ones that haven't been created yet. It
happens when a "deep merge" copies every key from user input. Pick the fields you expect, keep libraries
such as lodash up to date, and use a `Map` when users choose the keys.

## The same mistake elsewhere

- **HTML:** showing user text as HTML is cross-site scripting. See [note 03](./03-the-browsers-rules.md).
- **Logs:** a line break in a username can forge a log line. Structured (JSON) logs prevent it.
- **Email headers:** a line break in a "from" field can add recipients.
- **Spreadsheets:** a name that starts with `=` becomes a formula when someone opens your CSV export.
- **Prompts for AI models:** text from a web page or an email can contain instructions, and there's no
  complete equivalent of a placeholder yet. Don't give a model that reads untrusted text the power to do
  damage.

## Pitfalls

- **Removing bad characters** and hoping you thought of them all. Separate data from instructions, or
  allow only what's on a list.
- **Checking only in the frontend.**
- **Trusting data because it came from your own database.** A user put it there first.
- **Showing database errors to the user.** They explain exactly how to improve the attack.

## Cheat sheet

```
values in SQL           placeholders, always
column names, sorting   a list of allowed choices
programs                an argument list, no shell
files                   resolve, then check the folder; or use your own random names
regular expressions     no repeat inside a repeat; limit the length
loading data            JSON; never pickle or unserialize from outside
```

---

[20 index](./README.md) · **Next:** [02. When your server makes requests](./02-when-your-server-makes-requests.md) →
