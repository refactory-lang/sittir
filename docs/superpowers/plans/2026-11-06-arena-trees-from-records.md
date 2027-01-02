# Arena Trees From Records Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task. This repo's rule is no subagents for code. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** an arena parse hydrates the whole tree at parse and drops tree-sitter's tree. Render, query and edit answer every question from records, token spans and node rows, through one navigation interface that object storage serves from its tree.

**Architecture:**
- A navigation interface gives a node's facts (`Kid`), its children in order and its parent.
- The tree backer reads tree-sitter's tree with one cursor that moves locally. The record backer reads records, token spans and node rows.
- Trivia placement, the `SourceTable` methods and the engine's tree functions run once, over the interface, in both storages.
- In arena storage, a parsed tree lives only inside the read call. Afterwards, only the nodes and the source text remain.

**Tech stack:** Rust (`semmetree-core`, `semmetree-node-macros`), the TypeScript engine in `packages/common`, and the tools' validators and benchmarks.

**Spec:** `docs/superpowers/specs/2026-11-06-arena-trees-from-records-design.md`. Read it first. It replaces Task 4 of `docs/superpowers/plans/2026-11-06-trees-as-objects.md`. Tasks 8–13 implement `docs/superpowers/specs/2026-11-08-lock-free-tree-state-design.md`, the lock-free arena state with no `Rc` or `Arc`; read that spec before Task 6.

**Facts this plan starts from:**
- Trivia placement (`trivia_table/place.rs`) reaches the tree only through `Placer::node`, `kid`, `kids`, `path` and `parent`. A `Kid` carries index, start, end, descendant count, kind, named, entry, leaf and holder.
- The `SourceTable` trait is in `render.rs:122`. It's implemented by `ParsedTree` and `ReadTrees` (`engine.rs`), `WithoutLayout` (`engine.rs`), `ArenaSources` (`napi_engine.rs`) and `ListTrees` (`prepare.rs`).
- Root-down moves: `engine::cursor_at` (`engine.rs:123`), `read::goto`, `Lookups::baseline_gap` (`engine.rs:1762`) and `edge_child` (`engine.rs:2402`).
- Arena entry points to the tree: `arena/view.rs::source_root`, `RecordCtx::row_coordinate`, `arena/prep.rs::edited_record` and `RecordPrep::row_coordinate`.
- A parse's records live in its `TreeArena` (`arena/rows.rs`), which maps a row to its record.
- Prototype's spike is in its scratch git (ae1035a over a 2948b9f1c export). It has token spans, hydrate at parse and the record-coverage check. Use it as reference, not as a base.

**Executor:** smtree-prototype. **Reviewer:** smtree-brainstorm, at the end of every task. **Base:** each task is its own PR from `origin/master`, once the one before it has merged. Merges wait for the user's word.

## Order across the arena work

The maintainer, 2026-12-01: the one-view work first, then the record-dedup cleanup. This plan is the arena plan; `docs/archive/superpowers/plans/2026-12-01-one-view-per-kind.md` is the view plan. A task number always names its plan.

1. View plan Tasks 1–6. Task 1 merged as #1342 (`512541614`); Tasks 2–6 land together as one PR (the maintainer, 2026-12-01). Tasks 5 and 6, the one-word parsed cell and the compact link record, are the record dedup's first pieces (the maintainer, 2026-12-01: fewer words per node first, then one source per fact).
2. The record-dedup spec, written from what view plan Tasks 5 and 6 measure, then its plan.
3. Arena plan Task 7b: how a caller bounds what it keeps.
4. Arena plan Tasks 9–13: the lock-free state.

Alongside, blocking none of these: arena plan Task 7 Step 1 (the measurements), and arena plan Task 6f Steps 3 and 4. Also alongside, as work by the rule that an arena row slower than object's is a defect: the two master rows the bench move (#1343) uncovered once the built-text phase left the timed process. Their causes are not checked. Measured on view plan Task 1's final runs, under the harness that times reads in functions of their own:
- arena's first leaf text read is 2.3–2.8 times object's on arm, and 2.2–3.0 times on x64;
- python's pipeline after the GC is 1.23 times object's on arm, and 1.33 times on x64.

The first numbers (4.4–6.9 and 1.34) came from the earlier harness, whose timed loops fell to a lower compiler tier at random, so they aren't comparable.

smtree-prototype fixes both in the next PR after view plan Tasks 2–6 (the maintainer, 2026-12-01), starting from the leaf read path that view plan Task 5 leaves.

What a view does after its record's release or its chunk's free, including a freed chunk's number being reused, is owned by view plan Task 4 (the maintainer, 2026-12-01).

## Global Constraints

