# TextRef redesign: any record can carry its rendered text

**Status:** Proposed 2026-12-16. The mutation review on 2026-12-17 examined and exercised the experimental base `ef805f1`. The TextRef redesign itself remains unimplemented.

## Verdict

Built trees can reuse text subject to the layout and reuse checks below. Reads can use it too, but only by giving up ruling 5's fixed source coordinates (record deduplication spec), which needs a decision before step 4.

1. A rebuilt path gets fresh rendered spans. Unchanged children remain eligible for reuse. Editing a shared occurrence cannot change another output.
2. A node's position becomes its offset in the last output it was rendered into, so after a subtree render it isn't a file position.
3. Line endings have to be spelled by the writer, so the offsets it records are final.

## Immutable edits, 2026-12-17

**Surface under review.** A callable `$with(...)` could express a deep edit alongside the existing `$with.slot(...)` methods. The name `$update` below refers to that operation while its spelling is under discussion. The native result must match the explicit chain of rebuilds. The callback and its route can stay in JavaScript.

**Direction.** Replace the proposed in-place `$set` with `$update`. It performs the `$with` operations from the selected occurrence back to the receiver and returns the rebuilt value. A comment or layout change follows the same rule as a spelling change. The original tree and every other use of a shared child keep their values. This supersedes the earlier cross-tree write rule for this proposal. This changes the contract of the in-place trivia setters on the experimental base. Merely making the sequences immutable while allowing writes to published bindings would leave the same invalidation problem.

**Proposed scope.** Any node can be the receiver. The receiver determines how far the rebuild goes. An update on a function returns a function and leaves the enclosing file alone. The same change selected from the file returns a file. Both results can receive another update before rendering. `$edit` is for lists. An item index can be part of the route to an occurrence. Capture the route from the receiver during selection, including slots and item indices. A bare node may occur twice. No permanent parent links are required. The selector syntax remains open.

**Sharing is an optimization.** `$update` must produce the same value and rendered bytes as the corresponding `$with` operations under the same render conditions. That contract holds even if no source slices are reused. The caller need not know which TextRefs are shared. The receiver determines the result independently of the reuse decision.

**Proposed reuse policy.** Start conservatively. During a document update the internal rebuild can reuse a leaf's slice of that document's backing when it carries the same occurrence forward at the same kind and spelling. A leading comment can change while the token keeps its spelling. For a detached subtree, an independently placed leaf, an imported leaf or uncertain ownership, use ordinary placement and intern the spelling. A builder called inside the callback still follows ordinary placement. Existing sharing of unchanged compound children is a separate rule.

| Change to `[x, f(y)]` | Spelling of the first token inside the list | First render of the new list |
| --- | --- | --- |
| Rename `x` to `z` | Use a pool-backed TextRef for `z` | Emit `z` and reuse `f(y)` if compatible |
| Add a leading comment to `x` | Keep `x` by slice or pooled spelling and place the pooled comment on the new site | Emit the comment and `x`, then reuse `f(y)` if compatible |

A retained TextRef must hold its backing after the call returns. Even a document root that shrinks substantially can still hold a large input. Successful rendering and cleanup can move that dependency to the output. Releasing the result drops its holds. Other live references can still keep the source alive. There is no implicit render at the end of the call.

**Cost and formatting.** Rebuild only the selected route and keep compatible subtrees. Changing a list element can still rewrite the entire run in `patchList` and `storeList`. Compare an identifier change and a comment change in a 6,400-item list. Ordinary `$with` can regenerate a rebuilt holder's gaps. The portable transforms design separately promises preservation of untouched bytes outside its list exception. Verify a rename in `x  +=  1` before claiming that guarantee.

