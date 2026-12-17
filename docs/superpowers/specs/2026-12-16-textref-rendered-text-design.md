# TextRef redesign and immutable edits

**Status** · Design review, 2026-12-17. The baseline is `experiment/root-backing-0c21a95` at `ef805f1`. The runtime on that branch implements the owning root cache and mutable trivia. The shared replacement table below is a proposal. [Evidence and reproducible probes](../probes/2026-12-17-textref/README.md) distinguish baseline behavior, an independent byte model and isolated costs.

## Verdict

Keep the backing and the meaning of a TextRef unchanged. Give a rebuilt record the option to retain its original slice and name a sorted, immutable replacement table. Rebuilt ancestors can share that table when the same coordinates identify the same edits. A new version can then reuse enclosing text before its first render. After publication, the resulting slice serves repeat renders without consulting the table.

- A clean occurrence pays no extra pointer in its leaf cell. Its holder needs only a presence check for the optional table.
- A replacement belongs to the rebuilt value. The original and any independent edit of it remain independently renderable.
- Reuse must preserve the chosen rendering contract. A byte splice and a structural rebuild can disagree about whitespace, as they do in the [spacing probe](../probes/2026-12-17-textref/README.md#spacing-and-positions).
- The principal remaining risk is lifetime. On the experimental branch even a list rebuilt entirely from a fresh identifier kept 4 MiB of unrelated input alive after the original root was released and the new list rendered twice.

## Immutable edits, 2026-12-17

**Proposed surface.** Make `$with` callable for a deep edit and retain `$with.slot(value)` for direct replacements. This takes the place of the proposed in-place `$set`. Keep `$edit` for list operations. The receiver determines how far the rebuild goes. Editing within a function returns a function. Selecting it from a file returns a file. Either result accepts another edit before rendering. A callback must retain the route from its receiver, including the slot and item index. Two routes can reach the same object. A returned bare child alone loses this information. The exact callback syntax remains under review.

Apply the same rule to text, comments and layout. An immutable side change replaces the binding on a new holder. Existing aliases keep their previous values. This replaces the cross-tree write assumption of the in-place edit design for this proposal. It requires migrating all public in-place trivia writers in both storages. Until then the corresponding invalidation paths remain necessary.

**Sharing is an optimization.** A deep edit must have the same observable result as its explicit sequence of `$with` rebuilds under the same rendering contract. An unchanged leaf can keep a slice from the same backing where the lifetime permits it. Use the experimental branch's pooled spelling for independent placements, imported leaves and uncertain ownership. A builder called inside the callback is still an ordinary placement. The receiver can be a subtree even when no sharing is possible.

| Change to `[x, f(y)]` | Spelling of the first token inside the list | First render of the new list |
| --- | --- | --- |
| Rename `x` to `z` | Use a pool-backed TextRef for `z` | Emit `z` and reuse `f(y)` if compatible |
| Add a leading comment to `x` | Keep `x` by slice or pooled spelling and place the pooled comment on the new site | Emit the comment and `x`, then reuse `f(y)` if compatible |

A held slice owns its backing beyond the call. A root that shrinks can still retain a large input. Rendering is explicit. Release after publication and cleanup depends on the remaining owners, including held handles and other versions.

## A table shared by rebuilt ancestors

**Storage.** An optional address in the record's side data names a counted run of immutable rows. A mask bit marks its presence. No pointer is added to each TextRef or to clean records. Use the original TextRef as the template when the table is present. A raw copy of that span would return stale text. A rebuilt record without a safe template has no valid cached span. A backing remains just bytes and their lifetime. It gets no global edit list or derived identity.

The table belongs to one coordinate space. Automatic cleanup must keep the template and table consistent until they are both replaced or dropped. Each row names a half-open interval in the old UTF-8 bytes and an immutable target. A compact candidate uses three words for start, old byte length and a target reference. The benchmark models these 12 bytes only. A real target must supply the final replacement including any affected layout. A mutable trivia index, the new spelling alone and a target that owns the table it is rendering are all unsafe. Hold the backing and targets while needed and prevent reference cycles. Additional context or type information may make a row larger.

### Example

Start with `[f(x), f(x)]`. Only the second identifier becomes `long`. The enclosing list covers `[0,12)` and the second call covers `[7,11)`. A single row replaces `[9,10)` with `long`.

| Reader | Template and table | Output |
| --- | --- | --- |
| Original list | Original slice, no table | `[f(x), f(x)]` |
| Rebuilt list | Original slice, table B | `[f(x), f(long)]` |
| Rebuilt second call rendered alone | Slice starting at 7, same table B | `f(long)` |
| First call | Its unchanged slice | `f(x)` |
| Independent edit of the same identifier | Original slice, table C replacing it with `z` | `[f(x), f(z)]` |

The offset of the second `x` is 2 in a standalone `f(x)` and 9 in the list. A cached child may name another output, even for equal bytes. Use the selected occurrence to translate only when proven valid. Otherwise use separate compatible tables, widen the target to the enclosing occurrence or rebuild structurally. Never use the child's latest offset as the location in a different backing.

### Eligibility and lookup

1. Match backing identity, byte coordinates, occurrence, formatting mode, indentation, line endings and both joins. If a parent and a child have equal spans but different ownership of a side, bounds alone cannot distinguish them. Share a table only across records for which projecting that table is correct.
2. Use sorted, disjoint, positive-width old intervals. An insertion needs an owner. Widen it to an owned interval with a complete replacement including the unchanged token when safe. Otherwise ask the writer to render the enclosing region. For example, inserting `!` between `x` and `y` can produce `x!y` with either `x!` or `x` as the left child. An offset alone cannot choose. Do not cut UTF-8 code points or a CRLF pair.
3. A single row needs only a bounds check. For many, find the first row whose **end exceeds the slice start**, then visit rows while their start precedes the slice end. This catches overlap from the left. Reject partial crossings at either boundary. For `n` rows and `k` intersections the search costs O(log n + k), in addition to copying and emitting bytes.
4. Recheck the whole affected region for layout, including the effect of clearing a side, changing indentation or adding a line comment. Never silently switch the observable formatting contract on a cache miss.

### Two edits before rendering

Compose in original coordinates and publish a new immutable table. Unchanged descendants can continue to hold earlier tables. A later edit of the same interval replaces the target. A larger exact replacement can absorb fully covered rows. For `[x,y]` → `[f(a),y]` → `[f(b),z]`, update the target covering the original `x`. The inserted `a` has no address in the original source. Keep `y` at its original offset. Rebuild a safe enclosing target for ambiguous overlaps or take the structural path. If the child was materialized independently, first establish its occurrence in the parent's template.

When independent edits are available together, sort and merge once. Rebuilding a flat table after each of 6,400 disjoint edits wrote 245,798,400 bytes of rows cumulatively in the model. The final table used 76,800 bytes. Avoid retaining chains of earlier tables. No batching API is required to make individual calls correct.

## Storage and rendering

- TextRefs are immutable and keep their arena address. A change makes a new TextRef and points the holder at it.
- Leaf storage stays apart from nodes: a TextRef knows nothing of who holds it.
- A render records placements as it writes them. A record may have several live placements, including several in one output.
- No node gets an output-backed TextRef until it is rendered.
- The root carries no address of its own. Any record may carry an optional TextRef to its rendered text, so a later render can copy it whole (the text fast path).
- Parsed and built comments use string-pool-backed TextRefs from the start. The enclosing source or output supplies the span of each occurrence.
- A change to trivia produces a new holder with the changed side. Published structure and side bindings stay immutable. Publishing render caches may change backing references without changing the value.
- A published cache may repoint to identical text. The role of the side's table address is to distinguish a template with outstanding edits from a clean span. A valid old version must never begin reading a later edit.
- Source release requires retiring every dependency. JS retains its own materialized strings.

**Where a record keeps its TextRef.** On `ef805f1`, a leaf cell holds the address of a TextRef. A compound child cell names a record. The record's second word names its optional side record. A parsed record's own span is an inline slice in `SideRecord.at`. The current format allows one layer of trivia rows above the other fields. Only the rows have `next`. Rust's `RowFields::next_after` rejects `NEXT` combined with `AT`, and JavaScript's `sideUnderRows` unwraps one layer. A built record can share its underlying side during a rebuild. Copying the record alone therefore gives no private span to modify.

**Proposed layout.** Keep `SideRecord.at` inline for the first comparison. Add a table address only when a record needs it. If the rebuild already writes private side data, write those fields together. For a shared base, compare a single optional outer side with a mask, lower address, inline slice and optional table address. At most one such layer may cover the existing rows and compatible lower fields. Skip the previous outer layer on rebuild. This requires both codecs to change. Lower fields carrying obsolete children, parent links or read ownership cannot be shared blindly. An outer layer owns and releases its backing and table. A 3-word slice costs 5 words with the mask and lower address, or 6 with the table. Add one word for a slice of at least 65,534 bytes. An indirect reference to a unique descriptor costs one more word in total. The [layout comparison](../probes/2026-12-17-textref/README.md#storage-and-lifetime) separates this arithmetic from runtime performance.

**Comment spelling and placement.** Give a parsed comment the same representation as the equivalent built comment during the read. Use the normal arena record and leaf paths. Intern each exact captured spelling as a whole string-backed TextRef, preserving delimiters as the grammar defines them, typed children, empty captures and captured line endings. Share bytes across equal spellings while preserving comment identity. Layout units carry a kind and the writer supplies their bytes.

A comment held by another tree must be usable after release of its original read without retaining that read solely for the comment. This applies to the outer record and every typed child. Interning the innermost text is insufficient if an enclosing record still owns a read or source slice. Keep parse coordinates and navigation available during the read. Preserve equality and the text seen by existing handles through release. An unchanged enclosing source span may still be copied whole. This needs no comment-specific heap, pool or link record.

**Positions during the read.** Preserve the occurrence intervals needed to locate pooled comments. A position belongs to the enclosing backing. Editing a comment through a selected route requires no reverse map from that site to every output.

### Rendering and publication

1. Reserve the output entry. The experimental arena can reserve a chunk number before storing its bytes. Allow references to the reserved entry while staging, visible only to this render.
2. For a compatible clean record copy the whole span. For a compatible template splice complete targets between byte-identical runs. In all other cases use the writer with the selected formatting contract. Reuse compatible children during a structural walk.
3. Stage emitted leaf and trivia intervals, including deferred runs. Keep comment spellings in the pool. Finalize children before enclosing records as the writer closes each span. Record the old and new bounds of copied runs. A splice can skip rebuilt descendants as well as clean ones.
4. Publish final bytes, intervals and TextRefs together. A record with a newly valid complete output span can now drop **its own** table reference. An independently held child may still depend on that same table. Failure preserves every old reference and releases staging holds. An override render must leave the default cache valid.
5. After publication perform bounded cleanup. Compare the expected live holder, backing, span **and table identity** before applying delayed work. A span alone cannot distinguish the two independent edits in the example. Protect queued work from recycled addresses and newer publications. Never let a failed or late render overwrite a newer cache.

**Translating skipped spans.** For an identical run, add its displacement to both endpoints of a contained span. For a skipped rebuilt ancestor enclosing complete replacement intervals, translate the two endpoints separately. Add the byte deltas of preceding rows to the start, and those of preceding and enclosed rows to the end. The second call above moves from `[7,11)` to `[7,14)`. A constant shift is insufficient. A replaced token needs its emitted interval. If coverage, ownership or layout is uncertain, keep its old template and hold until materialized separately or released. Record final UTF-8 byte deltas after line-ending conversion. Retire temporary movement information as its last dependent is resolved. A new immutable edit needs no forwarding through an old output.

**Positions.** Separate a parsed position from a cached location. Preserve the existing original coordinates for parsed values while that contract applies. A location in rendered text belongs to one output and occurrence. A standalone render must not silently change a file location. In the baseline probe, the same name starts at byte 24 in the input, 30 in the rebuilt file and 3 when rendered with its function alone. One TextRef can provide bytes for several occurrences but cannot supply all those positions. Where navigation or line lookup needs the original input, retain it explicitly or preserve the needed position facts independently before releasing it. Document any public coordinate change before enabling it.

**Render context.** Check style, indentation depth, surrounding spacing and line endings before reuse. Per-call overrides and adopted styles can invalidate a previous choice of text. The current writer calls `line_endings::spell` after rendering. Spell line endings before recording final offsets, or translate staged offsets by the actual expansions.

**Counts.** Count logical owners of each pooled spelling independently of its kinds. Count live typed TextRefs, table targets and any direct owners. Retire dead references and interning entries. A chunk-wide hold must not pin a dead, separately releasable string. Private input and output chunks can use whole-chunk retirement if freed as a unit. Counts for shared arena data must be visible to both JavaScript and native readers. The exact storage and cost of the counters need a runtime comparison.

**Source lifetime check.** On `ef805f1`, a parsed record can retain the read through `SideRecord.read`. The read holds its source, and the side record for spans and starts holds TextRef chunks. The `Held::Side` release path in `arena/count.rs` drops these separately from the cells. Repointing leaf cells alone therefore cannot establish release. Account for each hold during publication and cleanup, including metadata needed for navigation and positions. With the original read and old handles released, retain only the rendered result, finish cleanup and verify that unrelated bytes from the old input can be reclaimed. Repeat with one deliberately retained source-dependent handle, then release it. Test both cases with a subtree copied without visiting its descendants.

**Rebuild provenance.** A second path on this branch matters even when every child is new. `rebuiltFromParsed` passes the original holder and site to `#baseNaming`, which holds that holder. The Rust release walk drops the corresponding `sides.tree` hold. Preserve necessary trivia, layout and navigation without keeping the old owner solely for provenance. Repointing TextRefs or removing a table alone cannot release that hold.

**Shared records.** Different parents may reuse identical bytes under matching contexts. Publishing for one occurrence must preserve valid rendering under other contexts. Re-render when needed. Neither a table nor a new backing gives a shared node a unique file position.

**JS.** JS reads leaf text from its own cache, so a swap doesn't change what it reads. A leaf handle that cached its `BuiltText` keeps the old spelling alive until it reads its cell again. Memory moves only on the native side.

### Trivia storage decision, 2026-12-17

Use one sparse trivia table in shared arena storage. Its logical key is the live holder, the site (the record itself or a leaf or unit at a word and item), and the side. A table entry selects that version's immutable sequence for the side. Keep the existing site rules and compact entry kinds. A comment's pooled text can be shared, and a structured comment keeps its record identity. Equal text alone never merges sites. No separate comment pool is needed.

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

These are measurements of the existing holder rows with mutable writes. They do not measure immutable edits. The [new probes](../probes/2026-12-17-textref/README.md) isolate table lookup and compare real list rebuilds. Repeat the comparison on the proposed representation before choosing a different row index. Include first placement, header-only clears, independent copies, failed publication and reuse of freed addresses.

## Review findings

- **Comment lifetime on the experimental base.** With the Rust grammar in arena storage, attach a parsed comment explicitly to a fresh function in a built file, render, release the original root and rerender. Compare a small input with the same input plus 4 MiB of unrelated padding in a second function. Ordinary line and block comments held 35,184 arena chunk bytes in either case. The four inner and outer doc-comment forms went from about 15 KB to over 4 MiB. Equivalent built comments held 9,912 bytes regardless of input size. All six pairs rendered identical files and retained comment and content handle equality. The existing `detach_capture` path handles simple captures only. Require no growth proportional to the padding for every form. For Rust line docs, compare the actual `content().doc().$text()` including the final LF where captured, since standalone rendering can hide that distinction.

Reviewed the proposed rules against `ef805f1` on 2026-12-16 and audited the following mutation paths on 2026-12-17.

- **What holds:** cells already name TextRefs in one word. `RecordSlot` knows its cell when it renders. Reserving works today. A leaf's bytes survive reindenting, since lines inside tokens are left alone (`line_starts_inside_tokens`). Side records already carry `at`, and already hold trivia for parsed and built records.
- **Shared placement baseline.** On the experimental base a trivia mutation reaches all uses of a shared holder. This test describes the old API. For callable `$with`, verify that only the selected occurrence in the returned root changes.
- **Leaf placement.** In `packages/common/src/built-arena.ts`, `Arena.leafTextRef` on `e1e0c7d` carries the same-kind read leaf's existing TextRef. The experimental base `ef805f1` deliberately interns the spelling on placement to avoid keeping the read alive. Preserve that isolation for independent placements. The narrower reuse during an update is a proposal.
- **What built trees gain:** render speed from the fast path. Native memory likely rises, since a built tree trades interned spellings, shared across trees, for an output entry of its own. Not measured.
- **Read coordinates.** The experimental implementation preserves the input through reversible publication for eligible roots. Replacing the root cache with per-record reuse must retain its repeat-render benefit. That mechanism depends on the existing edit list. Retire it only once its position and ownership responsibilities are covered.
- **Published records.** In `packages/common/src/built-arena.ts`, `writeSide`, `writeLeafSide` and `writeUnitSides` update header codes or side rows. In `rust/crates/sittir-core/src/trivia_store.rs`, the side writers use `header_split` and `RowFields::write_over`. Layout writes in `arena/hydrate.rs` initialize records during a read. The audit covers supported editing paths, excluding raw storage writes.
- **Rebuilds.** Structural patches target a draft. In `utils.ts`, `rebuilt` builds the result before attaching source information. `Arena.#rebuilt` can rewrite that result's side word when owned solely by its handle and increments the revision. Otherwise it copies. Preserve that invalidation and never treat a changed template as a complete cached output. This path does not patch a published shared child's slots.
- **Context and checks.** `engine.ts` tracks adopted style separately and bypasses default reuse for overrides. In both arena and object storage, probes showed a blank-line trivia write changing the existing root, an adopting parse changing the same built function from four spaces to a tab, an override leaving the next default render unchanged, and a structural reorder leaving the original root intact.
- **Baseline limitation.** Of 80 focused Rust grammar tests, 76 passed. Four cases in `fold-in-place-trivia.test.ts` failed across shallow/deep reads and accessor/query paths. A leading line comment put the statement and closing brace on separate lines where the fixture expected a smaller change. The comment appeared in all four. This demonstrates why a comment's spelling alone cannot define the affected output interval.

## Decision register

The [validation record](../probes/2026-12-17-textref/README.md) gives the witnesses and sample sizes. These are review recommendations. No changes to public contracts have been approved by the measurements alone.

| Question | Recommendation | Remaining evidence or decision |
| --- | --- | --- |
| Inline span or address | Keep inline compound spans and addressed leaves. | Layout arithmetic favors a unique inline span. Compare a real writer and allocator before changing the codec. |
| Count per spelling | Require independent retirement across typed references sharing a spelling. | The neighboring-spelling probe demonstrates retention. Prove reclamation under churn in the integrated pool. |
| Fixed input coordinates | Keep the existing rule and separate rendering locations from input positions. | Verify original navigation after release, or agree to a narrower position contract. No silent change to the record deduplication decision. |
| Standalone render | Use a local output location and leave file coordinates intact. | Position identity requires an occurrence. Check repeated uses and out-of-order publication in the runtime. |
| Keep a slice or intern | Detach independent placements. Allow optional sharing on a compatible rebuild with explicit lifetime. | No universal byte threshold follows from a 4 MiB retention control. Measure peak and steady memory after removing provenance holds. |
| Exact source gaps | Keep ordinary rebuild formatting and require a distinct preservation contract for portable transforms. | The two outputs differ on the same input. Specify a source-preserving fallback or refuse an unsafe transform. Confirm the user-facing contract. |
| One replacement table | Use a sorted immutable run for compatible slices. Scope each reference to the rebuilt occurrence. | Positive-width lookup and projection pass the model. Integrate seam checks and differential tests before relying on it. |

## Validation order

These are proposed gates for a later implementation. Stop after the first step and review the test results before proceeding.

1. For built roots, compare the native fast path with the explicit rebuild under matching layout. Exercise the shared-child and comment cases in both storages. Use equal-text leaves and changed trivia. Retain existing mutation checks while in-place APIs exist.
2. Test reads, context changes, failed publication, delayed cleanup after a second edit, retained children and every release order. Test old source coordinates separately from output offsets. Include CRLF and non-ASCII text.
3. Measure source reclamation and per-spelling counts with the large-input controls. Compare inline versus addressed spans, wide lists and many edits on the paired runner. Include first and repeat renders and peak live bytes.
4. Compare the full matrix against the pinned experimental baseline. Keep this proposal and its probes separate from implementation. Review the results before altering the other approved designs.

## Earlier alternative for in-place trivia (superseded)

The following notes document the cost of allowing an edit through a shared holder to change all roots. They apply only to the earlier mutable design. The rebuilt records above name immutable targets. The mutable alternative below instead connects every live output to the latest binding. Its reverse index, write forwarding and stable mutable slots are outside the proposed design.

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
