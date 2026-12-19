# TextRef rendering and exclusive ownership implementation plan

**Goal** — Give each structural allocation one owner. Preserve the original when returning an independent result through `$with`. Share only text, reuse rendered bytes and release dependencies at their last use.

**Architecture** — JS stages edits sparsely. A changed `$with` publishes the complete surviving receiver once to keep the original usable. Each placement has its own structure, immutable sides and local cache. A live handle can additionally identify an input occurrence. A successful slot replacement releases the displaced binding immediately. The native writer reuses safe spans, publishes complete output synchronously and finishes skipped text relocation and whole-root teardown in bounded turns on the owning thread.

**Stack** — TypeScript, generated grammar packages, Rust, Node-API, Vitest and Cargo. Use the toolchains pinned by the checkout. The baseline requires Node ≥24.12.0 and pins pnpm 10.32.1.

**Design** — Read the [TextRef specification](../specs/2026-12-16-textref-rendered-text-design.md) alongside this plan. Its [removal and replacement map](../specs/2026-12-16-textref-rendered-text-design.md#removal-and-replacement-map) is the symbol-level checklist. The plan sets the order. The [experiments](../probes/2026-12-17-textref/README.md) record baseline observations and models.

**Status** — Design review. Keep `$with` immutable, batch edits and measure full copies first. No consuming operation is planned. The prototype and models are controls. All production steps and integration checks remain open. Check a step only with evidence from the relevant build. Record the tested revision, commands, failures and final measurements with the change.

## Ownership and edit semantics

Exclusive ownership permits an owner to replace its own storage. Preserving the original is a separate promise of `$with`. Full-receiver copy requirements and the payload estimates below apply to returning a second tree. The single-owner case is described in [updating an existing owner](../specs/2026-12-16-textref-rendered-text-design.md#updating-an-existing-owner). That section is for design review. It changes no public method.

Use the following cases to check the ownership primitives in steps 5–10 and 15 before choosing a public mutation API.

- Replace one fixed-width item in a live private 6,400-item fixture. Require the same run, 6,399 unchanged sibling addresses and immediate release of the removed subtree. Resize the run separately. Transfer each surviving edge once and verify it remains usable after destroying the old run.
- Distinguish the draft assignment from the owner commit. On a throw or failed validation, require the old value and its views to remain valid. Record the cost of the first edit with unfinished text relocation separately from a clean edit.
- Before reusing an address, verify that no outstanding cursor or replacement target can follow it, including a table projected by an unchanged sibling. Force reuse and check all prior views and input lookups. Preserve unaffected bytes and independently materialized positions.

## Start here

Review the [ownership contract](../specs/2026-12-16-textref-rendered-text-design.md#exclusive-structural-ownership), [scope rules](../specs/2026-12-16-textref-rendered-text-design.md#scope-boundaries) and [slot release rule](../specs/2026-12-16-textref-rendered-text-design.md#release-on-slot-replacement) together. Start with the baseline. The grammar and ownership work can proceed alongside JS editing. Integrate the new format and all its readers and destructors in one change.

| Work | Prerequisites | Result to review |
| --- | --- | --- |
| [1. Baseline](#1-establish-the-baseline) | Experimental revision and matching artifacts | Reproducible fixtures and comparison reports |
| [2. Grammar](#2-resolve-grammar-choices-at-hydration) and [3. Read handles](#3-separate-live-reads-from-node-identity) | 1 | The value alone answers structural questions |
| [4. Builders](#4-reuse-object-constructors-for-draft-builders) and [5. Drafts](#5-stage-edits-by-occurrence) | 1, then 4 before 5 | A private edit session, tested without changing public dispatch |
| [6. Transfer](#6-transfer-effective-values-and-immutable-trivia) and [7. Ownership](#7-give-each-structural-allocation-one-owner) | 2–3 for ownership, 2–5 for transfer | Every old read dependency has a replacement and a matching drop |
| [8. Codec](#8-define-the-side-and-target-codecs) and [9. Composition](#9-compose-replacements-in-template-coordinates) | 6–7 for encoding, 8 for the production table writer | One tested wire format and an independent edit model |
| [10. Render](#10-stage-and-publish-rendered-output) and [11. Switch](#11-switch-the-runtime-and-remove-the-old-paths) | 2–9 | One coherent runtime with a synchronous cleanup reference |
| [12. Owner](#12-give-the-engine-exclusive-access), [13. Private storage](#13-hide-raw-views-and-separate-private-storage) and [14. Exports](#14-transfer-exported-allocations-to-the-buffer-finalizer) | 11, then 12 → 13 → 14 | Checked engine access and proven buffer lifetimes |
| [15. Cleanup](#15-resume-retirement-on-the-owning-thread) | 10–14 | Bounded relocation, release and retries |
| [16. Acceptance](#16-prove-the-integrated-result) and [17. Measurements](#17-measure-the-release-candidate) | 15, same revision for both | Evidence for correctness, removal, memory and speed |

### Global constraints

- A changed `$with` creates an exclusive result for the selected receiver in both `object` and `arena` storage. Copy the entire surviving structure, including untouched runs and sides. Only immutable bytes, spellings and context-free TextRef descriptors may be shared. Child views expire with their owner. Remove `scope.keep()` and implicit retention of whole successful attempts. No public `$copy()` or escape operation is needed.
- Keep the one-word addressed leaf and inline blank-kind compound span. A TextRef is immutable. A holder may acquire a different reference. No global edit list, persistent move chain, per-node epoch, read-wide ownership of records or inferred source formatting map.
- Keep a single public node model. A handle with a live read has additional operations. Preserve `$query().$children` as a query view, with no general child array on a node. Use grammar slot order and current list order.
- Keep `$with.slot` and list `$edit`. Callable `$with` accepts several writes and returns one result. Explicit rendering controls release of retained templates. Editing never forces a render.
- Keep generator inputs authoritative. Regenerate every affected grammar, declaration and native binding together. Update the glossary for new exported declarations and JSDoc for the hand-written public surface. Preserve the [project checks](../../../.claude/coding-standards.md).
- No exposed path loses its memory guard before the corresponding lifetime tests pass. No worker, lock, reference-counted engine clone or borrowed native state crosses a cleanup turn.

### Review focus

1. A defaulted second callback parameter can make `callback.length` equal one. Destructuring must still work. Cover it in step 5.
2. One parameter is placed twice, a saved view moves during a splice and one occurrence is removed. Only the removed view expires early. Cover it in step 5.
3. An explicit empty side overrides an inherited header value even after another edit and a render. Cover it in step 6.
4. One input has two independent file placements and a standalone render while an older relocation waits. Preserve all input coordinates and prevent stale cache writes. Cover it in steps 10 and 15.
5. A metadata allocation retires while the data remains live, and detachment of a second buffer fails. Retry just the remaining work and refuse early ID reuse. Cover it in step 14.

### Working conventions

Paths in task file lists are relative to these directories unless written from the repository root. New files are proposed destinations. Existing symbols and removals refer to the experimental base.

| Area | Directory |
| --- | --- |
| Common, types, emitters | `packages/common/src/`, `packages/types/src/`, `packages/codegen/src/emitters/` |
| Core, arena | `rust/crates/sittir-core/src/`, its `arena/` directory |
| Parity | `rust/crates/sittir-parity-tests/tests/` |
| JS fixtures | `packages/rust/tests/`, plus matching language fixtures where indicated |
| Grammar outputs | `packages/<language>/src/`, `packages/<language>/native/`, `rust/crates/sittir-<language>/` |

Use the numbered tasks as review units. For each change first reproduce the specified failure or baseline behavior. Run the named tests after implementation, then the applicable [verification commands](#verification-commands) before committing. Keep fixture changes with their explanation. A task that prepares a format tests it in isolation until step 11. Never enable a production writer while an existing reader or destructor still interprets its bits differently.

## 1. Establish the baseline

**Files** — [Development instructions](../../../DEVELOPMENT.md), [probe index](../probes/2026-12-17-textref/README.md), [draft checks](../probes/2026-12-17-textref/draft/README.md), [ownership replay](../probes/2026-12-17-textref/ownership-replay/README.md). Put new integrated assertions in the test suites named below. Compare the [exclusive payload model](../probes/2026-12-17-textref/ownership-replay/exclusive.md) with the historical sharing replay.

- [ ] Prepare independent checkouts of `ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3` and the implementation. Give each its own dependencies, generated output and native libraries. Record OS, CPU, Node, pnpm, Rust, build flags and grammar stamps. Capture [validation reports](#verification-commands) by storage before changing behavior.
- [ ] In the review checkout at `e72b4e9` run the baseline-only commands below with matching experimental packages. The draft experiment imports private JS internals and the ownership experiment intercepts an old method. Preserve these historical controls. Port their assertions to public calls on the candidate.
- [ ] Reproduce the two wrapper holds with `const A: [u8; 2] = [x, f(y)];`, leading and trailing comments and a second function carrying either zero or 4 MiB of padding. Keep separate cases for a new list, a rebuilt list, a retained call and a separate live owner. Log holders, directory, descriptors, backing entries, raw JS caches and counts after each operation.
- [ ] Reconcile the [historical failures](../probes/2026-12-17-textref/README.md#baseline-test-record) by test name. The focused JS run had 26 failures in `written-side-keeps-source`, four in `leaf-render-routes` and four in `fold-in-place-trivia`. The Rust run passed 481/482 with one refused socket bind. Rerun that case in an environment supporting it. An old failure is evidence to classify, never a new pass threshold.
- [ ] Commit the reproducible control fixtures. Save raw run output outside the source tree. Record meaningful numbers and links to the reports.

```sh
P=docs/superpowers/probes/2026-12-17-textref
node "$P/table.mjs"
node "$P/release-orders.mjs"
SITTIR_ALLOW_DEBUG_VALIDATE=1 node "$P/arena.mjs"
SITTIR_ALLOW_DEBUG_VALIDATE=1 node "$P/ownership.mjs"
SITTIR_ALLOW_DEBUG_VALIDATE=1 node --test "$P/draft/"*.test.mjs
```

The review baseline has 21 passing draft tests. Its table model exercises 1,884 histories. The ownership replay covers 1,411 accepted inputs and 1,216,780 text positions. Use its capture hashes to identify a changed corpus. Keep the standalone Rust lookup, replay and JS comparisons separate from production timing. Run `python3 -B "$probe/exclusive.py"` from the capture output directory. On the archived shapes verify mean copied payload of 143,614.22 bytes for the entire file and 239.81 bytes for the nearest compound item. Neither figure measures actual allocation or time.

## 2. Resolve grammar choices at hydration

**Files** — `packages/java/grammar.sittir.ts`, `rust/crates/sittir-node-macros/src/hydrate.rs`, arena `hydrate.rs`, `site.rs`, `run_nodes.rs`, core `query.rs` and `engine.rs`, emitters `render-module.ts` and `wrap.ts`, common `query.ts` and types `query.ts`.

**Interface** — Hydration produces the admitted build kind, form, slot, site and net depth. A structural cursor consumes that shape and an item index. The input occurrence index supplies lexical bounds separately.

- [ ] Add witnesses to parity `child_order.rs`, `navigation_parity.rs`, `ordinary_rows.rs` and `read_spans.rs`. Force Java structural output after dropping parser state. Demonstrate that `new <B> @C D()` is reordered on the base. Compile a generic constructor with a type-use annotation using `javac` and require accepted syntax, with multiple annotations kept in list order.
- [ ] Correct the Java choice at its authored definition and regenerate. Emit `new`, constructor type arguments when present, annotations, type, arguments and optional body. Compare a fresh build and a forced write. Treat an unsupported combination as an existing read refusal.
- [ ] Use the grammar/display pair and `__stored_kind` once during hydration. Resolve compound headers, leaf kinds, named units, flags, counts and forwarded envelopes. Keep temporary locations only long enough to attach trivia, compute positions, diagnostics and layout. Capture optional trailing choice before losing the live list. An absent choice preserves the writer default. A present choice changes only the trailing bit, subject to explicit `Setting::fill`.
- [ ] Exercise the replacement slot walk alongside the old representation in tests. Cover `listed_into`, `list_cell`, both `slot_hits` paths, sibling and paged descendant cursors, field names, flags, interior captures, absent versus empty slots and the object's query projection. Verify Python `match`, TypeScript `type` in expression position, Rust `union!(a)` and a reordered list with comments. Match the selected build form after the parser is gone.
- [ ] Keep `error_regions` and public diagnostics in original order. Test `($)`, an error root, a missing token and C# `#line 1 // c` with a final LF. An opaque directive must reproduce the comment once. No additional recovery tree or fabricated missing text. Commit the grammar correction and the independently testable traversal work. Retain old wire readers until step 11.

## 3. Separate live reads from node identity

**Files** — Common `handle.ts`, `record-view.ts`, `built-ref.ts`, `built-arena.ts`, `equals.ts`, `node-data.ts`, `read.ts` and `query.ts`. Core `engine.rs`, arena `built_write.rs`, `admit.rs`, `built.rs` and `view.rs`. Types `node-surface.ts` and `engine-api.ts`.

**Interface** — Carry an optional live read and occurrence on a handle. A position returned by value contains its own immutable facts. An addressed value is identified by engine, live owner, current allocation identity, kind and occurrence site. Copying creates a new identity.

- [ ] Add JS `textref-capabilities.test.ts` and extend parity `read_spans.rs`. Reach corresponding children on a live input and changed root in both orders. Two views of the same placement agree. A copied child and repeated inputs in two slots compare distinct. Prove equality cannot grant `$query`, `$snapshot`, errors or original position access. A detached child must follow the existing no-read path. Preserve unplaced literal and object equality rules.
- [ ] Store parent occurrence, original bounds, line starts and column conversions in the live directory. Pass read identity explicitly through `read_named`, `errorsOf`, source predicates and position lookup. Check handle lifetime, allocation identity and membership before lookup. Validate kind, shape, engine, bounds and cycles once at admission. A borrowed read never traverses the entire subtree. When publishing an independent result, integrate checks into its copy pass.
- [ ] Cache children per invoking handle. A borrowed view uses an owner token and site. Its disposal cannot release the parent. Revoke the token before freeing the owner's root or directory. Preserve snapshots and positions already returned by value. A structural copy receives no live read.
- [ ] Run the capability tests and parity `arena_tree_lifetime.rs` with two reads in one chunk, both release orders and forced address reuse. Commit the explicit read path. Leave final deletion of historical stamps and aggregate counts to the switch.

## 4. Reuse object constructors for draft builders

**Files** — Emitters `factories.ts`, `record-construction.ts`, `overlays/builder-namespace.ts`, `ir.ts`, `engine.ts` and `types.ts`. Common `create-engine.ts` and `engine-scope.ts`. Add emitter test `__tests__/draft-builders.test.ts` and generate private `factories/draft.ts` per grammar.

**Interface** — An ordinary builder produces an engine value. A bound draft builder accepts the corresponding grammar inputs, including compatible pending children, and returns a typed token local to one invocation. Its private function takes the edit session first.

- [ ] Pin the stored Rust parameter shape in the [object comparison](../probes/2026-12-17-textref/draft/builder.test.mjs). Assert `_mutable`, `_name`, `_type`, the attributed wrapper and both `arg: Count` and `mut arg: Count`. Show that an ordinary `name()` read caches a placed view. Staged data must stay unchanged.
- [ ] Extract one data constructor per object shape in `FactoryEmitter`. Share normalization, slot admission, form choice, spelling checks and storage keys. Preserve meaningful list settings, explicit layout and sides. Attach methods, engine identity and rebuild inputs only to ordinary objects. Stage leaf kind and spelling before `leafLiteral`. Keep ordinary record construction and `factories/raw.ts` dispatch free of draft checks.
- [ ] Emit thin private entry points using the existing pass. Cover loose and strict surfaces, aliases, constants, overloads, nested variants, defaults, implicit coercion, wrapper calls and variadic lists. No implicit child may dispatch to the ordinary object or record builder. Feed private tables through the language hooks. Regenerate all eight grammars.
- [ ] Reuse the namespace traversal in `scopedBuild`. Bind lazily per invocation and keep extracted methods usable until exit. Allocate pending storage on first use. No ambient mode, public scope member, `draft.$build` or third engine storage. Pending tokens bypass node-result middleware and `handle.settle`. Preserve ordinary builder hooks. Keep public lifetime scopes separate from draft construction.
- [ ] Run the emitter and type checks. Compare all builder paths and signatures to the chosen ordinary surface. Reject a token as an ordinary node at compile time and runtime. Instrument nested coercions to require zero ordinary materializations during staging. Commit the private generated surface with its generator and glossary entries.

## 5. Stage edits by occurrence

**Files** — Add common `draft.ts` and `draft-list.ts` for the session and sequence order. Update common `utils.ts` and `node-data.ts`, types `node-surface.ts`, emitters `node-members.ts`, `wrap.ts` and `types.ts`. Add JS `with-draft.test.ts` and `with-draft.test-d.ts`.

**Interface** — In the generated callable `WithOf` and `BoundWithNode` surface, always supply a synchronous callback with the receiver's draft and the bound builders. Permit a one-argument callback. Model a read-only result separately from the changed value. Preserve `WithNode`, `WithSlot`, leaf and wrapper narrowing. Exercise the following public contract through the internal harness until activation.

```ts
const renamed = fn.$with(draft => {
  draft.name = 'renamed'
})

const changed = fn.$with((draft, { parameter, identifier }) => {
  const second = draft.parameters[1]
  draft.parameters.splice(0, 1, parameter({ name: 'count', type: identifier('Count') }))
  second.name = 'value'
})
```

- [ ] Port the [draft tests](../probes/2026-12-17-textref/draft/README.md#checks) to both writers. For the second example, start with `fn foo(a: i32, b: i32) {}` and expect `fn foo(count: Count, value: i32) {}`. Preserve the original. Exercise destructuring with a default second parameter, nested calls on the same and another engine, an unused builder and ordinary builders inside the callback.
- [ ] Borrow the receiver and ordinary inputs. Reject a released receiver even on a no-write return. Validate surviving inputs. Release an overwritten donor and succeed, then release a still-used donor and require failure. Defer unsafe reclamation until the active call unwinds. Run user code outside native access. Expose lazily resolved properties by occurrence, including traversing a root or a subtree. Store overrides separately. Validate a scalar identifier name at both the token and destination before replacing a prior value. In TypeScript accept `class` as an identifier where admitted but reject it as a function name. Verify a bare rename requires no original slot read or constructed leaf, and reading `draft.name.text` later works.
- [ ] Implement `length`, indexed access and replacement, and integer `splice(start, count, ...items)` returning nothing. Use sparse point edits, then original ranges and unique inserted occurrences on structural change. Reads see prior edits immediately. Follow a saved occurrence across moves and invalidate removed descendants. Test 2,000 seeded splices against an array, one token placed twice and empty optional separated lists.
- [ ] Reject asynchronous, generator and non-void callbacks, use after exit, cross-session values and invalid placements. Throw after an edit and after extracting a builder. Verify no publication or leaked borrow. Revoke views, tokens and builders in every exit path. A no-write call returns the same receiver. A successful `$with` with writes publishes every surviving occurrence and list once, inside out. Keep wrapper and occurrence mapping until transfer completes.
- [ ] Validate an entire write before installing it. On success release the displaced slot before returning. Drop overrides, obsolete views, superseded JS values and borrows. Keep payloads in a session-owned `WeakMap` keyed by opaque tokens. Clear displaced occurrence bindings immediately and drop the map and session links on every exit. Test retained tokens, stale views and builders across success and failure. Removing one use leaves any other placement or reusable token valid. Never retain old values in a journal. Reserve destruction capacity before committing the write. Move surviving children first. Remove each displaced owned allocation from rollback and run the shape walk synchronously to completion, even at a turn budget of one. Return the old records to the allocator before the setter returns. No draft assignment releases a published donor. Test invalid replacements, repeated writes, reused tokens, clears, a moved item and abort immediately after a displacement.
- [ ] Test 6,400 items with one indexed read and eight changes. Require lazy JS views, then one final flat run for the batch. A side-only change and an unrelated fixed-slot change on the same receiver each copy that run once too. A no-write call and a change confined to an item receiver never copy its parent run. Verify both release orders. Commit the private session and tests. Activate in step 11.

## 6. Transfer effective values and immutable trivia

**Files** — Common `utils.ts`, `built-arena.ts`, `node-data.ts`, `read.ts`, `leaf-literal.ts`. Arena `side.rs`, `site.rs`, `write.rs`, `built_write.rs` and core `trivia_store.rs`. Add JS `immutable-sides.test.ts`. Extend parity `comments_at_parse.rs` and `trivia_placement.rs`.

**Interface** — One transfer operation for direct setters, list edits, callback publication, `Arena.copy` and `Arena.view`. It borrows live inputs and the surviving old-to-new slot and item correspondence. It writes only unpublished holders.

The public side edit returns a replacement. Its draft counterpart returns nothing and records the change on one occurrence. Use the grammar's actual names for each test fixture.

```ts
const cleared = node.$trivia.with({ leading: [] })
const changed = list.$with(draft => {
  draft.items[1].$trivia.with({ leading: entries })
})
```


- [ ] Reproduce both links from `ArrayExpressionList` and `ArrayExpressionListElements`. For each, trace every reader in the [transfer map](../specs/2026-12-16-textref-rendered-text-design.md#1-transfer-values-before-discarding-either-parsed-link). Test leading and trailing comments independently, a clear followed by another edit, the second of two equal units, a recordless leaf, a standalone root leaf and a forwarded envelope. Include the refusal to strand an inner comment when filling an empty node.
- [ ] Read presence before any empty-array default. Resolve explicit edit, then supplied replacement side, then aligned inheritance. Preserve an explicit empty sequence. Realign leaf and unit sites synchronously using the known edit mapping. Drop deleted sites. A whole replacement list uses retained identity in occurrence order. Copy effective syntax choices without saving a coordinate into the old read.
- [ ] Place a complete fitting leading or trailing layout-only side in the header. Store each other sequence whole in sorted per-holder rows, keyed by site and side. Keep clears distinct where meaningful. Give each occurrence its own row descriptors, lower block, sequences and typed comment records. Never edit a donor or cache a row index across holders.
- [ ] Intern all comment spellings during hydration, including nested typed captures, empty text and captured line endings. Preserve exact delimiters and typed structure. Assign a distinct identity to each placement. Compare ordinary line and block comments plus inner and outer line and block docs against built versions. Check `content().doc().$text()` for the final LF. Place the comment independently, release the input and verify the 4 MiB pad adds no proportional retained storage.
- [ ] Walk the surviving receiver iteratively. Copy primitives, acquire compatible text, intern independently placed leaves and remap every structural edge. Include object arrays, rebuild inputs, hidden wrappers and repeated donors. Reject cycles on the active path. Only a private unpublished destination can move into a final slot. Prove zero overlap of live structural allocations between results and between repeated placements. On error unwind unpublished entries and text holds. Commit transfer helpers and fixtures.

## 7. Give each structural allocation one owner

**Files** — Core `arena.rs`, `engine.rs`, `trivia_store.rs`. Arena `hydrate.rs`, `built_write.rs`, `write.rs`, `count.rs`, `source.rs` and `text_ref.rs`. Common `built-arena.ts` and `engine.ts`. Extend parity `read_census.rs`, `parsed_release.rs`, `pool_bytes.rs`, `arena_from_records.rs` and `release_wide_list.rs`. Include common `create-engine.ts` and `pending.ts`, types `engine-api.ts` and `index.ts`, `packages/rust/tests/commit-scope.test.ts` and `packages/common/tests/file-verbs.test.ts`.

**Interface** — Track one owner per structural allocation and counts for text only. Use one ownership ledger for each unpublished operation. The [lifetime map](../specs/2026-12-16-textref-rendered-text-design.md#5-separate-input-descriptor-and-spelling-lifetimes) defines the exact producer and destructor pairs.

| Owner | What it keeps | Terminal action |
| --- | --- | --- |
| Live parse owner | Root and private directory | Revoke views, cancel relocations and retire both |
| Directory | Input entry, positions and starts | Drop those entries once, never walk records |
| Root registration, child cell, item or side placement | One exclusive record | Release once through its shape |
| List cell or side binding | Private run or sequence | On displacement walk and free all removed entries synchronously |
| Text cell or byte target | Typed descriptor | Evict its typed key and drop the spelling on last use |
| Descriptor or inline span | One spelling or backing entry | Evict the entry before reuse, independently of neighbors |
| Borrowed child or tag 0 | Validated local occurrence only | No drop through the borrow |
| Result | One table per compatible group, one private target per row | Unregister projections on replacement. Retire empty groups. Drop a nonzero tag 1 payload once |

- [ ] Build the census over the same 10,299 inputs. Reconcile the historical 81,627 records, four run references already in cells, 4,950 side placements, 602 nested errors and four unplaced directive comments. Omit raw descendants. Require exactly one owning edge per record, run, side and sequence. Verify zero navigation rows, structural count mutations and directory-owned records.
- [ ] Exercise success, no-root and abandonment. Transfer the initial source count at `open_read`. Transfer directory and root to the successful handle, drop an unneeded directory once, and return the source once on abandon. Mark ownership when filling each cell. Transfer the first unowned extra into a sequence and copy additional placements. Queue only the tops of discarded subtrees.
- [ ] Validate every shape at hydration, including zero-cell shapes. Route exclusive record drops through `release_record` and list drops through `Held::Run`. Include typed comment children. Distinguish live, retiring and free allocations from text counts in both JS and Rust. Limit saturation to text. Drop a descriptor per owning text cell and its spelling only at the descriptor's last use. Evict individual native and JS pool and decoded-text keys before reuse. Keep occupancy accounting independent of spelling lifetime.
- [ ] Inject failures separately after placing a sequence, acquiring a text hold and retiring a superseded slot. Undo only outstanding text holds, `retire_placed` unpublished entries without recursively dropping their edges, and return the input outside that log. Test a nested run and typed comments. Without yielding, verify the old records are available for reuse and have no queue entries. Force reuse of a freed address, then abort. Verify success clears the ledger. Hold another kind with the same spelling and a neighboring spelling in the same chunk. The unrelated large allocation must retire promptly.
- [ ] Remove `CommitScope.keep`, `CommitMark.kept`, `#keep`, `#kept`, adoption exceptions and the `#settle(mark, true)` success path in `Arena.attempt` that implicitly keeps every allocation. Keep disposal-only scopes in both modes. Register parse, build and changed roots only. On early release unregister them. Check nested scopes, invalid close order, repeated disposal, engine teardown, released borrows and no-write edits of outside owners.
- [ ] For `render(fn)` and `create(path, fn)` select one private result before closing the attempt. For a whole local root move only the registration, preserving its owner identity and unfinished jobs. Revoke aliases through the separate attempt token. Otherwise copy only the selected borrow or outside input. Test a result rendered inside the callback with pending relocation before it moves. Release all other intermediates. Reject a result already disposed in a nested block. Preserve external owners. Cover setup failures and escaped aliases. Keep direct `write` a borrower.
- [ ] Verify `Rendered` owns its private result until disposal. Exercise `createRenderHandle` through repeated saves, first print, disposal without rendering and failure. Keep `Pending` alive through pre-commit diff and all hooks. Exercise `pendingFile` through await, async disposal, delayed hooks, refusal, failed write and abandonment. Verify exactly one final release, even on cleanup error. Commit the lifetime and rollback primitives behind the coordinated switch.

## 8. Define the side and target codecs

**Files** — Arena `side.rs`, `count.rs` and core `arena.rs`, `napi_engine.rs`. Common `record-cell.ts`, `engine-boundary.ts`, `built-arena.ts`. Emitters `__tests__/native-typings.test.ts`. Extend parity `span_text_ref.rs` and `deep_read_words.rs`.

**Interface** — The Rust definition supplies the exported constants. Add fixtures for the [wire contract](../specs/2026-12-16-textref-rendered-text-design.md#4-switch-both-side-codecs-and-the-release-walk-in-one-change). Test the new encoding in isolation before the binding switch.

| Field | Required encoding |
| --- | --- |
| Table | Bit 3, one borrowed address into a table owned by this result in the old field position, requires a template |
| Trailing choice | Bit 24 present, bit 29 value, no words. Reject value without presence |
| Vacated bits | 10, 11, 14, 17, 18 and 26 stay unused |
| Compound span and link | Blank-kind inline `at`. At most one lower link to rows alone. Keep `AT_SITE` and `DEPTH` |
| Table body | Row count followed by sorted triples of old start, positive UTF-8 length and target address |
| Target | Two words. Tag 0 borrows a strictly descending record in the same tree, tag 1 owns a TextRef. Only tag 1 with payload zero encodes deletion |

- [ ] Round-trip a side at 65,533 and 65,534 bytes through native and JS readers. A short linked outer span occupies five words, six with a table. Extended length adds one. Test two successive rebuilds, a missing table, all three trailing states and all variable slot fields.
- [ ] Encode a fixture with native constants and decode it in JS, then reverse the direction. Compare every field offset and the final cursor. Check exclusive transfer of a lower block during cache replacement, separate rows on tree copy and one final drop each of the block and outer backing. Keep a fixture from the old codec and require rejection before decoding at step 11.
- [ ] Reject a second link, an obsolete lower span, unknown target tags, invalid lengths, out-of-bounds or cross-engine addresses and a target referring back to its owner. Reject cross-owner tag 0, cycles and reused target wrappers. Confirm two holders within a result can project the same local table. Release projections in both orders and test rollback. Never release through a borrowed record address.
- [ ] Commit the codec fixtures and isolated primitives. Keep unaffected word and size assertions. Compare every changed golden word to a named changed field. Do not accept a blanket hash replacement.

## 9. Compose replacements in template coordinates

**Files** — Add common `replacement-table.ts`, arena `replacement.rs` and parity `replacement_projection.rs`. Connect common `built-arena.ts` and core `arena.rs`. Use [the byte model](../probes/2026-12-17-textref/table.mjs) only as an independent oracle.

**Interface** — Given a template, an occurrence and the final surviving edits, return a sorted immutable table for a compatible group or a region for structural writing. A reader supplies its slice bounds. It does not consult parents.

- [ ] Pin `[f(x), f(x)]` with only `[9,10)` replaced by `long`. The second call moves from `[7,11)` to `[7,14)`. Assert the first call and a sibling version replacing the same byte with `z` remain independent. Render the second call alone before and after rendering the file.
- [ ] Within each result group by backing, coordinates and proven occurrence ownership. Use the original old coordinates and positive widths, sorted and disjoint. Replace a prior target at the same site, absorb covered rows and fold same-boundary insertions in grammar and side order. Test `[x,y]` → `[f(a),y]` → `[f(b),z]` before any render. An edit inside inserted text updates its enclosing target. Sort and merge once for a callback.
- [ ] Use a one-row bounds check or lower-bound search for the first row whose end exceeds the slice start. Refuse partial crossings, split UTF-8 or CRLF, overlapping ownership and bare zero-width insertions. Widen to an independently renderable owner with both joins proven, otherwise write structurally. Refuse an exact portable transformation if its promise cannot be met.
- [ ] Verify tag 0, tag 1 and deletion in both storages. Compare whole and enclosed projections with fresh bytes over the recorded history set, including CRLF, multibyte edits and two independent outputs. For independent copies, trim rows outside the selected interval and remap each tag 0 target to the new placement. Register projection membership by local side address. Retire empty groups. No table is built during initial reading. A 6,400-row body uses 76,800 bytes for triples alone. Commit the projection and composition tests with the implementation.

## 10. Stage and publish rendered output

**Files** — Core `engine.rs`, `render.rs`, `spacing.rs`, `line_endings.rs`, `file_io.rs` and `napi_engine.rs`. Arena `backing.rs`, `prep.rs`, `prepared.rs` and `replacement.rs`. Common `engine.ts` and `built-arena.ts`. Extend parity `record_render.rs`, `standalone_render.rs` and `template_render.rs`. Add JS `textref-publication.test.ts`.

**Interface** — Both string and file rendering prepare one private output entry, final byte intervals, proposed cache updates and cleanup obligations. A successful default render commits them together. The first implementation exercises relocation to completion within the test call, using the same cursor that step 15 makes resumable.

- [ ] Establish the spacing oracle. For an eligible token edit in `x  +=  1` require `long  +=  1`. A whole-expression replacement may produce `long += 1` with the surrounding block copied. Check original `東京` at byte 24, the token splice at 27 and standalone position at 3 in the [spacing fixture](../probes/2026-12-17-textref/README.md#spacing-and-positions). The historical full rebuild placed it at 30.
- [ ] Reserve a separate counted output. Copy a compatible clean run, splice complete eligible targets, or structurally emit the smallest safe region. Check lexical and layout joins on both sides, indentation, adopted style, separators, line comments and line endings. A width option alone does not invalidate a copied run. Preserve exact prior bytes where eligible, including on the second default render.
- [ ] Stage leaf, unit and trivia placements and defer closing parents until children are final. Keep comment spelling pooled. Adjust all byte intervals for `line_endings::spell`. Store the actual generated output context and separate occurrences. Never overwrite input positions. Keep incompatible placements on the enclosing output.
- [ ] For a skipped run translate both endpoints. Use displacement for identical bytes, preceding deltas for the start and preceding plus enclosed deltas for the end. Use emitted bounds for a replaced token. Without safe coverage, pool the leaf, retain a small independent copy of required exact bytes, or drop a redundant compound cache only after children and sides stand alone. Never discard an unapplied edit.
- [ ] Reserve job storage, acquire required text holds and record revocable owner, occurrence and allocation identities plus translation facts. Compare identities without pinning old structure. On successful installation discharge the old slot and remove its table projection before returning. Preserve skipped descendant projections. A cache hit preserves outstanding jobs.
- [ ] Copy during pending relocation. Resolve the source occurrence through outstanding translations in order or detach. Compose the copy’s rows locally. In the test release the donor immediately after publication. Verify the destination uses no old cursor or directory.
- [ ] Fail allocation, target rendering, queue reservation and file output separately. Require no staged default changes, no temporary holds and an intact previous result. Verify a per-call override leaves default caches unchanged. Commit the writer and transaction tests before switching the runtime.

## 11. Switch the runtime and remove the old paths

**Files** — All producers and readers in [the migration map](../specs/2026-12-16-textref-rendered-text-design.md#removal-and-replacement-map), including common `source.ts`, `source-stamp.ts`, `exemplars.ts`, `verify-structure.ts`, types `index.ts` and `core-types.ts`, emitter `overlays/portable/emit/build.ts`, `rust/crates/sittir-node-macros/src/views.rs`, core `layout.rs` and `prepare/target.rs`, and `packages/tools/src/` validation, exercise and emission paths.

**Interface** — This is the single production switch. Prepare and review each row independently. Integrate all rows before enabling the new codec. Assign a fresh binding codec version and reject mismatches at initialization in both directions. Do not reinterpret an old field in a running engine.

| Switch as one unit | Remove together | Replacement and proof |
| --- | --- | --- |
| Rebuild, placement and transfer | Both `sourcedRecord` calls, `rebuiltFromParsed`, `#baseNaming` hold, `SIDES` and `sides.tree` drop, parsed-only copy and list exceptions | One copy and transfer path. Recheck both wrappers with the original released |
| Lookup and deferred work | `places`, `carryPlace`, `sourceHandleOf`, `NodeDataLayout.sides`, Rust source fallbacks, deferred transfer closures, `Arena.defer` and public `settle(at?)` | Owned values and explicit reads. Keep `sides` excluded from generic property forwarding. Keep draft settlement, handle settlement and release batching |
| Recognition and API | Both origin predicates, provenance exports, stamps and marking helpers, address-only classification | One internal true brand where needed plus actual handle validation. Keep `isNode`, error-kind checks, `HoldsTree` and the unrelated arena backing lookup |
| Trivia and edits | Argument-taking side writers across common, generated, portable, N-API and native published-tree paths, mutable rows, `WRITTEN`, edit tracking, object-side mutation release | Immutable `$trivia.with` and callable `$with`. Zero-argument readers reject a supplied value. Preserve construction-only writes and the private factory helper |
| Cache and invalidation | Written-holder scans, `REPLACED`, old replacement rows and drops, `renderRoot` projection, `publish_render`, displaced bytes, `OnceLock` reconstruction, output mutex and `ArenaChunk::Published` | Compatible holder-local table or structural fallback, ordinary counted output. Preserve `#roots` for live reads |
| Read and query | `READ`, `PARENT`, `NODE`, `RUN`, `HELD_BY_ERROR`, residual rows, row caches, old alias packing, row cursor and error subtree walk | Directory limited to source and positions. Structural sites, input bounds and captured diagnostics. Keep cell-based traversal and query-only children |
| Ownership | Aggregate `TEXT_REFS` holds, read naming, structural reference counts, unconditional extra holds, `release_parsed`, residual walk, survivor and `detach_capture` paths | One owner per occurrence, per-descriptor and text entry counts, shape destructor, independent position and input drops |
| Scopes and file operations | `scope.keep`, hidden keep-all success and promotion bookkeeping | Disposal-only public scopes, one validated private result for lazy file APIs and immediate release on slot replacement |
| Layout | `source_trailing_delimiter`, the lookup-only kind query and original-gap fallbacks | Capture optional trailing choice at read time, preserve separator and leading default, honor explicit settings |

- [ ] Activate direct setters, lists, drafts and immutable sides in both modes. Wire the public types and every leaf, unit, wrapper and root surface. Consume returned values in portable callers. Update all three validator transfer sites, `factory-storage.ts`, `output-spellings.ts` and `default-diff.ts`. Track what the harness built in the harness. Preserve rejection of invalid config, cross-language, wrong-engine and stale inputs.
- [ ] Switch the JS codec keys, offsets and masks with the Rust fields, both release walks, macro constructors, N-API exports, generated native declarations and matching binaries. Replace all 69 delimiter calls across Python 22, Rust 19, C# 10, TypeScript 8, Go 6 and Java 4. Verify `__tests__/render-module-emit.test.ts` and `__tests__/native-typings.test.ts`. Regenerate all eight grammars, including regex and SCM.
- [ ] Run existing storage, equality, query, owner, leaf, list, layout and error fixtures plus the new tests through the production entry points. Replace prototype imports and hooks in candidate tests. Replace obsolete mutation and row-order expectations with tests of the same user's operation. Keep raw parser parity at hydration. Explain every changed expectation or binary golden individually.
- [ ] Run the [removal checks](../specs/2026-12-16-textref-rendered-text-design.md#removal-checks) against source, emitted code, declarations and actual exports. Include tests with stale native builds. Search by symbol and ownership role to distinguish unrelated names. Validate every paired deletion against the eight map sections. Owner, buffer and turn checks remain assigned to steps 12–15.
- [ ] Prove public behavior before accepting the switch. Release the old read, render twice, inspect comments, allocate a fresh read at recycled addresses and edit again. Repeat with a legitimate older owner. A fresh value with no source-backed descendants or templates releases its input dependency before rendering. A live template may retain it until publication. Compare all cases against the synchronous reference. Commit the matched switch as one reviewable change. Never deploy a subset of it.

## 12. Give the engine exclusive access

**Files** — Core `napi_engine.rs`, `engine.rs`, `trivia_store.rs`, `trivia.rs`, `render.rs` and `spacing.rs`, arena `prep.rs` and `count.rs`. Common `engine.ts` and `built-arena.ts`. Add JS `engine-release-boundary.test.ts`.

**Interface** — One JS owner enters once through a busy and disposal check. Its call-local mutable borrow splits into arena, buffer registry and work state. The owner releases all borrows and resets the busy flag on every exit.

- [ ] Instrument `arena_bump`, `arena_release`, `settle`, `settle_buffers`, `take_freed`, adoption and disposal. Demonstrate the old release path reacquires the arena and locks the buffer registry. Assert one boundary borrow per batch and zero locks and shared-owner clones on the replacement path. Include failure and attempted re-entry.
- [ ] Replace `Rc<EngineHold>`, the nested `RefCell` and cloned native handle with the same engine object. Refuse re-entry by operation name before borrowing. Replace `Arc<RwLock<ArenaChunks>>` and `Arc<Mutex<Buffers>>` with plain owner fields. Pass the active borrow through the release walk and settlement. Keep protection of already exported memory separate.
- [ ] Remove `ParsedTree.store`, store clones in `Records` and `RecordEntry`, `SourceEntry`, `as_source` and the erased store handoff through rendering. Use the admitted grammar and current call for access. Root leaves carry effective side values. Release the original root before rendering a surviving child or pooled comment.
- [ ] Rerun release and render paths in both storage modes, including re-entry and disposal after an error. Commit once instrumentation shows no second owner or nested lock. A shared memory guard still protecting a buffer is addressed in step 14.

## 13. Hide raw views and separate private storage

**Files** — Arena `memory.rs`, `view.rs` and `count.rs`, core `arena.rs`, `napi_engine.rs`, common `handle.ts`, `record-view.ts`, `built-ref.ts`, `node-data.ts`, `equals.ts`, `built-arena.ts`, `engine.ts` and emitters `wrap.ts`, `record-construction.ts`. Add JS `arena-allocation-identity.test.ts`.

**Interface** — An addressed handle has an opaque allocation identity with no buffer or owner pointer. The containing handle keeps the JS engine owner usable. Keep liveness or text-count metadata separate from data. Borrowed handles cannot keep an owner registration live.

- [ ] Reproduce a sibling view outliving its original typed array with a binding-only fixture. Require no reachable public `$words`, raw view, buffer or transfer route, including through child, query or copied roots. Resolve and validate identity before every access and release. Keep all zero-copy views private.
- [ ] Delete `Words.parsed`, `Bytes.parsed`, `parsed_chunk` and all origin-based lookup and dispatch. Preserve word, byte and TextRef offset units, independent reader and builder cursors and input-length sizing. On a `read_chunk` miss expose word data with liveness, descriptor data with text counts and count metadata alone for private bytes. Builder byte views still use `built_chunk`.
- [ ] Count only validated distinct builder word identities from `#words` for the builder live-entry diagnostic. Preserve arena-wide bytes and metadata. Run two reads in one chunk with a surviving value from an earlier read. Pool a comment without opening a builder word chunk. Regenerate declarations and test actual signatures.
- [ ] Retire a private 4 MiB input while its exported metadata waits for finalization. Require a real native free and cache eviction at last use. Keep a previously returned JS string usable without retaining the raw source. Commit the separation with the guard retained on every remaining export.

## 14. Transfer exported allocations to the buffer finalizer

**Files** — Arena `memory.rs`, `count.rs`, `source.rs` and `built_write.rs`, core `arena.rs`, `trivia_store.rs` and `napi_engine.rs`, common `built-arena.ts`. Add JS `arena-buffer-retirement.test.ts` and native fault-injection fixtures covering each export site.

**Interface** — The unit of export is one allocation. A private allocation has one native owner. On successful external buffer creation the sole box belongs to that buffer's finalizer. A strong pin permits engine use. Detachment invalidates views. The finalizer alone frees the exported memory.

- [ ] Instrument creation, pins, current borrows, detach attempts, acknowledgments, logical retirement and actual frees. Exercise `external_view`, `Buffers::view`, `built_chunk`, `read_chunk`, `hold_meta` and `reseat_meta` on every supported Node runtime. Run potentially fatal transfer cases in isolated processes. Never use `markAsUntransferable` on these external buffers.
- [ ] Make `ChunkMem::zeroed` uniquely owned. Replace chunk clones with allocation IDs or call-scoped borrows. Reserve registry space. Transfer one `Box<ChunkMem<T>>` on first export and keep one strong `napi_ref` per underlying buffer. Reuse it for siblings. The finalizer hint holds only the box. Resolve pointer and length per native call. Refuse detached or mismatched buffers. End every borrow before calling JS, detaching or yielding.
- [ ] Stop lookup, clear cursors and intern keys, then retire private memory. Suspend exported access and detach each buffer while registered. Release a pin only after successful detachment. Keep failed registrations for retry. After all detachments report the retired chunk to `Arena.#sweep`. Reuse its ID only after JS acknowledges cache invalidation. A metadata-only seal leaves live data and its ID intact.
- [ ] Prove every case below against the real binding, including one sibling without the original array. Keep the old guard on any unproved path and block completion there. Replace `release_share` and remove the last chunk `Arc` only with a passing conversion for that path. Commit the evidence with the change.

| Injected event | Required result |
| --- | --- |
| Creation fails before transfer | Native owner still frees exactly once |
| Pin fails after creation | Return no view. Abandon unpublished storage through the finalizer. On a live allocation invalidate the engine, forbid ID reuse and tear down remaining pins once |
| View creation fails after pin | Keep a live allocation pinned and retryable. Retire an unpublished allocation normally |
| Second detach fails or old count metadata seals | Keep only unfinished registrations, preserve valid data and retry without repeating drops |
| Forced ID reuse before the old finalizer | New identity differs. Stale handles fail. Old finalizer frees only its box |
| Explicit disposal, collection without disposal, environment shutdown | Stop native access and invalidate callbacks first. Explicit disposal detaches. Collection releases pins on the owning environment without dereferencing exported bytes or requiring a live JS owner. Consume cleanup state once regardless of finalizer order |

## 15. Resume retirement on the owning thread

**Files** — Core `engine.rs` and `napi_engine.rs`, arena `count.rs`, `backing.rs` and a new `cleanup.rs`, common `engine.ts` and `built-arena.ts`. Add JS `textref-interleavings.test.ts` and extend parity `release_wide_list.rs`.

**Interface** — One owner-local queue, one outstanding weak `setImmediate` at most and one budget shared by relocation, whole-root release and detachment. Slot replacement always completes its own release synchronously. The existing microtask still batches handle releases. A turn owns no native borrow once it returns.

- [ ] First drive the synchronous cursor at unlimited budget and at budget one. Require identical bytes and final ownership, including failure and cancellation. Use revocable owner and allocation identities for relocation. Store expected backing, span, table, descriptor identity and next item. A destruction cursor takes exclusive responsibility for a retired allocation and remaining edges. Never keep a borrowed slice, wrapper, pointer or Rust reference across turns.
- [ ] Split `release_one` at `release_dead`. Charge each cell, list item, row, release edge and detachment. Preserve `Releasing.stack` when yielding. A logically dead parent stays unavailable until its children are accounted for. Retire each structure once and never decrement a text hold twice. Yield inside a wide run, long cascade and partially released table.
- [ ] Validate owner before lookup. Compare holder, backing, bounds and table identity before replacing any reference. On a stale parent skip its write and inspect children of the same stable structure individually. Coalesce identical obligations only. Secure the successor and its text holds before advancing the old cursor. Keep independent old owners valid. Cancel relocation on actual owner release. Moving a registration keeps its cursors live. Continue destruction from the saved cursor.
- [ ] Test input O → A → B before the first callback runs. Retry a failed detach while preserving publication order for overlapping cursors. Keep release work available to unblock retries. Edit before rendering, after publication but before cleanup and after cleanup. Reuse a complete output without losing pending work. A skipped leaf still on O must reach B or independent storage. Require no stale restoration and no outstanding O or A holds from B.
- [ ] Schedule after leaving the native borrow. Reacquire once per turn. Retry without a future render, including when the last JS release already ran. On dispose invalidate callbacks and discharge each pending obligation once. Test late callbacks, address reuse, collection without disposal, owner re-entry and shutdown during a pending job. Check fairness with many small jobs alongside a large one.
- [ ] Commit the bounded path when the budget-one and ordinary schedules agree with step 10. Keep forced timing and injected faults test-only. Production exposes no manual drain or settlement requirement.

## 16. Prove the integrated result

**Files** — The production tests above, `tests/acceptance/readme-snippets.test.ts`, `tests/acceptance/examples-run.test.ts`, the affected public API descriptions, examples, glossary and migration notes. Use the [complete acceptance criteria](../specs/2026-12-16-textref-rendered-text-design.md#validation-requirements).

- [ ] Replace the illustrative README example with a self-contained program only when the public callback exists. Include a direct rename, a string rename, destructured builders and immutable comments. Demonstrate that old trivia calls now require consuming a returned value and that read access depends on the handle. Document the removal of `isParsedNode`, `isFactoryNode` and `scope.keep()`. Explain borrowed views, private results and the new equality behavior. Remove the illustrative marker from that now-runnable example.
- [ ] Run the same public scenarios for object and arena storage, fresh and input-backed values, full and subtree renders and both release orders. Verify direct, shallow, deep and query paths. Check every surviving spelling, comment, clear, standalone position and second edit after cleanup and address reuse.
- [ ] Re-run the paired padded-input case with actual public calls and no probe hook. Require both comments, no residual link through either wrapper, no manual settlement and no additional render to finish cleanup. Measure live source counts, private bytes, exported allocations awaiting finalization and JS retention separately. Repeat with a retained original owner and require last-use release.
- [ ] Regenerate a second time on the clean candidate. Require no unexplained changes to tracked output and no missing new modules. Run the commands below and reconcile validation rows and failures by name, grammar and mode. Preserve the separate baseline record. Changes justified by the new contract need replacement assertions.
- [ ] Audit the [removal list](../specs/2026-12-16-textref-rendered-text-design.md#removal-checks) again after the owner and buffer conversion. Include real exports, generated declarations, caller-visible buffer escape and error paths. The old guard remaining necessary on any path, a leak, a stale write, an unexplained regression or a missing supported-runtime check blocks completion. Commit migration documentation and integration evidence.

### Verification commands

Run from the repository root. Use a clean worktree per revision with its own installed dependencies. Follow [Development](../../../DEVELOPMENT.md) for the pinned bootstrap and grammar build. Setup is per fresh checkout. Do not carry the experimental debug override into release validation.

```sh
pnpm run setup
pnpm exec tsx packages/cli/src/cli.ts bootstrap
```

For focused iterations select the test targets named by the task. The following commands cover the critical existing groups. Add the new files to those runs as they land.

```sh
cargo test -p sittir-core --lib --features arena
cargo test -p sittir-parity-tests --no-default-features --features arena \
  --test arena_from_records --test read_census --test read_spans \
  --test child_order --test navigation_parity --test ordinary_rows \
  --test comments_at_parse --test record_nodes --test kept_run_scale
cargo test -p sittir-parity-tests --no-default-features --features arena \
  --test span_text_ref --test arena_tree_lifetime --test parsed_release \
  --test pool_bytes --test trivia_table --test release_wide_list \
  --test record_render --test standalone_render --test template_render
pnpm exec vitest run packages/codegen/src/emitters/__tests__/native-typings.test.ts \
  packages/codegen/src/emitters/__tests__/render-module-emit.test.ts
pnpm exec vitest run packages/rust/tests/root-backing.test.ts \
  packages/rust/tests/parsed-release.test.ts packages/rust/tests/with-list-setter.test.ts \
  packages/rust/tests/query-slot-hits.test.ts packages/rust/tests/is-guards.test.ts \
  packages/rust/tests/commit-scope.test.ts packages/common/tests/file-verbs.test.ts
```

For each pipeline-changing commit run the focused checks, compare validator rows and run the full suites. Capture separate reports because the next invocation replaces the prior report. Run the following block in each checkout, using the same absolute evidence directory in both. Set `out` to that directory and `label` to `base` or `candidate` before running. Confirm each command completed and each saved report belongs to that invocation. On a validation failure preserve its report, classify it and rerun after the fix.

```sh
set -e
: "${out:?set an absolute evidence directory outside the checkout}"
: "${label:?set base or candidate}"
mkdir -p "$out/$label"
git rev-parse HEAD > "$out/$label/revision"
SITTIR_REGEN_FORCE=1 pnpm run validate:native
cp packages/tools/validation-report.json "$out/$label/object.json"
pnpm exec tsx packages/cli/src/cli.ts validate counts --node-storage arena
cp packages/tools/validation-report.json "$out/$label/arena.json"
pnpm run build
pnpm run type-check
pnpm run type-check:required-slots
pnpm test
cargo test --workspace --no-default-features
cargo test --workspace --no-default-features --features sittir-parity-tests/arena
cargo test -p sittir-parity-tests --no-default-features --features sittir-core/read-debug-checks --test typed_read
pnpm run lint
pnpm run format:check
pnpm run check:published
```

Run each comparison independently. `validate history --diff` returns 0 for equal reports, 1 for changes requiring review and 2 for missing or empty evidence. A branch history listing alone cannot establish parity. Restore the intended generated report with the repository's normal validation command when required. Keep a rewritten report in the change only under the [validator workflow](../../../DEVELOPMENT.md).

```sh
pnpm exec tsx packages/cli/src/cli.ts validate history --diff "$out/base/object.json" "$out/candidate/object.json"
pnpm exec tsx packages/cli/src/cli.ts validate history --diff "$out/base/arena.json" "$out/candidate/arena.json"
pnpm exec tsx packages/cli/src/cli.ts validate history --diff "$out/candidate/object.json" "$out/candidate/arena.json"
```

## 17. Measure the release candidate

**Files** — [Benchmark dispatch](../../../.github/workflows/benchmarks.yml), [paired runner](../../../.github/workflows/benchmark-paired-refs.yml) and the paired construction and memory workers. Add missing case measurements to the harness before drawing conclusions. Keep measurement instrumentation out of timed production operations.

- [ ] On the same committed revision that passed step 16, run `paired-refs` via the dispatch workflow with `feature-ref` set to the candidate SHA, `master-ref` set to `ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3`, `runner=ubuntu-24.04-arm`, `profile=release`, `arena=true` and `arena-only=false`. Leave rows and kinds empty for the default matrix. Record any intentional output differences by fixture. Run additional named workers for metrics the default matrix omits.
- [ ] Calibrate the existing arena versus object criterion with A/A measurements. Compare both storage modes on the same feature build and report the old revision as a separate control. Use identical inputs and output checks. Keep API changes separate from timing differences. An isolated 34 ns table lookup or a standalone replay cannot satisfy this gate.
- [ ] Capture construction, first default render, unchanged repeat, override, cleanup time, longest turn, peak memory and retained bytes after release. Include cold and warmed paths, 64, 1,024 and 6,400 items, one versus eight edits, a side-only edit, a copied single item, unrelated siblings, nested lists and retained older versions. Check a single changed 6,400-item run writes 25,604 bytes before children. Confirm a batch copies that run once.
- [ ] Compare the archived payload model to measured allocations for whole files and selected items on the same positions. Include nested ordinary builds versus staged constructions. Report draft work, copy time, first render, release time, queue backlog, peak bytes and post-drain memory separately. Test 1,024 consecutive overwrites, retained donors, forced budget one and a failed last write. Require zero outstanding or queued displaced records before each write returns, zero old slot holds and no second retirement during rollback. Measure worst-case synchronous slot destruction separately. Distinguish live, queued and freed storage. Record throughput and regressions before reconsidering any consuming operation.
- [ ] Repeat the 1,024-site comment distribution from 1,024 holders down to one holder. Include first placement, replacing a mixed side, header-only clears and repeated edits before render. Compare the six comment forms with the padding control. Report input holds alongside bytes. Record actual lock counts, owner clones and buffer retirements separately from release time.
- [ ] Publish the paired report and acceptance matrix with revision and runtime identifiers, raw evidence links, semantic differences, regression dispositions and the largest observed turn. Re-run affected checks on any subsequent code change. Mark the migration complete only on the same final build with all removal, lifetime, correctness and performance criteria met.

## Coverage and handoff

| Contract | Tasks | Evidence required |
| --- | --- | --- |
| Identity, capabilities, equality and coordinates | 2, 3, 11, 16 | Both handle orders, snapshots, query and address reuse |
| Deep edits, generated builders, coercion and list copies | 4–6, 11, 16–17 | Typed consumer, activation tests, allocation and item counts |
| Pooled comments, immutable sides and exclusive ownership | 6–8, 11, 16 | Six forms, padding, independent releases and failure ledger |
| Scope exit, borrowed views and immediate slot release | 3, 5, 7, 11, 15–17 | Inert child disposal, expired aliases, one file result, immediate slot reclamation and bounded root teardown |
| Grammar order, aliases, diagnostics and record destruction | 2, 7, 11 | Eight-grammar traversal and matched edge census |
| Span placement, tables, formatting and standalone rendering | 8–11 | Both codecs, independent versions, joins and byte oracles |
| Publication, source retirement and interleavings | 10–16 | Failed file, stale parent, copied leaf, retries and zero residual dependency |
| Engine access, exported memory and disposal | 12–16 | Real binding traces, GC, teardown and allocation identity |
| Release decision | 16–17 | Matched reports, passing suites, A/A-calibrated ARM64 evidence |

The plan and prototype support review. Runtime performance and safety require the integrated checks above.
