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

## Not measured

- An edit that changes an item's children rather than rebuilding it with the same name.
- Process memory, and the JavaScript heap.
- Any fix.
