# 01. One Program, Clear Rooms

> A house with rooms is easier to live in than one big hall. You don't need a separate building for each room.

> **Verification:** output from [`examples/boundaries.mjs`](./examples/boundaries.mjs) on Node 26.

## Start with a monolith

A **monolith** is one program, deployed as a whole. The word has a bad reputation it doesn't deserve. For a new product it's nearly always right:

- one thing to run, deploy and debug
- a function call between parts, and not a network call
- **one database transaction** across everything
- easy to change your mind about where things belong

That last point matters most. At the beginning you don't know the right boundaries yet. Moving code between folders takes an afternoon. Moving it between services takes months.

Shopify and Stack Overflow served enormous numbers of people from what is mostly one program.

## What goes wrong

It isn't the size. It's that everything touches everything. The order code reads the customer table directly. The invoice code calls a helper deep inside shipping. After two years, nobody can change anything without breaking something elsewhere. That's a **big ball of mud**.

## A modular monolith

One program, with walls inside:

```
shop/
  catalog/     index.mjs  ← the front door      storage.mjs  ← private
  orders/      index.mjs
  payments/    index.mjs
  modules.json
```

Three rules:

1. **Folders are named after the business**, not after the technique. `orders/`, `payments/` and `catalog/`, not `controllers/`, `models/` and `utils/`. When you change how ordering works, everything you need is in one place.
2. **Others use only the front door.** `orders` may call `priceOf()` from `catalog/index.mjs`. How the catalog stores its products is nobody's business.
3. **Each module owns its tables.** No other module reads or writes them, not even in a clever join.

And they may only depend on each other in one direction:

```json
{ "catalog": [], "payments": [], "orders": ["catalog", "payments"] }
```

If two modules need each other, they're really one, or something in the middle is missing.

```mermaid
flowchart LR
  subgraph shop["one program, one deployment, one database"]
    direction LR
    orders["orders"] -->|"front door"| catalog["catalog"]
    orders -->|"front door"| payments["payments"]
    orders --- to[("orders tables")]
    catalog --- tc[("catalog tables")]
    payments --- tp[("payments tables")]
  end
```

## Rules need a guard

Rules on a wiki last until the first busy week. So let a program check them. The example has one, in about 25 lines:

```
all modules keep to the rules
```

And after somebody took two shortcuts:

```
✗ catalog/index.mjs: "catalog" may not use "orders"
✗ orders/index.mjs: use catalog/index.mjs, not catalog/storage.mjs
2 broken rules
```

Put it in [CI](../../Operations/28-docker-cicd-deployment/03-ci.md), and the walls stay up. There are ready-made tools for this:

| Language | Tool |
|---|---|
| Node.js | `dependency-cruiser`, or lint rules for imports |
| Python | `import-linter` |
| Go | `internal/` folders: **the compiler** refuses the import |
| Java | ArchUnit, Spring Modulith |
| C# | separate projects with `internal`, NetArchTest |

## Where to draw the lines

- **What changes together belongs together.** Look at your Git history. Which files are always in the same commit?
- **Listen to the words.** For sales, a "customer" is a possible buyer. For support, it's someone with a problem. The same word with two meanings is a boundary. In domain-driven design, this is a **bounded context**.
- **Follow the people.** Systems end up shaped like the teams that build them. That's **Conway's law**.
- **Small front doors.** If a module exports forty functions, the line is in the wrong place.

## Copying is sometimes right

An order should store the product's name and price **as they were when it was bought**. It looks like duplicate data, but it isn't: it's a different fact. If you only store the product's id, last year's invoices change when the price does.

## Cheat sheet

```
start          one program, one database
folders        by business area, not by technique
front door     index: everything else is private
tables         each belongs to one module
direction      one way only, no circles
guard          a check in CI
```

---

[31 index](./README.md) · **Next:** [02. Splitting it up](./02-splitting-it-up.md) →
