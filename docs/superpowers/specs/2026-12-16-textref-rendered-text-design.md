# TextRef redesign and immutable edits

**Status** · Design for review, 2026-12-17. This document specifies one design. The [decision register](#decision-register) sets its rules and the [validation record](../probes/2026-12-17-textref/README.md) identifies what has run. The experimental baseline is `experiment/root-backing-0c21a95` at `ef805f1`. It has a root cache and mutable trivia. It does not implement this design.

## Verdict

Keep the backing and the meaning of a TextRef unchanged. Give a rebuilt record the option to retain its original slice and name a sorted, immutable replacement table. Rebuilt ancestors can share that table when the same coordinates identify the same edits. A new version can then reuse enclosing text before its first render. After publication, the resulting slice serves repeat renders without consulting the table.

- A clean occurrence pays no extra pointer in its leaf cell. Its holder needs only a presence check for the optional table.
- A replacement belongs to the rebuilt value. The original and any independent edit of it remain independently renderable.
- Copy compatible bytes verbatim. Format the region the writer generates. A single output can contain both styles. The [spacing probe](../probes/2026-12-17-textref/README.md#spacing-and-positions) distinguishes those regions.
- A rebuilt holder inherits values. It retains old bytes only while a text dependency needs them. A comment, position or formatting preference must never keep the original tree alive.

## Immutable edits, 2026-12-17

**Editing surface.** Keep `node.$with.slot(value)` for direct replacements and `$edit` for list operations. Use `receiver.$with(view => view.child().$with.slot(value))` for a deep edit. The accessor names in this example stand for generated accessors. One synchronous callback returns one edit on a route from the supplied view. Record the selected slots and item indices during access, even when two items are the same object. Rebuild that route inside out up to the receiver. The result has the receiver's type. A function returns a new function, a file a new file. A callback can select the receiver itself. Returning the unchanged view is a no-op. Reject a foreign route, bare child, ambiguous selection or asynchronous result. An exception or validation failure leaves the input unchanged and releases temporary ownership. Compose multiple edits by calling `$with` again on the result, without an intervening render.

**Trivia.** Keep the existing side readers. Use `node.$trivia.with({ leading: entries })` as the immutable edit for a side. Accept leading, trailing and inner sides together where valid. An omitted side survives and an empty sequence clears it. The same operation can terminate a route in the callback, including at a recordless leaf or unit. Preserve the distinction between an absent side and an explicit clear. Keep list operations on `$edit` and allow a list result on the selected route.

This design supersedes the proposed `$set` and the in-place trivia setters in both storage modes. No edit reaches a second occurrence through a shared holder. Migrate the old public mutation paths together. Their existing invalidation paths remain necessary on the experimental baseline.

**Sharing is an optimization.** Direct and callback edits have the same structure, effective trivia and rendering rules. A compatible rebuild keeps the existing slice of an unchanged occurrence. An independent leaf placement takes a pooled spelling, including inside the callback. When compatibility cannot be established, use the independent placement rule. Never walk ancestors to recover the byte address of a slice.

| Change to `[x, f(y)]` | Spelling of the first token inside the list | First render of the new list |
| --- | --- | --- |
| Rename `x` to `z` | Use a pool-backed TextRef for `z` | Emit `z` and reuse `f(y)` if compatible |
| Add a leading comment to `x` | Keep `x` by slice or pooled spelling and place the pooled comment on the new site | Emit the comment and `x`, then reuse `f(y)` if compatible |

Rendering is explicit. Neither form of `$with` renders to release storage. A held slice owns its backing until it is replaced or its last owner goes away.

### Formatting the changed region

Rebuilding the path and choosing what to print are separate operations. Use the smallest region with known ownership and safe joins. Emit the replacement with the normal writer and explicit trivia. Copy the surrounding compatible runs, including gaps owned by rebuilt ancestors. A rename in `x  +=  1` with safe joins gives `long  +=  1`. Replacing the whole expression allows the writer to produce `long += 1` inside the same copied block.

A changed separator, a lexical collision, a line comment that needs a newline or a changed indentation context can enlarge the region. Widen through the smallest enclosing grammar unit until both joins are safe. Reuse compatible children there. If no region has a usable template, write the receiver structurally. A structural fallback is allowed to format the bytes it generates. With no earlier bytes, a fresh build uses the normal writer throughout.

Keep no separate history of source spacing, indentation or other formatting preferences. Only copied bytes carry incidental formatting. A newly parsed tree supplies those bytes directly, and each default output becomes the next template. Preserve comments, explicit layout, clears and syntax-significant separators as values. A width option alone does not force a copied run through the writer. Respect an explicit render override within its scope. A repeat render in the same context must reproduce the published bytes, including their mix of styles. Releasing the old input cannot change that result. This supersedes the earlier recommendation to compare every splice with a full rebuild. A portable transform promising an exact edit must establish safe boundaries for that promise or refuse it before publishing.

## A table shared by rebuilt ancestors

**Storage.** An optional address in the record's side data names a counted run of immutable rows. A mask bit marks its presence. No pointer is added to each TextRef or to clean records. Use the original TextRef as the template when the table is present. A raw copy of that span would return stale text. A rebuilt record without a safe template has no valid cached span. A backing owns bytes and tracks their lifetime. It gets no global edit list or derived identity.

The table belongs to one backing. Use a counted, immutable array of three-word rows, sorted by original byte offset. Each row stores a start, a positive old UTF-8 byte length and an arena address of an immutable replacement target. The target owns the replacement value and any required joins or explicit layout. Use a typed value or a complete text run in the target, including an empty run for a deletion. A target must be renderable without consulting its table or an ancestor that owns it. Flatten dependencies that would create a cycle by making the enclosing region a structural write. The 12-byte measurement covers only the row. Counts, context and targets are separate. Only rebuilt holders with a compatible template reference the run. A read creates no replacement rows.

### Example

Start with `[f(x), f(x)]`. Only the second identifier becomes `long`. The enclosing list covers `[0,12)` and the second call covers `[7,11)`. A single row replaces `[9,10)` with `long`.

| Reader | Template and table | Output |
| --- | --- | --- |
| Original list | Original slice, no table | `[f(x), f(x)]` |
| Rebuilt list | Original slice, table B | `[f(x), f(long)]` |
| Rebuilt second call rendered alone | Slice starting at 7, same table B | `f(long)` |
| First call | Its unchanged slice | `f(x)` |
| Independent edit of the same identifier | Original slice, table C replacing it with `z` | `[f(x), f(z)]` |

The offset of the second `x` is 2 in a standalone `f(x)` and 9 in the list. A cached child may name another output, even for equal bytes. Translate by the selected occurrence when its coordinates are known. Partition compatible groups by backing and occurrence. If translation is ambiguous, widen to the smallest enclosing target with known bounds. Without such a target, use the structural writer. Never use the child's latest offset as the location in a different backing.

### Eligibility and lookup

1. Match backing identity, byte coordinates, occurrence, formatting mode, indentation, line endings and both joins. If a parent and a child have equal spans but different ownership of a side, bounds alone cannot distinguish them. Share a table only across records for which projecting that table is correct.
2. Use sorted, disjoint, positive-width old intervals. An insertion needs an owner. Widen it to an owned interval with a complete replacement including the unchanged token when safe. Otherwise ask the writer to render the enclosing region. For example, inserting `!` between `x` and `y` can produce `x!y` with either `x!` or `x` as the left child. An offset alone cannot choose. Do not cut UTF-8 code points or a CRLF pair.
3. A single row needs only a bounds check. For many, find the first row whose **end exceeds the slice start**, then visit rows while their start precedes the slice end. This catches overlap from the left. Reject partial crossings at either boundary. For `n` rows and `k` intersections the search costs O(log n + k), in addition to copying and emitting bytes.
4. Check the effect of layout on both joins, including clearing a side, changing indentation and adding a line comment. Widen as specified in [Formatting the changed region](#formatting-the-changed-region). A failed lookup alone never authorizes dropping an edit.

### Two edits before rendering

Compose in original coordinates and publish a new immutable table. Unchanged descendants can continue to hold earlier tables. A later edit of the same occurrence and interval replaces the target. Fold insertions at a shared boundary into a single owned replacement in grammar order. Emit outer leading sides before inner leading sides, and inner trailing sides before outer trailing sides. A larger exact replacement can absorb fully covered rows. For `[x,y]` → `[f(a),y]` → `[f(b),z]`, update the target covering the original `x`. The inserted `a` has no address in the original source. Keep `y` at its original offset. For an ambiguous overlap, widen to the smallest safe enclosing target. Use the structural writer if no such target exists. If the child was materialized independently, first establish its occurrence in the parent's template.

When independent edits are available together, sort and merge once. Rebuilding a flat table after each of 6,400 disjoint edits wrote 245,798,400 bytes of rows cumulatively in the model. The final table used 76,800 bytes. Avoid retaining chains of earlier tables. No batching API is required to make individual calls correct.

## Storage and rendering

- TextRefs are immutable and keep their arena address. A change makes a new TextRef and points the holder at it.
- Leaf storage stays apart from nodes: a TextRef knows nothing of who holds it.
- A render records placements as it writes them. A record may have several live placements, including several in one output.
- No node gets an output-backed TextRef until it is rendered.
- There is no separate root-only text address. Any record may carry an optional TextRef to its rendered text, so a later render can copy it whole (the text fast path).
- Parsed and built comments use string-pool-backed TextRefs from the start. The enclosing source or output supplies the span of each occurrence.
- A change to trivia produces a new holder with the changed side. Published structure and side bindings stay immutable. Publishing render caches may change backing references without changing the value.
- A published cache may repoint to identical text. The role of the side's table address is to distinguish a template with outstanding edits from a clean span. A valid old version must never begin reading a later edit.
- Source release requires retiring every dependency. JavaScript can keep independent strings after the arena releases its input.

**Where a record keeps its TextRef.** On `ef805f1`, a leaf cell holds the address of a TextRef. A compound child cell names a record. The record's second word names its optional side record. A parsed record's own span is an inline slice in `SideRecord.at`. The current format allows one layer of trivia rows above the other fields. Only the rows have `next`. Rust's `RowFields::next_after` rejects `NEXT` combined with `AT`, and JavaScript's `sideUnderRows` unwraps one layer. A built record can share its underlying side during a rebuild. Copying the record alone therefore gives no private span to modify.

**Record layout.** Keep `SideRecord.at` inline for compound spans with the blank kind. A leaf cell keeps its one-word TextRef address. Add one optional table address under a mask bit on the owning side record. For a fresh side write the fields together. If immutable site rows are already shared, use one outer side containing the effective span, optional table address and a link to those rows only. On the next rebuild, replace the outer side directly. Never stack previous versions or link through obsolete span, parent, read or provenance fields. Copy the needed row descriptors when the base includes any such fields. Both codecs must read this bounded shape. A short outer slice with a lower link costs five words, six with a table, plus one at the extended length boundary of 65,534 bytes. See the [layout arithmetic](../probes/2026-12-17-textref/README.md#storage-and-lifetime).

**Comment spelling and placement.** Give a parsed comment the same representation as the equivalent built comment during the read. Use the normal arena record and leaf paths. Intern each exact captured spelling as a whole string-backed TextRef, preserving delimiters as the grammar defines them, typed children, empty captures and captured line endings. Share bytes across equal spellings while preserving comment identity. Explicit layout units carry a kind and the writer supplies their bytes. Do not invent layout units to reproduce incidental input gaps.

A comment held by another tree must be usable after release of its original read without retaining that read solely for the comment. This applies to the outer record and every typed child. Interning the innermost text is insufficient if an enclosing record still owns a read or source slice. Keep parse coordinates and navigation available during the read. Preserve equality and the text seen by existing handles through release. An unchanged enclosing source span may still be copied whole. This needs no comment-specific heap, pool or link record.

**Positions during the read.** Preserve the occurrence intervals needed to locate pooled comments. A position belongs to the enclosing backing. Editing a comment through a selected route requires no reverse map from that site to every output.

### Rendering and publication

1. Reserve the output entry. The experimental arena can reserve a chunk number before storing its bytes. Allow references to the reserved entry while staging, visible only to this render.
2. Copy a compatible clean span. For a compatible template splice complete targets between byte-identical runs. Otherwise write the smallest safe region structurally and reuse compatible children within it. Only published bytes, live templates and explicit values supply text.
3. Stage emitted leaf and trivia intervals, including deferred runs. Keep comment spellings in the pool. Finalize children before enclosing records as the writer closes each span. Record the old and new bounds of copied runs. A splice can skip rebuilt descendants as well as clean ones.
4. Publish final bytes, intervals and TextRefs together. A record with a newly valid complete output span can now drop **its own** table reference. An independently held child may still depend on that same table. Failure preserves every old reference and releases staging holds. An override render must leave the default cache valid.
5. After publication perform bounded cleanup. Compare the expected live holder, backing, span **and table identity** before applying delayed work. A span alone cannot distinguish the two independent edits in the example. Protect queued work from recycled addresses and newer publications. Never let a failed or late render overwrite a newer cache.

**Translating skipped spans.** For an identical run, add its displacement to both endpoints of a contained span. For a skipped rebuilt ancestor enclosing complete replacement intervals, translate the two endpoints separately. Add the byte deltas of preceding rows to the start, and those of preceding and enclosed rows to the end. The second call above moves from `[7,11)` to `[7,14)`. A constant shift is insufficient. A replaced token needs its emitted interval. When coverage or ownership is uncertain, detach the value. Use the relocation and detachment rule below. Record final UTF-8 byte deltas after line-ending conversion. Retire temporary movement information as its last dependent is resolved. A new immutable edit needs no forwarding through an old output.

**Positions.** A parsed position is immutable. A rendered position belongs to a particular output and occurrence. The baseline probe puts the same name at byte 24 in the input, 30 in the reformatted file and 3 in the standalone function. A token-only splice puts it at byte 27 in the edited file. Never overwrite one with another. Store original byte bounds and the line starts and column conversions required for surviving parsed positions independently of the input bytes. Keep parent and site navigation on the live structure. A detached value has no live route into a released tree. New text has no invented parse coordinate. Queries needing a live read use that read's normal lifetime and release checks.

**Render context.** Check style, indentation depth, surrounding spacing and line endings before reuse. Per-call overrides and adopted styles can invalidate a previous choice of text. The current writer calls `line_endings::spell` after rendering. Spell line endings before recording final offsets, or translate staged offsets by the actual expansions.

**Counts.** Use one engine-local integer count per interned spelling across grammatical kinds. Each live typed TextRef descriptor owns one count of its entry. Each cell or target owning that descriptor counts it. An inline slice or direct owner counts its entry directly. Counts transfer on placement and publication. Increment before publishing the new reference, then decrement the old one. Remove the intern key on the last drop and make its storage reusable. Free individually allocated large entries immediately. Do not let a live neighbor keep a dead allocation or let a slab's high-water mark own retired bytes. Chunks allocate descriptors, they never count all spellings for the life of the chunk. Arena JavaScript and native code use the same counters and saturation path.

### Releasing the old source

**Required end state.** After a successful default render and cleanup, the result, including all reachable records, can render again, expose its trivia and accept another edit without reading the old input. Release the old input when its last actual reader releases it. A live original read, separately retained old version, independent source-backed handle or in-flight render can still require it. The result must never retain those owners as a shortcut. With no render, live templates are sufficient reason to retain input. An unsuccessful render preserves the prior state.

**Why a TextRef swap alone fails.** The [ownership probe](../probes/2026-12-17-textref/README.md#what-keeps-the-old-input-alive) found two counted links in one `$with.elements(z)`. Both `ArrayExpressionList` and its `ArrayExpressionListElements` wrapper acquired `sides.tree` pointing to their respective parsed records. The original root was already dead. Either link kept the read, its source and its TextRef storage live. Removing both without replacing the consumers lost comments, broke a deferred transfer and left JavaScript able to follow freed addresses.

**Ownership rules for both storages**

| Dependency on the experimental branch | What the result owns | When the old dependency ends |
| --- | --- | --- |
| Outer and inner `sides.tree`, including hidden wrappers | Effective immutable sides and the list's grammatical choices | Transfer them during the rebuild. Never install a counted link to the parsed holder for this purpose. |
| `carryUnitSides` and deferred closures | Realigned unit and leaf bindings for retained sites, including explicit clears | Finish transfer while both inputs are live. No deferred closure captures an old wrapper. |
| `carryPlace`, `placeOf`, slot fallback and trivia lookups | Its own sites, separator and delimiter choices, and detached position facts | Rebuilt values carry no lookup key into the old read. Use a parse coordinate only as a position. Retire stale lookup paths in both bindings. |
| Source style, original gap widths and indentation | Copied byte runs or writer output | Never retain the original holder or an inferred formatting map to reconstruct a gap. |
| Parsed comments, typed captures and layout | Source-independent comment records, pooled spellings and explicit units | Capture on read, including nested doc content. Never borrow a read through an enclosing comment record. |
| Parsed record's `read`, input, parent, spans and starts | Structural navigation and immutable position data separate from byte ownership | The live parse owns the read. Keep it separate from records at creation. A shared record alone cannot keep a whole read alive. Detach any facts it needs before dropping read ownership. Never follow a released parent address. |
| Read-wide TextRef chunk list and string-chunk counts | Individual live descriptors and their backing entries | Release the read's directory at read teardown. Retire each old entry at its own last owner, even if a neighboring descriptor survives. |
| Leaf cell, compound span, template and table targets | Pooled leaf, valid slice, or an independent structural value until default publication | Retarget or detach every reachable dependency, including skipped subtrees, on publication and cleanup. |
| JavaScript raw input, decoded strings, offset tables and output projections | The current output and independently materialized leaf strings | Drop old cache keys, strong references and backing views on last use. A retained JS substring must not pin the input. Follow the existing first-text copy rule. |
| In-flight render, rollback and cleanup | Only the temporary holds needed for this operation | Drop all temporary holds on success, failure, cancellation, stale result and disposal. |

### Deferred cleanup on the owning thread

Follow the [lock-free arena design](2026-11-08-lock-free-tree-state-design.md#goals). The engine owns the queue and all its storage. No worker thread touches a live tree. No new locks, atomic fields, `Arc`, `Rc` or interior mutability are needed in the queue, its jobs or the arena counters. A count records uses of an arena entry under the engine's exclusive access. Publication is all-or-nothing within a call. No atomic pointer exchange is involved.

1. **Publish synchronously.** Finish visited holders inside out. For a copied subtree record its old and new bounds, the expected template and the edits needed to translate the endpoints. Keep only temporary arena counts on the required entries. The published result is immediately usable. Cleanup never delays the visibility of an edit.
2. **Yield between batches.** Return from the engine call and release its borrow before scheduling a callback on the owner's event loop. Schedule at most one outstanding callback for the engine. Each turn takes one fresh borrow, processes a bounded part of the traversal and releases the borrow before yielding. Schedule another turn while work remains, even if no one renders again. No Rust reference, raw pointer, borrowed buffer or helper holding an old wrapper crosses turns. Refuse re-entry without blocking.
3. **Validate before writing.** Use a temporary arena count to keep the queued traversal's live starting record from being recycled. Reacquire descendants through live records. Check the expected holder, backing, span and table before changing any cache. A mismatch retires the stale work. A newer publication takes responsibility for any unfinished dependencies it keeps. Coalesce identical work. No per-node version counter is needed.
4. **Retire once.** Drop each job's counts on completion, failure, supersession or cancellation. Cancel obsolete work when the last non-job owner releases its subtree. On disposal invalidate the scheduled callback and drop pending holds before destroying storage. A callback that arrives after disposal does nothing. The final count drop releases storage through the ordinary arena path.

**Experimental baseline.** In `ef805f1`, [JavaScript batches releases](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/packages/common/src/engine.ts#L408) using a microtask. That batch does not rebase skipped descendants. [The native release wrapper](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/sittir-core/src/trivia_store.rs#L1101) still takes the [existing arena write lock](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/sittir-core/src/trivia_store.rs#L533). Calling it unchanged would still acquire that lock. The target path passes the owner's mutable arena borrow directly to [the count walk](https://github.com/refactory-lang/sittir/blob/ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3/rust/crates/sittir-core/src/arena/count.rs#L467) and retires external buffer views on the owner. Removing the baseline guards is a separate verification obligation. The release-order model checks logical ownership only.

**Relocation and detachment.** For each skipped holder, apply a matching, complete output slice if its bytes and context still agree. For a leaf without such a slice, intern its effective spelling. For a compound without a valid slice, discard the optional span after its structural children and effective sides are independent. If the holder still needs exact published bytes, copy just its effective bytes to an independent entry before detaching. Never drop a pending edit by clearing a template. Retire each table reference only after the owner's value is available independently. If a new edit arrives before cleanup, it takes its own immutable dependencies. Its result follows the same rule on its next default render. No persistent chain of moves, global version table or edit journal survives cleanup.

**Shared records.** Repoint a shared cache only to byte-identical text in a compatible context. A move cannot change any earlier version's content or positions. For two uses with incompatible contexts keep the occurrence-specific text on the enclosing outputs. One shared record never chooses a unique file position. A materialized root's table can disappear before a separately retained child's table.

**Failure and ownership test.** After releasing the original root, retain only the rendered result and drain cleanup. Require zero old source holds from that result. Repeat with a second owner that still needs the source, release it last, and require the source to retire then. Verify the output, accessors and a second edit after allocating another read. Freeing an arena entry and then consulting a stale JavaScript coordinate is a failure even if the first render succeeded.

### Trivia storage decision, 2026-12-17

Use one sparse trivia table in shared arena storage. Its logical key is the live holder, the site (the record itself or a leaf or unit at a word and item), and the side. A table entry selects that version's immutable sequence for the side. Keep the existing site rules and compact entry kinds. Store explicit layout and syntax that affects meaning. The existence of whitespace between tokens does not require a row. A comment's pooled text can be shared, and a structured comment keeps its record identity. Equal text alone never merges sites. No separate comment pool is needed.

- **First placement.** Encode a record's initial leading or trailing layout in the existing spare header bits when the entire side fits. If there is no table entry, read the initial codes when present and otherwise return an empty side. For a side with a comment, an inner side, a leaf or unit site, or a sequence that does not fit, keep the whole nonempty sequence in the table in order. Do not keep an original comment row underneath it. This changes the earlier split of a mixed side into a header prefix and a row.

- **Edit.** In the new holder, replace the selected side as a whole, including layout. Preserve explicit clears where the writer distinguishes them from absent sides. Never revive old header codes. Failure leaves the input and its counts intact.
- **Identity and lifetime.** Carry the effective sides of retained sites under the existing placement rules. Independent holders can share immutable sequences. A superseded sequence lives as long as a version or handle needs it. Release rows before address reuse. Preserve standalone root leaves and the same edit semantics in object storage.
- **Rendering.** Accessors, rebuilds and the writer use the same effective side. Each version has its own rendered bytes. A copied interval can move without moving a pooled comment.
- **Storage constraints.** Use shared JavaScript and native reads, ordered iteration, cheap absence checks and no extra pointer per leaf. Keep the logical table in the existing per-holder rows.

**Native representation.** Use `RowFields` in `arena/side.rs` with sorted site keys. Share unchanged immutable sequences. Copy only the affected holder's row descriptors when its bindings change. Resolve a row by key, never by an index carried across versions. A compact layout code that changes belongs on the new holder. Once every edit builds a new version, remove `RowFields.written`, the read's mutable `Replaced` list and the lookup of edited holders. Preserve the independent position and cleanup responsibilities described above. Object storage follows the same value and lifetime rules.

**Why this choice.** Keeping the header for small layout-only sides retains its measured space advantage. Sharing immutable sequences permits an old and a new root to coexist without retaining every historical comment in the new root.

**Baseline evidence.** On `ef805f1` with the Rust grammar, arena storage, macOS arm64 and Node 26.15.0, querying the root and descendants of all 62 Rust files in `rust/crates/sittir-core/src` returned 846,636 leading and trailing sides through available accessors. Of those, 839,413 were empty, 4,101 contained only layout and 3,122 contained a non-layout entry. The count excludes internal sites without accessors. Giving 4,096 fresh empty blocks a leading blank line added no measured chunk bytes or live entries.

With 1,024 built identifier sites, the median time for 1,024 individual leading-comment writes depended on how many sites shared a list holder. Each trial created a fresh engine and pre-acquired all leaf handles. Two block comments were held alive separately. The first pass attached the same comment to every site, the second replaced it with the other one after rendering. The timings exclude construction, render checks and release. One warmup per shape preceded seven interleaved trials. Every output matched and live counts returned to zero.

| Lists × items | First pass (ms) | Replace (ms) |
| --- | ---: | ---: |
| 1,024 × 1 | 1.60 | 3.83 |
| 64 × 16 | 6.49 | 5.13 |
| 8 × 128 | 14.61 | 16.69 |
| 1 × 1,024 | 81.00 | 106.77 |

These are measurements of the existing holder rows with mutable writes. They do not measure immutable edits. The [new probes](../probes/2026-12-17-textref/README.md) isolate table lookup and compare real list rebuilds. Measure immutable rows against these controls. Include first placement, header-only clears, independent copies, failed publication and reuse of freed addresses.

## Review findings

- **Comment lifetime on the experimental base.** With the Rust grammar in arena storage, attach a parsed comment explicitly to a fresh function in a built file, render, release the original root and rerender. Compare a small input with the same input plus 4 MiB of unrelated padding in a second function. Ordinary line and block comments held 35,184 arena chunk bytes in either case. The four inner and outer doc-comment forms went from about 15 KB to over 4 MiB. Equivalent built comments held 9,912 bytes regardless of input size. All six pairs rendered identical files and retained comment and content handle equality. The existing `detach_capture` path handles simple captures only. Require no growth proportional to the padding for every form. For Rust line docs, compare the actual `content().doc().$text()` including the final LF where captured, since standalone rendering can hide that distinction.

Reviewed the proposed rules against `ef805f1` on 2026-12-16 and audited the following mutation paths on 2026-12-17.

- **What holds:** cells already name TextRefs in one word. `RecordSlot` knows its cell when it renders. Reserving works today. A leaf's bytes survive reindenting, since lines inside tokens are left alone (`line_starts_inside_tokens`). Side records already carry `at`, and already hold trivia for parsed and built records.
- **Shared placement baseline.** On the experimental base a trivia mutation reaches all uses of a shared holder. This test describes the old API. For callable `$with`, verify that only the selected occurrence in the returned root changes.
- **Leaf placement.** In `packages/common/src/built-arena.ts`, `Arena.leafTextRef` on `e1e0c7d` carries the same-kind read leaf's existing TextRef. The experimental base `ef805f1` deliberately interns the spelling on placement to avoid keeping the read alive. Preserve that isolation for independent placements. Only a compatible rebuild retains the old slice in this design.
- **Built roots.** A fast repeat render can trade memory for speed. Count the retained output and any independently live pooled spellings in the paired measurement.
- **Read coordinates.** The experimental implementation preserves the input through reversible publication for eligible roots. Replacing the root cache with per-record reuse must retain its repeat-render benefit. That mechanism depends on the existing edit list. Retire it only once its position and ownership responsibilities are covered.
- **Published records.** In `packages/common/src/built-arena.ts`, `writeSide`, `writeLeafSide` and `writeUnitSides` update header codes or side rows. In `rust/crates/sittir-core/src/trivia_store.rs`, the side writers use `header_split` and `RowFields::write_over`. Layout writes in `arena/hydrate.rs` initialize records during a read. The audit covers supported editing paths, excluding raw storage writes.
- **Rebuilds.** Structural patches target a draft. In `utils.ts`, `rebuilt` builds the result before attaching source information. `Arena.#rebuilt` can rewrite that result's side word when owned solely by its handle and increments the revision. Otherwise it copies. Preserve that invalidation and never treat a changed template as a complete cached output. This path does not patch a published shared child's slots.
- **Context and checks.** `engine.ts` tracks adopted style separately and bypasses default reuse for overrides. In both arena and object storage, probes showed a blank-line trivia write changing the existing root, an adopting parse changing the same built function from four spaces to a tab, an override leaving the next default render unchanged, and a structural reorder leaving the original root intact.
- **Baseline limitation.** Of 80 focused Rust grammar tests, 76 passed. Four cases in `fold-in-place-trivia.test.ts` failed across shallow/deep reads and accessor/query paths. A leading line comment put the statement and closing brace on separate lines where the fixture expected a smaller change. The comment appeared in all four. This demonstrates why a comment's spelling alone cannot define the affected output interval.

## Decision register

The rules here define the review design. They supersede the alternatives in the [previous revision](https://github.com/refactory-lang/sittir/blob/024ba3b9330b2330583610df20f823192646f1b1/docs/superpowers/specs/2026-12-16-textref-rendered-text-design.md), including its historical in-place trivia appendix. Measurements validate individual claims. They do not establish runtime compliance.

| Area | Decision | Acceptance check |
| --- | --- | --- |
| Deep edits | A synchronous, occurrence-bound callback returns a new receiver. Keep direct `$with`, list `$edit` and immutable side edits. | Editing the second of two equal children leaves the first, the original and another root unchanged in both storage modes. |
| Span placement | Keep the blank-kind inline compound span and one-word addressed leaf. Limit optional side layering to one. | Round-trip both codecs at 65,533 and 65,534 bytes and after repeated edits. No historical side chain. |
| Spelling lifetime | Retire per spelling across kinds. Intern comment captures at read time. | Keeping a neighbor alive cannot retain an unrelated 4 MiB entry. Verify all six Rust comment forms and typed content after input release. |
| Input coordinates | Keep immutable input bounds and position facts separate from byte ownership. | Queries on surviving parsed positions keep original offsets after rendering, copying, cleanup and allocation of a new read. |
| Standalone render | Publish a local result. File positions belong to the file occurrence. | Vary render order and verify both uses of a shared child and the original coordinates. |
| Sharing | Retain compatible text slices during a rebuild. Intern independently placed leaves. Carry values for trivia. | A rebuilt list containing only fresh data cannot retain a read through an outer or inner wrapper. No byte-size threshold. |
| Formatting | Copy eligible bytes exactly and format generated regions normally. Mixed output is intentional. | Test a token-only edit and a whole-expression replacement in the same irregularly spaced block. Check the repeated output byte for byte. |
| Replacements | Use one sorted immutable table per compatible group of rebuilt occurrences. | Check projection from either end, empty sides, same-offset edits, overlapping edits, multiple tables on one source and a second edit before render. |
| Publication | Publish the complete result in the render call. Finish skipped descendants in bounded turns on the owning thread. | A stale or failed job has no effect on current state. Every hold retires at its own last use. Verify release order, disposal and address reuse. |

## Validation requirements

1. Check structure, grammar, comments, explicit clears, significant layout and the two joins independently of spacing. Compare copied runs against the actual input or previous output and generated regions against writer fixtures. A full formatted rebuild is not a spacing oracle for copied bytes.
2. Check the [ownership cases](../probes/2026-12-17-textref/README.md#what-keeps-the-old-input-alive) on the integrated implementation without any test double. Include a second edit before first render, after publication but before cleanup and after cleanup. Exercise late completion, cancellation, disposal, a separately held subtree, an independently rendered child, overrides, CRLF and multibyte characters. No stale reads or old source holds may remain after the last legitimate owner and cleanup.
3. Run the existing parity, ownership and formatting suites in arena and object storage. Classify the [baseline failures](../probes/2026-12-17-textref/README.md#baseline-test-record) explicitly. Retain coverage for every existing operation and replace the obsolete in-place expectations with occurrence-local assertions. Reject unexplained regressions.
4. Measure construction, first render, repeat render, cleanup time, peak bytes and bytes after release on the paired ARM64 runner. Include the 6,400-item case. Apply the existing arena versus object performance criterion. A passing isolated lookup benchmark cannot satisfy this gate.
5. Trace the integrated cleanup call chain including buffer detachment. Require a single owner borrow per batch, no borrowed state across turns, no lock acquisition or shared-pointer handoff, refusal on re-entry and no callback accessing a disposed engine. Test a large release cascade as well as many small jobs. Check the longest turn as well as total time.

This review changes the design and its probes only. Passing the model does not waive any integrated check.
