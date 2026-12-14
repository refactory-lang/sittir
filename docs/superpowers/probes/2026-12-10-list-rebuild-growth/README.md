# Arena memory under repeated list rebuilds

How much arena memory a transform holds when it rebuilds a list of a live tree over and over, in arena
storage, with `$with` (the way a list is rebuilt today).

## Running it

From the repository root, with the rust and python packages generated and built:

```sh
pnpm exec tsx docs/superpowers/probes/2026-12-10-list-rebuild-growth/probe.mts [<change>:<items>...]
```

With shapes named (`edit:1000 nested:3000`), only those run. The whole run takes about 20 minutes, most
of it the nested shape at 3000 items. [`outputs/growth.md`](outputs/growth.md) is the run the figures
for the reorder, edit and keep shapes come from: master at a32e96b0d, darwin arm64, one run.
[`outputs/edit-and-nested.md`](outputs/edit-and-nested.md) is the run of the edit and nested shapes at
1000 and 3000 items: master at aaf76d583, darwin arm64, one run. The figures are the engine's own byte
counts (`arenaMemory()`), not process memory.

## What a step does

A parsed file of N functions is the live tree. Each step replaces the root with
`root.$with.statements(...items)` and releases the previous root.

- **reorder:** one item moves. No item is rebuilt.
- **edit:** one item, chosen from a fixed sequence, is rebuilt (`item.$with.name(item.name())`) first.
  This is what a transform editing items in a list does.
- **keep:** edit, but the previous root is not released.
- **nested:** each function's body holds four functions of its own. One of them, in one body, is
  rebuilt, then the body (`body.$with.statements(...)`), then its function (`$with.body(...)`), so a
  step rewrites the body's run and the root's.

## Terms

- **Built bytes:** chunk bytes above what the parsed trees took before the first step.
- **Dense:** the chunk bytes one copy of the rebuilt records takes when they are written once, side by
  side. It is not the arena spec's "live words", so the two multiples compare only roughly. Below about
  10 KiB, chunk rounding dominates it, so read those rows by their bytes.

## Results

The level built bytes settle at (rust; python is within a few percent):

| shape | items | live roots | built MiB | ÷ dense |
|---|---|---|---|---|
| reorder | 100 | 1 | 0.07 | (rounding) |
| edit | 100 | 1 | 0.5–0.7 | (rounding) |
| edit | 300 | 1 | 3.4 | 120 |
| edit | 1000 | 1 | 27 | 300 |
| edit | 3000 | 1 | 177 | 650 |
| edit | 100 | 100 | 54 | 57 |
| keep | 100 | 1 | no level: about 490 bytes a step | |
| nested | 1000 | 1 | 114 | 230 |
| nested | 3000 | 1 | 708 | 470 |

The edit levels at 1000 and 3000 items, measured again at aaf76d583 beside the nested ones, are 28 and
177 MiB.

- **Releasing matters most.** Without it, built bytes grow with every step.
- **With release, every shape settles.** It takes until every item has been rebuilt once, which is many
  steps: about 8,000 for 1000 items, 24,000 for 3000, and 120,000 for 100 roots of 100 items. A shorter
  run sees only linear growth.
- **For one list, the level grows close to the square of its length.** A 3000-item list holds 177 MiB
  where one dense copy takes 0.27 MiB.
- **Many short lists behave as the arena spec found.** 100 roots of 100 items settle at 57× dense,
  against the spec's about 50× live words for a hundred roots.
- **Reordering alone costs nothing:** with no record outliving a step, old chunks are freed whole.
- **An edit inside an item costs more than an edit of the item.** The nested shape settles about four
  times higher than the edit shape at the same number of items, and later: at about 40,000 steps for
  1000 items and 100,000 for 3000. Its dense set is larger too, so the multiples differ less. A step
  writes the rebuilt inner function, the body's run and record, the function's record and the root's
  run; which of them keep chunks live is not measured here.

## Why the long list is expensive

A chunk is freed only when nothing in it is live. Each step writes a whole new list (about 4 bytes an
item, plus the new item), and one rebuilt item survives it, so a chunk stays until every survivor in it
has been replaced, which takes longer the more items there are.

About half of the level comes from the first rebuild of each item. In the shape where every item is
rebuilt once before the first step, 1000 items settle at 14 MiB instead of 27. The likely reason is that
a first rebuild writes entries that later rebuilds of the item share, so they never die; this probe does
not show which entries those are.

## A long run in a chunk of its own

A run of `ARENA_LONG_RUN_WORDS` words or more is written to a chunk sized exactly to it, so a superseded
run frees its chunk whatever else lives on. The edit and nested shapes on rust with that threshold at
256, 1024 and 4096 words ([`outputs/long-run-256.md`](outputs/long-run-256.md),
[`-1024`](outputs/long-run-1024.md), [`-4096`](outputs/long-run-4096.md); darwin arm64, one run each),
peak built MiB:

| shape | items | master | 256 | 1024 | 4096 |
|---|---|---|---|---|---|
| edit | 1000 | 28 | 1.4 | 28 | 28 |
| edit | 3000 | 178 | 3.3 | 3.3 | 178 |
| nested | 1000 | 116 | 8.9 | 116 | 116 |
| nested | 3000 | 713 | 20.5 | 20.5 | 713 |

- **A root's run is one word an item, and its length.** 1000 items make a 1001-word run, which only the
  256-word threshold reaches; at 4096 neither list's run does, and every figure matches master's.
- **The levels no longer settle near the square of the length, but they have not settled.** They rise
  slowly to the last step: the edit shape at 3000 items reads 2.84, 3.11 and 3.25 MiB over its last
  8,000 steps. Each step still writes the rebuilt item and the root's record into shared chunks, where
  rebuilt items that live on keep them; that these are what still grows is likely, not measured here.
- **No step cost shows at 256.** Its time at 256 against 4096, where the 1000-item lists take no chunk
  of their own: edit, 333 µs against 345; nested, 373 against 373. These are single runs, not paired.
- **The paired runner's construction rows cannot see the threshold; its parsed long-list row times it.**
  The construction cases build 2000 and 8000 function roots, each with an empty body, and rename each
  one, so they write no run. Over two runs each against master, row by row, 256 came out at 0.72–1.19
  of no threshold, though both ran the same code, and master against itself at 0.58–1.41; every pair
  was marked contaminated (idle 61–80%). The parsed long-list row (the `list` worker) edits a
  49,153-item list once, writing a run of 49,155 words: at 256 it takes a chunk sized to it and the
  open chunk stays open, where master opens a shared chunk at least its size that the records written
  after it share. That row records no memory, and its one edit supersedes no run, so it cannot show
  the settled level; it was not in these runs.

The threshold kept is 256 words.

## Not measured

- An edit that changes an item's children rather than rebuilding it with the same name.
- Process memory, and the JavaScript heap.
- Python's levels with a chunk of its own for a long run.
- A paired timing of a list rebuild, which writes a long run each step.
