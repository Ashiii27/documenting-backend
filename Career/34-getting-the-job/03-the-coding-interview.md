# 03. The Coding Interview

> They aren't looking for the answer. They have it. They want to see how you get there, and whether they'd like to be there with you.

> **Verification:** this note is a method. The code below was run on Python 3.14.

## Six steps

| | Do | About |
|---|---|---|
| 1 | **Repeat** the problem in your own words, and ask about the edges | 3 min |
| 2 | **An example** by hand, with an odd case | 2 min |
| 3 | **The simple way** first, and what it costs | 3 min |
| 4 | **Better:** where's the repeated work? | 5 min |
| 5 | **Write it**, and say what you're doing | 15 min |
| 6 | **Test it** yourself, with your example, line by line | 5 min |

Don't start to type before step 5. Most people who fail started in minute two.

Questions for step 1: *Can it be empty? Are there doubles? Negative numbers? Is it sorted? How big does it get?* The last one tells you which solution they expect.

## What it costs

| Name | Say | 1 million items | Typical |
|---|---|---|---|
| O(1) | always the same | 1 step | look up in a hash map |
| O(log n) | halving | 20 | binary search |
| O(n) | once through | 1 million | a loop |
| O(n log n) | sorting | 20 million | sort |
| O(n²) | everyone with everyone | 1,000,000 million | a loop in a loop |

If the list has up to about 5,000 items, n² is fine. With a million, you need n log n or better.

## The patterns

Hundreds of problems use about a dozen ideas:

| You read | Think of |
|---|---|
| "find two that…", "have I seen this?", "count" | **hash map** |
| sorted list, pairs, from both ends | **two pointers** |
| "the longest / shortest stretch that…" | **sliding window** |
| sorted, or "the smallest value that still works" | **binary search** |
| brackets, "the next larger one", undo | **stack** |
| the k largest, "always the smallest next" | **heap** |
| tree | **recursion**: solve it for left and right |
| shortest path, fewest steps | **breadth-first search** |
| connected areas, "is there a way?" | **depth-first search** |
| things that depend on others | **topological sort** |
| all combinations | **backtracking** |
| "how many ways", "the best", overlapping parts | **dynamic programming** |
| overlapping times | **sort by start**, then go through |

Do 5 to 8 of each. That's 75 to 100 altogether, and it's enough for most. **Understanding beats counting.**

## An example, out loud

*"Given a text, find the length of the longest part without a repeated letter."*

> "So for `abcabcbb` it's 3, `abc`. For an empty text it's 0. Do capitals count as different? Yes, all right.
>
> The simple way is to look at every start and every end. That's n² parts, and checking each makes n³. Too slow.
>
> I'm checking the same letters again and again. If I know that `abc` has no doubles and `a` comes next, I only have to move the start past the old `a`. So: a window that slides, and a map with the last place of each letter."

```python
def longest_unique(text):
    last_seen, start, best = {}, 0, 0
    for i, letter in enumerate(text):
        if last_seen.get(letter, -1) >= start:   # it's inside the window
            start = last_seen[letter] + 1
        last_seen[letter] = i
        best = max(best, i - start + 1)
    return best
```

> "Let me go through `abba`. After `ab` the best is 2. The second `b`: seen at 1, start becomes 2. Then `a`: it was seen at 0, but that's **before** the start, so I mustn't jump back. That's what `>= start` is for. The best stays 2. Right.
>
> Once through, so O(n), and memory for as many letters as there are different ones."

Trying `abba` is what convinces people. It's exactly the case where a careless version goes wrong.

## When you're stuck

- **Say so**, and say where: "I can do it in n². I'm looking for a way not to search again."
- Try a smaller case by hand and watch what **you** do.
- Would it help if it were sorted? If I had a hash map?
- Take the hint, and thank them.
- **Write the simple solution.** A working n² beats half a clever one.

## In backend interviews

Many companies ask something closer to the work:

- a small API, live, with validation and tests
- **find the bug** in code you've never seen
- add a feature to an existing program
- a rate limiter, a cache with a size limit (LRU), a job queue in memory
- a data model for something, and three queries

For these, practise with the [ticket shop](../../Projects/33-projects/tickets/), against the clock.

### A task to do at home

- Do **what they asked**, very well. Not three times as much.
- It must start on the first try, on an empty machine. Try it.
- Tests for what matters, and a README with your decisions and **what you left out on purpose**.
- Keep to the time they gave, and say so: "After 4 hours I stopped. Next I'd…"

If AI tools are allowed, say how you used them. If they aren't, don't. People notice when somebody can't explain their own code.

## On the day

- Water, paper, a quiet place, and a tested camera and microphone.
- Read the whole task before you begin.
- **Silence is the only real mistake.** If you need a moment, say: "Let me think for a minute."
- One bad round isn't the end. Start the next one fresh.

---

[← 02. Résumé and applying](./02-resume-and-applying.md) · [34 index](./README.md) · **Next:** [04. Sixty backend questions](./04-sixty-backend-questions.md) →