**Checks for review.** Use the same child `[x]` twice in one tree and once in another. Update only the second occurrence, once by renaming and once by adding a comment. Check both old trees, the untouched occurrence, and the result before and after a repeat render. Repeat during cleanup and chain two updates before rendering. Compare reuse enabled and disabled against the explicit `$with` chain. Verify identical results, trivia and renders. Compare an ordinary leaf placement, a subtree update and a document update from a file containing 4 MiB of unrelated padding. Release the original read, measure retained bytes before rendering and after cleanup, and check an independently placed result leaf. Exercise both storage modes for observable behavior.

## The rules set for this design

- TextRefs are immutable and keep their arena address. A change makes a new TextRef and points the holder at it.
- Leaf storage stays apart from nodes: a TextRef knows nothing of who holds it.
- A render records placements as it writes them. A record may have several live placements, including several in one output.
- No node gets an output-backed TextRef until it is rendered.
- The root carries no address of its own. Any record may carry an optional TextRef to its rendered text, so a later render can copy it whole (the text fast path).
- Parsed and built comments use string-pool-backed TextRefs from the start. The enclosing source or output supplies the span of each occurrence.
- A change to trivia produces a new holder with the changed side. Published structure and side bindings stay immutable. Publishing render caches may change backing references without changing the value.
- Reads are repointed too, and their source frees when nothing names it.
- Counts are per spelling.
- Copy unchanged spans without walking their descendants. Rebase skipped descendants asynchronously after a successful render.
- JS keeps its own materialized strings, so this is about native storage.

## The design

**The last output supplies reusable text.** A compatible unchanged record can copy its last rendered span or its original source. Walk a rebuilt record and reuse its unchanged children where possible. Source information on the rebuild cannot certify the old full span as its new text. There are no pending trivia replacements to forward between versions.

**Where a record keeps its TextRef.** On `ef805f1`, a leaf cell holds the address of a TextRef. A compound child cell names a record. The record's second word names its optional side record. A parsed record's own span is an inline slice in `SideRecord.at`. The current format allows one layer of trivia rows above the other fields. Only the rows have `next`. Rust's `RowFields::next_after` rejects `NEXT` combined with `AT`, and JavaScript's `sideUnderRows` unwraps one layer. A built record can share its underlying side during a rebuild. Copying the record alone therefore gives no private span to modify.

**Option under review.** Give a rebuilt record one optional outer side record for its text. A mask, an address for the shared side and an inline slice would take five words, six for an extended slice. This requires a format change in the native and JavaScript readers and writers. When a new side is already being written, compare placing the span directly there. A later rebuild or render replaces the outer layer for that version and skips the previous layer. It must never build a chain of earlier text versions. Keep the old version usable. Share only fields and trivia rows that still describe the new value. Give the outer layer its own hold on its backing and release it with the layer. A hidden link to the original read can still retain the input after rendering. Check both versions after repeated rebuilds and verify reclamation once the original is released and cleanup finishes.

**Comment spelling and placement.** Give a parsed comment the same representation as the equivalent built comment during the read. Use the normal arena record and leaf paths. Intern each exact captured spelling as a whole string-backed TextRef, preserving delimiters as the grammar defines them, typed children, empty captures and captured line endings. Share bytes across equal spellings while preserving comment identity. Layout units carry a kind and the writer supplies their bytes.

A comment held by another tree must be usable after release of its original read without retaining that read solely for the comment. This applies to the outer record and every typed child. Interning the innermost text is insufficient if an enclosing record still owns a read or source slice. Keep parse coordinates and navigation available during the read. Preserve equality and the text seen by existing handles through release. An unchanged enclosing source span may still be copied whole. This needs no comment-specific heap, pool or link record.

**Positions during the read.** Preserve the occurrence intervals needed to locate pooled comments. A position belongs to the enclosing backing. Editing a comment through a selected route requires no reverse map from that site to every output.

**The render.**

