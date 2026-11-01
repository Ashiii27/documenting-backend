# 07. Populate (References Between Models)

> `populate` is Mongoose's join. It is not magic and it is not free: know
> exactly which queries it runs, and when to embed instead.

> **Verification:** `populate` needs a live server (it issues additional
> queries), which the build sandbox did not have. The schema side — declaring
> `ref`, virtual populate definitions — is verified. Query transcripts below are
> documented behaviour, clearly not captured output.

## The problem

```js
const posts = await Post.find().limit(10);
posts[0].author        // ObjectId("65f1…")  ← an id, not a user

for (const p of posts) p.author = await User.findById(p.author);   // N+1: 11 queries
```

Populate does the same job in **2 queries** (one for the parent collection, one
`$in` query for all referenced ids) instead of N+1.

## Declaring a reference

```js
const postSchema = new mongoose.Schema({
  title:  { type: String, required: true },
  body:   String,
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  tags:   [{ type: mongoose.Schema.Types.ObjectId, ref: 'Tag' }],
});
```

- `type: ObjectId` stores the id
- `ref: 'User'` names the **model** (not the collection) to resolve it
- the field is still an id until you populate it

## Populating

```js
// single path
const posts = await Post.find().populate('author');

// several paths, with per-path options
const posts = await Post.find().populate([
  { path: 'author', select: 'name email' },
  { path: 'tags', select: 'label' },
]);

// filter which referenced docs come back
const posts = await Post.find().populate({
  path: 'comments',
  match: { approved: true },
  options: { sort: { createdAt: -1 }, limit: 5 },
});

// only some posts need it
const post = await Post.findById(id).populate('author');
```

`populate` works on documents and on queries, and is chainable.

## What populate actually runs

```
Post.find().populate('author')
   ├── db.posts.find({})                                  → 10 posts
   └── db.users.find({ _id: { $in: [id1, id2, id3] } })    → matching users
```

Two round trips, regardless of how many posts — provided the referenced ids are
indexed (they are, since `_id` is). That is why populate is not the N+1 problem,
and why `for` + `await` is.

## Deep populate and its cost

```js
Post.find().populate({
  path: 'author',
  populate: { path: 'company', select: 'name' },
});
```

Each level is another query. Three levels deep across a 500-item list is where
populate starts costing more than a relational join would.

## Virtual populate (references stored on the *other* side)

Sometimes the child holds the parent id (comments know their post), but you want
`post.comments`:

```js
postSchema.virtual('comments', {
  ref: 'Comment',
  localField: '_id',
  foreignField: 'post',
});

postSchema.set('toJSON', { virtuals: true });

// usage — identical to a real array
const post = await Post.findById(id).populate('comments');
```

This is the idiomatic pattern for one-to-many where the child is large or
independently updated: store the id once, expose the "array" as a virtual.

## Embed or reference — the decision

```
Is the child bounded (a handful, or a hard max)?
├── no  → reference (a comment stream, an activity log)
└── yes
     ├── is it always read with the parent?  → embed
     └── is it queried/updated on its own?   → reference
```

| Signal | Embed | Reference |
|---|---|---|
| Read pattern | always fetched with parent | fetched alone or in other views |
| Size | bounded (≤ a few hundred) | unbounded / thousands |
| Update pattern | updated with parent | updated independently, often |
| Sharing | belongs to exactly one parent | shared across parents |
| Atomicity | one document write is atomic | needs a transaction |
| Duplication | duplicates data if shared | single source of truth |

A blog post with 5 tags → embedded ids or embedded strings. A post with 4,000
comments → reference, and paginate them.

## `select` and `lean` with populate

```js
const posts = await Post.find()
  .populate({ path: 'author', select: 'name -_id' })   // never ship password hashes
  .lean();
```

Two rules:

1. **Always `select`** what the client needs. `populate('author')` on a `User`
   model will happily ship `passwordHash` if it is a normal field.
2. `lean()` still works with populate — the populated values become plain
   objects.

## Missing references

If the referenced document was deleted, `populate` leaves the field `null`:

```js
const post = await Post.findById(id).populate('author');
post.author   // null  — not an error, not undefined
```

That is correct behaviour and worth handling in serialisation:

```js
res.json({ ...post.toJSON(), author: post.author ?? { name: '[deleted user]' } });
```

Dangling refs are the document-model analogue of a nullable foreign key — except
the database will not stop you from creating them. If that matters, you want a
relational database (see [14/02](../14-data-persistence-concepts/02-sql-vs-nosql.md)).

## When not to populate

- **Reporting/aggregation** — use `$lookup` in an aggregation pipeline, or keep
  the data denormalised.
- **Hot lists** — expensive per request; consider caching the resolved shape or
  storing a small denormalised summary (`authorName`) next to the id and keeping
  it in sync deliberately.
- **Anything in a loop** — `for (const p of posts) await p.populate(...)` is
  N+1 with extra steps.

## Pitfalls

- **Populating inside a loop** — `for (const p of posts) await p.populate(...)`
  is N+1 with extra steps. Populate on the query, once.
- **No `select`** — populated documents arrive with every field, including
  anything you would never ship, like a password hash.
- **Deep populate on a list** — each nesting level is another query per request;
  three levels on 500 rows is where it becomes the bottleneck.
- **Assuming populate guarantees a reference** — a deleted target yields `null`,
  and nothing in MongoDB prevents dangling refs.
- **`populate` vs `$lookup`** — populate runs in the driver (two round trips and
  in-memory matching); `$lookup` runs in the server. For reporting, prefer the
  aggregation pipeline.
- **Embedding unbounded arrays** to avoid populating — the 16 MB document limit
  is a hard wall, and it arrives without warning.

## Cheat sheet

```
schema    author: { type: ObjectId, ref: 'User' }

populate  .populate('author')
          .populate([{ path: 'author', select: 'name' },
                     { path: 'tags', options: { sort: { label: 1 } } }])
          nested: { path: 'author', populate: { path: 'company' } }

virtual   postSchema.virtual('comments', { ref: 'Comment',
                                           localField: '_id', foreignField: 'post' })

cost      2 queries per populated path (not N+1)
          + 1 per nesting level — watch deep populate on lists

safety    always select: 'name email' — populated docs expose every field
          deleted ref → null, and the DB will not prevent dangling refs

embed     bounded, owned, read together
reference shared, unbounded, independently updated
```

---

[← 06. Schema Methods & Statics](./06-methods-and-statics.md) · [15 index](./README.md) · **Next:** [15b. PostgreSQL + Prisma](../15b-postgresql-prisma/) →