- **Worktree and branches:** prototype's one worktree, `scratchpad/wt-2c-census`, with a new branch per task from `origin/master`. No other worktrees. Pathspec commits (`git commit -- <paths>`). No force, stash, amend, rebase, revert or abort. Push by literal sha.
- **Tree lifetime is settled** (the spec's Decided and Tree lifetime sections). The tree's scope is the read call. Only the source text and the nodes outlive it. The root holds no reference to a tree, and node memory is out of scope. A proposal starts from these rulings and doesn't reopen them.
- **The tree-holders plan's object half is deferred** (the maintainer, 2026-11-08). Arena parses leave the live-tree table, and no held-parse table replaces it. No `TreeCell` or interim `Tree` object comes first.
- **Native threads, when added,** are scoped threads that borrow immutable published data: rows, the source and written records. Each returns its scratch to the borrow's owner. Nothing is reference-counted to cross a thread.
- **Object storage's speed is not a gate** (the maintainer: "as long as it doesn't affect arenas and the public api"). Its correctness is a gate: rows, renders and records. So is the public API.
- **No napi or V8 call runs off the JavaScript thread, or on a grown stack segment.** Render stays a recursive descent.
- **A tree's bytes and strings stay native.** No source copy on the JavaScript heap, and no bulk source crossing.
- **Object storage keeps its representation.** Only its tree backer's cursor movement changes.
- **After parse, an arena tree's records, rows and source are its AST** (the maintainer, 2026-11-08: "we never needed to re-parse, because we have the ast"). The typed reader runs once, at hydration. Every later read consumes what it stamped. Nothing re-parses, and no reader runs again over rows. A fact a later read needs and hydration didn't stamp is stamped at hydration or read through `Nodes`, never by a second copy of the reader's logic.
- **Output:** renders stay byte-identical and records word-identical, in both storages, after every task.
- **Three-way verification** before every commit that can change what the pipeline reads, renders, parses or validates: targeted probes of the wrap and render layers, `validate:history` compared with numbers, and the full suite. Also `cargo test --workspace` in plain and arena builds, and clippy in the four CI configurations.
- **Ratchets only tighten.**
- **Comments:** hand-written TypeScript in `packages/{codegen,common,tools,types}/src` carries none. Rust comments state live constraints. Neither names a spec, plan, PR or task.
- **Speed numbers come from CI only,** on per-CPU medians, held to the ×1.10 bar per grammar.

## Review Focus

1. **A source with parse errors.** ERROR nodes and MISSING zero-width tokens get the same children, spans and sides from both backers, and render byte-identical. Owned by Task 4.
2. **Zero-width tokens:** python's indent and dedent, typescript's automatic semicolons. They keep their index, appear in children, and count in `depth_move` the same in both backers. Owned by Task 4.
3. **Multi-byte UTF-8 sources and multi-line tokens.** Spans stay byte offsets, `line_starts_inside_tokens` gives the same lines, and columns come from the line table, not from byte counts. Owned by Tasks 3 and 4.
4. **A deeply nested source hydrated at parse.** 10,000 levels hydrate without overflow, with no napi call on a grown segment. Owned by Task 6.
5. **A built node that links parsed nodes, rendered after the parsed root is released.** Expected: it renders byte-identical to its render before the release. Owned by Task 6.
6. **A second call into the same engine while one is running,** for example from a finalizer or a callback that reaches the engine. Expected: refused by name, with no deadlock and no aliasing `&mut`. Owned by Task 9.
7. **A JavaScript view of a built chunk kept past the chunk's free.** Expected: the view is detached (`byteLength` 0) before the memory goes, never a read of freed memory. Owned by view plan Task 4, which holds what a view does after its record's release or its chunk's free (the maintainer, 2026-12-01). Arena plan Task 12 makes the engine the one owner of chunk memory, and its Step 1 test pins the detach.

---

### Task 1: The single cursor pass

**Status:** merged as #1123 (3fd7db513), 2026-11-07. Goldens from master, then the pass, with records word-identical.

### Task 2: The navigation interface, its tree backer, and the placer on it

**Status:** merged as #1135 (16114e186), 2026-11-07.

**Files:**
- Create: `rust/crates/semmetree-core/src/nodes.rs` (the interface, `Kid`, and the tree backer).
- Modify: `rust/crates/semmetree-core/src/trivia_table/place.rs`. `Kid` moves out. `Placer` reads through the interface. `Placer::nodes`, `Lookup` and the tree inside `Source` go.
- Modify: every caller that builds a `Source` or a `Lookup` (`engine.rs`, `read.rs`).
- Test: `rust/crates/semmetree-core/tests/nodes.rs`.

**Interfaces:**
- Produces:
  - `pub(crate) struct Kid { index: NodeIndex, start: u32, end: u32, count: u32, kind: KindId, named: bool, entry: bool, leaf: bool, holder: bool }`;
  - `pub(crate) trait Nodes<'t> { fn text(&self) -> &'t str; fn kid(&mut self, index: NodeIndex) -> Kid; fn kids(&mut self, index: NodeIndex) -> Arc<[Kid]>; fn parent(&mut self, index: NodeIndex) -> Option<NodeIndex>; }`;
  - `pub(crate) struct TreeNodes<'t>`, built from `&'t tree_sitter::Tree` and the source, which holds one cursor.

- [x] **Step 1: Failing tests:**
  - `tree_nodes_match_the_tree`: for every node of one fixture tree per grammar, `kid` and `kids` equal what `Kid::of` and a fresh child walk give today, and `parent` equals the cursor's parent;
  - `tree_nodes_never_descend_from_the_root_in_a_sweep`: a preorder sweep of `kids` over a fixture makes 0 root-down moves, through a test-only counter.
- [x] **Step 2:** Run them. They fail (no `nodes` module).
- [x] **Step 3: Implement.** The tree backer moves its cursor from where it last stood: to a child, a sibling, or up to a common ancestor. It descends from the root only when the target isn't under its current path.
- [x] **Step 4: Run the three-way verification** in both storages. Placement parity, lazy against eager, stays 0 on every grammar and on matter.js.
- [x] **Step 5: Commit:** `refactor(core): trivia placement reads its tree through a navigation interface`.

### Task 3: The `SourceTable` methods and the engine's tree functions on the interface

**Status:** merged as #1137 (b140d66e2), 2026-11-08.

**Files:**
- Modify: `engine.rs`. The `SourceTable` implementations for `ParsedTree`, `ReadTrees` and `WithoutLayout`, plus `cursor_at`, `row_coordinate`, `line_starts_inside_tokens`, `last_list_child`, `edge_child`, `frame_levels` and `Lookups::baseline_gap`. Each reads through a `TreeNodes`.
- Modify: `trivia_table.rs`. `DepthMembers::of` reads through the interface. In object storage it's still one walk per tree, on first use.
- Modify: `napi_engine.rs`, the engine's tree functions (`descendants`, `siblings`, `planHolds`, `snapshot`, `text`, `coordinate`, the layout baseline, stored layout, `slotLayouts`, `separatorBefore` and `framedSpan`), plus `ArenaSources`.
- Modify: `engine.rs` (`error_regions`), which searches through the interface and still goes into only nodes that hold an error.
- Modify: `nodes.rs`, `read.rs` (`Child`, `survey`) and the node macros (`semmetree-node-macros/src/hydrate.rs`, `expand.rs`). `read::Child` folds into `Kid`, so one struct holds a node's facts and one constructor reads them from tree-sitter.
- Test: `rust/crates/semmetree-core/tests/nodes.rs`.

**Interfaces:**
- Consumes: Task 2's `Nodes` and `TreeNodes`.
- Produces:
  - `Kid` carries the facts a read takes of every node it visits: index, span, descendant count, grammar kind, display kind, field, and whether it is named, an extra or an `ERROR`. Its `index` has one meaning, numbered from the tree's root. So the hydrate pass reads exactly what `read::Child` read.
  - Whether a node is `MISSING` and whether it holds an error are `Nodes` queries, `missing(index)` and `holds_error(index)`, asked only by `error_regions` and `error_holding`. The tree backer reads them from the node.
  - Facts that follow from others are methods, not stored: an entry (an extra or an `ERROR`), a leaf (no entry, descendant count 1) and a holder of sides (named, no entry, nonzero width). `trivia_table::holds_sides` is that method.
  - One `TreeNodes` per tree per render call lives in `ReadTrees`, and `Lookups` moves its cursor. Each engine tree function makes one per call.
  - After this task, no function outside `nodes.rs` moves a tree-sitter cursor except the reader, on a cursor `TreeNodes` lends (`over`). The reader is the hydrate pass, the generated reads, `survey` and `read_units`.

- [x] **Step 1: Failing tests:**
  - `a_codemod_render_descends_from_the_root_as_often_over_80_functions_as_over_20`: rendering the codemod case (one rename, one argument set, one statement inserted, as prototype's render profile) makes the same number of root-down moves at either size, through the Task 2 counter, and no more than the count this task lands at. That count is a ceiling that only goes down. On master it grows with the root's width (29 at 20 functions, 89 at 80). The moves left are one per engine call JavaScript makes during `$render()`, plus one per native render pass that restarts at the file's start;
  - `line_starts_inside_a_multiline_token_hold`: a typescript template string and a python triple-quoted string spanning lines, with a multi-byte character before each, give the same line starts as today (Review Focus 3).
- [x] **Step 2:** Run them. They fail.
- [x] **Step 3: Implement.** Logic is unchanged. Only the way each function reaches a node changes.
- [x] **Step 4: Run the three-way verification** in both storages, and rerun prototype's render profile cases 2 and 3 locally to confirm the cursor share drops. Run Task 1's deep-read bench before and after: the fold must not slow the hydrate pass beyond noise. CI numbers come in Task 7.
- [x] **Step 5: Commit:** `refactor(core): the source table and tree functions read through the navigation interface`.

### Task 4: Token spans and node rows in arena records, and the record backer

**Status:** merged as #1138 (2dac82347), 2026-11-08.

**Files:**
- Modify: the hydrate derive (`semmetree-node-macros/src/hydrate.rs`) and `arena/hydrate.rs`. Every node of the tree gets a row, records included. That covers anonymous tokens, extras, named units and flags, named children a template writes, and the nodes inside a subtree the hydrate pass doesn't enter: a leaf's interior, an `ERROR`'s children, an extra's children. Such a subtree is walked once for its rows while the tree is still held.
- Modify: `arena/rows.rs`. A `TreeArena` keeps one dense row per node, 4 words:
  - start;
  - end;
  - subtree end;
  - a packed word: grammar kind (16 bits), field (10 bits), and named, extra, `ERROR`, `MISSING`, holds-an-error and aliased flags.
  
  A sparse map holds the display kind of each aliased node. A field id that doesn't fit in 10 bits is refused by name when the arena is built. The arena also keeps the tree's depth members (`SurfaceKinds::indent` and `dedent` with their running net), recorded as the hydrate pass meets them. The record backer answers `depth_move` from these, so arena storage never walks the tree for them. A first render spent 71% of its time in that walk.
- Modify: `nodes.rs`, adding the record backer.
- Create: `packages/tools/src/validate/backer-parity.ts`, registered as `semmetree tool backer-parity`. It's driven by prototype's corpus harness and reads `.ts` files only, never building or running anything from a corpus.
- Test: `rust/crates/semmetree-core/tests/nodes.rs` and `packages/tools/tests/backer-parity.test.ts`.

**Interfaces:**
- Consumes: Task 2's `Nodes` and `Kid`.
- Produces: `pub struct RecordNodes<'t>`, built from a `TreeArena`'s rows and the source. It's public because the five-grammar parity test lives in `semmetree-parity-tests`. Its `parent` is found from the rows' subtree ends, never with a cursor. It answers every fact of Task 3's `Kid`, and its `missing` and `holds_error` queries, from rows alone.
  - The rows are navigation's one source of node facts.
  - A record node's row repeats the bytes its side record also holds. Both are written once, by the hydrate pass, and never change.
  - Records stay word-identical.

- [x] **Step 1: Failing tests:**
  - `record_nodes_match_tree_nodes`: for every node of each fixture tree in all five grammars, the two backers give equal `kid`, `kids` and `parent`. The fixtures include:
    - (Review Focus 1) a file with an ERROR node and a MISSING token per grammar;
    - (Review Focus 2) python nested blocks, which have indent and dedent, and typescript statements ending by automatic semicolon;
    - (Review Focus 3) non-ASCII identifiers and strings;
  - `records_and_spans_cover_every_byte`: the spike's coverage check as a test. No uncovered byte, no overlap, no token-text mismatch;
  - `record_words_are_unchanged`: Task 1's goldens still pass, because spans and rows sit beside the records;
  - `depth_members_match_the_walk`: for every subtree of the fixtures, the recorded members give the same `between` as `DepthMembers::of`.
- [x] **Step 2:** Run them. They fail.
- [x] **Step 3: Implement.** Spans and rows are written during the hydrate pass. The tree is still kept.
- [x] **Step 4: Run `semmetree tool backer-parity`** on matter.js 2078d664893d and next.js 4e5335a00314. 0 differing nodes. Then run the three-way verification in both storages.
- [x] **Step 5: Commit:** `feat(arena): records keep token spans and node rows, read through a record backer`.

### Task 5: Arena render, queries and edits read records; baseline gaps are stamped

**Status:** merged as #1141 (f44d193b2), 2026-11-08. #1142 (e6ea02d86, 2026-11-09) fixed the render slowdown it caused (`Nodes::edge`).

**Files:**
- Modify: `napi_engine.rs` (`ArenaSources`), `arena/view.rs` (`source_root`, `RecordCtx::row_coordinate`) and `arena/prep.rs` (`edited_record`, `RecordPrep::row_coordinate`). In arena storage these read `RecordNodes`. `edited_record` takes the node's existing record and stops re-hydrating.
- Modify: `trivia_table/place.rs` and `engine.rs` (`Lookups::baseline_gap`). A layout run's baseline gap is measured once, when the run is first placed, and kept with it.
- Modify: the `SourceTable` methods that measure (`slot_layouts`, `separator_before`, `sides`, `frames`) take the arenas their caller holds. A render lends the arenas it holds. A napi call made outside a render (`slotLayouts`, `layoutBaseline`) locks its tree's arena and lends it to the same method. In a tree read whole (its rows published), a baseline renders the region's record from its templates over the lent arenas, read-only, with the same Baseline recorder and seating as the reader render. A tree read part-way measures through the tree as before.
- Modify: the consumers Task 3 left on a lent cursor. In arena storage they read `RecordNodes`:
  - `render_read` (baselines);
  - `slot_routes` (slot layouts, separators, siblings);
  - `unit_id`, `delimiter` and `Plan::holds` (descendants, `planHolds`);
  - `read_units`.
  The generated routers take `RecordNodes::kids` as they take `survey`'s children. Snapshot and `readNode` read the node's existing record.
- Test: `rust/crates/semmetree-parity-tests/tests/arena_from_records.rs`, since `semmetree-core` can't render a grammar's records.

**Interfaces:**
- Consumes: Task 4's `RecordNodes`.
- Produces: in arena storage, `SourceTable::read_ctx` answers `None` after a full hydration, and nothing on the render, query or edit paths asks for the tree.

- [x] **Step 1: Failing tests:**
  - `arena_render_reads_no_tree`: after a full hydration, rendering the untouched, rebuilt and codemod cases in arena storage makes 0 tree accesses, counted by `LayoutWork::tree_reads` in the one function that hands out a `ParsedTree`'s tree;
  - baseline parity: for every layout run of the fixtures and both corpora, the gap measured from the record equals the gap measured through the tree;
  - `a_baseline_gap_is_measured_once`: rendering one tree twice measures each layout run's baseline once;
  - `an_edit_does_not_rehydrate`: an edited render in arena storage writes no record into the `TreeArena`.
- [x] **Step 2:** Run them. They fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run the three-way verification** in both storages, then a byte-identical render over all of matter.js and next.js in arena storage, through the validators' corpus mode.
- [x] **Step 5: Commit:** `feat(arena): render, queries and edits read records, not the tree`.

**Follow-up, the lent arena's second read:** `render_built_with` holds the built store's read for the whole render, and `ArenaSources::render_record_entry` takes that read again on the same thread, which deadlocks once a writer queues between the two. One JS thread never queues one, so it can't fail today. The fix is ported in place in `napi_engine`, inside Task 6's PR (the maintainer, 2026-11-12: "Fold into Task 6's PR"; until Task 6 an arena render still reads a linked node's source through the live-tree table, so the tree-free signature isn't possible sooner), with no failing test first (the maintainer, 2026-11-12: "Port without a test"). The lone-leaf render moves onto `render_at`'s path, which reads the built arena once and references no tree (the maintainer, 2026-11-12: "Yes but it can't reference the tree"), and `render_built_with` is deleted. The code is napi-only and can't be tested where it sits.

### Task 5b: Leaf, ERROR and unit reads take no tree

**Status:** merged as #1164 (3c2f22bee), 2026-11-10.

Task 5 planned these reads on records, but its no-tree test covered render, queries and edits only. Three arena calls still run the typed reader over a tree cursor: `$snapshot()` (Task 5c), the unit sides edits carry, and the object read of a node with no record (a parsed leaf, or ERROR).

**Files:**
- Modify: `engine.rs` (`ParsedTree::read_node`). The ERROR check runs before any cursor is made. `error_at` already answers from rows and the source.
- Modify: `engine.rs` and `napi_engine.rs`. A leaf asked by index (a query item) is answered from its holder's record. The rows' parent gives the holder, and one native call returns the cell naming the leaf's row. Modify `packages/common/src/engine.ts` (`readObjectAt`) to decode that cell with the decoder record views already use. Nothing new is stamped. Number-part interiors already have records, with `ParsedText` captures.
- Modify: `read.rs`. A list item's number (holes counted) becomes one function over `Routed`, called by the list read and the units walk.
- Modify: the units walk runs over `Nodes` in both storages. It takes `slot_routes`' `Route::Slot { slot, scalar }` children, and the sides come from the seating. The Rust emitter stops emitting each grammar's `read_units`, then regenerate.
- Test: `rust/crates/semmetree-parity-tests/tests/arena_from_records.rs`.

**Interfaces:**
- Consumes: Task 4's `RecordNodes`; Task 5's `LayoutWork::tree_reads`.
- Produces:
  - `ParsedTree::read_leaf::<N>(&self, index: NodeIndex)`, returning the leaf's stamped kind and span, or `None`. The native walk decodes the holder's cell through `written::<N>`. A unit's span is its row's, because a unit cell holds no span. Over napi it's `readLeaf(treeId, index)`, returning `[kind, start, end]` or `null`. JS `RecordReader.leaf(index)` builds the leaf with record-view's `leafData`, and `readAt` tries the stub, then the leaf, then the native read;
  - `read::slot_items(routes, elided)` and `Routed::slot_items()`, yielding `(child, slot, item)`. They expose the list-item numbering once. `Routed` carries `elided`, from a `ReadSlot::ELIDED` const that replaces the per-type arrival and position overrides;
  - `read::units_of(routed, ctx)`, over `Nodes` for both storages, with sides taken from the seating's `unit_sides`. It replaces `EngineGrammar::read_units` and its generated bodies;
  - `backer_parity` also checks each node's unit sides and leaf read against the stamped coordinate, so `semmetree tool backer-parity` covers the corpora;
  - the no-tree count is the existing `LayoutWork::tree_reads`, because every path to the tree passes `ParsedTree::tree()`.

- [x] **Step 1: Failing tests:**
  - `leaf_error_and_unit_reads_take_no_tree`: after a full hydration in arena storage, these make 0 tree reads:
    - `readNode` on an ERROR;
    - `readObjectAt` on an identifier query item and a number literal with parts;
    - the unit sides of a codemod edit;
  - parity, over every node of the fixtures and both corpora in all three grammars: arena leaf reads and unit sides equal object storage's;
  - `a_list_item_is_numbered_once`: a list with a hole gives each unit the same item number from the list read and the units walk.
- [x] **Step 2:** Run them. They fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run the three-way verification** in both storages. Records stay word-identical.
- [x] **Step 5: Commit:** `feat(arena): leaf, ERROR and unit reads consume records, not the tree`.

### Task 5c: One snapshot rule for every storage

**Status:** merged as #1193 (25f2ac1ed), 2026-11-12.

**Files:**
- Modify: `packages/common/src/snapshot.ts`. A parsed node's snapshot is the node-surface walk (`copyStep`) that built nodes already take, in both storages.
- Modify: `engine.rs` (`SnapshotCtx::span_of`) and `napi_engine.rs`. One native call measures, over `Nodes`, each node's span in a subtree from its holder, with today's `unmeasured` refusal. The walk attaches those spans. A side entry's text and span come through `Nodes`.
- Remove: the typed read inside `ParsedTree::snapshot_node` and `snapshot_in`.
- Modify: the generated `$handleQuery` and `$handleSnapshot` both read a record view's row through `rowOf` → `readObjectAt`, which is a typed read over the cursor. Both move off it in this task, so `$query()` on an arena record view also makes 0 tree reads.
- If the object node surface can't feed the walk a field the native snapshot emits, the PR names the field and stops for review. It never keeps a second snapshot rule.
- Test: `packages/common/tests/snapshot.test.ts` and the snapshot census.

**Interfaces:**
- Consumes: Task 5b's `read::units_of`, for unit sides inside a snapshot (the native walk), and `ParsedTree::read_leaf` through `RecordReader.leaf`, for a bare coordinate the JS walk hydrates.
- Produces: `ParsedTree::snapshot_layouts(&self, root: NodeIndex, holder: Option<u32>)`, which returns each row's snapshot layout as `(row, layout)` pairs in preorder, plus the root's flanks word. It walks rows over `Nodes` with no typed read, holding at `Children` and `Interior` routers, and reuses master's snapshot-mode layout code. Over napi, `snapshotLayouts(treeId, index, holderByte)` replaces `snapshot` (maintainer, 2026-11-12, "Approve"). A layout is needed, not only a span, because a side's ERROR entry reaches JavaScript with no row and the root's edge runs are dropped natively.
- Output change (maintainer, 2026-11-12, "Canonical: renders `ur"a"`"): a snapshot holds a spelled slot's canonical member, so python `UR"a"` snapshots render `ur"a"`. Object storage's read of a spelled slot moves to the canonical member as well, so both storages give the same snapshot. Both changes go in the PR as API rows.
- Object storage's canonical read: `storedSlotValues` on an object node applies its kind's spellings from its `querySlots` row. `QuerySlotEntry` gains an optional seventh element, `spellings?: Readonly<Record<string, string>>`, beside `blank` (the maintainer, 2026-11-12, "Approve both"). It is emitted from `spelledReadOf`, the derivation record views' accessors already pass to `viewSlot(…, spellings)`. The rows are read only when a node stores a string under a storage key. Object data keeps the source spelling, so `$with` and render keep it ("set to the same value keeps the spelling").
- Census (maintainer, 2026-11-12, "Grant 46 → 48"): the python snapshot census gains two entries, "Strings" (`UR'bye'` snapshots as `ur'bye'`) and "Template Strings" (`tr"…"` as `rt"…"`), and (maintainer, 2026-11-12, "Grant Raw strings") a third, "Raw strings" (`fr"…"` as `rf"…"`). All three follow from the canonical ruling. The rewrite also drops the 16 entries that render fixes since the census was last written (2026-10-11) left matching. Against master's own snapshots, which give 29 entries, the pin lands at 32. The other grammars' censuses aren't rewritten.
- API rows (maintainer, 2026-11-12, "Approve all 6"):
  - `Router::Children` carries its kind's routes (`KindRoutes`), and `Router::Envelope` its content's router;
  - `ParsedTree::snapshot_layouts_seated` is public, for tests;
  - `ReadCtx::hold(&Kid, &[Kid])` replaces `hold(&TreeCursor)`, so the typed read no longer holds;
  - `ParsedTree::snapshot`, `snapshot_node` and `snapshot_error` are removed;
  - in `@semmetree/common/utils`, `handleQuery` becomes a method record views call on themselves, and `handleSnapshot` is new;
  - `napi_engine::answered` is public, shared by read and `snapshotLayouts`.

- [x] **Step 1: Failing tests:**
  - `a_parsed_snapshot_takes_no_tree`: an arena snapshot makes 0 tree reads, and so does `$query()` on an arena record view;
  - snapshots equal master's, for every node of the fixtures and both corpora, in both storages and all three grammars;
  - a snapshot of a node holding an ERROR side or a MISSING token equals master's, and an unmeasurable holder is still refused as `unmeasured`;
  - `an_alias_content_snapshots_as_itself`: a parsed alias content's snapshot carries the content's own `$type` and text, not its envelope's, though the two share a row. A snapshot is the node as read, detached. This is the one place output differs from master's, and the PR lists it.
- [x] **Step 2:** Run them. They fail.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run the three-way verification** in both storages. Object storage's snapshot speed is not a gate. Its output is.
- [x] **Step 5: Commit:** `feat(snapshot): one snapshot rule for built and parsed nodes in both storages`.

### Task 6: Hydrate at parse and drop the tree inside the read call

**Status:** merged as #1227 (`d4d9caeae`), 2026-11-25, on the maintainer's word; its gate was paired run 45494908923 (Neoverse-N2). Built-root edits slower in arena than in object storage continue as Task 6f. Arena fixes merged after it with no task of their own: #1330 (`db44be880`, 2026-11-30), a free node's arena children render from the arena; #1334 (`5c73ed844`, 2026-11-30), detached node data is the same in both storages.

**Paired run 44926794963** (arm, Neoverse-N2, head `94e35b803`, against master `2735cdbc0`):
- **Faster than master:** corpus render in python, rust, typescript and scm (−51% to −63%); corpus edit in all five (−25% to −52%); parse plus whole read against object (−40% to −49%); retained memory equal or lower everywhere.
- **Worse than master on the same run:**
  - regex render ×1.11. The cause: render walks arena records where master stepped tree-sitter's cursor, and it sets up and drops a tree view on every call. Most of the gap is that per-call setup, and regex has no comments for the parse-placed sides to save.
  - Built-tree render and pipeline on 8000 roots (+7% to +9%) and 8000-reused build (+20%). Render rose at the entry-starts commit.
  - Built-tree edit (+15% to +20% in four cases). Edit plus its release is flat, since the first parse fix moved freeing from release into edit.
- **Ruled 2026-11-21:**
  - "Fix in #1227 first": the gate stays. #1227 cuts the per-call render setup and the entry-starts cost on built-tree render and build, then runs the paired run again before its merge question.
  - "Edit with its release": a built-tree edit is judged with its release, since the cost moved between the two phases rather than grew.
  - Task 6d's edit cost (corpus edit +4% to +22% over 6b, still 44–50% under master) was not accepted as is, and the maintainer asked for alternatives to counting every record. The cost was a defect: a holder that only names a record moved its handle's count, so releasing an edit freed the whole parse it came from. Fixed in `acccdffc6`, which splits `adopt` (move a handle's count, else take one more) from `hold` (always one more) in both languages. A local re-measure on the rust corpus has release back at 6b's level (0.11 ms a pass against 0.135, from 0.93) and edit unchanged. The next paired run confirms it.
- **Ruled 2026-11-21, after the Codex adversarial review of 6d and the re-measure:**
  - "One solution: count both". Parsed and built records are counted and released by one rule, 6d's. Counting only the source for parsed content is not taken, since built records have no source to fall back on and would need a second rule.
  - "Always from itself". A parsed record's navigation is rooted at the record a call names, as a built node's is, live or released. An arena node is named by its `NodeId`, and a site node by its holder record and site. This fixes Codex's finding that a kept fragment climbs its non-owning parent links into a released parse. Two facts the climb read are stamped at parse on the record's own side record: content its envelope's node reads, and held by an ERROR. The third it read, a list item's parse neighbours, is no longer asked: a blank-line fact and an owned separator go with their item (the user, 2026-11-21), so list edges and their neighbour comparison go. A navigation finds its root's subtree end from the root's last descendant and refuses any record outside it, so no lookup reads above its root. A kept fragment in a built parent takes its list context from that parent. A fragment that is a root answers as a render root, with no parent and no siblings to navigate. A read keeps one side record of its own, named by its source's entry and held as the source is: the read's record spans and entry starts. A navigation rooted at any of a read's records reads them there in place, never copying them.
  - "Close it". A parse made inside `engine.commit()` is released at the scope's end unless kept, as a build is, and nested scopes carry a kept root out.
  - What `keep` does with a child view of a parsed tree is not ruled. The maintainer: "I don't know if I even like keep". It stays as it is until `keep` itself is revisited.
  - Codex's other two findings stay in #1227: release no longer quadratic in a wide list, and holds past a saturated count batched so they don't cross to native one at a time.
  - **The render's per-item `ParsedTree` goes, in this task's PR** (the maintainer, 2026-11-21: stop the faster lookup, "needs to be fixed now"). A rebuilt list of parsed items makes a temporary `ParsedTree` for each item's record, and each lookup walks those already made, so arena render grows quadratically (4,000 items: 2,278 ms against object storage's 22 ms). As the spec's Tree lifetime section rules, no arena path makes a `ParsedTree` over records or builds a `NodeCoordinate`: an arena node is named by its `NodeId` and shared code takes `NodeIdOrCoordinate`. What a call needs from a source is made once for that source and dropped with the call. Object storage keeps its tree and coordinates.

This is tree lifetime only, as the spec's Tree lifetime section rules. It adds no per-tree owner, slot, table or count, and it designs no node release.

**Files:**
- Modify: `napi_engine.rs` and `engine.rs`. In arena storage, `parse` hydrates the whole tree in the same call, then drops the `tree_sitter::Tree`, the placement scratch and the read caches before it returns. Only the nodes and the source text remain.
- Modify: `arena/built_image.rs`. The LINK record names a node, not a tree, and stays 8 words.
- The shape, as the spec's Tree lifetime section rules it (2026-11-12): a read hydrates into the engine's built chunks; a node is named by `types::NodeId`, its record's address; a built `Child` cell names a parsed record directly; a named leaf or fixed token is its holder's `NodeId` plus its site; a comment or `ERROR` gets a record; the source is one pooled string, named by a string reference, small sources sharing a chunk; a parsed record carries the rows of its recordless children; `TreeArena` and its `held` and `records` tables go. LINK remains only for a recordless target, as `[header, 0, holder, word, item, 0, start, end]`.
- Modify: `nodes.rs` (the record backer of `Nodes`, over the run; its key is opaque, a record's address or a row's address) and `trivia_table/place.rs` (`Key` and `Order` take `Placer::rank`'s enter and exit numbers for a zero-width token, its rank among the nodes touching its byte, where they took the index and the subtree end; a token with width needs only its bytes). `NodeRows`, reach-by-row and the by-index calls in `parsed.rs` go. No count word, no derived index.
- The read allocates its own chunks and leaves the builders' open chunk alone (`BuiltChunks::alloc_words` seals it today). A parsed entry is placed with a count of 1 and isn't released before dispose. The PR body states the 2^16-chunk cap in corpora.
- Approved 2026-11-13: a recordless node's coordinate is `{ $node, $site, $span, $type }`; no root word on a source's entry; a built record's link to a recordless leaf names holder and cell row; a side record names its rebuilt-from node by record; `builtMemory.live` excludes read records; the addon gains `parseRecords`, `readWords`, `readText`, `readDescendants`, `readPlanHolds`, and `renderBuilt`/`renderBuiltToFile` take a record address; `engine::AdmitEntry` and `entries` on `Engine::render_at`. `stored_layout` passes over `ERROR` and extra subtrees in both storages. Validator tools decode a coordinate against the rendering engine's own arena, same engine only.
- Query results, both storages (approved 2026-11-13): a walk started on an `ERROR` yields nothing (3 rust fixtures go from 36 items to 0), and a named child routed to no slot isn't yielded (typescript's `constructor` name). No `$row` or `$grammar` coordinate field exists. A recordless node's link is holder + word + item, the coordinate's own form. Validator copies of an arena parse are materialized whole.
- Tooling kept (the maintainer, 2026-11-13: "Keep both as tooling"): the validators' diagnostic calls may make a tree in an arena engine and read its plain data, which no arena engine views as objects (the validators read their corpus through `parse`, as a user does), so the no-tree test covers `parse`; `backerParity` takes a source and compares the tree's navigation with the navigation over the read's records. `profile/native-hydration.ts` times parse, render and pipeline, and its `hydrate` and `afterShallow` phases end.
- The codec, in this task: a parsed record embeds no child record (the emitter's inline form, the derive's envelope and the JavaScript decode of an embedded cell go), and the root's record keeps the whole source as its span. Removed as dead with the tree arena (approved by the maintainer, 2026-11-13): `Cell::Coordinate`, the hydrate walks' `depth` and `inline` parameters, and `RecordArenas`, `RecordTrees`, `HeldArenas` and `ReadArenas`, whose callers and the generated `render_record` functions take `reads: Option<&dyn ArenaRead>`. Also removed, approved 2026-11-14: `HydrateNode::hydrate_stamped`, `HydrateInto::rows_by_run`, `write_row` and `held`, and the leaf bit on a parsed node cell's span end, which every such cell set. A side record's row is three words. A built render reads no table of trees; a coordinate of a diagnostic tree that reaches one is refused by name.
- Record-word goldens are retaken once in this task. Render, query and snapshot output stays byte-identical.
- Modify: `napi_engine.rs`, the lent arena's second read (see Task 5's follow-up and the spec's Tree lifetime section). `renderBuiltLeaf` goes through `Engine::render_built_leaf(built, kind, entry, sides, changed, options, entries)` (`arena/built.rs`) on `render_at`'s path, as `renderBuilt` already does, and `render_built_with` is deleted, so no render takes `store.built()` twice. No failing test first, on the maintainer's word.
- Remove the branches Task 5 keeps for trees read part-way: `edited_record`'s coordinate branch and the baseline measured through the tree. Every arena tree is now read whole at parse.
- Modify: `packages/common/src/{read,record-view,handle,engine,create-engine,built-arena}.ts`. An arena root holds no `Tree` object and no reference to a tree. The arena's `#trees` and its `holdTree` calls go.
- Modify: `packages/tools/src/validate/layout-runs.ts` and `packages/tools/src/profile/native-hydration.ts`, which release their roots.
- Test: `rust/crates/semmetree-parity-tests/tests/arena_tree_lifetime.rs` and `packages/common/tests/arena-tree-lifetime.test.ts`.

**Interfaces:**
- Consumes: Tasks 5, 5b and 5c. Arena parses leave the live-tree table here.
- Produces: `types::NodeId` and the rows that follow from it (the public `NodeCoordinate`, the side record's fields, `Cell::Child`/`Cell::LinkedLeaf`, the `SourceTable` methods and the addon calls). Each row needs the maintainer's approval before code. **Ruled 2026-11-17 ("Prototype, inside #1227"):** the rows not yet produced (the Rust `NodeCoordinate` type, which still holds `tree`, `index` and `end`; the `SourceTable` signatures; `Cell::Child`/`Cell::LinkedLeaf`) are prototype's, and they are built inside Task 6's PR, evaluated at the end with the PR's other public rows.
- Produces: the census below, as the PR body's first table. Its placement of each field fixes the names later tasks use.
- Produces: `Engine::render_built_leaf(built, kind, entry, sides, changed, options, entries)` (`arena/built.rs`), arena only, internal pub, referencing no tree (approved by the maintainer, 2026-11-14, in place of the `entry_sources_holding` row of 2026-11-12, which is not added).

- [x] **Step 1: The census, before code.** List every field of `ParsedTree` (`engine.rs`) and `TreeArena` (`arena/rows.rs`). Place each in one bin: node data; source text; recomputed from those on demand (with its cost and its readers); or dropped inside the read call. A field that isn't per-tree moves to the engine (grammar, the built-arena `store`) or to the call (the work counters, per Task 10). Say what lazy trivia placement reads after the call. A field that fits none of these goes to brainstorm, which takes it to the maintainer, before any code is written.
- [x] **Step 2: Failing tests:**
  - a parse in arena storage leaves no live `tree_sitter::Tree` after `parse` returns, through a test-only count;
  - after `parse` returns, arena storage holds no per-tree value besides the nodes' data and the source text, through the same test-only accounting;
  - (Review Focus 5) a built node linking a parsed node renders byte-identical after the parsed root's release;
  - (Review Focus 4) a 10,000-level nested source in each grammar hydrates at parse with no overflow, and the parse call makes no napi call on a grown segment;
  - the LINK record is still 8 words, asserted on `size_of` and in the JavaScript twin;
  - no `Tree` instance is made in arena storage.
- [x] **Step 3:** Run them. They fail.
- [x] **Step 4: Implement.**
- [x] **Step 5: Run the three-way verification** in arena storage, plus Task 4's parity on the corpora and Task 5's corpus render with the tree dropped.
- [x] **Step 6: Commit:** `feat(arena): an arena parse hydrates at parse and drops its tree inside the read call`.

**Public rows inside Task 6's PR are evaluated at the end** (the maintainer, 2026-11-17: "it can just code - it doesn't have to keep checking with you", then "Across all of 1227 - we can evaluate at the end"). Work on this PR's branch and on branches cut from it does not send a public row for approval before code. Each piece follows the specs' rulings, and the PR body lists every public item added, changed or removed, with a before and after, for the maintainer to evaluate with the merge question. A question the specs do not answer still goes to the maintainer.

**Gates while Task 6's PR is being assembled** (the maintainer, 2026-11-16: "can we bypass the full gates for now?"). Until the PR is ready for its paired run, a commit or a merge into its branch does not wait on the full local three-way verification:
- **Before each commit or merge into the branch:** the targeted tests of what changed, `cargo check` and clippy on the touched crates, and the type-check. Minutes, not the full suite.
- **The full gate is CI on each pushed head:** the test shards, cargo, generated-output drift and the validation rows in both storages. Work continues while it runs. A red check stops the work that caused it for review, with the failing state kept, as always.
- **Push each piece as its own head** (adoptStyle, each placement step, release, the readers, interning), so a red run names one piece.
- **The full local three-way verification runs once,** on the head that goes to the paired run, and again on any head after it. The landing gates themselves (render, edit, parse plus whole read, object rows) are unchanged.

#### History

merged 2026-11-25 as `d4d9caeae` (#1227 at `1ba01101f`, on the maintainer's word), after Codex approved the fixes since `2910478d7` and paired run 45494908923 (Neoverse-N2) held the gate: corpus render 0.41–0.63 and edit 0.43–0.75 of master's arena, with regex render 1.229 reported as ruled; parse plus whole read 0.52–0.65 of object; built-root render 0.918–0.971; object rows level with master. The maintainer approved the public items since 2026-11-17 with the merge. Built-root edits slower in arena than in object storage go on as Task 6f. The history below is kept. Before the merge: open as #1227 (the codec stage and the tree dropped inside the read call; #1183 is superseded and was closed 2026-11-17 on the maintainer's word, its branch kept). Its landing gate, set 2026-11-14, is measured on CI: render and edit against master's arena, parse plus whole read against object storage. Its gates, Task 6b's speed gate included, are measured on the arm runner only (the maintainer, 2026-11-20: "No need for x64"). On `6664f9dbe` (paired run, Rust 1.100.0): parse plus whole read is ×0.63–0.70 of object, so that gate holds; render is ×1.31–1.46 of master's arena, so that gate does not. The render gap is placement-time navigation, which Task 6c's steps 3 and 4 delete. **Ruled 2026-11-16: "Keep the gate; fold placement into #1227".** Task 6c is built on this branch and the two land as one PR when render and edit meet the gate. Head `3cc483b10`. The order left, all inside #1227 (2026-11-18): the `NodeId` newtype's naming part (one `NodeId` names any arena node, a leaf included; `NodeName` and `Cell::Child`'s tree link go); then the paired run; then Task 6c's steps 3 and 4, with the newtype's render part inside them or right after (the arena builds no `NodeCoordinate`, and the source table and the render's writer take `NodeIdOrCoordinate`), since rewriting the placement-time reads that steps 3 and 4 delete would be wasted work. While steps 3 and 4 are built, the coordinate methods of the source table a render still needs after them are listed, and that list is the render part's scope. **The rest runs straight through** (the maintainer, 2026-11-20: "Can it do the rest in one shot?", then "Once at the end"): Task 6d's proposal goes to the maintainer first; then Task 6c's step 4 remainder, the two parse fixes (hydration's vectors reserved from the tree's node count, built as the walk reusing its vectors in 6031e4a9f, and the render options' defaults built once per grammar, in 18213c443), Task 6e and Task 6b run without a stop for review. Each commit runs its own targeted tests, red then green, and each piece is pushed so CI runs its suite; the three-way verification, storage parity and the corpus probe run once, on the final head, and a failure there is found by stepping back through the commits. The stop rules are unchanged. One paired run on the arm runner then measures each piece's last commit as a candidate. **The fixed-token rows and the render's table land inside this PR too** (the maintainer, 2026-11-22: "2 and let's have prototype finish it in one shot"). The prototype session builds Tasks 2–10 of `docs/archive/superpowers/plans/2026-11-17-read-without-fixed-token-rows.md` here, by this same straight-through rule.

### Task 6b: String-pool interning moves native

**Status:** landed in #1227 (`d4d9caeae`), 2026-11-25: `cf6bacfe0`, `604bb9328` and `e8a1ac2dd`, with the many-names bench case `631ac2a18`. Step 5 ran as #1227's gate.

The maintainer, 2026-11-12: "needs to be a task '6b'". It was to follow Task 6 as its own PR; the maintainer, 2026-11-16: "let's move 6b to the end, but yes", so **it lands inside Task 6's PR, as its last piece,** after Tasks 6c, 6d and 6e. Task 6 itself changes no interning: its read writes the source into the pool natively, and built text keeps its JavaScript path until this task.

**Facts this task starts from** (measured on Task 5c's head, arena storage):
- `BuiltArena.entry(kind, text)` (`built-arena.ts`) interns built text in JavaScript: a `Map` lookup per call, and on a miss an encode, a `Chunks.alloc` and a copy into a chunk native handed out whole (`builtBytes`). The write position is JavaScript's.
- The bench is almost all hits: building or editing 2,000 functions makes 2,000 calls and 1 miss; a corpus codemod edit and a parse make none. No bench case builds many distinct names.
- Parsed text is not interned. A parsed leaf is a span into its source's one string.

**Files:**
- Modify: `packages/common/src/built-arena.ts` (`BuiltArena.entry`, `Chunks`) and `rust/crates/semmetree-core/src/{arena.rs,napi_engine.rs}` (`Arena::intern`, the addon's intern call). The pool has one writer and one write position, native's.
- Test: a bench case that builds many distinct names, added before the change so the miss path has a base.

**Interfaces:**
- Consumes: Task 6's native source write.
- Produces: the addon's intern call and `BuiltArena.entry`'s new internals. Their API rows go to the maintainer before code.

- [x] **Step 1: The proposal, before code.** The shape that crosses less than once per `entry()` call, with the call and miss counts on the rebuilt, codemod and many-names cases, and its API rows.
  - **Counts on Task 6's branch** (arena storage; a miss is an entry not returned before): building 2,000 functions each with its own `x` node, 2,000 calls and 1 miss; editing each name to `g`, 2,000 and 1; building `x0`…`x1999`, 2,000 and 2,000; the corpus parse, render and same-value edit, none. Today's crossings for strings are whole-chunk fetches (`builtBytes`): 1 for the one-name build, 5 for 2,000 distinct names, 9 for 8,000.
  - **Ruled 2026-11-16, replacing a shape approved earlier the same day** (one addon call per miss, `writeBuiltEntry`, which would have made 2,000 crossings where today makes 5): "it shouldn't be a call into native, it should be a write into shared memory". A miss writes the entry into the pool's native memory through JavaScript's view of it, with no crossing; a crossing happens only when a chunk has to be opened. Arena storage already refuses a runtime without external array buffers (Electron's memory cage), so this needs no second path.
  - **Scope, ruled 2026-11-16: "One position for built text; sources keep their own chunks".**
    - Each string chunk's `used` is a word in its meta, beside the cell count JavaScript already views; the meta grows from 4 bytes to 8 (`count::CELLS_META_BYTES`). Every writer of built text appends at that word.
    - Which chunk each side appends to is not shared, and no store header is added (approved, then dropped as unneeded once sources were left out): the position is each chunk's `used` word, which both sides view, so two writers can't collide in a chunk. Native keeps its own pointer to its open chunk, and JavaScript its last one; when JavaScript's fills, `builtBytes` hands it native's open chunk if that has room. Native writes no built text in production, only on the test path.
    - The addon's `builtBytes(engine, least)`: native picks the size by its own growth rule and answers the open chunk when it still has `least` bytes of room. One crossing per chunk, as before. JavaScript's `FIRST_STRING_BYTES` goes; native's rule is the only one.
    - `BuiltChunks::alloc_bytes` is renamed `open_strings(least)`. The test-path writer's own position goes.
    - JavaScript encodes straight into the chunk at the position (`encodeInto`), one copy instead of two.
    - **Sources stay in chunks of their own.** Task 6's "the read leaves the builders' open chunk alone" stands, so a parsed source's bytes are never kept alive by an unrelated built entry.
    - **Expected effect, measured locally:** little on the many-names case (the single copy is the only gain); this is a cleanup from three write positions for built text to one. The entry format's writer stays in both languages; its constants are the encoding-constants issue's ground.
  - **Built in parallel** on a branch cut from Task 6's branch, merged into it last; one paired run on this task alone before that merge, so its effect is separable from placement's.
- [x] **Step 2: Failing tests:** the pool's write position is native's alone; a built string interned twice has one entry; a build's text renders byte-identical. The write-position and render tests exist (`a_native_entry_lands_past_what_javascript_wrote_and_javascript_appends_past_it`, `the_open_string_chunk_is_answered_while_its_written_bytes_leave_room`, the three `built-arena.test.ts` cases, and `render-built.test.ts` 'answers the string chunk an entry was written into…'); `built-arena.test.ts`'s 'interns a leaf entry per kind and text…' pins a text interned twice, and 9251e3c99 pins one interned again after its chunk filled.
- [x] **Step 3:** Run them. The implementation landed first (step 4), so none could fail before it; the rollover pin was shown red with the interning lookup skipped.
- [x] **Step 4: Implement.** cf6bacfe0, 604bb9328, e8a1ac2dd.
- [x] **Step 5: Run the three-way verification** in arena storage, and the speed gate: arena is not slower on the arm runner on the rebuilt, codemod and many-names cases.
- [x] **Step 6: Commit:** `feat(arena): the string pool is interned natively`. Landed as the three commits above.

#### History

Built on `feat/arena-text-position` and merged into Task 6's branch at 44fcf67dc: cf6bacfe0 (a string chunk's meta keeps the one written mark), 604bb9328 (built text goes at that mark, in chunks native sizes; `open_strings`, `builtBytes(engine, least)`), e8a1ac2dd (a text encoded in place is claimed where it was encoded). The many-names bench case is 631ac2a18.

### Task 6c: A parse places comments; whitespace placement is deleted

**Status:** landed in #1227 (`d4d9caeae`), 2026-11-25; Step 4's commits are all on master. The render that runs each node's prepare as it reaches it stays parked (Step 4, last item).

**Object storage is deferred** (the maintainer, 2026-11-16, asked how object storage places comments once the placer is deleted: "Can we defer this? I don't want to invest too much time in object storage"). Steps 3 and 4 are done for arena storage only. Object storage keeps its placer and its lazy placement untouched; no walk is added to its parse and nothing of its path is rewritten. What that leaves open is already ruled, so no list is taken before step 3 (the maintainer, 2026-11-19): object storage is deferred (2026-11-16, above); both storages take gaps from the options (2026-11-16, below), so the deferral leaves no difference in output; both storages decide owners with the one `owner` function; and the fourteen sources below, in two groups, are D1 and D2, which the maintainer ruled known and intentional on 2026-11-18. Step 3 is checked by `semmetree tool storage-parity` and the storage differential: a difference beyond D1 and D2 (write-backs above rust 6, python 1 and typescript 1, any list rebuild, any snapshot, render or layout-run difference) stops the work for review. Three ways to close it later were costed (a walk at object's parse, the shared rule run lazily, the placer kept for comments only); none is chosen. With the compact entry, fourteen edited sources of the record-render corpus render apart, in two groups: the in-line gap beside an `ERROR` or a line continuation, which the compact entry does not keep and the options write (typescript 143, 162 and 2792, rust 392, scm 403, python 1084 and 1091), and a root whose side holds comments alone, around which the two storages place the line break differently (rust 3487–3489, 3491, 3492 and 3495, scm 9); all fourteen are pinned in record_render's expected-divergence list.

**Both storages take gaps from options** (the maintainer, 2026-11-16: "Yes, both storages take gaps from options"), so the deferral leaves no difference in output. In the lookup both storages share, an unwritten side stops emitting the source's stored whitespace and keeps only its depth members, and list slots stop storing a source layout. Object storage still places its comments lazily through its placer. It is done before step 3's arena side, so both storages move together and the expectations are retaken once. Since step 2's fact (b09726a64), an edited parsed tree in either storage keeps one blank line before each list item the source set apart; other blank lines go, except a run kept beside a comment until step 3.

**Step 2's form** (2026-11-16): the entry form stays, on a compact entry built first ("One compact entry, inside #1227 before step 2").
- **Why:** a store entry is 112 bytes, the width of its widest arm (a typed trivia node holding text), and arena storage does store that arm: layout members and text entries JavaScript writes into a side decode to typed nodes. On a comment-heavy 199 KB rust file step 1's comment sides retain 137 KB.
- **The entry:** one ordered list per side, as a built node's `$trivia` is; a comment is its record pointer (a kind and an address, 8 bytes; the entry's store handle is already stripped on insert and put back on read), and a layout member is its one-byte kind (they carry no payload, and blank line and double blank line are already among them).
- **Where:** converted at the store's two boundaries, compact on write and expanded on read, so render and object storage's own side rows don't change.
- **Rejected:** two tables, one for layout and one for comments. The order has to be stored either way, a side holding both pays two lists and a merge on read, and it stops matching the built sequence.
- **By arithmetic from measured sizes:** that rust file's comment sides go from 137 KB to about 28 KB, of which 19.5 KB is the 48-byte row per side; step 2's blank lines cost at most 21 KB there in place of 60 KB.
- **Rows before code:** the store's new entry type, what a plain text entry does in arena storage (kept behind a pointer, or refused), a coordinate refused on insert, and whether object storage's built nodes write the same rows.

**Spec:** `docs/superpowers/specs/2026-11-15-parsed-comments-at-parse-design.md`. Its "Order" section is this task's step list, and each step is measured on a paired run against master's arena before the next.

- [x] **Step 1:** comments and ERRORs placed in the hydration walk, stored where no render reads them, with the parity test green on every fixture. No output change.
- [x] **Step 2:** the blank-line entry between list items. Ticked by the maintainer 2026-11-19 ("Tick it"), after the CI parse, render and retained-memory cells of paired run 44583539499. Where the entry and an options arm fall on one gap, the gap takes the larger (the maintainer, 2026-11-17: "The larger of the two"); its tests: the entry alone (1), the arm alone (2, the source had none), both (2), a run of 4 after a python class (2).
- [x] **Step 3:** a render reads the parse-placed sides; the baseline, deviations and runs are deleted; expectations retaken once. Ticked 2026-11-20 on the maintainer's word through the brainstorm session, after paired run 44810456624 (arm, Neoverse-N2): arena render is 0.74–0.97 of master's arena in python, rust, typescript and scm. Regex render and the arena parse beyond whole hydration stay open on the landing gate. A blank-line run before a comment on its own row is kept on every side (9e2cef813).
- [x] **Step 4:** the placer and per-tree placement are deleted, from arena storage only; object storage keeps its lazy placer (the maintainer, 2026-11-20: "Keep object's"). Its parts, in order, each its own commit, then one paired run on the arm runner with the step's first commit as a candidate:
  - one rule gives a list's edge item, which arena's render asks and object's placer calls (774237b9d);
  - the id hasher spreads keys whose low bits are zero, which had made an arena render of a built list quadratic (c25ebbe80);
  - `owner` passes a leaf the model keeps as a fixed token or flag, as a built node holds no side there; built as the user's ruling narrowed it, a flag passes a comment forward to the slot it qualifies and a fixed token is as before (01584cd61);
  - no placement on a `Records` tree (a5914d5de);
  - the render-side gate: the grammar's named-extras fact (808c8de3c), and the read's sorted entry starts, a render's cursor into them and a range query for the readers outside its walk (the comments spec, "Comment work is gated…" and "A render stops looking…"); the starts stamped by the parse on the read's root (ef4842337).
  - Costed and parked (the maintainer, 2026-11-20: "Park it"): a render that runs each node's prepare as it reaches it, carrying the facts in a frame, in place of the separate prepare pass and its overlay. Every fact in the overlay flows from a node to itself or from a holder down to a child or a descendant through wrappers, with one bit of lookahead, and only the render reads it; but the overlay is 0.1–0.2% of the corpus render on the arm runner (profile 44836365460), showing only on a 49,153-item built list. Taken up if a real workload shows the prepare pass.
- [x] **Step 5:** a census of what still reads the plain token rows. Taken 2026-11-17 by the engine-api session (`docs/superpowers/probes/2026-11-17-read-coordinate-census/`): fixed-token rows, classed by role (the rule's own text that no slot holds), are 16.3% of a read's words on matter.js and 13.5% on next.js, and four readers of a fixed token's offsets outlive steps 3 and 4 (spacing boundaries, depth moves, a list's trailing separator, re-indenting inside multi-line tokens). The maintainer, 2026-11-17: "Since we are no longer preserving white space that really needs to go". Removing the rows entirely is specified in `docs/superpowers/specs/2026-11-17-read-without-fixed-token-rows-design.md` and is the next task after this one.

#### History

in progress on Task 6's branch `feat/arena-hydrate-at-parse`. Step 1 was built on `probe/comments-at-parse`, cut from it 2026-11-16, and is merged into it. Built since, both storages: gaps taken from the options, a layout run kept only beside an extra, `ERROR` or member (e7c1b959a) and only while that entry sits between its gap's own two tokens (f43e53dd4); the line end after a line-terminated extra a slice ends in (004aeda56). Step 2's compact entry, built by the engine-api session from Task 6's branch (114d52596), is merged into it (d6f72d468), and so is engine-api's rule that the options never write whitespace a grammar's `extras` do not admit (05e55dd2e, merged in 6cde4f4f7). Step 2's fact is built in the lookup both storages share (b09726a64): a rebuilt list writes one blank line before an item the source set apart, the larger of that and an options arm. Its arena parse half stores the entry first on the item's leading side for step 3 (4c541b8fb), and the step-1 parity test holds parse and lookup to the same items on every fixture. Its paired run against c5dd2d9f3 measured 2.6–5.9% on arena parse, which the maintainer did not accept. Profiled, the cost was the parse's bookkeeping around the scan and a classification of the blank-line text on every parse, not the scan; both are removed (b1a800ef7) and the scan stays. The paired run of that head (44161938027, ARM Neoverse-N2) does not confirm it: arena parse against c5dd2d9f3 is scm +7.0% and python, rust, typescript and regex within ±1.9%, while a parse allocates what c5dd2d9f3's does, so the parse cost is open for a native profile of the parse on the runner. The render's extra allocations were the lookup routing every holder whose child's leading side was asked; it now routes only a holder whose span holds a blank line, which the tree's line table finds once (e05b59430); a holder whose only blank line lies inside a child is routed and sets none of its own items apart (82309156d). Where the fact is held (on the node's record or in the store) is costed for the maintainer before step 3. An item whose neighbour changed drops the fact, as the edit spec rules for a changed edge, and in arena storage an item read through an element wrap is judged by its wrapped member, as in object storage (a5ef4848e). Approved by the maintainer 2026-11-15. **It lands inside Task 6's PR** (ruled 2026-11-16), not after it: its steps 3 and 4 are what bring Task 6's render under its gate. Step 3 is built, both storages, and is waiting on its paired run: a render reads the sides the parse placed; an edited arena side reads its entries as placed coordinates while its node still renders as source; the object placer places an entry by its place in the tree, as the arena does. A gap's run follows the source after a comment as between list items: two line breaks write a blank line and three or more a double blank line (the maintainer, through the brainstorm session: "Double_blankline is a layout kind", "Both follow the run"). A snapshot expands a written coordinate on the JavaScript side, in `detachedLayout`. Storage parity is 0 apart on every check, so D1 and D2 are closed: the accepted write-back differences are removed, and record_render's fourteen pinned sources render alike and are unpinned. The validation report is unchanged against the branch head, and the rust default-diff ceiling falls from 749 to 743.

### Task 6d: One release for parsed and built records

**Status:** landed in #1227 (`d4d9caeae`), 2026-11-25, built as `d7491391d` with every record counted. Fixed after: #1336 (`e26777a94`, 2026-11-30), a built record holds a count of a read record it names by coordinate.

**The proposal, approved 2026-11-16 ("Approve"):** releasing a parsed root behaves as releasing a built one. No parse cost is added, since every read record is already placed with a count at parse.

| what | before | after |
|---|---|---|
| releasing a parsed root (`engine.release(root)`, dispose) | not released; its records stay until the engine is disposed | drops the root's count and runs the same cascade as a built record: cells, runs, side record, store entries |
| a built cell naming a read record | takes a count that is never dropped | the count is dropped when the built record is released |
| `BuiltChunks::release` | returns at once for a read chunk | no early return |
| the cascade over a parsed record | none | walks the record's parsed cells, since a parsed record's layout differs from a built one's |
| a parsed node's placed sides | dropped with the arena | dropped where a built record's sides are |
| the source entry | held once, freed with the arena | held by the root and by each link record; freed when the last holder goes |
| read chunks | freed at dispose | freed when their last live entry dies, as built chunks are |

Example: parse a large file, keep one function rebuilt from it, release the root. Before, every read chunk stays until dispose; after, every chunk is freed except those holding the records the kept function names. `Engine.release`'s JSDoc changes with it. No new public item.

**Superseded by the Status line,** which records the corrections approved and built. **Four corrections found against the code, proposed and not approved.** They were recorded here as approved on a misread reply; the maintainer's "yes" was to having the other model costed first (below), so these are held:
1. **The source's holders.** The table's "held by the root and by each link record" would free the text under a live record, since a built cell can name a parsed record directly with no link record. Every parsed side record holds the source instead, one count per side record added once at the end of the parse, so the source goes with the last parsed record, whoever held it.
2. **JavaScript counts a parsed record it names** by writing the count in shared memory: the addon's `read(chunk)` reply carries the chunk's count meta beside its words, as `builtWords` does. No call per hold.
3. **A link record holds its holder's record,** so a linked leaf still renders after its root is released. The `trees` list a released link record reported (`take_trees`, the release reply) is removed; nothing reads it.
4. **A parsed root's count is its handle's,** so a second release is a no-op as for a built root, and a builder that puts the root into a built record moves the count. `BuiltChunks::release`'s sides callback also receives a released parsed record's source, so its placed sides are dropped.

**What a build shares and what it copies.** A string argument, and the captured strings of a parsed record being edited, are copied and interned into the built pool. A parsed child record is named by its address and a parsed leaf by a link record; both keep reading spans of the source. **Being costed, not ruled** (superseded by the Status line: the model was costed and "A: count every record" ruled)**:** the maintainer's model, in which only the parsed tree reads spans and a reference from elsewhere clones the text ("the moment another node wants to reference in, perhaps the gate being that it's attached to a different root, it clones the span"), so that "the lifetime of the source can match the lifetime of the root". Its benefit is a release with no walk over parsed records and no per-record count. What it has to answer: which root, since an edit's new root shares every untouched subtree of the original; where the clone gate can be seen when a build is bottom-up and has no root yet; and what a kept fragment costs without a detached copy. The engine-api session costs it from code before any more of this task is built.

**Held, 2026-11-17: "Hold 6d until the new spec is written".** Superseded by the Status line: the hold was lifted, the task is built and lands inside Task 6's PR. The models weighed and what was found:
- **Clone on attachment or at render,** so a source's lifetime could match its root's: an edit makes one built record naming the parsed children and rebuilds nothing above it, a record can later sit under any number of roots, so the clone can't be decided when a record is built; made to work it needs a count per parse, a native deep copier (text is about 5% of what a read holds) and a cell rewritten in place.
- **No "parse" unit:** the maintainer, "a parse is no longer supposed to be a thing; it's supposed to be dropped, leaving only its source". Records are nodes, counted one at a time; the source is one entry in the string pool.
- **Counting the source per span** misses the readers that hold no text cell (header-only records, zero-width nodes, an untouched node's one slice); one count per parsed record covers all of them.
- **A span as a pool entry that carries its source** was measured by a census of every stored coordinate (`docs/superpowers/probes/2026-11-17-read-coordinate-census/`): it costs more words than the inline offsets it replaces, and the source lives as long under it as under one count per record. The census's winner is a different change, a read with one-word parsed cells and no row for a fixed-text token, which gets a spec of its own after this task.
- **Release is decided with that spec,** since both change what a parsed record holds. Until then a parsed record is released as it is on this branch (with the engine), and the four corrections above stay proposed. The spec is written (`docs/superpowers/specs/2026-11-17-read-without-fixed-token-rows-design.md`) and finds the release rules are the same under the new layout; asked then, the maintainer ruled "Keep holding" (2026-11-17), so release waits until the row removal has landed and been measured, and Task 6's PR lands without this task.
- **Already built and kept, independent of the model:** the built-cell walker, the reachability fix for a built record naming a parsed one, and the fix for a released side record's token runs.

**Who and where:** built on the branch cut from Task 6's for Tasks 6b and 6e, on Task 6e's `CellWord` accessors and `side_of`; `count.rs` is not touched by Task 6c's steps 3 and 4.

#### History

ruled 2026-11-16; its proposal approved 2026-11-20 (the maintainer: "A: release like built"). **It lands inside Task 6's PR** (the maintainer, 2026-11-16: "all of 6 should be in 1227"). The spec's "Rulings since" section names the two sentences it replaces. The design is the 2026-11-16 table with three corrections: the source text takes one count per parsed side record and lives while any record naming an offset into it does; a link record (a built cell to a parsed leaf) holds a count on its holder's record, so a kept linked leaf still renders after its root's release; and `take_trees` and the trees list in the release reply go, since nothing reads them. Releasing a parsed root drops its count and cascades over its parsed cells, the run entries no cell names, its side record's token runs and its placed sides; a read chunk is freed by `BuiltChunks::release` when its last live entry dies, as a built chunk is. A node a built record still names keeps answering. JavaScript holds no record (the maintainer, 2026-11-20: "And js shouldn't hold any records", as the shared-arena spec's "A read handle holds nothing" already says): a node view is an uncounted borrow, so a parsed node named only by a view stops answering at its root's release with the released-arena message, as a released built node does, and the proposal's fourth correction (a count for a record JS holds, through a count meta in `read(chunk)`'s reply) is dropped. No per-parse count, no clone on attach. The new `pub` item (the cascade's parsed-cell walk) is listed in the PR's public changes. **The count stays on every record** (the maintainer, 2026-11-21: "A: count every record", over counting only a shared record: costed on the branch, the variant saves no memory, since every record's slot exists from its placement in word order, only one byte store per record at parse, and gives the count byte a second meaning on both sides). Under A a JavaScript-built cell that names a parsed record takes a count, as the native writer's does; the holder is a record, so no JavaScript view holds one. **Built** (`d7491391d`), every record counted (the maintainer, 2026-11-21: "A: count every record"): a JavaScript-built cell, a link record and a side record naming the node it was rebuilt from each hold the parsed record they name, a side the parse placed an extra on holds the extra's record beside its holder's run, and `readWords` answers a read chunk's count meta beside its words for `BuiltArena.hold`. The parsed-cell walk is `pub(super)`, so no `pub` item is added. A census test parses every fixture source of the five grammars, releases each root twice, and finds the arena as it was before the parse.

### Task 6e: One reader for each fact a record's words hold

**Status:** landed in #1227 (`d4d9caeae`), 2026-11-25; Steps 1–4 were ticked before the merge and Step 5 ran as #1227's gate. Not re-checked after the merge: that the list as re-taken on the branch was finished.
Readers 1–3 are built in files Task 6c's steps 3 and 4 don't touch: `side_of` (60d9da527), the `CellWord` accessors (bf2decf5f), and the walker in `cell.rs` (401673bba). `admit.rs` and `count.rs` read through them (5786f5879, 1183243da), and the test image writes through the cell codec (6cc9aa93b). Still to move after Task 6c's step 4: `run_nodes.rs`, `prep.rs`, `view.rs` and `built.rs`.

A census on Task 6's head (`b30da527d`) found 15 functions in 7 files that read a record's words by hand: a literal index, a shift or a mask, beside the function that already knows that fact. The count first reported from master, 14, was wrong in both directions; several of those read through the views already, or are writers.

None of the 15 can go through a typed, derived view: each walks a record by its kind's shape, not as a node type. What each can do is read a fact through the one function that owns it. Three shared untyped readers, plus the existing `parsed_cells`:

1. **`ArenaRead::side_of(at)`,** beside `header_kind` in `borrowed.rs`: the side record's address, header word 1. Replaces the literal `words[1]` or `header[1]` in `admit.rs` `admit`, `count.rs` `release_record`, `run_nodes.rs` `source_of` and `read`, `prep.rs` `SlotAt::of`, and `view.rs` `record_of` and `linked_leaf_place`.
2. **`CellWord` accessors in `cell.rs`** (`address()`, `edges()`, a constructor from an address or an entry): the built cell word's bits. Replaces `word >> 2`, `word & 3`, `at << 2` and `entry * 4` in `count.rs` `drop_cell`, `release`, `release_record` and `reaches`, and `built.rs` `admitted_leaf`.
3. **One walker over a built record's cells,** yielding each cell's shape, item and raw word, with decoding left to the caller: `admit.rs` `for_each_built_cell`, moved to `cell.rs` beside `CellWord` (2026-11-16: `view.rs` is held for Task 6c's steps 3 and 4, and Task 6d's cascade needs the walker before then; it may move beside `view.rs` `parsed_cells` after step 4). Admission decodes what it yields, since it validates bytes JavaScript wrote before a view may trust them. Release counts the raw words and decodes no text. `count.rs` `reaches` and `release_record` use it in place of their own walks.
4. **`parsed_cells`,** as it is, for `site.rs` `site_row` and `row_sites`; and `cell.rs` `linked` and `ListCell::items`, as they are, for `count.rs` `release_held`.

Any new `pub` item among these is a row for the maintainer before code.

- [x] **Step 1: The outline.** Accepted 2026-11-16.
- [x] **Step 2:** the list re-taken on Task 6's branch after Task 6c's step 4. Taken 2026-11-21: `run_nodes.rs`, `prep.rs`, `view.rs`, `built.rs`, and two sites the census had not listed, `engine.rs` `render_record_entry` and the napi parse reply's root kind; `count.rs`'s shifts are all in its tests. The two writers of header word 0's layout (`trivia_store.rs` `header_split`, `hydrate.rs` `set_apart`) were added to it.
- [x] **Step 3: Implement,** one commit per reader, then one per file moved onto it, in the order above. Renders and record goldens stay byte-identical. The files moved: 0a3e80b6d..36b8ecc2c, with `rewrite_layout` the header layout's one writer (ade306925).
- [x] **Step 4: A guard:** a source scan that fails on a shift or mask against a cell word, a literal index into a record's header, or a cell decode, anywhere outside `cell.rs`, `side.rs`, `borrowed.rs`, the two walkers and the derived views. Its list of exceptions is empty when the task ends. Built as `record_word_readers.rs` (442f2e2b2), on the census's scanner, now shared; a call of an owner's cell decoder is not a hand read.
- [x] **Step 5: The three-way verification** and a paired run; a refactor with no behaviour change moves no row.

#### History

ruled 2026-11-16 ("let's fix the 14 functions"); outline accepted 2026-11-16. **It lands inside Task 6's PR** (the maintainer, 2026-11-16: "all of 6 should be in 1227"), which replaces the earlier "no code until Task 6 merges". It is built on Task 6's branch after Task 6c's steps 3 and 4, which delete some of the functions it lists; a reader in a file those steps don't touch may be added earlier. The list is re-taken on the branch as it stands when the work starts.

### Task 6f: A built root's edit is no slower in arena storage than in object storage

**Status:** merged as #1327 (`f5fdf31f7`), 2026-11-29: placement (B) and Step C, built-root edits at or under master's arena on every row (paired run 46275776854). The leaf-text reread it left open as work merged as #1339 (`f41e72f55`), 2026-12-01. Open: Step 3 is not met. On master after #1327 (paired runs 46645390310 on arm and 46645395648 on x64, master `bb09b87b4`), built-root edits run at arena over object 1.47–1.97 on arm for the plain and many-names rows, and 3.06–3.44 for the commented rows (x64: 1.11–1.59 and 2.54–2.73); edit plus release adds 0.1–0.3. Step 4 is also open.

- [x] **Step 1:** find the cause, with numbers from both storages on the construction workload.
- [x] **Step 2a:** count every place JavaScript touches side layout or side bookkeeping and propose the boundary the spec bullet "JS holds no side layout or side bookkeeping" draws (below). The maintainer chose placement (B) and approves its format before code; the commented case's bar and interning wait on it.
- [x] **Step 2:** fix it red then green, each test counting the work it removes.
- [ ] **Step 3:** a paired run on the arm runner: every built-root edit row, arena over object, at most 1, and no other row worse than master.
- [x] **Step 4, side writes:** a side written inside a parsed node renders the node's source around the side, in both storages, so an `ERROR` stays where the source has it. In `packages/tools/tests/portable/read-keeps-error.test.ts` the three rows' in-place edit cases keep it there (`let y = & @ mut x /* r */;`, `let @ mut x /* r */ = 1;`, `static @ mut X /* r */: i32 = 1;`), and a comment written on the zero-width block inside python's `def f():\n    x = 1 @\n` or `if x:\n    y $\n` keeps it; those two todos are tests. A tight source gap after a written trailing side stays tight, leaf and unit alike, and a line comment still breaks the line.
- [ ] **Step 4, rebuilds:** an `ERROR` beside a flag is the flag's side, by the arena-trees spec's bullet "A comment beside a flag is the flag's side", built as the rule-library plan's Task 1c Step 6, so `let @ mut x = 1` and `static @ mut X: i32 = 1` build back exactly in a portable round trip. Once a rebuilt node renders its source runs in both storages, an `ERROR` before a fixed token takes its holder's inner side, as one beside no sibling does, wherever the holder writes no inner side: `& @ mut x`, whose `mut` is fixed text of `reference_expression_mut`, is that case. Until then a fixed token passes such an `ERROR` to the slot after it, which every render writes, and a rebuild, the portable round trip's or a `$with`, writes it after the keyword. In `packages/tools/tests/portable/read-keeps-error.test.ts` the three rows then move from the moved table to the exact one, in both storages, and their round-trip todos go.

#### Step 2a: the side boundary, counted and proposed

The count is read from the code at `f061da032`, every row at the file and lines named. Scope is arena records, built and read. Object storage's nodes hold their trivia as their own data, and its tree functions by tree id (`triviaSide`, `writeTriviaSide`, `unitSides`, `editedWithin`, `engine.ts:150–187`, wired at `697–699`) are left as they are: the bullet names records, which object storage has none of (an assumption the maintainer confirms).

**Count.**

| # | where | what JavaScript does | crosses |
|---|---|---|---|
| 1 | `built-arena.ts:281–282` `SIDE_BITS`, `sideHolds` | a bit per side name; the read trees each side place holds | no |
| 2 | `built-arena.ts:332–334` `#sided`, `#unitSided`, `#leafSited`; cleared at `469–471` | per chunk, which built records a write gave trivia sides, unit sides, leaf sides | no |
| 3 | `built-arena.ts:326–327`, `376–387`, `476`, `1104–1111`, `1204–1209` `#readSides`, `#readUnits`, `sidesOf`, `unitsOf`, `wantsSides`, `keepSides`, `#forgetReadSides` | caches a read record's three sides and its unit sides, filled by a render | `readSides`, `readUnitSides` on a miss; `renderBuiltSides` fills it |
| 4 | `built-arena.ts:397–424` the trivia table's closures | answers a built record's side from `#sided` before asking; sets the bits on a write | `builtTriviaSide`, `writeBuiltTriviaSide`, `builtUnitSides`, `writeBuiltUnitSides`, `writeReadTriviaSide` |
| 5 | `built-arena.ts:479–532` `defer`, `settle`, `#undefer`, `#prune`; `#siteAlive` at `339` | work deferred per holder, the unit-side carry of a read source among it, run at the holder's next read or render | the deferred work's calls |
| 6 | `built-arena.ts:651–657`, `679–700`, `855`, `868–899` `#parkOwn`, commit marks' `#parked`, `repark`, `#park`, `#parkedOf`, `#unpark`, `#eachParked` | an unplaced leaf's own sides, held on the leaf with a count of each record they name | no |
| 7 | `built-arena.ts:912–926` `#copyCells(…, side)` from `copy` at `948` | copies the side word, word 1, and holds the side record | no |
| 8 | `built-arena.ts:1166`, `1229–1238` `view` → `#copySites` | copies the source's unit and leaf sides, gated by `#unitSided` and `#leafSited` | `copyBuiltSites` |
| 9 | `built-arena.ts:1196–1227` `#site`, `leafSites`, `writeLeafSide`, `leafSide`; `built-ref.ts:84–122`, `946` `placeLeaf`, `moveLeafSite`, `leafSitesOf`, `LEAF_SITES` | where a leaf sits, so a write on the leaf reaches each site; a leaf side read gated by `#leafSited` | `writeBuiltLeafSide`, `builtLeafSide` |
| 10 | `built-arena.ts:1299–1358` `rebuiltFromRead`, `#rebuilt`, `#sidesNaming` | stamps the side record's `sides` field with the read node a record was rebuilt from, reading and copying the side record's field mask | no |
| 11 | `built-arena.ts:1396–1452`, `1476–1487` `readEntries`, `readUnits`, `readOwnUnits`, `heldTree`, `sideEntryOf`, `holdSideEntries` | wraps side entries as views; keeps the read trees a side's coordinates name | no |
| 12 | `utils.ts:140–170` `rebuilt` | the inner rule (`sideOf(…, 'inner')`); a built source's `writtenSides` read and `writeTrivia` back; `carryUnitSides` | `builtTriviaSide` and `writeBuiltTriviaSide` per written side; `readSides` for a read source |
| 13 | `utils.ts:198–256` `writeTrivia`, `writeLeafSites`, `leafWireSides`, `wireSides`, `writeSites` | a `$trivia` write: picks leaf sites, the record, or parking; wires the entries; records their holds | `writeBuiltLeafSide`, `writeBuiltTriviaSide`, `writeReadTriviaSide` |
| 14 | `utils.ts:258–291` `writeUnitSides`, `carryUnitSides`, `carryUnitSidesNow` | unit sides written and carried, realigned to the new items, deferred for a read source | `readUnitSides` and `writeBuiltUnitSides` in the deferred work |
| 15 | `utils.ts:111–135`, `293–318`, `445–470` the `$trivia` accessors, `triviaWriter`, `triviaSide`, `triviaInner`, `handleTrivia` | `$trivia` reads and writes, and the inner rule on a write (`isEmptyNode`) | as rows 13 and 16 |
| 16 | `node-data.ts:359–376` `tableAt`; `553–615` `sideOf`, `sideRead`, `sitedLeaf`, `siteSide`, `sidesOf`, `writtenSides` | where a node's side is answered: a leaf's site, the record's own, held trivia, else its source's (`placeOf`) | the reads of rows 3, 4 and 9 |
| 17 | `node-data.ts:388–460` `unitSidesOf`, `heldUnitSides`, `setUnitSides`, `carriedUnitSides`, `realignedUnits` | a node's unit sides and their realignment between item lists | the unit-side reads |
| 18 | `engine.ts:227–280` the 13 side members of `NativeEngineLike`; `745–747` a render asks `renderBuiltSides` while `wantsSides`; `892–908` `builtRecordsOf`'s side wiring | the addon rows | — |
| 19 | `record-view.ts:71–84` `sideWordsAt`, `sideOf` | reads the side record's list settings, its delimiter and separator kind | no |

Validators in `packages/tools` read sides through rows 16 and 17 (`writtenSides`, `sideOf`, `tableSides`) and keep reading through whatever those become: not checked one by one.

**The side record.** It holds three things: the `sides` field (the node a rebuilt record names as its source, which the render reads for the sides and the layout the record doesn't hold), the list's delimiter, and its separator kind. The spec bullet names trivia sides, unit sides and leaf sites, not the side record. The code splits it: the delimiter and separator kind are list settings (`storeListOptions`, `sideWordsAt`). The `sides` field is the record's source identity, which `slotsOf` and `slotSeparatorOf` also follow (through `placeOf`), so it is not about sides alone. Neither the spec nor the code settles whether writing the `sides` field is side bookkeeping. Recommendation: the side record stays outside the boundary, and rows 7, 10 and 19 stay. That is the maintainer's call.

**Placement (B): the format.** The maintainer chose (B) on 2026-11-26; its spec bullet is "Side rows live in the arena's chunks". This section's history at `1139c9c35` holds proposal (A), native's map, and the comparison behind the choice.

Each claim below is marked:
- **read**: read from the code at `5b3b1f619`;
- **probed**: measured;
- **built**: in code;
- **not checked**: none of those.

Field and constant names are placeholders until the maintainer names them. They follow the `SIDE_FIELD_*` pattern.

**A record's word 1** names its side record, as today (read). Under (B), a side record holds one of two sets of fields:
- **Today's fields, unchanged except two changes** (read: `SideRecord::fields`):
  - Built and read records hold `at`, `edges`, `span`, `sides` and the list settings.
  - Read records also hold `flanks`, `slots`, `parent`, `node`, `source`, `depth`, `run`, `spans` and `starts`.
  - The two changes: `parent` moves ahead of the list settings, and a flag, `EDITED`, is added. Both are explained under "Written sides of a read".
- **Row fields**, in a side record that holds nothing else:
  - `NEXT`: the side record it was written over, if any;
  - `LEADING`, `TRAILING` and `INNER`: each the list cell of a row's run;
  - `SITES`: the table for unit and leaf sites;
  - three flags: `WRITTEN_LEADING`, `WRITTEN_TRAILING` and `WRITTEN_INNER`.

**Why row fields get a side record of their own.** Fields are packed in mask order, so a side record can't gain a field in place; adding one means copying it (read). A read record's side record holds `run`, `slots` and `node`, all of varying length, and names a counted `source` (read). To copy one, JavaScript would need that whole layout and those counts. A side record with row fields names the one it was written over whole, through `NEXT`. A side write therefore copies only the row fields: at most `1 + 1 + 3 + 1 + 2n` words.

**Mask bits.** Today's fields use bits 0–18, which leaves 19–31 free (read: `mask::ALL`).

| bit | field | words |
|---|---|---|
| 19 | `LEADING` | 1 |
| 20 | `TRAILING` | 1 |
| 21 | `INNER` | 1 |
| 22 | `SITES` | 1 + 2n |
| 23 | `NEXT` | 1 |
| 24–26 | `WRITTEN_LEADING`, `WRITTEN_TRAILING`, `WRITTEN_INNER` | 0 |
| 27 | `EDITED`, on a side record without row fields | 0 |

Row fields go in the order `NEXT`, `LEADING`, `TRAILING`, `INNER`, `SITES`. So `NEXT`, when it is present, is always the word after the mask.

**A row** is a counted run, written as a list is: its length, then its cells (read: `BuiltArena.run`, `BuiltWriter::run`). A field holds the run's list cell, `run << 2`, which `decodeListCell` already reads (read). Each cell is one of:
- a record cell, for a comment record or an `ERROR`;
- a leaf entry's cell, for a leaf comment, with its kind in the entry's head;
- a unit cell, for a layout member.

A coordinate entry, a read node of object storage, is refused as today (read: `compact`).

**The header's gap codes stay.** The header word keeps three codes for the leading side and one for the trailing side (read: `HeaderLayout`).
- A reader takes a record's side as its codes, then its row, as today (read: `kept_side`).
- Hydrate splits a placed side's leading gaps into the codes, as today (read: `header_split`).
- A JavaScript write clears that side's codes and writes the whole side as its row, so JavaScript needs no rule for which gaps fit a code (not built).
- A JavaScript read decodes the codes through each code's gap kind, a new export (see "Exported constants").

**The table for unit and leaf sites** (`SITES`) is a count word, then two words per site, sorted by key:
- **Key:** `word << (ITEM_BITS + 3) | item << 3 | written << 2 | side`, where side 0 is leading and 1 is trailing. That is 5 + 18 + 3 = 26 bits (read: `NodeId::WORD_BITS`, `ITEM_BITS`).
- **Row:** the row's list cell.

Every site is a `(word, item)` in its holder, as `Place::site` keys it today (read). Sites include a unit, a built leaf, and a read row, which is a leaf a holder's cell names. A site has no inner side (read: `NO_INSIDE`). The inside site, which keys a record's inner side today, goes: `INNER` is a row field of the record itself.

```mermaid
flowchart LR
  R["record: header (kind, flags, 3 leading codes, 1 trailing code), word 1, cells"]
  H["side record with row fields: mask, NEXT, LEADING, TRAILING, INNER, SITES (n, then key and row n times)"]
  B["the side record it was written over: mask, at, edges, span, sides, parent, delimiter, separator kind, flanks, slots, node, source, depth, run, spans, starts"]
  RL["run: length, cells"]
  RS["run of a site: length, cells"]
  C["comment record or ERROR"]
  E["leaf entry in a string chunk"]
  U["unit cell: a layout member's kind"]
  R -- "word 1" --> H
  H -- "NEXT" --> B
  H -- "LEADING, TRAILING, INNER" --> RL
  H -- "a site's row" --> RS
  RL --> C
  RL --> E
  RL --> U
```

**Counts.**
- A side record with row fields holds one count of each run it names, and one of its `NEXT`.
- A run holds one count of each record and leaf entry its cells name, as a list's run does. Releasing a run drops each item cell and skips a unit cell, which names chunk 0 (read: the `Held::Run` release).
- Releasing a side record (`Held::Side`) also drops its runs and its `NEXT` (not built). Today it drops only `source` and `sides` (read).
- Every native reader of a side record follows `NEXT` to the fields under it. One of them is `release_parsed`, which reads `run` to drop the children no cell names (read).

**A write, by either side.** To write side `s` of record `R`, or of a site in `R`:
1. Write the new row as a run, holding each entry it names: `adopt` and `holdText` in JavaScript, `hold` natively (read).
2. If `R`'s word 1 names a side record with row fields that is held once and already has the field, replace the field's cell in place and drop the old run.
3. Otherwise write a new side record with row fields. It holds the old one's other row fields, each run held once more, and the new field. Its `NEXT` is the old one's `NEXT`, held once more. If word 1 named a side record without row fields, `NEXT` is that side record instead. Point word 1 at the new side record and drop one count of what word 1 named before.

Step 3 is also **copy-on-write of a shared side.**
- A rebuild shares its source's side record, because `copy` copies word 1 and holds it (read: `#copyCells`).
- A write to either record then writes a side record of its own, and the other record keeps the shared one.
- `#sidesNaming` already copies a built side record this way for the `sides` field (read). How it meets row fields is not built. It would write a new side record under them and a new one with row fields over it.

A write to a read record's side also sets its `WRITTEN_*` flag, or its site key's written bit, and `EDITED` (see "Written sides of a read"). JavaScript writes a read record's word 1 through its read chunk's view, which is writable (read: `#readChunk`). Whether anything else forbids that is not checked.

**A rebuild.**
- **Its own sides** are shared through word 1, with no work (read: `copy`).
- **Header codes:** today `draft` writes a fresh header (read), and the store's carry restores the codes. Under (B) the copy also takes the code bits of the source's header, in one masked OR (not built).
- **The inner rule** stays in JavaScript, where it is (read: `utils.ts` `rebuilt`). When the rebuild holds a child and the shared side record has an `INNER` row:
  - a comment among its cells is refused, as today;
  - a row of layout alone is dropped through step 3, by a side record with no `INNER`.
- **Sites at patched words:** the shared `SITES` still names sites at the words the edit replaced. When the edit patches a word that has a site entry, the rebuild writes a side record without those entries, as the skip in `copy_sites` does today (read).
- **A list's unit sides** stay realigned in JavaScript (read: `realignedUnits`). JavaScript reads the source's `SITES` and writes the rebuild's side record with the realigned table. The deferral for a read source (read: `carryUnitSides`) goes, since nothing crosses.

**What hydrate writes.** Today `place_extras` runs after `ReadWriter::finish`, through the built chunks, into the store's map (read: `read_records`). The proposal runs it before `finish`, through the read writer:
1. Sort the placements (`Placed` and `apart`) by holder, then site, then side.
2. For each holder, write each row's run.
3. Write one side record with row fields that names the holder's old side record as `NEXT`, and point word 1 at it.

This fits the place-and-claim order. The writer places each entry with a count of one, claimed by the one entry that names it (read: `ReadWriter::alloc`):
- a run is claimed by the side record with row fields;
- that side record is claimed by word 1;
- the old side record is claimed by `NEXT`, which takes over word 1's claim with no count changed.

A refused read gives these entries back with the rest of its spans (read: `abandon`). Today a failed `place_extras` releases the root after `finish` (read). None of this is built or timed.

An alternative writes the rows as fields of each record's own side record, with no side record over it. Each record's side record would then be written at its parent's finish, when the parent's walk has placed its sides. That saves 2 words per record with placed sides. It changes the walk's order, though, and keeps each child's side record in memory until its parent closes (not checked).

**The cost to parse.** Parse plus whole-tree read must stay at or below 1, arena over object.

What hydrate writes for each record with placed sides:
- **A run for each placed side:** `1 + entries` words, so 2 for one comment.
- **One side record with row fields:** a mask word, `NEXT`, one word per own side, and `1 + 2n` for sites.
- **Totals:** one leading comment on a record is 5 words (20 bytes); one comment on a unit or leaf site is 7.

Today, for each placed side, `place_extras` inserts a `Vec<CompactEntry>` (8 bytes per entry, on the heap) into a `BTreeMap` under the store's write lock (read). `row_bytes` counts the key, the value and the heap; the map's node overhead is extra. Neither is measured per row here.

| | today | (B) |
|---|---|---|
| per placed side | a heap allocation and an ordered insert | a run written at the chunk's end |
| per record with placed sides | — | one side record written at the chunk's end, and word 1 patched |
| allocation | one `Vec` per side, plus map nodes | none, past the chunk's growth |

The (B) column is not checked. Every native read of those records' side records, in render and in deep read, also takes one more step through `NEXT` (not checked).

The read's words in chunks rise by these words, since today the map holds them outside the chunks. The deep-read word pins (`deep_read_words`) move by that amount, a planned trade that is reported with numbers when built.

The paired-run rows that judge it are in the corpus table, for each of the five grammars: `parse`, `whole-tree read` and `pipeline`.
- `feature-arena/feature` (cross-storage: the feature tree in arena storage against itself in object storage) carries the arena-over-object bar of 1 (the user, 2026-12-13: "Direct row replaces both").
- `feature-arena/base-arena` is read against the arena null pair, `master-arena/base-arena`.

**Every read record with placed sides gets a side record.**
- Today a record finished with an open run always gets one, since its side record names its node and source (read: `finish` in `hydrate.rs`).
- A record finished without an open run gets one only when its side record isn't empty (read).
- Under the proposal, every record with placed sides gets a side record with row fields. One with no `NEXT` stands alone (not built).

**Written sides of a read, and `edited_within`.** Today the store marks each side a write gave a read node (read):
- `written(spans)` ranges over the marks for `edited_within`;
- `seated` reads a marked side as written.

With no map, `seated` reads the `WRITTEN_*` flags and the site key's written bit. `edited_within` asks whether a write lies under a node. Three ways were weighed:

1. **`EDITED` on each ancestor, with `parent` moved.** Recommended.
   - `parent` moves ahead of the list settings in the read record's side record. It then follows `at`, `edges`, `span` and `sides`, the fields JavaScript already finds through exported constants (read: `sideBeforeDelimiter`). Built records hold no `parent`, so their side records keep their words.
   - A write sets `EDITED` on the side record of the record it writes under, then on each ancestor in turn through `parent`. A write to `R`'s leading or trailing side starts at `R`'s parent; a write to `R`'s inner side or to a site in it starts at `R`.
   - The walk stops at the first record already marked, since every ancestor above it is marked too. Marks are never cleared, as today's are not (read: `mark`).
   - **Cost:** O(depth) for the first write under a path, and about 4 loads per level. Later writes stop early. A call costs one bit for a record.
   - **For a read row**, a node with no record in its holder's run, native reads the holder's written site keys and the `EDITED` bits of the records in the row's range of the run. It does so only when the holder has `EDITED`, at a cost of O(entries of the row).
   - **Constants JavaScript needs:** `SIDE_FIELD_PARENT` alone.
   - **Format change:** the read side record's fields are reordered in `SideRecord::fields` and `read_into`. The number of words is unchanged (read), so the deep-read word pins hold (not checked).
2. **`EDITED` on each ancestor, with `parent` where it is.** Dropped. Finding `parent` needs `flanks` and `slots`, which vary in length, so this brings the side record's layout back into JavaScript through four constants.
3. **The written record marked alone, and a walk per call.** A write sets only its own record's marks. `edited_within(node)` reads the marks of the records under the node.
   - **"One range of the read's records" does not hold.** In the writer's order the node's records are one segment: a record is drafted as the walk enters it (`open_record`) and its side record is written at its `finish` (read). In addresses, though, they are not one range:
     - The writer opens a new chunk at any free number, a lower or an in-between one included (read: tests `a_read_on_a_reused_lower_number_starts_a_span_there`, `a_chunk_numbered_between_two_of_a_read_s_chunks_parts_its_spans`).
     - An entry wider than a chunk takes a chunk of its own while the open chunk stays open, and the open span is extended past it. So the spans don't keep the writer's order (read: `ReadWriter::note`). Long lists are such entries.
     - Even within one range, the words don't say which entries are records. A range holds records, side records, runs and link records, and the count table marks only where each entry starts (read: `CountTable::place`, a bit per word).
   - **What remains is a walk** of the node's subtree through its cells and runs: O(records under the node) per call. Done once per render, it covers the rendered root's subtree.
   - **Cost:** a write costs O(1), and JavaScript needs no constant beyond the row fields. A render of an edited read pays O(records in the read), where today it pays O(written sides × log n) and renders each untouched child as a slice. The time is not checked; at 100,000 records it is one load of word 1 and one of the mask per record.

**Dead rows.** A replaced run or side record is dropped, and its words wait until their chunk holds nothing live (read: the arena bump-allocates and frees a chunk at zero live).
- They pin no chunk: a chunk holding only dead words is freed.
- They take room in chunks that other live entries hold.
- Each rewrite leaves the old run (1 + entries words) dead and, when a new side record is written, the old one too.

How much that adds on a long-lived record is not checked. Once (B) is built, a probe measures it: 1,000 `$trivia` writes to one record's leading side, with `builtMemory()` read before and after, in both storages.

**The unplaced leaf, option (a).** A leaf's own sides stay on the leaf until it is placed. They hold a count of each record and leaf entry they name, through the count tables (read: `#park`, `#unpark`). When the leaf is placed, JavaScript writes them as rows in the holder's `SITES` and moves the counts to the runs (not built).

**After, per count row.**

| # | after |
|---|---|
| 1–4, 11 | gone: no side bits, caches or held trees; a side is read from the record's side record |
| 5 | the deferral of the unit-side carry goes; whether other work still uses `defer` is not checked |
| 6 | option (a) |
| 7 | stays: `copy` shares word 1, so the side record and its rows come along |
| 8 | `#copySites` and `copyBuiltSites` go; a rebuild writes a side record without the sites at patched words |
| 9 | the placement list stays as addresses; a leaf's side read and write go through each holder's `SITES` |
| 10, 19 | stay; `#sidesNaming`, `sideWordsAt` and `sideOf` follow `NEXT` |
| 12 | the inner rule stays; reading `writtenSides` and writing them back go, since the side record is shared |
| 13, 15 | a `$trivia` write writes runs and a side record with row fields, as above |
| 14 | realignment stays in JavaScript; the realigned table is written in the rebuild's side record |
| 16, 17 | a read decodes the codes and rows; a rebuilt record with no row reads its source's, as today |
| 18 | the addon rows below |

**Addon rows.** These are arena storage's; object storage's stay as they are.

| change | rows |
|---|---|
| removed (12) | `builtTriviaSide`, `writeBuiltTriviaSide`, `builtUnitSides`, `writeBuiltUnitSides`, `builtLeafSide`, `writeBuiltLeafSide`, `copyBuiltSites`, `readTriviaSide`, `writeReadTriviaSide`, `readUnitSides`, `readSides`, `renderBuiltSides` |
| added | none |
| unchanged | `renderBuilt`, `releaseBuilt`, `readEditedWithin` (it reads the marks natively) |
| removed beyond the 12 | `readText` (`BuiltArena.readText` reads the source entry's bytes through the view of its sources chunk) and `readSources` (`BuiltArena.sourceOf` reads the record's side record) |
| changed | `readWords` also answers a chunk a read took for its sources, as `{ bytes, meta }` |

**The reads left, sorted.** A native reader moves to JavaScript when JavaScript already reads the same fact, or when it costs a crossing on a timed product path. That JavaScript could read the fact from the views is not reason enough.
- **Move, in this step's parts:** `readTriviaSide`, `readSides`, `readUnitSides`, and `renderBuiltSides`, whose sides JavaScript then reads (a read node's sides); `writeBuiltTriviaSide`, `writeBuiltUnitSides`, `writeBuiltLeafSide` and `copyBuiltSites` (the built writes); `writeReadTriviaSide` (a read node's writes).
- **Stay native:** `readSlotLayouts`, `readSlotSeparator` and `readStoredLayout`: the tools alone call them, JavaScript has no reader of the fact, and no product path crosses for it. Their fallback is the resolved options' separator, and a resolver of the options in JavaScript would be a second derivation of the engine's one. `readSnapshotLayouts`, `readDescendants` and `readPlanHolds` stay too: each is the one algorithm both storages run, and it moves only if it moves for both.
- **Only with numbers:** `readIsEmpty`, if a read node's write path calls it and that path's profile shows it.
- **Not reads of a view:** `readRenderAt`, `builtMemory`, `parseRecords`, the view and count functions, `backerParity`, and object storage's tree functions.

**Exported constants**, added with the first choice for `edited_within`:
- **row fields:** `SIDE_FIELD_LEADING`, `SIDE_FIELD_TRAILING`, `SIDE_FIELD_INNER`, `SIDE_FIELD_SITES`, `SIDE_WORDS_SITE`, `SIDE_FIELD_NEXT`;
- **marks:** `SIDE_FIELD_WRITTEN_LEADING`, `SIDE_FIELD_WRITTEN_TRAILING`, `SIDE_FIELD_WRITTEN_INNER`, `SIDE_FIELD_EDITED`, `SITE_SIDE_BITS`, `SITE_WRITTEN`;
- **the walk to the ancestors:** `SIDE_FIELD_PARENT`;
- **header codes:** `LAYOUT_CODE_BITS`, `LAYOUT_LEADING_CODES`, `LAYOUT_TRAILING_CODES`;
- **each layout code's gap kind:** seven per grammar, as constants or read once when the engine is made. Which of the two the addon allows is not checked.

**What goes natively.**
- `TriviaStore`'s map of built places, and every method over it:
  - the reads: `side`, `sides` and `units`;
  - the writes: `write_units`, `copy_sites`, `write_side`, `write_kept`, `write_held_side`, and the map write in `write_placed`;
  - the marks and release: `written`, `edited`, and the release's `drop_record`.
- A parsed tree's own rows, object storage's, stay (read: `ParsedTree::sides`).
- `TriviaStore::carry_sides` (`b3b129cf1`) goes too. A rebuild shares its source's side record through word 1, so there is nothing to carry, and nothing builds on it. Its uncommitted JavaScript test is dropped, not committed.
- `Place::RootLeaf` is not counted here. It holds a lone built leaf's sides for that leaf's render, which goes through its own addon row with the sides as wire (read). Whether it changes is not checked.

**Crossings per edit, then per render of the edit.** The "today" column was probed at `8c1dc6469` by counting every addon call. The (B) column is the design, not checked.

| edit | today | (B) |
|---|---|---|
| built, plain | 0, then 1 | 0, then 1 |
| built, many names | 0, then 1 | 0, then 1 |
| built, commented | 2, then 1 | **0**, then 1 |
| read root `fn x() {}` | 1, then 2 | **0**, then **1** |
| the same, rendered first | 0, then 2 | 0, then **1** |
| read root with a unit side | 1, then 2 | **0**, then **1** |
| a `$trivia` write or read | 1 | **0** |

**For the maintainer.**
1. **Where row fields live.**
   - Recommended: in a side record of their own over the record's side record, so a write never copies the record's side record.
   - Or: as fields of the record's own side record. A write then copies it, and for a read record JavaScript would need its whole layout and its counts.
2. **What hydrate writes.**
   - Recommended: side records with row fields, written before `finish` through the read writer.
   - Or: each record's side record written a level later, holding its rows, with no side record over it.
3. **How a read knows a write lies under a node.**
   - Recommended: `EDITED` on each ancestor, with `parent` moved ahead of the list settings.
   - Or: the written record marked alone, and a walk of the node's subtree per render.
4. **A written side's header codes.**
   - Recommended: the write clears them and holds the whole side as its row.
   - Or: JavaScript splits gaps into codes, which repeats native's rule.
5. **Out of scope, as the spec recommends:** object storage's tree functions, and the `sides` field.

**Release.** Measured locally at `8c1dc6469`, per root, which is the root and its edit (two handles):
- plain: 0.08 µs in JavaScript (count drop, queue, handle checks) and 0.16 µs in the native flush;
- commented: 0.13 µs and 0.54 µs.

On the arm runner the totals are 0.38 µs plain and 0.97 µs commented per root. Their split there is not measured; at the local ratio it would be about 0.13 and 0.25 plain. The boundary changes neither part: release reads no side map in JavaScript (`#sweep` clears them per freed chunk, not per root), and the flush's side work, dropping a record's rows, is already native.

#### History

Step 2a: the maintainer chose placement (B), side rows in the arena's chunks, and approved its format, written below. Built so far: the side record of rows (`c43739090`); then a written side lives in its record's side record of rows, with the store's map, `carry_sides`, the inside site and the release's side callback gone, and JavaScript reading a record's own side record past its rows through `NEXT` (`5d27fbb38`); then a read writes the sides it placed before it finishes, through its own writer, each record's in one side record of rows. Both storages' validation rows match the last gate; a read's words grow by about 5 for each kept leading comment. What remains of (B): JavaScript writing built records' rows, the replaced-range list, and removing the 12 side addon functions and `readEditedWithin`. Step 2 in progress on `perf/arena-built-edit` (from master `f793d21c4`, master merged at `5b3b1f619`). Built red then green, each test counting what it removes: a release skips the side rows while the store holds none (`bcf373d2d`); a handle is told from another object by one load, its own key asked only when the load matches (`e4b2f195f`); a rebuild resolves its source's built record and its source identity once each (`536138d72`, `373335a2a`); a release walks with one set of buffers (`f7e1dea54`); and a built release is refused at once and crosses to native in one call per batch, as the maintainer ruled, with a reused leaf text crossing the waiting releases first (`e6fa5a5e6`), and an engine's dispose crossing what waits and throwing its refusal (`50298cf21`). On paired run 45891775946 (Neoverse-N2, `e6fa5a5e6` against master `f793d21c4`), edit plus release, arena over object: 1.24–1.28 plain, 1.64–1.71 many names, 3.26–3.29 commented; against master's arena 0.66–0.88. Four rows were above master with their whole range, three of them object storage; paired run 45900422392 at `8c1dc6469` repeats them. Addon and engine rows so far: `releaseBuilt(engine, batch: Float64Array)` in place of `releaseBuilt(engine, address, held, owned)`; the new `HELD_DROPPED`; `NativeEngineLike.releaseBuilt(address, held)` and `crossReleases()`; `BuiltRecords.release(at, held)` and `cross()`. Step 2a lists (B)'s rows. Per root, local macOS arm, edit plus release, arena over object: plain 2.2 to 1.44, many names 2.5 to 1.68, commented 4.9 to 4.17; arena release 0.77 to 0.22 µs, its crossing included. On paired run 45878576050 (Neoverse-N2, `6e75d89be` against master `f793d21c4`), before the buffers and the batch: 1.49–1.66 plain, 2.07–2.19 many names, 3.30–3.63 with a comment on each root, and no row worse than master; paired run 45891775946 measures `e6fa5a5e6`. Two rows stay open: the 2000-distinct build and pipeline, arena against master's arena, at 1.05–1.07 build and 1.07–1.17 pipeline. On the build row, the object null pair (master over base) spreads as wide. On the pipeline row it stays at or below 1.001. So the paired run gains an arena null column, master-arena over base-arena. It is built as its own commit (`4e2f2e98f`) and goes up with the next code push; a run with it settles both rows. What remains: (B) once approved; interning each new name in `BuiltArena.entry`; then, only if a paired run still shows edit above object, folding the generated setter's two `liveAt` calls. Arena storage is the performance path, so an arena row above object storage's is a defect, and a row still above 1 when a PR lands continues in the next PR as work. Render, arena over object, is 0.49–0.56. Step C, JavaScript reading and writing the side lists, is under way in parts: a built record's own sides (`52ef851a8`); its unit and leaf sites (`829d0af21`); a read record's `source` moved right after its sides (`f13faf207`); a read's text and source entry read through a view of its sources chunk (`a416bf7d6`), which removes `readText` and `readSources` as well; and a read node's sides and unit sides read in JavaScript from its record, its side record of rows and its read's list of replaced ranges (`BuiltArena.readSide`, `readUnitSides`), which removes `readTriviaSide`, `readSides`, `readUnitSides` and `renderBuiltSides`, the arena's per-node side caches and `Engine::built_trivia_side`. Then a built record's side writes: its own sides, its leaf and unit sites and a rebuild's copy of its sites are written in JavaScript into the arena's chunks (`BuiltArena.writeSide`, `writeLeafSide`, `writeUnitSides`), with no native call, which removes `writeBuiltTriviaSide`, `writeBuiltUnitSides`, `writeBuiltLeafSide` and `copyBuiltSites`. The write rules native still runs, for the sides a parse places and the records it writes itself, are pinned with JavaScript's to one fixture both suites read (`arena/side-writes.json`). Then a read node's side writes: a side of a parsed node is written in JavaScript as a range of its read's list of replaced ranges, the list and its rows in builder chunks JavaScript opens and the list's cell written into the source side record, with a unit's span the one native answer it asks for (`readUnitSpan`) (`6d7a30c36`), which removes `writeReadTriviaSide`; and a lone built leaf's sides are kept by JavaScript for its render, while the native writer refuses to open a builder chunk on an arena whose builder chunks JavaScript opens, as the addon's engine's are (`198339731`). So every chunk a side is written in is one JavaScript opened, and a side written with text before any build opened a string chunk reads back. Before the native reads went, the JavaScript ones answered what they answered for every read node of all five corpora, before and after 7,253 side writes (111,554 sides and unit sides compared, none differing), and three sides of a node read in JavaScript in 298 to 354 ns against 953 to 969 ns for the one crossing. The probe that proved the `source` move only reorders words, an unordered hash of each chunk's words in `deep_read_words`, is a candidate to promote into that test. Writing a side again: a read's node held every earlier write's entries (1,000 writes of a comment to one `let`'s leading side left 1,000 live entries), fixed in `6197283de`. Both storages now hold only the last write. A side written again then still placed its row, and a read's list of replaced ranges, anew: a read writes into its read's chunks, which live as long as the read, so one `let`'s leading side written one comment 5,000 times grew from 98,496 chunk bytes to 174,792. Now one rule covers every rewritten span (the side record of rows, its row runs, a read's list and its row, the unit sides `write_units` rewrites): when one count holds the span, its holder is the only one to name it, and the new words are no more than its stored length, they are written over it, so the same side written again holds the bytes its first write took. The cost left is a side written shorter then longer: the shorter write stores its shorter length, and the longer one places one new span of its own length (one word plus a word an entry for a row, one word plus four an entry for a read's list) and releases the old, whose words are not reused until their chunk frees; a read's chunks free with the read. A span something else holds still copies on write. The JavaScript heap does not grow without bound: one comment of distinct text written to one side, rust, arena storage, rises 317 to 350 KB from 1,000 to 5,000 writes and 170 to 225 KB more to 20,000, then holds within 24 KB to 50,000, the chunk bytes holding with it, while object storage stays within 35 KB. The intern maps keep each text of a strings chunk not yet freed, the granularity native's bytes already have, so their retention is bounded by about one 16 KB chunk of texts; a count per text entry, which would let a release report a dead text, is dropped: on paired run 46073808758 (Neoverse-N2, `48fe072f8` against master `fe53eca2b`) arena storage is below object storage on every memory row, retained 0.17 (13.56 against 80.54 MiB for 32,000 roots) and each grammar's peak RSS 0.55 to 0.67. That run's built-root edit plus release is still 1.36 to 3.77 times object storage; the commented rows, 3.75 and 3.77, are the built writes' part of Step C, which moves `writeBuiltTriviaSide`, `writeBuiltUnitSides`, `writeBuiltLeafSide` and `copyBuiltSites` to JavaScript and so takes the commented edit's two crossings to none (the crossings table below); a read node's writes, `writeReadTriviaSide`, are the part after it. The same run shows small arena rows above master's arena outside their null comparison (master's arena against the base's, the same runtime): typescript render about 1.04 net, the long list's render 1.038, scm parse 1.025, and scm and regex whole-tree reads 1.025 and 1.020; they are unplanned, so each gets a named cause before the branch lands, from a paired run with the branch's read, render and parse commits as candidates. A read leaf's text in arena storage reads each source decoded once, kept beside its chunk's view and dropped with it, and slices it when the source is ASCII; a read chunk's view is found before the built chunk tables are asked. Locally, macOS arm, five alternating fresh-process rounds, a leaf's `$text` read again: rust 241 to 141 ns, typescript 241 to 195, python 225 to 134, regex 288 to 210, scm 317 to 277, object storage 11 to 33 ns; a non-ASCII source keeps the decode of its span, 170 to 171 ns over a synthetic one (the corpora hold two non-ASCII sources). A read leaf's text reader then keeps its holder's source entry after its first read, still refusing once the holder's chunk is freed, since no edit or side write repoints a read record's source: a leaf's `$text` read again goes, arena ns, rust 143 to 78, typescript 187 to 95, python 127 to 78, regex 176 to 85, scm 218 to 87, against object storage's 11 to 32; reading each leaf once is unchanged, its first read finding the entry. A difference by origin, with no change: python's built node rendered on its own ends with the line break its block's last line leaves (`if e:\n    f\n`), where a parsed one ends at its span (`if e:\n    f`); it is whitespace only and its reparse is the same. The census of origin in names is applied: a name that holds or serves both origins says "arena" (`Arena`, `ArenaRecords`, `isArenaNode`, `RecordEntry`), a reader answers both origins and decides from the record (`readSide`, `readUnitSides`), and a name serving one origin alone keeps it as "built" or "parsed" (`ParsedChunk`, `ParsedWriter`, `holdParsedTree`). A storage difference, not probed: `verifyStructure` skips a parsed node in arena storage (`isArenaNode` holds for it) and walks it in object storage. The engine's arena memory read is `arenaMemory` too, in the engine's diagnostics and the addon alike; the paired-refs workers ask a ref for `arenaMemory` and fall back to `builtMemory`, its name on a ref built before the rename, and the fallback comes out once the merge base of the paired runs includes the rename. The parsed long list's edit, feature against master on paired run 46275776854 (Neoverse-N2, `29e5f1e32` against master `fc35dceea`), is an accepted trade (the user, 2026-11-29). After the construction batches it is ×1.05 on per-process floors (7.68 against 7.29 ms) and ×1.22 as the paired median, whose range, 0.76 to 1.56, is wide. Alone in its own process it is ×0.85 on floors (7.34 against 8.60 ms) and ×0.90 as the paired median. The arena memory before its parse (92,688 chunk bytes after the batches and 4,776 alone, none live), the heap and the GCs during the edit are the same on both sides. Master's edit gets 15% faster after the batches, and from `94265d4a0` on the edit does not get that gain. That the batches warm up code the list edit shares is a hypothesis, not tested. The built-root render is above master on that run (×1.04 to ×1.075 on the uncommented rows), and it executes more instructions, counted where machine load does not change the count (macOS arm, release addons built in this worktree, `node --single-threaded`, instructions retired by 8000 roots built forty times with and without their render, five processes each): master 47,195 per root (47,035 to 47,354), the branch before the fix 47,760 (47,438 to 48,190). The rise is spread over the commits that put side rows and replaced ranges in the render path, not one step. A side read now borrows its record's rows and overlays them only when its read's list names one (`176a4671e`), 47,572 (47,406 to 47,671); its commit message's "about 700 instructions per root off 48,280" compared against a count of ten renders per process and is wrong, the like-for-like saving is about 190. What the profile named of the rest: `admit`, which runs on every render of a built root, read and dropped a whole side record for every record under it. It now keeps one side record for its walk and reads each record's into it, the same walk with the same refusals and none of the allocation (`eafca106e`): 47,101 per root (46,713 to 47,536), inside master's range. Left as a note: the addon's engine handle, a napi `External`, is checked through a SipHash table on every call, about 150 instructions per render. That gate's suite exited 1 with no test failing: 11 files went unreported, with no message from the runner, and all 11 pass alone (78 tests). Master merged in at `a928b090b`: the typescript deep-read golden moves from master's 29202 words (hash 4_861_319_303_437_670_113) to 29203 (5_826_294_172_566_188_407), checked word for word against master's stored words. Each parsed record's `source` word sits right after its sides: 1,096 records move it two words earlier (over parent and node), 348 three (over parent, node and the alias word), and the root, which has no parent, one. The source side record holds its list of replaced ranges, its mask gaining `REPLACED` and one word, the empty list. One word naming an address past that word reads one higher. The merge's message gives the first two counts as 1,095 and 349; 1,096 and 348 are right. Open, as work (the user, 2026-11-30, "Measure, then fix"): a read leaf's `$text` read again is still 2.7 to 8 times object storage's, and a non-ASCII source decodes its span on every read (about 170 to 417 ns). The paired run gains a leaf-text reread row, the record view's per-call work is profiled, and the reread is fixed until arena storage is no slower than object storage, the non-ASCII decode in the same pass. The shape (the user, 2026-11-30, "Project once in JS"): UTF-8 stays the stored unit, so Rust, the arena, native render and native file reads are unchanged and `$span` counts bytes. JavaScript keeps one UTF-16 text per source, the caller's own string when the parse was given one and otherwise decoded once, with a byte-to-index table built in the same pass for a non-ASCII source, so every `$text` read is a slice. That table is the one byte-to-index path; `sourceSpans` uses it rather than re-scanning a prefix per call.

### Task 7: The measurements

Run on Task 6's branch before its PR is opened. Tasks 2–5 carry the standard CI runs on their own PRs.

- [ ] **Step 1: CI.** Run the paired-refs benchmark and the `oxc-reference` mode against the merge base, in both storages. Report:
  - parse, deep read, and the three render cases;
  - retained memory on matter.js and next.js;
  - each against the ×1.10 bar.
  Anything over the bar is reported before the PR, with its cause.
- [x] **Step 2: Open Task 6's PR to master.** The body carries the table and checks the spec's memory claim against it. Merge waits for the user's word. Opened as #1227.

**A tree parsed and held unread costs less in arena storage than in object storage.** Resident memory per tree, measured at `b12c587b8`: one process per storage and grammar, 200 trees of one file kept unread, the difference after a forced collection, two rounds.

| grammar, file | object storage | arena storage | arena ÷ object |
| --- | --- | --- | --- |
| rust, `engine.rs` (24,766 B) | 581,798 / 581,143 | 217,744 / 236,012 | 0.37–0.41 |
| python, `_pylong.py` (28,356 B) | 590,808 / 591,628 | 213,320 / 215,368 | 0.36 |
| typescript, `query.ts` (27,652 B) | 1,312,690 / 1,304,743 | 443,597 / 442,778 | 0.34 |

An earlier comparison of each storage's own counter read the other way, 7–14 times object storage, and was ruled a planned trade-off the same day. Object storage's counter (`treeMemory().counted`, from `ParsedTree::native_bytes`) leaves tree-sitter's tree out, so that comparison set arena's whole footprint against a fraction of object storage's. The ruling had no gap to rule on. A paired-run row for a tree parsed and held unread checks the ratio from now on; it is reported, not gated.

### Task 7b: How a caller bounds what it keeps, specified before more is built on it

**Status:** added 2026-11-21, after #1227 lands and before Task 9. Step 1's spec is written by brainstorm and goes to the maintainer as options with examples before any code. On 2026-12-01 the maintainer first put it in one PR with the wrapper work ("Both, this PR"), then took it back out once a parsed node became the same view as a built one (`specs/2026-12-01-one-view-per-kind-design.md`): "The scope problem isn't an issue for built nodes so after the fix, it shouldn't be a problem for parsed". Answers already given, 2026-12-01:
  - Keeping a parsed child keeps it as a built child is kept: `keep` takes a count on its record, so it and its subtree outlive its root's release ("Keep it like a built child"). This replaces the same day's refusal.
  - The scope's type is `Scope`, not `CommitScope`, and the arena's internal `commit()` is `scope()`. "Commit" means only committing edit drafts.
  - The scope's form (`keep`, a returned value, or no scope) is still open.
  - The `scope` JSDoc still says "Parsed trees are left alone", which "Close it" made false.
- `engine.commit()` and its `keep` came in with #924 on 2026-11-02 (`bff4a3ced`). The maintainer had ruled on 2026-11-01 that the commit scope ships with #924, that explicit release stays the contract, and that the scope is specified first. No spec followed. #1227 extends the scope to parses, as ruled 2026-11-21 ("Close it"), and the maintainer doubts `keep` itself: "I don't know if I even like keep".
- The node API spec of that time, since replaced, gave `engine.commit(...drafts)` and `$commit()` another meaning: committing edit drafts into a new tree version. The two uses share one name.
- A tree that's never released keeps its records until the engine is disposed, built or parsed, under the explicit-release contract; Step 1 is how a caller bounds them. The views read from it are no longer this task's: under `specs/2026-12-01-one-view-per-kind-design.md` nothing engine-wide holds a view, parsed or built.
- Object storage's dispose drops the tree's wrapper registry and cuts nothing (the maintainer, 2026-12-01: "No cut; reads keep working"). There a `$with` copy holds its source's child wrappers themselves, so cutting them at the source's dispose would break a copy that outlives its source. Reads after an object dispose keep working; arena's refuse.

- [ ] **Step 1: The spec, before code.**
  - How a caller bounds the lifetime of what it parses and builds: explicit release, `using` and dispose, a scope, or some other form, with an example of each.
  - What a scope does with a parse's child view, which was left unruled 2026-11-21.
  - One meaning for "commit".
  - Proposed to the maintainer as options with examples. Nothing in Tasks 9–13 depends on the answer, since they change who owns memory, not which records are live.
- [ ] **Step 2: Re-read Tasks 9–13 against #1227 as merged.** Task 6's "always from itself" addressing is still being built as this task is written. Correct any line it leaves stale, as Tasks 11 and 12 were corrected on 2026-11-21.

### Task 8: The lock-free census

**Status:** merged as #1174 (3e825bf8f), 2026-11-10.

A ratchet that every later task lowers. Each of Tasks 9–12 starts by lowering its files' ceilings, so its first test fails.

**Files:**
- Create: `rust/crates/semmetree-core/tests/lock_free_census.rs`.

**Interfaces:**
- Produces: `const CEILINGS: &[(&str, u32)]`. This holds each `src/` file's count of uses of `Mutex`, `RwLock`, `OnceLock`, `LazyLock`, `Arc`, `Weak`, `Rc`, `RefCell` and `std::sync::atomic`, keyed by its path under `rust/crates/semmetree-core/src/`. It lists every file whose count isn't 0.

- [x] **Step 1: Write `lock_free_census_matches_its_ceilings`.** It scans `src/**/*.rs`, skipping comments, `#[cfg(test)]` modules and string literals, and compares each file's count with its ceiling.
  - A file over its ceiling fails, naming the file, its count and the uses found.
  - A file under its ceiling also fails, asking for the ceiling to be lowered. The ceiling equals the count; it never exceeds it.
  - A file missing from `CEILINGS` has a ceiling of 0.
- [x] **Step 2:** Fill in `CEILINGS` from the run at the task's base. Run `cargo test -p semmetree-core --test lock_free_census`. It passes.
- [x] **Step 3: Commit:** `test(core): a census of locks, atomics and shared owners, ratcheted per file`.

### Task 9: The engine owns its state; one borrow per call

**Files:**
- Modify: `napi_engine.rs`. `napi_engine!`'s `EngineCell` goes from `Rc<RefCell<Engine<G>>>` to a `RefCell<Engine<G>>` the napi class owns. Every holder of an `Rc` clone today takes the engine per call instead. Any holder that can't is listed in the PR for the maintainer.
- Modify: `engine.rs` (`Engine`).
- Test: `rust/crates/semmetree-core/tests/engine_borrow.rs`.

**Interfaces:**
- Produces:
  - `pub fn engine_mut<'a, G: EngineGrammar>(cell: &'a std::cell::RefCell<Engine<G>>, operation: &'static str) -> napi::Result<std::cell::RefMut<'a, Engine<G>>>`, which every `#[napi]` method calls once;
  - the refusal message: `semmetree: {operation} was called while this engine is already in a call`.

- [ ] **Step 1: Lower `napi_engine.rs`'s ceiling by the `Rc` uses it removes.** Write `a_second_borrow_of_an_engine_in_one_call_is_refused_by_name`: it holds `engine_mut(&cell, "render")` and asserts `engine_mut(&cell, "parse")` errs with `semmetree: parse was called while this engine is already in a call`.
- [ ] **Step 2:** Run `cargo test -p semmetree-core --test engine_borrow --test lock_free_census`. Both fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the three-way verification** in both storages, then the census. Both pass.
- [ ] **Step 5: Commit:** `refactor(core): the engine is owned by its object and borrowed once per call`.

### Task 10: Work counters belong to the call, and `kids` fills the caller's buffer

**Files:**
- Modify: `layout.rs`. `LayoutWorkCounter` and its nine atomics, plus Task 5's `tree_reads`, become `LayoutWork`, a plain record.
- Modify: `nodes.rs`. `Nodes::kids` stops returning `Arc<[Kid]>`. `TreeNodes`, `RecordNodes`, `nodes::walk`, `engine.rs`'s `descendants`/`advance`, and `Placer::kids` in `trivia_table/place.rs` follow.
- Test: `rust/crates/semmetree-parity-tests/tests/arena_from_records.rs`.

**Interfaces:**
- Produces:
  - `#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)] pub struct LayoutWork { pub region_nodes: u64, pub sibling_items: u64, pub region_fallbacks: u64, pub cursor_climbs: u64, pub sibling_steps: u64, pub root_descents: u64, pub depth_nodes: u64, pub record_nodes: u64, pub gap_items: u64, pub tree_reads: u64, pub kids_listed: u64 }`. It's owned by the call and incremented through `&mut`. The napi `layoutWork` result reports the last call's record.
  - `fn kids(&mut self, index: NodeIndex, out: &mut Vec<Kid>)` on `Nodes`. It clears `out`, then fills it in child order. A walk keeps one reusable `Vec<Kid>` per depth.

- [ ] **Step 1: Lower the ceilings of `layout.rs`, `nodes.rs` and `engine.rs`.** Write two tests:
  - `each_call_reports_only_its_own_layout_work`: it renders one arena tree twice, and the second call's `LayoutWork` equals the first's rather than their sum.
  - `a_first_render_lists_kids_within_its_ceiling`: `LayoutWork` gains `kids_listed`, and on a first arena render of a statement list it stays within a pinned ceiling per visible node, in the descent-ceiling style.
  - A child list that carries a field id nobody reads drops it here, the field-id cost #1137's diagnosis measured.
- [ ] **Step 2:** Run it and the census. Both fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the three-way verification,** backer parity on both corpora, the descent-ceiling tests (unchanged) and the census.
- [ ] **Step 5: Commit:** `refactor(core): layout work is the call's record, and kids fill the caller's buffer`.

### Task 11: The placement and the trivia store are plain data

Since Task 6c, `trivia_table/place.rs` is object storage's alone. Arena storage places comments and ERRORs at parse and has no placer (the maintainer, 2026-11-20: "Keep object's"). This task changes object storage's placement and the trivia store, and nothing in arena storage's read.

**Files:**
- Modify: `trivia_table/place.rs`.
  - `Placement` loses `Mutex<State>`, `OnceLock<Published>`, `AtomicBool` and the `AtomicU32` published slots.
  - `Chunks` loses its `OnceLock`s.
  - `Arc<Shape>`, `Arc<Sim>`, `Arc<Plan>` and `Arc<[Kid]>` become values the placement owns, named by index.
- Modify: `trivia_store.rs`.
  - The per-tree parts follow the same rule: sides and edit walks.
  - For each per-engine part (built chunks, buffers), the PR lists whether it is confined to one JavaScript thread. A confined part becomes plain. One shared across threads stays as it is and is named for the maintainer.
- Modify: `engine.rs` and `napi_engine.rs`. Object storage's live-tree table is its one coarse holder.
  - A render borrows the live trees mutably for the call. That's engine-api's note: `ReadTrees` holds each tree's borrow for the call, with references bound to it.
  - Object storage's locks stay outside the shared types.
- Test: `rust/crates/semmetree-core/tests/placement_plain.rs`.

**Interfaces:**
- Produces:
  - `Placement::place(&mut self, …)` places sides, and `Placement::side(&self, …)` reads published sides. Neither takes a lock.
  - `struct ShapeId(u32)` and `struct PlanId(u32)` name owned shapes and plans.

- [ ] **Step 1: Lower the ceilings of `trivia_table/place.rs` and `trivia_store.rs`.** Write `a_tree_places_its_sides_through_one_mutable_borrow`. It places every side of a matter.js file through `&mut Placement` and asserts the published sides equal `master`'s, read from the corpus golden.
- [ ] **Step 2:** Run it and the census. Both fail.
- [ ] **Step 3: Implement.** `a_change_to_the_live_trees_while_a_read_holds_them_is_refused_as_an_error` (`engine.rs`) stays green.
- [ ] **Step 4: Run the three-way verification** in both storages, the byte-identical corpus render in arena storage, and the census.
- [ ] **Step 5: Commit:** `refactor(core): placement and the trivia store hold plain data under one borrow`.

### Task 12: Arena state is plain, and chunk memory has one owner

Two kinds of counting are involved, and this task touches only the second.
- **Which records are live:** the one-byte count every arena record carries in its chunk's meta. Parsed and built records follow one rule (Task 6d; the maintainer, 2026-11-21: "One solution: count both"), and this task doesn't change it.
- **Who frees a chunk's memory once nothing in it is live:** today that's shared between native code and the JavaScript buffer's finalizer (`release_share`). This task gives it to the engine alone, and removes Rust's `Arc`, `Rc` and lock counts from arena state.

**Files:**
- Modify: `engine.rs`, `arena.rs`, `arena/*.rs` and `napi_engine.rs`.
  - Arena storage's records, slots, items and gaps, its arena, lines and depth members: no `Mutex`, `OnceLock` or atomic. Lazily built values are `Option` fields.
  - The hot spot, measured: since a render keeps no table of the nodes it visits, each answer of a render begins with `Records::forget_met`, which locks and empties both `ReadCaches` maps (`slots`, `items`), and every `node_slots` and `routed` read locks one again. On the long list (49,153 items, edited, rendered; macOS, release addon) the lock and unlock samples are about 3% of the arena render, and the answers' starts (`begin_answer`, both tables) about 21%.
  - The trivia store's built chunks (`TriviaStore.built`, an `Arc<RwLock<ArenaChunks>>`): a release writes them through the write guard and a render reads them through the read guard. Once they are plain data reached through the engine's `&mut`, a render can stamp a built record admitted, and admitting a root stops reading each record's side record on every render. The stamp is a second header flag bit (`flag::BITS` 1 to 2: a grammar's kind bits, at most 9, two flags and twelve bits of layout codes take 23 of the header word's 32). `admit` sets it on each record whose own checks pass and, finding it set, skips that record's side record while still decoding its children, which are shared and whose sides can be written after their parent is stamped. JavaScript clears it in `Arena.#writeOver`, the one writer every built record's side storage goes through (`writeSide`, `writeLeafSide`, `writeUnitSides`, `#copySites`), and a rebuilt copy starts with a fresh header. Until then `admit` checks each side record without building it.
  - Task 5's rows `Arc`: the rows are node data the engine owns, and `RecordNodes` borrows them.
  - The source: since Task 6d an arena source is an entry in the string pool, counted once per parsed side record that names it and freed with its string chunk. It is read as `&str` from that entry, and `SourceTable::source_of` returns `Option<&str>`. Object storage's source stays its tree's.
  - Cached `Arc` values (`Record`, `NodeSlots`, `SlotItems`) become owned values that lookups borrow.
- Modify: `arena.rs`, `arena/memory.rs`, `arena/count.rs` and `napi_engine.rs` (`external_view`, `release_share`, `Buffers`).
  - Chunk memory becomes the engine's alone if every path that frees a chunk detaches its views in the same call first. The external buffer's finalizer then frees nothing.
  - The paths that free a chunk since Task 6d: a built word chunk left with no live entry; a read chunk left with no live entry by a parsed root's release; a string chunk whose cells' count reaches zero, the source's included.
  - A path that can't is listed for the maintainer, and that structure stays as it is.
- Test: `rust/crates/semmetree-parity-tests/tests/arena_from_records.rs` and `packages/common/tests/built-chunk-views.test.ts`.

- [ ] **Step 1: Lower the arena files' ceilings.** Write `freeing_a_chunk_detaches_every_view_first`, with one case per path above. Each keeps a JavaScript view of the chunk (a built chunk, a read chunk, a string chunk), releases what frees it (the built node, the parsed root, the last holder of the text), and asserts the view's `byteLength` is 0 and that the engine reports the chunk's bytes as freed.
- [ ] **Step 2:** Run it and the census. The census fails, and the view test passes or fails as the code stands. Record which.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the three-way verification,** the arena corpus render and parity, and the census.
- [ ] **Step 5: Commit:** `refactor(arena): arena state has one owner and no lock`.

### Task 13: The type guard and the measurements

**Files:**
- Create: `rust/crates/semmetree-core/clippy.toml`, with `disallowed-types` listing `std::sync::{Mutex, RwLock, OnceLock, LazyLock, Arc, Weak}`, `std::rc::{Rc, Weak}`, `std::cell::RefCell` and the `std::sync::atomic` types.
- Modify: each remaining site gets `#[allow(clippy::disallowed_types)]`:
  - the process-wide init-once statics;
  - the engine cell;
  - object storage's live-tree table;
  - every structure Tasks 11 and 12 listed.
  `CEILINGS` then equals that allowlist.

- [ ] **Step 1:** Run clippy in the four CI configurations. Every remaining use outside the allowlist fails it. Fix or list each one.
- [ ] **Step 2: CI.** The paired-refs benchmark and `oxc-reference`, against the base this task's branch starts from, in both storages:
  - arena storage: parse, deep read, the three render cases and peak RSS, held to "no regression past noise, except planned trade-offs stated with numbers";
  - object storage: correctness gates only.
- [ ] **Step 3: Commit and open the PR:** `chore(core): semmetree-core denies locks, atomics and shared owners outside its allowlist`. The body carries the measurements and the list of structures left for the maintainer. Merge waits for the user's word.