1. Reserve the output's entry. `ArenaChunks::number` already hands out a chunk number before its chunk is `put`. `append_text_ref` has to accept an entry in a reserved chunk.
2. Walk from the node being rendered. Copy a record whole only when its span is valid for that value and its rendering context is compatible. Walk a rebuilt record without a valid span and re-evaluate affected spacing and layout.
3. Work inside out. Record each leaf and trivia span as the writer emits it, including runs held until `write_deferred`. Preserve pooled comment spellings when recording their output spans. Once the children have been emitted, stage the parent's new TextRef over its complete span. For a record copied whole, stage its own TextRef when the copy finishes and skip its descendants. Record the move for each byte-identical run (old entry, old start, length, new start in this output).
4. Publish the output bytes and staged TextRefs together once all byte offsets are final. The caller can use the result immediately. Only the holders skipped inside copied runs still need rebasing.
5. On failure, discard staged TextRefs and moves and return the reserved number. Leave existing holders unchanged.

**Cleanup.** After publication, rebase skipped descendants asynchronously in bounded slices. A copied run has identical bytes in both entries, so a holder within it can still read its old span. Its new start is `new_run_start + (old_holder_start - old_run_start)`. Apply that shift only to spans wholly within the copied run. Skip pooled comment text when rebasing TextRefs. Replace a live holder's TextRef only if it still names the expected old TextRef. A newer publication wins. Moves serve cleanup of skipped references and positions. Retire a move once those dependents have been handled. Release the old backing when its last dependency goes away.

For example, when rendering `[f(x)]` copies `f(x)` intact, the call gets its new span before the array does. An update targeting `x` before cleanup builds a new path. Cleanup must leave the replacement alone.

**Render context.** Check effective style, indentation depth and surrounding spacing before reusing output. Adopting a style can change the next default render of an unchanged tree. Per-call overrides can change that call alone. If compatibility is unknown, render the affected region structurally.

**Publish.** Keep the occurrence intervals needed for positions with the new backing. Translate positions inside byte-identical runs during cleanup. Keep comment spellings pooled, including in typed children.

**Positions.** For a pooled comment, use the occurrence span to determine position. For other output-backed nodes, line and column come from its TextRef's offset and line starts kept per entry, not per read as today. After the root renders, that's a file position. After a node is rendered alone, it's a position within that output until the root renders again.

**Line endings.** They're spelled after the render today (`line_endings::spell`), so a break that becomes two bytes moves every later offset. The writer has to spell them, or report where it inserted bytes.

**Counts.** Cells count TextRefs. A built TextRef chunk keeps a count per TextRef, and at zero a TextRef leaves the interning table and its words are reused. Read and output chunks keep per-chunk counts, since each frees whole. Text counts are meta words that JS and native share (`#countsOf`), so native can move them alone.

**Source lifetime check.** On `ef805f1`, a parsed record can retain the read through `SideRecord.read`. The read holds its source, and the side record for spans and starts holds TextRef chunks. The `Held::Side` release path in `arena/count.rs` drops these separately from the cells. Repointing leaf cells alone therefore cannot establish release. Account for each hold during publication and cleanup, including metadata needed for navigation and positions. With the original read and old handles released, retain only the rendered result, finish cleanup and verify that unrelated bytes from the old input can be reclaimed. Repeat with one deliberately retained source-dependent handle, then release it. Test both cases with a subtree copied without visiting its descendants.

**Shared records.** A render repoints a shared record's holder like any other, and the other tree sees a TextRef that names the same text. The rule in `renderRoot` that only owned records publish goes.

**JS.** JS reads leaf text from its own cache, so a swap doesn't change what it reads. A leaf handle that cached its `BuiltText` keeps the old spelling alive until it reads its cell again. Memory moves only on the native side.

### Trivia storage decision, 2026-12-17

Use one sparse trivia table in shared arena storage. Its logical key is the live holder, the site (the record itself or a leaf or unit at a word and item), and the side. A table entry selects the current immutable sequence for that side. Keep the existing site rules and compact entry kinds. A comment's pooled text can be shared, and a structured comment keeps its record identity. Equal text alone never merges sites. No separate comment pool is needed.

