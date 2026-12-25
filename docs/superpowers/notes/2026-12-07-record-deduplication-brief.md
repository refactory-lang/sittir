# Arena record deduplication and common text references: the maintainer's brief

The maintainer's brief, 2026-12-07, for sittir-prototype after its current PR. It is the input to the record-deduplication spec and its plan. It is kept verbatim, except that merged PRs are named by their work rather than their numbers (the repository's rule against PR numbers in docs).

## 1. Objective

Author the record-deduplication design specification scheduled after Tasks 5 and 6 of the one-view-per-kind plan, followed by its implementation plan.

The principal objective is to converge parsed and built storage, eliminating duplicated information and unnecessary representations rather than merely reducing the width of individual records.

In particular, investigate a common text-reference representation for:

- Interned strings.
- Source-backed substrings.
- Typed text leaves.
- Captured interior strings without independent node kinds.
- Source spans associated with composite records.

The original source is already stored in the string pool. Treat whole strings and substrings as alternative references to the same underlying byte-storage model.

The intended architectural direction is:

- Cells describe structural relationships.
- Text references describe text and its geometry.
- Holder and site describe occurrence identity.
- Source-associated replacement ranges describe edits to original source.
- Auxiliary navigation metadata exists only where the preceding representations cannot supply the necessary facts.

Do not assume that retaining the existing navigation runs is a requirement.

## 2. Governing specifications and prior rulings

Read the current implementation and reconcile the following documents:

- `docs/superpowers/specs/2026-10-01-shared-arena-design.md`
- `docs/superpowers/specs/2026-11-06-arena-trees-from-records-design.md`
- `docs/superpowers/plans/2026-11-06-arena-trees-from-records.md`, especially Tasks 6, 6b, 6d, 6e and 6f.
- `docs/superpowers/specs/2026-11-17-read-without-fixed-token-rows-design.md`
- `docs/superpowers/probes/2026-11-17-read-coordinate-census/`
- `docs/archive/superpowers/specs/2026-11-26-set-in-place-design.md`
- `docs/superpowers/specs/2026-12-01-one-view-per-kind-design.md`
- `docs/archive/superpowers/plans/2026-12-01-one-view-per-kind.md`, especially Tasks 5 and 6.

Use current master as the implementation baseline, including the merged one-view-per-kind Tasks 2–4 (plain built leaves, per-kind object members, arena views that refuse once released), alias identity (an alias over a visible kind keeps its identity; the word displays are dropped), and the one-word parsed cell with the five-word link (one-view-per-kind Tasks 5 and 6).

The previous decision against source slices as pool entries was based on their measured cost relative to the representation existing at that time. Re-evaluate it under the current representation, particularly if the source-slice entry would replace a navigation row rather than duplicate it.

Preserve the current five-word link ruling unless the new representation demonstrates that an alternative is at least as suitable in memory, performance and semantics.

## 3. Current baseline

The current implementation has:

- One-word parsed node cells, with a two-word exception for captured text.
- Parsed leaf cells naming holder-relative navigation rows.
- Built leaf cells naming interned text entries.
- Composite cells naming records whose headers supply the kind.
- Five-word link records retaining kind, holder, packed site and span.
- A shared address space for parsed and built records.
- Immutable original source stored in byte chunks.
- Source-associated replacement ranges.
- Decided kinds established through the generated slot contract.
- Plain unplaced built leaves, acquiring occurrence-specific views upon placement.

The one-word-cell change reduced deep-read words by 18–21% and unread arena memory by 12–17%, but introduced a 14–22% parsed-leaf acquisition regression.

Recovering a link's span on every decode was measured to be more expensive than retaining it. Recovering it lazily also produced substantial first-text regressions. Those measurements justified the five-word link.

Use these as the starting point, not as permanent constraints on the new representation.

## 4. Design a common TextRef

The logical model should be equivalent to:

```rust
enum TextRef {
    Whole(StringAddress),
    Slice {
        source: StringAddress,
        start: u32,
        end: u32,
    },
}
```

This is an illustrative decoded representation, not a prescribed Rust type or physical layout.

Both alternatives should ultimately resolve to a byte range in the existing byte storage.

Investigate whether a single reference encoding can distinguish whole strings and substrings through target entry types, address regions, chunk metadata or another existing mechanism.

Prefer:

- One-word references in ordinary cells.
- Direct, constant-time resolution.
- A common resolver for whole strings and substrings.
- No copying or interning of every parsed substring.
- No additional heap object per text read.
- No new general-purpose registry.
- The same physical cell representation for parsed and built values wherever possible.

A typed text entry may provide the decided kind as well as its text reference. Captured text must remain distinguishable from typed leaves.

Do not conflate a text reference with a JavaScript string, a node view, a NodeId or a rendered result.

## 5. Eliminate navigation rows where possible

