# 02. Tests That Notice

> A test has one job: to fail when the code is wrong. Many tests can't.

> **Verification:** output from [`examples/node`](./examples/node/) on Node 26 and
> [`examples/go`](./examples/go/) on Go 1.27.

## What a good test looks like

```js
test('the leftover cent goes to the first person', () => {
  assert.deepEqual(split(100, 3), [34, 33, 33]);
});
```

- **The name says what should happen**, not `test split 2`. When it fails in six months, the name is the
  first thing you'll read.
- **Three steps:** set up, do one thing, check it. Here they fit on one line.
- **The answer is written out.** `[34, 33, 33]` was worked out by a person. If the test calculated it with
  the same formula as the code, both would be wrong together.

## Tables: one line for each case

```js
for (const [cents, percent, expected] of [
  [1000, 0, 1000],   // no discount
  [1000, 10, 900],
  [1000, 100, 0],    // free
  [0, 50, 0],
  [999, 50, 500],    // half a cent rounds up
]) {
  test(`${percent}% off ${cents} is ${expected}`, () => assert.equal(discounted(cents, percent), expected));
}
```

When a new case costs one line, people add it. Every language has a way to do this:

| Language | How |
|---|---|
| Python, pytest | `@pytest.mark.parametrize("cents, percent, expected", [...])` |
| Go | a map or slice of cases, and `t.Run(name, …)` ([example](./examples/go/cart_test.go)) |
| Java, JUnit | `@ParameterizedTest` with `@CsvSource` |
| C#, xUnit | `[Theory]` with `[InlineData(1000, 10, 900)]` |

## Check a rule, not one answer

You can't list every bill and every number of people. But some things must **always** be true:

```js
for (let i = 0; i < 2000; i++) {
  const cents = Math.floor(Math.random() * 100_000);
  const people = 1 + Math.floor(Math.random() * 20);
  const parts = split(cents, people);
  const label = `split(${cents}, ${people})`;       // so a failure can be repeated
  assert.equal(parts.reduce((a, b) => a + b), cents, label);
}
```

"The parts add up to the total" is checked 2,000 times in about 10 milliseconds. This is **property-based
testing**. Good properties are easy to find once you look:

- there and back: `parse(format(x))` gives `x`
- doing it twice changes nothing more
- the sorted list has the same items as before
- the fast version agrees with the simple, slow version

Print the values when it fails, or you'll never see that case again. Libraries do that for you, and also
shrink the failure to the smallest example: `fast-check` (JavaScript), Hypothesis (Python), jqwik (Java),
FsCheck (.NET), and Go's built-in fuzzing.

## The coverage trap

**Coverage** is the share of your lines that ran during the tests. Many teams demand 80% or more. Look at
this test, from [`weak.mjs`](./examples/node/weak.mjs):

```js
test('discounted works', () => {
  discounted(1000, 10);
  try { discounted(-1, 10); } catch {}
  try { discounted(1000, 101); } catch {}
});
```

It calls the code and checks **nothing**. Its coverage:

```
file      | line % | branch % | funcs % |
cart.mjs  | 100.00 |   100.00 |  100.00 |
```

Perfect. In fact it beats our careful tests, which reach only 80% on branches.

So [`mutants.mjs`](./examples/node/mutants.mjs) asks a better question. It breaks the code in seven small
ways, and runs the tests each time:

```
weak.mjs
  NOT NOTICED  cents < 0  →  cents <= 0
  NOT NOTICED  percent <= 100  →  percent < 100
  NOT NOTICED  percent >= 0  →  percent >= -5
  NOT NOTICED  100 - percent  →  100 + percent
  NOT NOTICED  Math.round  →  Math.floor
  NOT NOTICED  people < 1  →  people < 0
  NOT NOTICED  i < extra  →  i <= extra
  0 of 7 caught

cart.test.mjs
  caught       cents < 0  →  cents <= 0
  caught       percent <= 100  →  percent < 100
  caught       percent >= 0  →  percent >= -5
  caught       100 - percent  →  100 + percent
  caught       Math.round  →  Math.floor
  NOT NOTICED  people < 1  →  people < 0
  caught       i < extra  →  i <= extra
  6 of 7 caught
```

With 100% coverage, a discount could **raise** the price and nobody would know.

This is **mutation testing**. Tools do it properly: Stryker (JavaScript and C#), PIT (Java), mutmut
(Python). It's slow, so run it on the code that matters most, not on everything.

**So what is coverage good for?** Finding what you forgot. A low number means there are gaps. A high number
means nothing by itself.

## Exercise

Look at the second list again. One change wasn't noticed. That gap is real: it was found by running this
script on tests that looked finished.

1. Which case is missing?
2. Add one line to `cart.test.mjs`, and run `node mutants.mjs` until it says `7 of 7`.

<details>
<summary>Answer</summary>

Nobody tested a bill split between **0** people. With `people < 0`, the check lets 0 through. Add this
inside `describe('split', …)`:

```js
test('refuses 0 people', () => assert.throws(() => split(100, 0), RangeError));
```

The branch coverage of 80% was pointing at the same place.

</details>

## Pitfalls

- **`assert.ok(result)`.** Nearly anything is "ok", including the wrong answer.
- **A forgotten `await`.** The test ends before the check runs, and passes.
- **Checking that something throws, but not what.** A typing mistake throws as well.
- **Snapshot tests** that everyone updates without reading.
- **Copying the output into the test.** You've now protected the bug.

## Cheat sheet

```
name           what should happen
answer         written by hand, not calculated the same way
tables         one line per case
properties     what is true for every input? print the input on failure
coverage       low = gaps; high = proves nothing
mutation       break the code: does a test fail?
```

---

[← 01. What to test](./01-what-to-test.md) · [21 index](./README.md) · **Next:** [03. Fakes and real databases](./03-fakes-and-real-databases.md) →