- **First placement.** Encode a record's initial leading or trailing layout in the existing spare header bits when the entire side fits. If there is no table entry, read the initial codes when present and otherwise return an empty side. For a side with a comment, an inner side, a leaf or unit site, or a sequence that does not fit, keep the whole nonempty sequence in the table in order. Do not keep an original comment row underneath it. This changes the earlier split of a mixed side into a header prefix and a row.

- **Edit.** In the new holder, replace the selected side as a whole, including layout. Preserve explicit clears where the writer distinguishes them from absent sides. Never revive old header codes. Failure leaves the input and its counts intact.
- **Identity and lifetime.** Carry the effective sides of retained sites under the existing placement rules. Independent holders can share immutable sequences. A superseded sequence lives as long as a version or handle needs it. Release rows before address reuse. Preserve standalone root leaves and the same edit semantics in object storage.
- **Rendering.** Accessors, rebuilds and the writer use the same effective side. Each version has its own rendered bytes. A copied interval can move without moving a pooled comment.
- **Storage constraints.** Keep shared JavaScript and native reads, ordered iteration, cheap absence checks and no extra pointer per leaf. Measure the cost of carrying unchanged sides into a new holder. The physical index is open.

**Native representation under review.** The sparse table can be logical. On `ef805f1`, `RowFields` in `arena/side.rs` already holds the record's sides and ordered site rows. Evaluate retaining those rows, with immutable runs shared between versions and a new side on the changed holder, before adding an arena-wide index. A compact layout code that changes belongs on the new holder. Keep the assignment of trivia during the read. If every edit path builds a new version, `RowFields.written`, the read's `Replaced` list and the lookup of edited holders are no longer needed for mutation tracking. Check both storage modes before retiring those paths. Positions and temporary moves during cleanup serve separate purposes.

**Why this choice.** Keeping the header for small layout-only sides retains its measured space advantage. Sharing immutable sequences permits an old and a new root to coexist without retaining every historical comment in the new root.

**Baseline evidence.** On `ef805f1` with the Rust grammar, arena storage, macOS arm64 and Node 26.15.0, querying the root and descendants of all 62 Rust files in `rust/crates/sittir-core/src` returned 846,636 leading and trailing sides through available accessors. Of those, 839,413 were empty, 4,101 contained only layout and 3,122 contained a non-layout entry. The count excludes internal sites without accessors. Giving 4,096 fresh empty blocks a leading blank line added no measured chunk bytes or live entries.

With 1,024 built identifier sites, the median time for 1,024 individual leading-comment writes depended on how many sites shared a list holder. Each trial created a fresh engine and pre-acquired all leaf handles. Two block comments were held alive separately. The first pass attached the same comment to every site, the second replaced it with the other one after rendering. The timings exclude construction, render checks and release. One warmup per shape preceded seven interleaved trials. Every output matched and live counts returned to zero.

| Lists × items | First pass (ms) | Replace (ms) |
| --- | ---: | ---: |
| 1,024 × 1 | 1.60 | 3.83 |
| 64 × 16 | 6.49 | 5.13 |
| 8 × 128 | 14.61 | 16.69 |
| 1 × 1,024 | 81.00 | 106.77 |

These are measurements of the existing holder rows only. The existing JavaScript single-site write decodes and serializes the holder's rows. Repeat this comparison on the proposed table before claiming a speedup. Also check clean parse, first and repeated renders, ordered list placement, release after replacing a large comment, header-only clears, independent copies, shared aliases, failed batch writes and reuse of freed addresses.

## Review findings

