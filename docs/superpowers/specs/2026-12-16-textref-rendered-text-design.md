# TextRef redesign: any record can carry its rendered text

**Status:** proposed for review, 2026-12-16. Not built. Written from Pradeep's decisions in the TextRef redesign task, then reviewed against `experiment/root-backing-0c21a95` at `ef805f1` by reading the code; nothing was built or run.

## Verdict

The design holds for built trees and is buildable, with three additions the review found. Reads can use it too, but only by giving up ruling 5's fixed source coordinates (record deduplication spec), which needs a decision before step 4.

1. A change has to be noted on every output a record's text still lives in, not only the newest. Without this, shared records and subtree renders copy stale text (see *Knowing the text is still right*).
2. A node's position becomes its offset in the last output it was rendered into, so after a subtree render it isn't a file position.
3. Line endings have to be spelled by the writer, so the offsets it records are final.

## The rules set for this design

- TextRefs are immutable and keep their arena address. A change makes a new TextRef and points the holder at it.
- Leaf storage stays apart from nodes: a TextRef knows nothing of who holds it.
- A render changes only the cell or record it reaches. Sharing isn't checked.
- No node gets an output-backed TextRef until it is rendered.
- The root carries no address of its own. Any record may carry an optional TextRef to its rendered text, so a later render can copy it whole (the text fast path).
- Parsed and built records work the same way, and everything the render copies or checks goes through TextRefs. Ideally trivia does too.
- Reads are repointed too, and their source frees when nothing names it.
- Counts are per spelling.
- Copy unchanged spans without walking their descendants. Rebase skipped descendants asynchronously after a successful render.
- JS keeps its own materialized strings, so this is about native storage.

## The design

**The last output is the next render's template.** Today a read renders from its source as a template: it copies its span and re-renders only the replaced ranges inside it. The design puts every rendered record on that footing. Its TextRef names its text in the last output, and the next render copies that range and re-renders only the changed ranges inside it. A record with no TextRef yet, such as a newly built one, is walked by the writer as today.

**Where a record keeps its TextRef.** A parsed record already keeps one: the `at` field of its side record, a slice TextRef of its read's source. A built record keeps its TextRef in the same field. Every record header already names a side record in its second word, and side records stack, so a built record with none gets a small one. The field is written in place when only that record holds its side record, and anew otherwise, as rows are today. This keeps parsed and built records identical and leaves header bit 16 unused.

**Leaves and trivia need no new representation.** A leaf cell already names a TextRef by address (`Cell::Leaf`). A trivia row already holds a TextRef cell for a leaf comment, a record cell for a comment record, and a unit cell for a layout member, which carries no text because the writer spells it. Trivia also already lives in one place for parsed and built records: rows in a side record the record's header names (`RowFields`). The store keeps only the sides of a lone root leaf. So trivia text is repointed like a leaf.

**The render.**

1. Reserve the output's entry. `ArenaChunks::number` already hands out a chunk number before its chunk is `put`. `append_text_ref` has to accept an entry in a reserved chunk.
2. Walk from the node being rendered. A record with a TextRef and no changed range inside its range is copied whole. One with changed ranges inside is copied around them, and each changed range is rendered. One with no TextRef is walked.
3. Work inside out. Record each leaf and trivia span as the writer emits it, including runs held until `write_deferred`. Once the children have been emitted, stage the parent's new TextRef over its complete span. For a record copied whole, stage its own TextRef when the copy finishes and skip its descendants. Record the move for each byte-identical run (old entry, old start, length, new start in this output).
4. Publish the output bytes and staged TextRefs together once all byte offsets are final. The caller can use the result immediately. Only the holders skipped inside copied runs still need rebasing.
5. On failure, discard staged TextRefs and moves and return the reserved number. Leave existing holders unchanged.

**Cleanup.** After publication, rebase skipped descendants asynchronously in bounded slices. A copied run has identical bytes in both entries, so a holder within it can still read its old span. Its new start is `new_run_start + (old_holder_start - old_run_start)`. Apply that shift only to spans wholly within the copied run. Replace a live holder's TextRef only if it still names the expected old TextRef. An intervening edit or newer render wins. Keep the move available for forwarding edits under rule 2 while holders still depend on it. Release the old backing when its last dependency goes away.

For example, when rendering `[f(x)]` copies `f(x)` intact, the call gets its new span before the array does. The renderer need not visit `x`. A write at that site before cleanup must affect the next render even if cleanup has yet to run.

**Knowing the text is still right.** Records don't know their parents. As far as the review found, the only writes into an existing record are trivia writes: a new side record of rows swapped into the header's second word, and layout codes rewritten in the header word, natively and in JS (`set_side_of`, `#setRow`). Everything else in a built record is written once while it's built, so a changed child means a new parent, which has no TextRef and is walked. In this design a trivia write replaces only the cell at its site, pointing it at an interned TextRef; today's code writes a new side record of rows unless only one record holds it. Changed ranges are replacement ranges, kept per entry as a read keeps them for its source. Four rules cover trivia writes:

