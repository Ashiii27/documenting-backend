# Node.js Essentials

The mechanics of actually *running* Node code: the prompt, the entry point, the
globals you get for free, and the module system that stitches files together.

## Contents

1. [REPL](./01-repl.md) — the interactive prompt, dot-commands, and what it's
   good for.
2. [Running .js files](./02-running-js-files.md) — entry points, args, exit codes,
   the useful flags, and how a file's module type is decided.
3. [Global objects](./03-global-objects.md) — `__dirname`, `__filename`,
   `process`, and the difference between real globals and CJS wrapper params.
4. [CommonJS modules](./04-commonjs-modules.md) — `require` / `module.exports`,
   caching, the `exports` alias trap, circular requires.
5. [ES Modules](./05-es-modules.md) — `import` / `export`, `import.meta`, top-level
   await, JSON imports, interop.
6. [How the module system works](./06-how-module-system-works.md) — the CJS
   wrapper function, resolution algorithm, ESM's three phases, dual-package hazard.

## The mental model

**A Node process is one entry file plus a graph of modules that import each other.**

```
node app.js
     │
     ├─ the entry file is loaded and executed
     ├─ each `require`/`import` is resolved to a file on disk
     ├─ each resolved file is executed ONCE, then cached
     └─ the process stays alive while there's pending work (I/O, timers, handles)
        and exits when there isn't
```

Three consequences that explain most "why did it do that?" moments:

1. **Modules are singletons.** Loading twice gives you the same instance, so
   module-level state is process-wide state.
2. **Load order is execution order.** Top-level side effects run when the module is
   first required — not when you'd prefer.
3. **Nothing is global unless Node says so.** `__dirname` and `require` are
   *parameters* of a function Node wraps your file in, which is why they vanish in
   ESM.

## Which module system am I in?

```
                    ┌──────────────────────┐
   file ends in     │ .mjs        → ESM    │
   ───────────────▶ │ .cjs        → CJS    │
                    │ .js → nearest        │
                    │        package.json  │
                    │        "type":       │
                    │        "module" → ESM│
                    │        else → CJS    │
                    │        (or syntax    │
                    │         detection)   │
                    └──────────────────────┘
```

Quick runtime check:

```js
// CJS
typeof module !== 'undefined' && typeof require === 'function'

// ESM
typeof import.meta !== 'undefined'
```

## One-line comparison

| | CommonJS | ESM |
|---|---|---|
| Load | `require` | `import` |
| Export | `module.exports` | `export` |
| Timing | sync, at call site | async, whole graph first |
| `__dirname` | ✅ | ❌ → `import.meta.dirname` |
| Extensions | optional | **required** |
| Top-level `await` | ❌ | ✅ |
| Bindings | snapshot | live |
| Tree-shakeable | ❌ | ✅ |

## Practical recommendation for new code

**Use ESM.** It's the standard, it's what browsers use, it's what tooling optimises
for, and the ecosystem has largely moved. Concretely:

```json
{ "type": "module" }
```

```js
import fs from 'node:fs/promises';
import path from 'node:path';

const dir = import.meta.dirname;
export const load = async (name) => JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'));
```

Then use `createRequire` for the rare CJS-only dependency, and keep `.cjs` for the
occasional config file that a tool insists on loading with `require`. Don't mix
systems inside one file — the loader can't always tell what you meant
(`ERR_AMBIGUOUS_MODULE_SYNTAX`).

## Version notes

These examples were run on **Node v22.22.3**, and outputs quoted verbatim come
from that runtime. Behaviours that depend on version:

| Behaviour | Needs |
|---|---|
| `require()` of a sync ES module | Node 22.12+ / 23 |
| Module syntax detection for `.js` | Node 22.7+ (default), unflagged later |
| `import.meta.dirname` / `.filename` | Node 20.11+ |
| `import … with { type: 'json' }` | Node 22 (older: `assert`) |
| `--env-file` | Node 20.6+ |
| TypeScript type stripping | Node 22.6+ (`--experimental-strip-types`), on by default later |