- **Comment lifetime on the experimental base.** With the Rust grammar in arena storage, attach a parsed comment explicitly to a fresh function in a built file, render, release the original root and rerender. Compare a small input with the same input plus 4 MiB of unrelated padding in a second function. Ordinary line and block comments held 35,184 arena chunk bytes in either case. The four inner and outer doc-comment forms went from about 15 KB to over 4 MiB. Equivalent built comments held 9,912 bytes regardless of input size. All six pairs rendered identical files and retained comment and content handle equality. The existing `detach_capture` path handles simple captures only. Require no growth proportional to the padding for every form. For Rust line docs, compare the actual `content().doc().$text()` including the final LF where captured, since standalone rendering can hide that distinction.

Reviewed the proposed rules against `ef805f1` on 2026-12-16 and audited the following mutation paths on 2026-12-17.

- **What holds:** cells already name TextRefs in one word. `RecordSlot` knows its cell when it renders. Reserving works today. A leaf's bytes survive reindenting, since lines inside tokens are left alone (`line_starts_inside_tokens`). Side records already carry `at`, and already hold trivia for parsed and built records.
- **Shared placement baseline.** On the experimental base a trivia mutation reaches all uses of a shared holder. This test describes the old API. For `$update`, verify that only the selected occurrence in the returned root changes.
- **Leaf placement.** In `packages/common/src/built-arena.ts`, `Arena.leafTextRef` on `e1e0c7d` carries the same-kind read leaf's existing TextRef. The experimental base `ef805f1` deliberately interns the spelling on placement to avoid keeping the read alive. Preserve that isolation for independent placements. The narrower reuse during an update is a proposal.
- **What built trees gain:** render speed from the fast path. Native memory likely rises, since a built tree trades interned spellings, shared across trees, for an output entry of its own. Not measured.
- **Reads:** buildable, since parsed and built records now render the same way. It changes ruling 5 of the record deduplication spec: source coordinates stop being fixed, and the input copy, the prefix, suffix and delta mapping and the one-eighth limit go.
- **Published records.** In `packages/common/src/built-arena.ts`, `writeSide`, `writeLeafSide` and `writeUnitSides` update header codes or side rows. In `rust/crates/sittir-core/src/trivia_store.rs`, the side writers use `header_split` and `RowFields::write_over`. Layout writes in `arena/hydrate.rs` initialize records during a read. The audit covers supported editing paths, excluding raw storage writes.
- **Rebuilds.** Structural patches target a draft. In `utils.ts`, `rebuilt` builds the result before attaching source information. `Arena.#rebuilt` can rewrite that result's side word when owned solely by its handle and increments the revision. Otherwise it copies. Preserve that invalidation and never inherit valid rendered text across a changed rebuild. This path does not patch a published shared child's slots.
- **Context and checks.** `engine.ts` tracks adopted style separately and bypasses default reuse for overrides. In both arena and object storage, probes showed a blank-line trivia write changing the existing root, an adopting parse changing the same built function from four spaces to a tab, an override leaving the next default render unchanged, and a structural reorder leaving the original root intact.
- **Baseline limitation.** Of 80 focused Rust grammar tests, 76 passed. Four cases in `fold-in-place-trivia.test.ts` failed across shallow/deep reads and accessor/query paths. A leading line comment put the statement and closing brace on separate lines where the fixture expected a smaller change. The comment appeared in all four. This demonstrates why a comment's spelling alone cannot define the affected output interval.

## Open points

1. Should a side record's `at` hold a TextRef's address instead of the TextRef itself? Today it holds the TextRef inline, unlike a leaf cell. Suggested: the address, since it matches TextRefs keeping their address like everything else in the arena. It changes the format for reads.
2. Does a pool entry keep its own count? Suggested: yes, so a spelling used as two kinds isn't stored twice. It costs one word per entry and stays off the cell path.
3. Ruling 5 needs amending before reads are repointed (step 4).
4. Is a position within a subtree's output fine after a subtree render, or should a subtree render leave positions alone by rendering into a throwaway output that repoints nothing? Suggested: keep the rule that any rendered node is repointed, so positions are within the last output it was rendered into.
5. When does keeping the original slice cost more than interning its spelling? Measure the benefit and retained memory for updates before and after rendering. Where the backing is ambiguous, detaching is always available. No extra root address is required to make an update correct.
6. How should portable transforms preserve untouched source gaps through a rebuilt path? Reconcile the separate transform and in-place edit proposals before relying on this behavior.

