# `node:path`: File Path Manipulation

> A visitor may download their own uploads: `/files/photo.jpg`. Then somebody asks for `/files/../../etc/passwd`. What does your server send?

> **Verification:** [`safe-path`](./examples/) was run in Node.js, Python and Go.

## 1. Putting paths together

```js
import path from 'node:path';

path.join('uploads', 'ada', 'photo.jpg');      // uploads/ada/photo.jpg
path.join('uploads', 'ada', '..', 'bob');      // uploads/bob
```

Why not simply `'uploads/' + name`? Because of missing or double slashes, because of `..`, and because Windows uses `\`. `path.join` takes care of all three.

It only works with **text**. It never looks whether the file exists.

There's a second one that looks similar:

| | `path.join('a', 'b')` | `path.resolve('a', 'b')` |
|---|---|---|
| Gives | `a/b` | `/home/ada/shop/a/b`, always complete |
| Starts from | nowhere | the folder where the program was started |
| With `'/etc'` as the second part | `a/etc` | **`/etc`**. It throws away what came before |

For files that belong to your program, start from [the folder of your code](../05-nodejs-essentials/03-global-objects.md):

```js
path.join(import.meta.dirname, 'templates', 'mail.html');
```

## 2. Taking them apart

```js
path.basename('/a/b/photo.jpg');       // photo.jpg
path.extname('/a/b/photo.jpg');        // .jpg
path.dirname('/a/b/photo.jpg');        // /a/b
path.parse('/a/b/photo.jpg').name;     // photo
```

Two surprises: `path.extname('backup.tar.gz')` is only `.gz`, and `path.extname('.env')` is empty.

**The ending says nothing about the content.** Anyone can rename `virus.exe` to `photo.jpg`. How to really check an upload is in [topic 26](../../BeyondREST/26-realtime-webhooks-uploads/).

## 3. The attack from the first line

`..` means "one folder up". So:

```js
// ❌
const file = path.join('/srv/uploads', req.params.name);
```

With `../../etc/passwd`, that becomes `/etc/passwd`. `join` calculates correctly, and that's exactly the problem. This is called **path traversal**, and it's one of the oldest holes there is. It still turns up every year, in large products too.

The defence: work out the final path, **and then** check that it's still inside.

```js
export function insideFolder(folder, name) {
  const base = path.resolve(folder);
  const target = path.resolve(base, name);
  return target.startsWith(base + path.sep) ? target : null;
}
```

```console
$ node safe-path.mjs
photo.jpg            /srv/uploads/photo.jpg
a/../photo.jpg       /srv/uploads/photo.jpg
../../etc/passwd     NO
/etc/passwd          NO
../uploads-old/x     NO
.                    NO
```

Look at the second last one. Without `+ path.sep`, `/srv/uploads-old/x` would get through, because it does begin with `/srv/uploads`. Many examples on the internet have this mistake.

And in other languages (same output):

| Language | Check |
|---|---|
| Python | `base in (base / name).resolve().parents` |
| Go | `filepath.IsLocal(name)`. Built in since Go 1.20 |
| Java | `base.resolve(name).normalize().startsWith(base)`. Compares whole folder names |
| C# | `Path.GetFullPath(…)`, then `StartsWith(base + Path.DirectorySeparatorChar)` |

(Java and C# from the documentation, not run.)

### Even better: don't use their name at all

```js
const id = crypto.randomUUID();
await writeFile(path.join('/srv/uploads', id), data);        // our name
await db.query('INSERT INTO files (id, original_name) …');   // theirs is only text
```

Then there's nothing to attack. Two people can upload `photo.jpg`, and no name is too long or has strange characters in it. That's how nearly all large services do it.

## 4. Links can lead outside (For later)

`path` only looks at the text. If there's a **symbolic link** in your folder that points to `/etc`, then `/srv/uploads/link/passwd` looks fine. If strangers can create links there (by unpacking a zip file, for example), check the real place with `await fs.realpath(target)`.

Zip files are a famous case anyway. The names **inside** can contain `../` as well. It has its own name, "Zip Slip". So use the check above for every file that you unpack.

## Things people get wrong

| Mistake | Better |
|---|---|
| Removing `..` with `replace('../', '')` | `....//` becomes `../`. Calculate, then compare |
| `startsWith('/srv/uploads')` | with the slash at the end |
| `name.split('/')` | `path.basename`, or `path.parse` |
| Using `path` for web addresses | [`URL`](./04-url.md). `photo.jpg?size=1` has the "ending" `.jpg?size=1` |

## Cheat sheet

```
path.join(a, b)                put together
path.resolve(a, b)             complete path. An absolute b wins
path.basename  extname  dirname  parse
from a visitor?                resolve, then startsWith(base + path.sep)
even better                    your own random name, theirs only in the database
```

---

[← 07 index](./README.md) · **Next:** [02. `fs`](./02-fs.md) →