1. A write notes the cell's old TextRef's range as a replacement range on the entry that TextRef names, so the range is exact. A side that was empty has no old TextRef, so the write notes a zero-width range at the start or end of the item at that site.
2. Rebase pending replacements into the coordinates of each affected output before that output can be reused. A replacement already emitted is part of the new bytes and starts clean there. Keep any replacement still needed by an older live output under that entry's key. For a write through a skipped holder before cleanup, follow the copied run's move immediately. Register the replacement under the new entry at `new_run_start + (old_range_start - old_run_start)`, preserving its length and replacement spelling. Use this translation only within a byte-identical run. For a zero-width insertion at a boundary, follow the occurrence that owns the edited site. Cleanup can lag behind this bookkeeping.
3. When a render points a record from one entry to a new one, the new entry keeps a link from the record's range back to its range in the old entry. A replacement range later noted inside that range is noted at the same place in the old entry too, and a link drops when its old entry frees. Cleanup adds none, since a move isn't a new render. A repoint alone leaves the earlier tree's text right. Without the link, a later write into a shared record rendered in another tree, or into a node rendered alone, would be noted only in the newest output, and the earlier tree would copy the record's old text.
4. Changed ranges are kept sorted per entry, so the check is a binary search.

For example, rendering `[a, f(x)]` as `[/* hi */ a, f(x)]` moves the unchanged call from byte 4 to byte 13. The first comment is already in the output. If a leading comment is added to `x` through its old TextRef before cleanup, the insertion at old byte 6 must be recorded at byte 15 in the new entry. Rendering again immediately must include both comments exactly once.

The ranges live in one map per arena, keyed on the entry's address, so built and parsed output share it. Under each key is a run of ranges sorted by offset, each three 32-bit words: the offset, the length, and the string pool address of the interned string that now supplies the bytes. A trivia write interns a whole string, so the pool entry's own length covers the replacement and no offset into it is needed. A rule 3 link points into the middle of an old entry, so it needs the old offset too: four words (new offset, length, old entry address, old offset) in a run of its own under the new entry's key. Today's `Replaced` record is four words keyed by the node's record and site, kept in the read's side record; keying on the entry drops a word and the node lookup, and lets a built tree's output keep ranges the same way a read does. The span takes two words because offsets can pass 64K.

Reads keep replaced ranges the same way today (`holes`), so a read's replaced ranges become its source entry's changed ranges.

**Positions.** A node's line and column come from its TextRef's offset and line starts kept per entry, not per read as today. After the root renders, that's a file position. After a node is rendered alone, it's a position within that output until the root renders again.

**Line endings.** They're spelled after the render today (`line_endings::spell`), so a break that becomes two bytes moves every later offset. The writer has to spell them, or report where it inserted bytes.

**Counts.** Cells count TextRefs. A built TextRef chunk keeps a count per TextRef, and at zero a TextRef leaves the interning table and its words are reused. Read and output chunks keep per-chunk counts, since each frees whole. Text counts are meta words that JS and native share (`#countsOf`), so native can move them alone.

**Shared records.** A render repoints a shared record's holder like any other, and the other tree sees a TextRef that names the same text. The rule in `renderRoot` that only owned records publish goes.

**JS.** JS reads leaf text from its own cache, so a swap doesn't change what it reads. A leaf handle that cached its `BuiltText` keeps the old spelling alive until it reads its cell again. Memory moves only on the native side.

## Review findings

Checked against `ef805f1` on 2026-12-16 by reading the code. Nothing was built or run.

- **What holds:** cells already name TextRefs in one word. `RecordSlot` knows its cell when it renders. Reserving works today. A leaf's bytes survive reindenting, since lines inside tokens are left alone (`line_starts_inside_tokens`). Side records already carry `at`, and already hold trivia for parsed and built records.
- **Fixed in this version:** replacement ranges noted only on the newest entry missed shared records and subtree renders. Rule 3's link closes that, and marks the older output only when a write actually lands.
- **What built trees gain:** render speed from the fast path. Native memory likely rises, since a built tree trades interned spellings, shared across trees, for an output entry of its own. Not measured.
- **Reads:** buildable, since parsed and built records now render the same way. It changes ruling 5 of the record deduplication spec: source coordinates stop being fixed, and the input copy, the prefix, suffix and delta mapping and the one-eighth limit go.
- **Not confirmed:** that trivia writes are the only in-place writes into a built record. The review read `hydrate.rs`, `built-arena.ts` and the side record writers. A test should confirm it before step 2 relies on it.

## Open points

1. Should a side record's `at` hold a TextRef's address instead of the TextRef itself? Today it holds the TextRef inline, unlike a leaf cell. Suggested: the address, since it matches TextRefs keeping their address like everything else in the arena. It changes the format for reads.
2. Does a pool entry keep its own count? Suggested: yes, so a spelling used as two kinds isn't stored twice. It costs one word per entry and stays off the cell path.
3. Ruling 5 needs amending before reads are repointed (step 4).
4. Is a position within a subtree's output fine after a subtree render, or should a subtree render leave positions alone by rendering into a throwaway output that repoints nothing? Suggested: keep the rule that any rendered node is repointed, so positions are within the last output it was rendered into.

## Order of work

1. For built roots: `at` on built records, the reserved output, render-time repointing of leaves, trivia text and records, and changed ranges with rules 1 to 4, natively and in JS's mirror. Repeat renders are served from the output.
2. Unchanged records copied as spans, with cleanup in slices.
3. Line endings spelled in the writer.
4. Reads, once ruling 5 is amended.
5. Per-spelling counts.
6. The full suite on a new branch from `ef805f1`, compared with the 70 tests already failing there against master.

Stop after step 1 and review the test run before going on.