## Order of work

1. For built roots, validate immutable leaf and trivia updates, the sparse trivia table, `at` on built records, the reserved output and render-time repointing of records and non-comment leaves. Repeat renders are served from the output.
2. Unchanged records copied as spans, with cleanup in slices.
3. Line endings spelled in the writer.
4. Reads, including initial comment interning and placement in the same table, once ruling 5 is amended.
5. Per-spelling counts.
6. The full suite on a new branch from `ef805f1`, compared with the 70 tests already failing there against master.

Stop after step 1 and review the test run before going on.

## Earlier alternative for in-place trivia (superseded)

The following notes document the cost of allowing an edit through a shared holder to change all roots. They apply only to the earlier mutable design. The immutable update above does not require the reverse index, pending ranges or forwarding of intervening writes described here.

<details>
<summary>Earlier placement and replacement rules</summary>

**Record placement during the read.** Keep the original byte intervals of nonempty comment sides under the enclosing backing as the reader assigns them. Reuse available placement spans. The backing owns these coordinates, so neither the pooled spelling nor the trivia sequence needs to retain the input. Each occurrence has its own interval, including when one binding appears more than once. Keep the side's extent distinct from the token or a single comment within it.

**Activate a replacement on the first edit.** A clean occurrence contributes nothing to the changed-range search. For a side already placed, use its original interval. An implementation can mark an existing interval pending without copying it. For a first insertion, derive a zero-width anchor from the owning site in each affected backing. Do not allocate entries for every empty side. If an interval or spacing boundary cannot be recovered, invalidate a sufficient enclosing region. Before a built tree has any backing, just update the binding. The first render establishes its output coordinates.

**Which edits affect existing spans?** The supported edits to existing nodes found on the experimental base, under fixed render options and placement, are trivia writes. These include layout-only writes, leading and trailing sides, inner sides on empty nodes, placed leaves and unit sites. On the base a write can change header layout codes or holder rows. Under the following decision it replaces a side binding. In both cases the token's own TextRef can stay unchanged. Track each affected occurrence even when there was no old comment TextRef.

**Finding affected occurrences.** On render, an interval leads to a trivia slot. On edit the caller supplies the holder, site and side. An offset-sorted array supports only the first direction. Before any affected bytes can be reused, the engine must be able to find every live occurrence of the edited site or conservatively invalidate the outputs whose coverage it cannot establish. Pooled text and immutable trivia sequences own no source. The renderer maintains the placement information.

**Candidate reverse lookup.** Use the holder's current rendered span for the single occurrence when available. Keep additional placements in a sparse arena index keyed by live holder identity. A placement identifies a backing generation and an occurrence within it, including the boundaries needed for that occurrence's own sides. Use non-owning references. Two appearances in one output are two placements. Resolve the site and side within each placement using that backing's coordinates. A record's own leading or trailing text may sit outside its body. Keep enough context to find or invalidate the enclosing bytes. Never infer identity from equal text. A binding-only lookup misses the first write to an absent side.

**Knowing the text is still right.** Keep replacement ranges per backing entry and apply these rules to every affected occurrence.

