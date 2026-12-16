# What a surviving comment holds

The experiment starts at `0c21a95`. The input is a Rust array with one block comment per identifier. The destination is a new list that keeps either one or 32 identifiers with their comments.

Run `node docs/superpowers/probes/2026-12-15-root-backing/retention.mjs` from a built checkout with its matching Rust addon. Set `SITTIR_DIR` to a second built checkout to run the same script there. The script uses a fresh arena for every case, checks rendering after source release, and requires zero live entries after releasing the destination.

## Two ways to keep a comment

Placing an identifier in a new list copies its observed trivia to the destination site. A simple capture can travel by value. Explicitly assigning the original comment to that site gives the caller a stronger guarantee. Every alias of the comment must still compare equal, including handles to its content obtained before the source went away.

The native release walk drains the normal counts first. For a surviving extra whose parent died, it can intern a single spelling, replace the cell in place, then drop the old read. A wrapper with additional layout, side data or child records keeps its existing representation. The list of possible survivors exists only during release. No ancestor walk or persistent lookup table is needed.

The JS and Rust readers recognize a detached capture by its whole spelling and absence of the original read. The old handle and a new view refer to the same holder and site. JavaScript clears the source string and UTF-8 index when the queued releases reach native code.

## Retained bytes

These are `diagnostics.arenaMemory().chunks` immediately after releasing the source root, with the **last** element kept. Count tables are reported separately by the script. The measurements exclude V8 heap, process RSS and peak allocation during release.

| Items | Input bytes | Placed on base | Placed here | Explicit on base | Explicit here |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 800 | 13,403 | 169,088 | 9,912 | 174,224 | 68,560 |
| 1,600 | 28,204 | 251,832 | 9,912 | 256,968 | 106,704 |
| 3,200 | 58,604 | 347,776 | 9,912 | 352,912 | 106,704 |
| 6,400 | 119,404 | 474,120 | 9,912 | 479,256 | 106,704 |
| 12,800 | 246,605 | 732,412 | 9,912 | 737,548 | 106,704 |
| 25,600 | 515,405 | 1,359,229 | 9,912 | 1,364,365 | 106,704 |

Keeping the first comment explicitly retained 35,184 bytes at every size. An explicitly shared record pins the word chunk that contains its address.

## Keeping 32 comments

The same 25,600-item input shows why the location of shared comments matters. The adjacent case keeps the first 32 items. The scattered case samples evenly from the first to the last.

| Selection | Placed on base | Placed here | Explicit on base | Explicit here |
| --- | ---: | ---: | ---: | ---: |
| Adjacent | 1,282,933 | 9,912 | 1,297,161 | 44,276 |
| Scattered | 3,075,893 | 9,912 | 3,090,121 | 1,837,236 |

The scattered case can retain more than the entire input's byte length even after releasing the source. Sharing the original comments preserves their addresses across many chunks. Copying the observed comments on placement avoids that cost. All 48 cases on each checkout reached zero live entries after the destination was released.

## Checks against the base

The same 30 test files covering ownership, trivia, identity and error recovery had 77 failures on the base and 67 here. Twelve failures cleared. Two Python cases in `trivia-table.test.ts` newly differ in whitespace on the experiment. One emits a single space before a trailing comment where the fixture expects two. The other emits a final newline. The follow-up for explicit comment sharing kept the same 67 failing assertions as the initial prototype.

The Rust grammar regenerated without a tracked change. With development addons, `validate counts --node-storage arena rust` reported identical values for all 39 numeric counters on the two checkouts. Built render and parse passed 2,976 of 2,976 cases. Read render and parse passed 149 of 150 and portable round trips passed 142 of 150 on each checkout.

## Scope of the retention measurements

At the time of this probe, the ordinary renderer used the edit list and holder templates. Only the separate native tests in `rust/crates/sittir-core/src/spacing/root_backing.rs` exercised publishing output as a new source with per-occurrence UTF-8 spans, including a fully built root and a refusal that leaves the old source intact. See the [subsequent rendering measurements](render.md) for the public path, its memory costs and the remaining limits on child spans.
