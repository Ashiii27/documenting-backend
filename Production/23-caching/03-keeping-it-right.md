# 03. Keeping It Right

> The price changed. The database knows. When does the cache find out?

> **Verification:** output from [`examples/stale.py`](./examples/stale.py) with Redis 8. The database is a Python dict, and the steps run in a fixed
> order, so the bad timing happens every time.

## Six tries

The price goes from 10 to 12 (in line 3, to 11 and then 12):

```
1. forgot about the cache              database 12   cache 10     WRONG until it expires
2. cleared the cache, then saved       database 12   cache 10     WRONG until it expires
3. two writers update the cache        database 12   cache 11     WRONG until it expires
4. saved, then cleared the cache       database 12   cache empty  ok
5. the same, with a slow reader        database 12   cache 10     WRONG until it expires
6. slow reader, but with versions      database 12   cache 12     ok
```

**1. Forgetting.** It's rarely on the main path. It's the admin tool, the nightly import, or the colleague who fixed something by hand in SQL.

**2. Clearing first.** Between "clear" and "save", a reader comes along, finds nothing, reads the old price, and puts it back.

**3. Updating the cache with the new value.** Two writers, A and B. The database ends with B's value. But A's message to the cache was slower and arrives
last. Now they disagree.

**4. Save, then delete the key.** This is the one to use. Whoever asks next reads the new value.

**5. Even that has a gap.** A reader finds nothing, reads 10 from the database, and is then delayed. Meanwhile the writer saves 12 and deletes the key. Now
the reader wakes up and stores 10.

That needs unlucky timing, and it's rare. With a lot of traffic, rare things happen every day.

```mermaid
sequenceDiagram
  participant R as Slow reader
  participant C as Cache
  participant D as Database
  participant W as Writer
  R->>C: price?
  C-->>R: nothing here
  R->>D: price?
  D-->>R: 10
  Note over R: is delayed…
  W->>D: save 12
  W->>C: delete the key
  R->>C: store 10
  Note over C,D: cache 10, database 12
```

**6. With versions.** Store a version number beside the value, and refuse to replace a newer one with an older one:

```lua
local current = tonumber(redis.call('hget', KEYS[1], 'version') or '0')
if tonumber(ARGV[1]) <= current then return 0 end
```

Redis runs such a script in one go, so nothing can come in between.

(In this version the writer **stores** the new value and doesn't delete the key. If it deleted the key, the version would be gone too, and the slow reader could
still store the old price.)

## The safety net

**Give every key an expiry time.** Then every mistake above, including the ones you haven't thought of, repairs itself.

"Wrong until it expires" is a small problem if that's 60 seconds, and a big one if it's never. So ask the product question: *how old may this be?*

| Data | How old is fine? |
|---|---|
| News, product lists | a minute |
| Number of likes | several minutes |
| Exchange rates on a page | an hour, if you show the time |
| Stock, on the product page | a few seconds |
| Stock, **at checkout** | not at all. Ask the database |
| Permissions, account blocked | not at all, or a few seconds, chosen on purpose |

Show the cached value, and **decide** with the real one. A price on a list may be a minute old. The price you charge may not.

## Things that make clearing hard

**One change, many keys.** A product is on its own page, in three lists, and in the search results. Either keep a set of the keys that contain it ("tags"), or let
the lists expire quickly and clear only the product's own page.

**Several servers with their own memory.** Deleting a key in Redis doesn't touch the copies inside each program. Tell them through Redis pub/sub, or keep those only for
a few seconds.

**The delete can fail.** The database has saved, and then Redis doesn't answer. Two systems again, so it's
[the dual write problem](../24-background-jobs-and-queues/04-saving-and-telling.md). The expiry time covers small mistakes. For important data, clear the cache from an
outbox.

**A database copy that's behind.** You save to the main one, delete the key, and the next reader fills the cache from a **replica** that hasn't got the change
yet. Read from the main one when filling the cache after a change.

**A transaction that isn't finished.** Delete the key **after** the commit. Before it, others still see the old value.

## "I saved it, and it's still the old one!"

Even when a minute's delay is fine for everybody else, the person who made the change expects to see it. This is called **read-your-own-writes**. For a short time after
somebody changes something, skip the cache for them, or show the new value straight from the answer to their save.

## Cheat sheet

```
writing       save → commit → delete the key          (don't update it)
every key     has an expiry time: it repairs what you missed
racing        store a version; never replace newer with older
show          from the cache     decide: from the database
the author    must see their own change at once
```

---

[← 02. The cache in HTTP](./02-the-cache-in-http.md) · [23 index](./README.md) · **Next:** [04. When a popular key expires](./04-when-a-popular-key-expires.md) →