1. Capture the old output interval before dropping any old reference. An insertion into an empty side can use a zero-width range at the site's edge. A second write before rendering supersedes the first at the same site and keeps the original output coordinates. Use a direct splice only when the full replacement bytes, including spacing, are known. When the writer must decide breaks or indentation, rerender a sufficient enclosing region and prevent whole-span reuse there. Fall back to the entire render if necessary.
2. Rebase pending replacements into the coordinates of each affected output before that output can be reused. A replacement already emitted is part of the new bytes and starts clean there. Keep any replacement still needed by an older live output under that entry's key. For a write through a skipped holder before cleanup, follow the copied run's move immediately. Register the replacement under the new entry at `new_run_start + (old_range_start - old_run_start)`, preserving its length and trivia table index. Use this translation only within a byte-identical run. For a zero-width insertion at a boundary, follow the occurrence that owns the edited site. Cleanup can lag behind this bookkeeping.
3. Make every placement discoverable when publishing the output, including multiple uses of a shared record and a standalone subtree render. A byte-identical copy can use a move covering a run of descendants until cleanup installs their direct locations. Follow all destinations, including successive copies, and process each occurrence once. Preserve reachability when the preferred TextRef changes or an intermediate backing retires. Transfer or compose any remaining routes before dropping that backing. A differently laid out occurrence uses its own coordinates or a conservative rerender. Releasing one output removes only its placements. Retire stale references before reusing an address.
4. Changed ranges are kept sorted per entry, so the check is a binary search.

For example, rendering `[a, f(x)]` as `[/* hi */ a, f(x)]` moves the unchanged call from byte 4 to byte 13. The first comment is already in the output. If a leading comment is added to `x` through its old TextRef before cleanup, the insertion at old byte 6 must be recorded at byte 15 in the new entry. Rendering again immediately must include both comments exactly once.

**Proposed range encoding.** For each backing keep pending ranges sorted by byte offset. A range is three 32-bit words (`start`, `old_length`, `trivia_index`). The last word directly indexes the slot that holds the current binding for a site and side. Use the same form for a record, a placed leaf or a unit. A write to a header-only side creates its table slot before registering the replacement. An exact splice reads the current bytes through that slot when safe. This replaces the previous spelling snapshot and tagged-key proposals.

**Existing site encodings (verified on `ef805f1`).** `NodeId::packed_site` uses 18 item bits above 5 word bits. Zero means the record itself. For a leaf or unit, `RowFields::site_key` and JavaScript's `siteKey` already pack word, item and leading/trailing into 24 bits, with the word above the item. The formats have different field order. `Replaced::words` uses the 23-bit packed site, one reserved slot bit and two side bits, with the 30-bit holder address stored separately. These local keys fit in one word only because the holder is supplied separately.

**Slot stability.** On the experimental base, JavaScript's `siteIndexIn` returns a position in one holder's sorted rows. Both JavaScript's `setRowAt` and Rust's `RowFields::set_site_row` can shift positions. Rust's `Assigned::index` identifies a descendant. None is a stable arena-wide binding index. In the proposed table the slot itself holds the binding, so no separate link record is needed. Site lookup and ordered enumeration may use a separate ordering of slot numbers. Growth, replacement and clearing must preserve the referenced slot. Invalidate or retire dependent ranges and occurrence references before recycling a slot. Verify by inserting and removing an earlier site while a later site has a pending edit.

**Resolving the latest trivia.** Find the binding by holder, site and side on write. The range follows that binding directly on render. An immutable trivia entry or sequence identifies only one version. Each affected output occurrence keeps its own old interval. For example, if a leading side changes from A to B to C before rendering, the range still covers A and resolves the binding to C. B can be released. Clearing the side must still resolve as empty. Resolve the entire side only when the interval covers that side. Recheck spacing and the affected region on each write, since C can require a wider render than B. A binding identifies what to read, not how far a layout change propagates.

**Shared-holder check.** Build one child `[x]` and use it twice in `[[x], [x]]` and once in `[z, [x]]`. Its leaf initially has no leading trivia slot. The first insertion affects bytes 2 and 7 in the first output and byte 5 in the second. A separately built `[[x]]` also has an `x` at byte 2 and must stay unchanged. After rendering only one root, a second edit must use each output's own interval. Exercise both render orders, a write before cleanup, two writes before rendering, and a write after releasing one root.

</details>