This is an explicit design objective, not an incidental optimization.

Audit every current consumer of navigation runs and every fact held by `RunEntry::Row` and `NodeFacts`.

For each fact, establish its authoritative source in the proposed representation:

| Fact | Candidate authoritative source |
|---|---|
| Decided kind | Record header, typed text entry or unit cell |
| Source geometry | Text reference |
| Structural child | Cell |
| Field identity | Generated slot and placement metadata |
| Child ordering | Generated traversal order and actual cell/list contents |
| Occurrence identity | Holder and site |
| Alias identity | Decided kind or necessary exceptional metadata |
| Named/extra status | Generated facts or exceptional placement information |
| Missing/error state | Exceptional metadata |
| abuts_next | Derive from geometry where sufficient, otherwise retain |
| Inner navigation extent | Structural traversal, where equivalent |
| Trivia placement | Existing side representation |

Do not assume all of these facts are derivable. Establish the equivalence through a census and parity tests.

Specifically investigate:

1. Eliminating ordinary leaf navigation rows by replacing them with source-slice entries.
2. Eliminating composite navigation entries when the corresponding cell already identifies the child record.
3. Traversing actual cells in grammar-derived source order.
4. Representing only exceptional navigation information for errors, missing nodes, extras and other facts not expressed by ordinary cells.
5. Whether the entire navigation run can disappear for ordinary well-formed records.

Do not introduce a second complete navigation representation under another name.

Retain support for malformed and partially edited source. The removal of ordinary rows must not weaken error recovery or native query behavior.

## 6. Compare candidate physical representations

Prototype and cost at least the following alternatives against the current merged baseline.

**A. Common logical resolver, existing physical storage.** Keep the current rows and pool entries, but consolidate resolution behind one internal text-reference mechanism. This is the control and potentially the lowest-risk intermediate step. It is not the desired final state if redundant rows remain unnecessary.

**B. Individually addressable source-slice entries.** A cell names a typed or untyped descriptor containing a source address and a byte range. Replace ordinary navigation rows where the descriptor supplies all required facts. Measure the cost of individually allocating, addressing, retaining and releasing these descriptors.

**C. Source-relative slice tables.** Allocate source-slice entries in groups whose backing source is established once for the group. A slice entry then needs only its decided kind, where applicable, and its byte range. Evaluate whether the source can be recovered directly through chunk or allocation metadata. Ensure references can be shared across holders and across parsed/built placement without copying the substring or depending on its original holder's continued existence, unless retaining that holder is necessary for node semantics.

**D. Direct or packed source-relative references.** Investigate whether common cases can encode a short span directly in a cell or a compact addressable entry, with an overflow representation for larger ranges. Pursue this only if the additional complexity provides material measured benefits.

For every candidate, give the exact physical word layout, address limits, metadata requirements, allocation count, reference-counting strategy and lookup sequence.

Do not present a reduction in cell width as a memory saving if the removed words reappear in another table.

## 7. Identity, placement and ownership

The following distinctions must remain explicit:

- Text identity is not node identity.
- Node identity is not occurrence identity.
- Sharing text does not imply sharing trivia.
- A source-backed substring can be read without necessarily retaining the complete originating node.
- A link to an existing logical node may need to retain more than its text.

Two identifiers with identical spelling may share bytes while retaining different grammatical roles, source provenance and occurrence identities.

A source-slice descriptor must retain its backing source for as long as it can be accessed. Releasing the original root must not invalidate a retained source-backed value.

If descriptors are allocated in groups, distinguish the interior address of a descriptor from the allocation whose lifetime is retained.

Determine whether common TextRef storage can replace some existing link records without losing their semantics.

Do not deduplicate link allocations while rendering preparation or occurrence-specific state depends on their distinct addresses.

Preserve:

- Existing NodeId and `$equals` contracts.
- Plain unplaced built leaves.
- Shared per-kind functions.
- Tombstones and backing-allocation identity.
- Immediate released-view refusal.
- Protection against reused chunk numbers.
- Ownership adoption, retention and reclamation.
- Scope behavior.
- Site-specific changed edges.

Do not introduce independent JavaScript ownership tracking for facts already managed by the arena.

## 8. Source-as-template rendering

The November 26 `$set` design is governing context.

A composite record's original source span remains useful even if content inside that span changes.

Separate:

```text
resolveText(ref)
    → original or constructed bytes
renderSource(span, replacementContext)
    → source bytes incorporating applicable replacements
```

A raw text reference locates bytes. It does not automatically apply replacement ranges.

Rendering a source-backed node must incorporate applicable replacement ranges within its original source geometry.

Preserve the following:

