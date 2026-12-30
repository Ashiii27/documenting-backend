# 04. File Uploads

> A file is the largest and least trustworthy thing a user will ever send you.

> **Verification:** output from [`examples/uploads.mjs`](./examples/uploads.mjs) on Node 26. The memory numbers change a little from run to run. Cloud storage wasn't used.

## Don't hold it in memory

Three people upload 90 MB each, at the same time:

```
streamed to disk             33 MB more memory
collected in memory         317 MB more memory
```

The careless version collects the entire file and then does something with it. It works in every test, because in tests one person uploads one small file. With twenty people, the server runs out of memory and **everybody's** requests die.

**Streaming** passes the file along piece by piece, like water through a pipe:

```js
await pipeline(request, inspect, createWriteStream(temporary));
```

| Language | How |
|---|---|
| Node.js | `pipeline` from `node:stream/promises`; `busboy` for forms |
| Python | FastAPI's `UploadFile`, reading in chunks |
| Go | `io.Copy(file, http.MaxBytesReader(w, r.Body, limit))` |
| Java | `request.getInputStream().transferTo(out)` |
| C# | `request.Body.CopyToAsync(file)` |

Many frameworks do hold it in memory by default. Look it up for yours.

## Don't believe anything about it

```
a PNG                          200 {"name":"….png","size":1048580,"sha256":"509d803d…"}
HTML that says it is a PNG     415 not a PNG, JPEG or PDF
150 MB                         413 more than 100 MB
```

**The size.** Count the bytes as they arrive. `Content-Length` can be missing, or a lie. Use it only to refuse early.

**The type.** The file name and `Content-Type` are whatever the sender typed. Look at the first bytes: a PNG always begins with `89 50 4e 47`.

Even that only says how a file **begins**. For pictures, the best protection is to open the image and save it again as a new one. That also removes hidden data, such as **the GPS position of the user's home**, which phones write into photos.

**The name.** Never use it for the file on disk. `../../app.js` is a name too. Make up a random one, and keep theirs in the database for showing.

**What's inside.** A small zip can unpack to hundreds of gigabytes, and a tiny picture can be 50,000 pixels wide. Limit what comes **out**. For files that others will download, use a virus scanner, and keep the file hidden until it has finished.

### Refusing politely

An early version of this example simply hung at the 150 MB file. In Node, when `pipeline` stops because of an error, it also closes the connection, so the message "more than 100 MB" was never sent. The user would have seen "network error" and tried again.

```js
await pipeline(input.iterator({ destroyOnReturn: false }), inspect, …);
```

Always test what the **user** sees when you refuse something.

### Finish, or leave nothing

Write to a temporary name, and rename at the end. Then nobody ever sees half a file, and if something breaks, you delete the temporary one.

## Where should files live?

**Not on your server's disk.** With two servers, half your users can't see their picture, and with containers, everything is gone after a deploy. **Not in the database** either, apart from very small ones. They make backups huge.

Use **object storage**: Amazon S3, Google Cloud Storage, Azure Blob or Cloudflare R2. Keep the address, size, type and owner in your database.

## Let them upload straight to storage

Why should 2 GB go through your server only to be passed on? Give the browser a **signed link** and let it upload directly:

```
1. browser → you          "I want to upload a photo, 3 MB, JPEG"
2. you → browser          a link that works for 5 minutes, for this one file
3. browser → storage      the file itself
4. browser → you          "done"     → you check it's really there, and what it is
```

The link contains its own permission, as a signature:

```
with the link                  200 {"name":"….jpg","size":1048579,"sha256":"10be377d…"}
changed to someone else's id   403 wrong signature
after it expired               403 this link has expired
```

The example builds one by hand to show the idea. With S3, the SDK makes them (`getSignedUrl`), and they're called **presigned URLs**.

- **Limit the size and type in the link itself** (S3's "presigned POST" can).
- **You choose the name**, not the browser.
- **Don't trust step 4.** Look at the file yourself. People can also stop halfway, so clean up files that nobody claimed. Storage services can do that automatically.
- Put new uploads in a separate place until they've been checked.

### Very large files

On a phone, a 2 GB upload will break off. Split it into pieces and send each one separately, so that only the broken piece has to be sent again. S3 calls this **multipart upload**, and **tus** is an open standard for it. Delete unfinished ones after a few days. They cost money and don't show up in
the normal list.

## Giving files back

- **From another domain**, such as `usercontent-shop.com`. If an uploaded HTML or SVG file opens on your own domain, its scripts run as **your site**.
- `Content-Disposition: attachment` makes the browser download it and not open it. Add `X-Content-Type-Options: nosniff`.
- **Private files:** check permission, then answer with a signed link that works for a minute. An address that's merely hard to guess gets shared.
- Support `Range`, or videos can't jump to the middle. Storage services and CDNs do this for you.

## Cheat sheet

```
memory      stream it, never collect it
size        count the bytes
type        look at the first bytes; for pictures, open and save again
name        make up your own; keep theirs for showing
store       object storage, details in the database
large       signed link, straight to storage; check afterwards
serve       from another domain, as a download, private ones by short link
```

---

[← 03. Webhooks](./03-webhooks.md) · [26 index](./README.md)