- Original source bytes and offsets remain immutable.
- Replacements do not shift original coordinates.
- Replacement ranges identify their replacement values.
- Nested, adjacent and zero-width replacements retain their ordering.
- Rendering retained or linked fragments observes the applicable replacement context.
- Source identity includes whatever parse/edit context is necessary; sharing identical source bytes must not accidentally share unrelated edits.
- No ancestor edited flag or equivalent propagation mechanism is reintroduced.

A common text-reference model should support composite source spans as well as leaves, but do not force those spans into individually allocated descriptors if their existing representation is cheaper.

Do not implement general structural `$set` as part of this task. Establish that the resulting representation is compatible with its intended semantics.

## 9. Performance objectives

The primary performance goal is to eliminate work, not relocate it.

Investigate the approximately eight additional lookups per parsed-leaf acquisition introduced by Task 5.

For each candidate, enumerate the actual lookup path:

```text
cell
  → target
  → source backing
  → bytes
```

Identify redundant resolution of holders, side records, navigation runs, addresses, kinds and source metadata.

The preferred representation should reduce those lookups and recover the recent parsed-acquisition regression. It should also be evaluated against the existing arena-versus-object first-text gap.

Distinguish:

- View acquisition.
- First text access.
- Repeated text access.
- Captured-text access.
- Linked-text access.
- Native render preparation.
- Native queries.
- Structural edits.
- Release and reclamation.

Do not make a new abstraction that unifies the naming while preserving two unrelated resolution pipelines underneath.

Conversely, do not require identical physical representations when measurements establish that specialization materially reduces cost.

Derived caches are permitted where their measurable benefit justifies their storage. They must have clear invalidation and ownership rules.

## 10. Storage census

Before choosing a representation, produce an updated coordinate and record census against current master.

Report, per grammar and representative corpus:

- Parsed leaf cells.
- Captured-text cells.
- Composite cells.
- Navigation rows and their widths.
- Navigation record entries.
- Remaining own-node/row-1 uses.
- Error, missing, extra and alias facts.
- Source buffers and source-span storage.
- Link records in representative edit workloads.
- Common and exceptional span lengths.
- Record kinds whose parsed and built layouts already agree.
- Allocated payload, metadata, counts and unused capacity.

Produce a comparable whole-arena storage estimate for each candidate.

Include the cost of auxiliary allocations and source retention. In particular, measure whether retaining a small substring unnecessarily retains a large original source or unrelated structural storage.

Use measured allocation behavior where possible rather than relying exclusively on word-count estimates.

## 11. Verification

Require regression tests for:

- Whole-string and source-substring resolution.
- Typed leaves and untyped captured text.
- ASCII and non-ASCII UTF-8, including astral characters.
- Empty and zero-width spans.
- Source and chunk-address limits.
- Decided kinds, folded symbols and remaining aliases.
- Parsed and built structural parity.
- Traversal order, field identity and query filtering.
- Missing nodes, malformed source and error regions.
- Trivia placement and replacement-range rendering.
- Moving or reusing leaves across holders and sources.
- Releasing original roots while retaining source-backed values.
- Repeated placement, sharing and release.
- Failed construction and rollback.
- Freed chunks and reused addresses.
- Invalid text references, out-of-range spans and interior addresses.
- Rust/TypeScript codec parity.
- Generated record-layout consistency.

Preserve existing corpus validation and source round trips.

Where physical layouts intentionally change, update binary goldens only after establishing logical parity and the expected physical differences.

## 12. Benchmark methodology

Use the new local-first paired benchmark approach.

- Consume existing local builds and a persistent prebuilt master reference.
- Do not rebuild, regenerate, commit or push merely to measure a candidate.
- Run focused ARM64 experiments on the relevant paths.
- Alternate reference/candidate order correctly.
- Measure CPU and elapsed time where supported.
- Report absolute timings, ratios and measurement variability.
- Keep A/A controls and environmental interference checks.
- Expand the workload only after selecting the most promising representation.

Measure whole-arena memory and complete pipelines in addition to microbenchmarks.

Reserve comprehensive CI runs and x64 performance measurements for integration milestones.

## 13. Implementation sequencing

**Phase 0 — Audit and census.** Establish every navigation and text consumer and determine which facts are redundant.

**Phase 1 — Representation probes.** Implement small, isolated physical-layout and lookup experiments. Compare candidates A–D and establish the memory/performance trade-offs.

**Phase 2 — Design ruling.** Present the proposed physical encoding, authoritative sources of facts, ownership rules, expected navigation elimination and measured evidence. Request maintainer approval before implementing a new persistent format or weakening an existing contract. Ruled 2026-12-08: §15.

**Phase 3 — Common resolution.** Implement the selected representation and shared resolution mechanisms in Rust and TypeScript. Derive codecs and layout facts from one definition wherever practical.

**Phase 4 — Navigation elimination.** Move ordinary traversal to cells and remove redundant navigation rows and entries. Retain only justified exceptional information.

**Phase 5 — Links and layout convergence.** Reassess five-word links and remaining distinct parsed/built slot layouts against the new text-reference model. Remove superseded readers, flags, offsets, caches and code-generation paths.

**Phase 6 — Validation and performance.** Run correctness and storage-parity gates, update storage goldens, and measure the resulting integrated implementation.

## 14. Acceptance criteria

The work is successful when it demonstrates:

- Less total storage, not just fewer words in one representation.
- A common text-resolution model covering parsed and built content.
- Elimination of ordinary redundant navigation rows where possible.
- Fewer lookup paths and less repeated metadata resolution.
- Preservation of existing identity, lifetime, rendering and query semantics.
- A reduction in distinct parsed/built codec and layout machinery.
- Explicitly justified remaining duplicated facts and special representations.
- Compatibility with source-template structural editing.

Report unresolved questions instead of silently accepting additional representation complexity.

## 15. The representation ruling (the user, 2026-12-08)

The representation is settled. It is an approved architectural decision, not a candidate for further investigation, and its added descriptor storage and indirection are accepted trade-offs. It is reopened only for a concrete correctness issue that makes it impossible. Not for another representation comparison, a preliminary experiment to reconfirm it, conditional kind storage, grammar-specific header widths, another approval cycle, an intermediate abstraction kept only to preserve an obsolete storage format, or an isolated operation that becomes marginally slower.

**The string pool owns bytes.** A pool entry holds a length and UTF-8 bytes, with no grammatical kind, and is interned by its text alone. A read's source text and a constructed string use the same storage.

**A TextRef identifies typed text.** It holds a kind id, the address of its backing pool entry, and, for a substring, an offset and a length. Every grammar uses one head word, `kind:16 | length:16`:

- Whole: `[kind | WHOLE, address]`, two words. `WHOLE` is a reserved length value, and the whole string's length is read from the pool entry, never stored again.
- Slice: `[kind | length, address, offset]`, three words.
- A substring too long for the length field takes an extended form. No separate flags word is needed. Brainstorm's call on the encoding: a second reserved length value, followed by a fourth word holding the length.
- Captured text takes the reserved blank kind.

**Allocation and resolution.**

- TextRefs sit in chunks that reads share, independently of their backing strings, and each names its backing string itself.
- There are no dedicated source chunks, no source-group directories and no text references relative to a holder.
- Whole strings and substrings resolve by one mechanism, which isn't split into parsed and built: either storage can reference either form.
- Reuse across sources transfers or shares the TextRef and retains its backing string. It copies no bytes and keeps no originating holder alive just to resolve text.
- Retention is per chunk (the user's review, 2026-12-08: "Clarify chunk-level retention"). A live TextRef chunk keeps every string chunk its TextRefs name, a released read's source included. What it keeps is string chunks, never a holder.

**Structure.**

- Cells stay one word wherever possible.
- Grammatical identity, occurrence identity, placement, trivia and replacement ranges stay separate from text resolution.
- Link records go wherever a TextRef is sufficient. A link stays only where identity or occurrence semantics need it.
  - `$equals` between a placed leaf and the read's node it came from is not such a need (the user, 2026-12-08: "i'm not worried about equals.. if the semantics change, that's fine"). A placement that keeps a link only so that `$equals` holds names the TextRef instead. Occurrence still decides: a leaf whose sides (trivia) or changed edges the placement keeps holds them where the placement needs them.
- Redundant navigation rows go, and parsed and built record layouts, offsets, codecs and traversal converge (Phases 4 and 5).
- A composite's source span uses the same text-reference form without repeating its kind. Brainstorm's call: the slice form with the blank kind, since the record's header holds the kind.
- Source-as-template rendering, immutable original source coordinates and replacement ranges are kept. Ancestor edited flags are not reintroduced.
- The first `$text()` of a slice of 13 or more characters always copies it (Q2, 2026-12-07, without its fallback: the user, 2026-12-08, "Drop the fallback"), so a kept text holds about its own bytes. A first-text row above the object storage's is a material regression the implementation fixes; the first ask never goes back to returning the slice.

**Implementation.** Phases 3 to 6 implement this representation directly. Each change runs the normal correctness, ownership, rendering and parity tests. The integrated implementation is measured with the established local benchmark workflow (the paired runner, on ARM64), not each representation decision on its own. A material regression is fixed in the implementation, and doesn't reopen the representation.

## Deliverables

1. Updated record and coordinate census.
2. Proposed record-deduplication and TextRef design specification.
3. Exact candidate physical layouts and measured comparisons.
4. Inventory of navigation facts and consumers, including what can be eliminated.
5. Ownership and rendering invariants.
6. Recommended representation and explicit maintainer ruling questions.
7. Staged implementation plan.

Begin with the design, census and focused probes. Do not commit to a particular physical encoding merely because it is described in this brief.
