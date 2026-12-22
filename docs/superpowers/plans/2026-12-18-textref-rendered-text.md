# TextRef rendering and exclusive ownership implementation plan

**Goal** — Give each structural allocation and each TextRef descriptor one owner. Count references only to backing entries. Let callers choose whether to return an independent result or update the current tree. Reuse compatible text and release displaced records before a successful update returns.

**Architecture** — Both operations use the same sparse JS draft, validation and bound builders. After a successful callback, `$with` publishes an independent copy of the selected receiver with its changes. `$update` applies the staged changes to the current owner in one commit. Each placement owns its structure, side bindings and cache. A live input read is optional. The native writer reuses safe spans, publishes complete output synchronously and finishes skipped text relocation and whole-root teardown in bounded turns on the owning thread.

**Stack** — TypeScript, generated grammar packages, Rust, Node-API, Vitest and Cargo. Use the toolchains pinned by the checkout. The baseline requires Node ≥24.12.0 and pins pnpm 10.32.1.

**Design** — Read the [TextRef specification](../specs/2026-12-16-textref-rendered-text-design.md) alongside this plan. Its [removal and replacement map](../specs/2026-12-16-textref-rendered-text-design.md#removal-and-replacement-map) is the symbol-level checklist. The plan sets the order. The [experiments](../probes/2026-12-17-textref/README.md) record baseline observations and models.

**Status** — Approved by the user on 2026-12-20. Executor: sittir-prototype, in its own worktree, from `master`. It replaces dedup plan Task 16, whose parked branch the experimental base builds on, and runs before the held Rust API. The API rows are the spec's [list](../specs/2026-12-16-textref-rendered-text-design.md#textref-rendering-and-exclusive-tree-ownership), approved the same day. The prototype and models are controls. All production steps and integration checks remain open. Check a step only with evidence from the relevant build. Record the tested revision, commands, failures and final measurements with the change. Step 2's first two items are on `fix/java-constructor-order`, PR 1, gated at its head; the rest of step 2 rides the switch.

**Amendment approved by the user on 2026-12-21.** The approval above covers the original API list. The user approved the additional [Rust and codec rows](../specs/2026-12-16-textref-rendered-text-design.md#model-slot-api-review) on 2026-12-21. [Step 2](#2-resolve-grammar-choices-at-hydration) records the agreed scalar behavior and those rows. The three independent defect fixes can start on the current codec.

## Ownership and edit semantics

Choose the operation at entry. Both callbacks receive `(draft, build)`. Ignore synchronous return values, including array method results. Reject async callbacks and promise-like returns. This supersedes the `undefined` requirement. A throw or rejection leaves the receiver, its live read and its views intact. No edit forces a render.

| Surface | Successful change | Read-only call |
| --- | --- | --- |
| `$with(callback)` | Publish a new owner containing the entire final receiver. Return its root. The original owner and views remain usable. | Return the identical receiver, even for a borrowed child. |
| `$with.slot(value)` and standalone `$trivia.with(...)` | Use the same independent publication as `$with(callback)`. | Follow the direct operation’s validation rules. |
| `$update(callback)` | [Update the existing owner](../specs/2026-12-16-textref-rendered-text-design.md#updating-an-existing-owner). Return `void`. All aliases of the root see the commit. Reacquire child views. | Return `void` and preserve the current views and read. |

Retire the proposed public `$edit` namespace. Use [ordinary draft arrays](#5-stage-edits-by-occurrence) inside either callback and assign `undefined` to clear an optional slot. Draft list and trivia changes follow the enclosing operation. No `$update.slot` variant.

On a borrowed function, `$with` publishes only the function and its descendants. The file stays unchanged. `$update` resolves the function’s live route, including hidden wrappers, and updates that occurrence in the file. A successful update keeps the existing owner and its registration. It retains no previous root or undo chain. Both operations can retain prior bytes for a genuine text dependency.

Exercise the following invariants in steps 5–10 and 15.

- Replace one fixed-width item in a live 6,400-item fixture through each operation. For `$update` require the same run, 6,399 unchanged sibling addresses and immediate release of the removed subtree. Resize the run separately. Transfer each surviving edge once. For `$with` require disjoint structure, one complete final run and an intact input. Verify equal edited values and rendered bytes.
- Distinguish a draft assignment from an owner commit. Replacing a draft binding immediately drops the draft’s old use. Only `$update` replaces a live slot, after the callback succeeds. Stage all fallible work before the first live write. Record the cost of the first edit with unfinished text relocation separately from a clean edit.
- Before reusing an address, verify that no outstanding cursor or replacement target can follow it, including a table projected by an unchanged sibling. Force reuse and check all prior views and input lookups. Preserve unaffected bytes and independently materialized positions.

## Start here

Review the [ownership contract](../specs/2026-12-16-textref-rendered-text-design.md#exclusive-structural-ownership), [scope rules](../specs/2026-12-16-textref-rendered-text-design.md#scope-boundaries) and [slot release rule](../specs/2026-12-16-textref-rendered-text-design.md#release-on-slot-replacement) together. Start with the baseline. The grammar and ownership work can proceed alongside JS editing. Integrate the new format and all its readers and destructors in one change.

| Work | Prerequisites | Result to review |
| --- | --- | --- |
| [1. Baseline](#1-establish-the-baseline) | Experimental revision and matching artifacts | Reproducible fixtures and comparison reports |
| [2. Grammar](#2-resolve-grammar-choices-at-hydration) and [3. Read handles](#3-separate-live-reads-from-node-identity) | 1 | The value alone answers structural questions |
| [4. Builders](#4-reuse-object-constructors-for-draft-builders) and [5. Drafts](#5-stage-edits-by-occurrence) | 1, then 4 before 5 | A private edit session, tested without changing public dispatch |
| [6. Transfer](#6-transfer-effective-values-and-immutable-trivia) and [7. Ownership](#7-give-each-structural-allocation-one-owner) | 2–3 for ownership, 2–5 for transfer | Every old read dependency has a replacement and a matching drop |
| [8. Codec](#8-define-the-side-and-target-codecs) and [9. Composition](#9-compose-replacements-in-base-slice-coordinates) | 6–7 for encoding, 8 for the production table writer | One tested wire format and an independent edit model |
| [10. Render](#10-stage-and-publish-rendered-output) and [11. Switch](#11-switch-the-runtime-and-remove-the-old-paths) | 2–9 | One coherent runtime with a synchronous cleanup reference |
| [12. Owner](#12-give-the-engine-exclusive-access), [13. Private storage](#13-hide-raw-views-and-separate-private-storage) and [14. Exports](#14-transfer-exported-allocations-to-the-buffer-finalizer) | 11, then 12 → 13 → 14 | Checked engine access and proven buffer lifetimes |
| [15. Cleanup](#15-resume-retirement-on-the-owning-thread) | 10–14 | Bounded relocation, release and retries |
| [16. Acceptance](#16-prove-the-integrated-result) and [17. Measurements](#17-measure-the-release-candidate) | 15, same revision for both | Evidence for correctness, removal, memory and speed |

### Pull requests

Each is its own PR from `master`, in this order (the user, 2026-12-20, "As proposed (Recommended)"). Each lists its API rows, runs the project's full gate once at its final head and, where it can move arena or object timings, a paired run against `master`.

1. **Java constructor order.** Step 2's first two items: `new <B> @C D()` keeps its order through a forced structural write, which javac accepts. A grammar correction regenerated for Java alone.
2. **Standalone depth tokens.** Port the experimental branch's `6a9d4473c` ("keep standalone depth tokens from opening a layout") onto `master`, with its test and regenerated Python output.
3. **The switch.** Steps 1 and 3–11, with the rest of step 2. Switch both writers and release paths to [private TextRefs and counted backing entries](../specs/2026-12-16-textref-rendered-text-design.md#textref-ownership-and-encoding) together. Step 11 deploys no subset, so the steps before it land in this PR, not separately.
4. **Exclusive access, buffers and cleanup.** Steps 12–15. Expose descriptor liveness separately from backing counts and verify relocation after descriptor reuse.

Steps 16 and 17 are the evidence the last PR's merge question carries. Before any code, the first report is the census of step 1: for each section of the [removal map](../specs/2026-12-16-textref-rendered-text-design.md#removal-and-replacement-map), which symbols exist on `master`, which only on `ef805f1`, and which have changed since.

### Global constraints

- Use identical ownership rules in `object` and `arena` storage. In `$update` move a surviving local edge once. In `$with` copy all surviving structural occurrences, including unchanged runs and sides. Additional placements and inputs owned by another tree need independent structure. Share only immutable source, output and pooled spelling bytes. Each addressed leaf or nonzero tag 1 payload owns its own immutable descriptor. This supersedes per-descriptor reference counting. Borrowed views expire on a changed `$update` or owner release. Remove `scope.keep()` and implicit retention of whole successful attempts. No public `$copy()` or escape operation.
- Keep the one-word addressed leaf and inline blank-kind compound span. Copy the descriptor fields for a new placement. A surviving edge can transfer its descriptor without touching the backing count. Inline spans count the entry directly. No global edit list, persistent move chain, per-node epoch, read-wide ownership of records or inferred source formatting map.
- Keep a single public node model. A handle with a live read has additional operations. Preserve `$query().$children` as a query view, with no general child array on a node. Use grammar slot order and current list order.
- Both callbacks can batch several changes. Reject conflicting reentrant writes to the same owner. Before `$update` computes changed spans, finish pending text relocation on that owner. For `$with` resolve effective text while copying. Leave source cursors and references intact.
- Keep generator inputs authoritative. Regenerate every affected grammar, declaration and native binding together. Update the glossary for new exported declarations and JSDoc for the hand-written public surface. Preserve the [project checks](../../../.claude/coding-standards.md).
- No exposed path loses its memory guard before the corresponding lifetime tests pass. No worker, lock, reference-counted engine clone or borrowed native state crosses a cleanup turn.

### Review focus

1. A defaulted second callback parameter can make `callback.length` equal one. Destructuring must still work. Cover it in step 5.
2. A saved item survives removal and reinsertion. Two positions can reference the same draft item during a swap. Each final placement owns distinct structure. All draft views expire on exit. Cover these cases in step 5.
3. An explicit empty side overrides an inherited header value even after another edit and a render. Cover it in step 6.
4. The same input is placed in two owners. Render one occurrence alone while an older relocation waits, then exercise each operation on equivalent inputs. Keep positions already materialized by value and the other owner’s state. Prevent stale cache writes. Cover it in steps 10 and 15.
5. A metadata allocation retires while the data remains live, and detachment of a second buffer fails. Retry just the remaining work and refuse early ID reuse. Cover it in step 14.

### Working conventions

Paths in task file lists are relative to these directories unless written from the repository root. New files are proposed destinations. Existing symbols and removals name the code on `master`, as the specification's removal map does.

| Area | Directory |
| --- | --- |
| Common, types, emitters | `packages/common/src/`, `packages/types/src/`, `packages/codegen/src/emitters/` |
| Core, arena | `rust/crates/sittir-core/src/`, its `arena/` directory |
| Parity | `rust/crates/sittir-parity-tests/tests/` |
| JS fixtures | `packages/rust/tests/`, plus matching language fixtures where indicated |
| Grammar outputs | `packages/<language>/src/`, `packages/<language>/native/`, `rust/crates/sittir-<language>/` |

Use the numbered tasks as review units. For each change first reproduce the specified failure or baseline behavior. Run the named tests after implementation, then the applicable [verification commands](#verification-commands) before committing. Keep fixture changes with their explanation. A task that prepares a format tests it in isolation until step 11. Never enable a production writer while an existing reader or destructor still interprets its bits differently.

## 1. Establish the baseline

**Files** — [Development instructions](../../../DEVELOPMENT.md), [probe index](../probes/2026-12-17-textref/README.md), [draft checks](../probes/2026-12-17-textref/draft/README.md), [ownership replay](../probes/2026-12-17-textref/ownership-replay/README.md). Put new integrated assertions in the test suites named below. Compare the [full-copy model for `$with`](../probes/2026-12-17-textref/ownership-replay/exclusive.md) with the historical sharing replay.

- [ ] Record the base: the `master` commit the implementation starts from. Build `ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3` only as a measurement control. Use one worktree: detach it at the revision being measured, install and regenerate there, then return. Never add a second worktree. Record OS, CPU, Node, pnpm, Rust, build flags and grammar stamps. Capture [validation reports](#verification-commands) by storage before changing behavior.
- [ ] Run the baseline-only commands below against an `ef805f1` build, with this plan's probe directory present. The draft experiment imports private JS internals and the ownership experiment intercepts an old method. Preserve these historical controls. Port relevant assertions to public calls. Check preserved inputs and independent ownership through `$with`.
- [ ] Reproduce the two wrapper holds with `const A: [u8; 2] = [x, f(y)];`, leading and trailing comments and a second function carrying either zero or 4 MiB of padding. Keep separate cases for a new list, a rebuilt list, a call placed in another owner and a separate live owner. Log holders, directory, descriptors, backing entries, raw JS caches and counts after each operation.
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

The review baseline has 21 passing draft tests. Its table model exercises 1,884 histories. The ownership replay covers 1,411 accepted inputs and 1,216,780 text positions. Use its capture hashes to identify a changed corpus. Keep the standalone Rust lookup, replay and JS comparisons separate from production timing. Run `python3 -B "$probe/exclusive.py"` from the capture output directory. The full-copy model estimates logical record and run payload for a shape-preserving `$with`. It averages 143,614.22 bytes for the entire file and 239.81 bytes for the nearest compound item. These results have different scopes. Neither measures `$update`. The older replay compares two policies with shared structure. None of the models measures production allocation, edit time or release latency.

## 2. Resolve grammar choices at hydration

**Files** — `packages/java/grammar.sittir.ts`, `rust/crates/sittir-node-macros/src/` (`attrs.rs`, `expand.rs`, `hydrate.rs` and `views.rs`), arena `admit.rs`, `hydrate.rs`, `site.rs` and `run_nodes.rs`, core `query.rs`, `read.rs` and `engine.rs`, emitters `render-module.ts`, `node-projection.ts`, `client-utils.ts` and `wrap.ts`, common `query.ts`, `query-holds.ts`, `portable/classify.ts` and types `query.ts`.

**Interface** — Hydration produces the admitted build kind, form, slot, site and net depth. A structural cursor consumes that shape and an item index. The input occurrence index supplies lexical bounds separately.

**PR 3 handoff (2026-12-21).** The user decided, “Keep ordinary scalar fields on both paths.” The local `ca3d298e7` in `feat/textref-switch` is a placeholder for the five Rust bit captures. Preserve it and the independent traversal work in `400f6d4d6`. No reader, parity expectation or dependent commit may rely on a blank-kind flag for these fields. Land this spec and plan amendment on `master` first. Bring it into `feat/textref-switch`. Replace the placeholder in a new commit on top before integrating captures or opening PR 3. List the [Rust and codec changes](../specs/2026-12-16-textref-rendered-text-design.md#model-slot-api-review) separately from the approved JavaScript surface.

**Reconcile on the prototype branch.** Preserve the baseline and completed hydration evidence from `1ae113507`. In step 2 keep that evidence beside the new scalar checks. In step 11 keep the temporary location lifetime in the Read and query row and the trailing choice rules in the Layout row. The query consumes scalar and node hits from the shared decoder. The public `slot_into` visits nodes only.

**Parallel work.** A second contributor can prepare source fixtures, compiler checks and expected hits from the old router and object evaluator independently. Keep the derive, shape definitions, native reader and regeneration with one owner. Integrate the comparisons here before the step 11 switch. Track the two projection fixes below independently against the current codec; the [standalone rendering fix](#10-stage-and-publish-rendered-output) is made in step 10's writer. Each starts with a failing test. Carry the tests across the switch. Coordinate regeneration with the prototype owner.

- [x] Add witnesses to parity `child_order.rs`, `navigation_parity.rs` and `ordinary_rows.rs`. Force Java structural output after dropping parser state. Demonstrate that `new <B> @C D()` is reordered on the base. Compile a generic constructor with a type-use annotation using `javac` and require accepted syntax, with multiple annotations kept in list order.
- [x] Correct the Java choice at its authored definition and regenerate. Emit `new`, constructor type arguments when present, annotations, type, arguments and optional body. Compare a fresh build and a forced write. Treat an unsupported combination as an existing read refusal.
- [ ] **Replace the provisional bit entry first.** In `render-module.ts` and `node-projection.ts::captureArgs`, emit the presence spelling as `#[slot(number = 0, capture = "byte", spelling = "b", word = 2, bit = 0)]` for the Rust example. Derive the spelling and ordinal from the model for every such field. Read `spelling` in `attrs.rs`. In `views.rs`, remove the `presence_slot` fallback to `KindId::BLANK` and emit `BodySlot::TextFlag` only in the numbered table. Leave `order` and edges unchanged. Handle every exhaustive match and reject an unspecified spelling. Replace the provisional derive assertion in the same commit. Regenerate the affected outputs.
- [ ] Use the grammar/display pair and `__stored_kind` once during hydration. Resolve compound headers, leaf kinds, named units, flags, counts and forwarded envelopes. Keep temporary locations only long enough to attach trivia, compute positions, diagnostics and layout. Capture optional trailing choice before losing the live list. An absent choice preserves the writer default. A present choice changes only the trailing bit, subject to explicit `Setting::fill`.
- [ ] Verify the existing `nodeSlotNumbers` stamps from `2eb401e16` after regeneration, including appended helper fields. Exclude `$verbatim`. Reuse the stamps for hydration, `Route::Slot` and the dense `RecordShape.slots` table. Test a helper, a different render order and a token with a leading fallback field. Check the table against each generated query row by kind, storage key and number. The step 2 census found zero differences across 2,519 slots in 1,224 routed structs, 111 interiors and two envelopes. Preserve those numbers. Update the comments on `Slots`, `Router`, `Route::Slot` and capture order.
- [ ] Check all five Rust `char_literal_*` forms with and without the byte prefix. A set bit yields one text hit `b`, an unset bit yields none. Both slots are available. Neither yields a child, unit, kind or editable route. Preserve kinded flags and counts. Assert the same slot numbers and spellings in generated JS and Rust.
- [ ] Exercise the existing generated text and bit writes against the corresponding build. During comparison, let a test adapter read opacity from the current wire fallback cell. Feed that state into the shared reader. The production codec changes in steps 8 and 11. Do not add a fallback index to `RecordShape` or a second permanent reader.
- [ ] Implement the [shared slot decoder](../specs/2026-12-16-textref-rendered-text-design.md#model-slots-after-hydration). Keep `slot_into` as the node projection and reuse the `HeldSlots` loop in `slots_into` for render order. Exercise the value projection beside the old `slot_hits` in direct plans and filtered, paged queries. Compare availability, ordered hits, node kinds or absence of a node, exact bytes, counts and first/last. Check early stop independently. Keep the old production reader through step 10.
- [ ] Cover Rust `b'a'` and `'a'`, `1u8` and `1`, a non-ASCII text slot, an empty matched string, a missing optional, an empty list, an unknown slot and a token that takes `$verbatim`. Reuse `interior_affixes.rs` to exercise the TypeScript escape matcher with `\x41` and `\x1`. Check matcher refusal independently from parsing. Use a real opaque scanner witness below for the round trip and absence of structured hits. Test `Present` and `Count(min = 0)` separately. Include a kinded keyword, an aliased record, ordinary and forwarded envelopes and a malformed cell. Compare arena and object results. Check that the slot values match a fresh build, the scalar fields add no children and a forced write reproduces the expected text. Verify each omitted parser occurrence lies inside an opaque region before excluding it from comparison.
- [ ] Reproduce the [projection failures](../specs/2026-12-16-textref-rendered-text-design.md#token-projection-check) in `interior_affixes.rs` and parity tests. Compare parser diagnostics, kind, scalar fields, slot hits and spelling separately. Use Python `bf"a"` as a permanent opaque scanner control with no structured hits. Never substitute an error node.
- [ ] [Java numeric separators](https://github.com/refactory-lang/sittir/issues/1442). First add a failing test for `0b1_0` with `0b10` as a passing control. Preserve separator metadata in the generated matcher and guards. Regenerate and require prefix `0b`, content `1_0`, absent suffix and no fallback. Check all nine literals across six forms and a forced write.
- [ ] [Python raw string ends](https://github.com/refactory-lang/sittir/issues/1443). First add failing tests for CRLF, lone CR and LF-only scanner ends. Correct the authored `string_end` rule and regenerate. For source bytes `72 22 5c 0d 0a 22`, require content `5c 0d 0a` and quote `22`. Verify all 30 end spellings, no fallback and no duplicated content in the holder.
- [ ] Exercise the replacement slot walk alongside the old representation in tests. Cover `listed_into`, `list_cell`, both `slot_hits` paths, sibling and paged descendant cursors, field names, flags, interior captures, absent versus empty slots and the object's query projection. Verify Python `match`, TypeScript `type` in expression position, Rust `union!(a)` and a reordered list with comments. Match the selected build form after the parser is gone.
- [ ] Keep `error_regions` and public diagnostics in original order. Test `($)`, an error root, a missing token and C# `#line 1 // c` with a final LF. An opaque directive must reproduce the comment once. No additional recovery tree or fabricated missing text. Commit the grammar correction and the independently testable traversal work. Retain old wire readers until step 11.

## 3. Separate live reads from node identity

**Files** — Common `handle.ts`, `record-view.ts`, `built-ref.ts`, `built-arena.ts`, `equals.ts`, `node-data.ts`, `read.ts` and `query.ts`. Generated accessors and wrappers. Core `engine.rs`, `query.rs`, arena `run_nodes.rs`, `built_write.rs`, `admit.rs`, `built.rs` and `view.rs`. Types `node-surface.ts` and `engine-api.ts`.

**Interface** — The stable root handle resolves its current storage through its owner. Every editable borrow that escapes navigation or a query carries a revocable root token and an exact physical route in JS. Each step records the ancestor address and allocation identity (or a weak reference to stable object storage), slot ordinal and any item index or side site. Include actual holders and hidden wrappers even when the accessor flattens them. A position or snapshot returned by value contains its own immutable facts.

- [ ] Add JS `textref-capabilities.test.ts` and extend parity `read_spans.rs`. Read a child and query before a changed `$update` and reacquire them after it. In arena storage prior views must fail to read even if the same address is reused. In object storage their reads are unchecked and return the data they hold, and in both storages a prior view's `$update` is refused. For `$with` verify both original views stay valid. A new result and its descendants have no original input permissions. Two views of one live placement agree. Repeated placements compare distinct. Equality cannot transfer input permissions. Preserve unplaced literal and object equality rules.
- [ ] Store the original parent occurrence, bounds, line starts and column conversions in the live directory for input positions. Pass read identity explicitly through `read_named`, `errorsOf`, source predicates and position lookup. Check handle lifetime, allocation identity and membership before lookup. Validate kind, shape, engine, bounds and cycles once at admission. Validate incoming placements during staging. Test a root alias across a form change. Keep the root type stable at the grammar kind. Check the optional body through a second alias after removal. Restrict form-specific narrowing to revocable views and check read capabilities at use.
- [ ] Extend the route on each manual field, list and trivia access as the accessor walks the physical cells. Record the actual index even for an inline item. Share immutable step prefixes within a token. A narrowed view keeps the same route. Do not retain parent views, add parent pointers to records or use the input position directory to recover edit routes. Exercise built and input-backed values, including two indistinguishable spellings under different wrappers.
- [ ] Start each query at its receiver’s route. On the existing traversal push and pop physical steps on a reusable stack. Carry that state across paging and resume. Snapshot only the routes of escaping editable results before reusing the stack. A filtered result index can differ from its physical list index. Cover direct and indexed hits, sibling traversal, both `slot_hits` paths, nested queries and narrowed captures. Extend address-only result producers. Carry a batch-local prefix table and per-hit route index across the native boundary as specified in the [query migration](../specs/2026-12-16-textref-rendered-text-design.md#5-separate-input-descriptor-and-spelling-lifetimes). Release the batch after decoding. Test a resume after the origin changes. Reject a bare address as an editable borrow. Never search the owner for a match.
- [ ] In arena storage, before dereference check owner liveness, engine, token and allocation identity. Object storage reads add no check; its `$update` checks the token once per call. Validate the expected kind and site on the live allocation and check each edge before following it. Reject expired, incomplete or ambiguous routes before calling user code. For a changed `$update` check the saved locations against the owner’s current token and combine them with draft routes without descending from the root again. Visit the affected ancestors directly to refresh or invalidate enclosing caches. Locating the slot takes work proportional to depth with no root scan or sibling walk. A changed `$with` copies only the selected receiver.
- [ ] Cache accessors under the current token. Disposing a borrow cannot release the parent. On a successful `$update` with writes, replace the token, invalidate all prior child and query views and clear accessor caches. Remove live input lookup rights and retire the read directory before address reuse. Preserve materialized snapshots and positions. A no-write call or rejected edit retains the token and read. Revoke current views on owner disposal.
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

**Interface** — Generate callable `$with` alongside `$with.slot` in `WithOf` and `BoundWithNode`. Give `$update` the same callback and a `void` result. Share parameter and builder types on `WithNode`, `WithSlot`, leaves and wrappers. Type the `$with` result against the ordinary receiver kind, permitting a no-write identity without promising read capabilities from the callback return type. Keep precise destination checks. Omit `$update.slot` and the proposed `$edit` namespace. Reject stale or ambiguous borrowed routes before invoking a callback. Use the following examples on separate fixtures.

```ts
const extended = fn.$with((d, build) =>
  d.parameters.push(build.parameter({ name: 'count', type: build.identifier('Count') }))
)

fn.$update(d => d.parameters.unshift(...d.parameters.splice(1, 1)))
```

Run the matrix inside **both** callbacks on `xs = draft.parameters` starting with `[a, b, c]`. Follow the [array contract](../specs/2026-12-16-textref-rendered-text-design.md#list-operations-on-drafts). This replaces the earlier restricted proxy, strict bounds and custom move method.

| Operation | Draft expression | Expected result |
| --- | --- | --- |
| Append | `xs.push(x)` | Returns 4, list is `[a, b, c, x]` |
| Insert | `xs.splice(1, 0, x)` | Returns `[]`, list is `[a, x, b, c]` |
| Remove | `xs.splice(-2, 1)` | Returns `[b]`, list is `[a, c]` and saved `b` remains usable in the callback |
| Replace | `xs.splice(1, 1, x)` | Returns `[b]`, list is `[a, x, c]` |
| Move | `xs.push(...xs.splice(0, 1))` | Returns 3, list is `[b, c, a]` and saved `a` edits index 2 |
| Reorder | `xs.reverse()` | Returns `xs` with order `[c, b, a]` |
| Select | `xs.filter(x => x !== b)` | Returns a new `[a, c]`, original order unchanged until assigned |
| Optional slot `.remove()` | `draft.body = undefined` | An optional body becomes absent. Reject the same write to a required slot. |

- [ ] Adapt the [draft tests](../probes/2026-12-17-textref/draft/README.md#checks) to both writers. Start both examples with `fn foo(a: i32, b: i32) {}`. Check that `extended` adds `count: Count` while the input stays unchanged. The second example returns `undefined` and updates the same owner to `fn foo(b: i32, a: i32) {}`. Verify ordinary reads see the pre-commit tree during the callback. Reject same-owner nested writes through all edit routes. Test independent owners on the same engine and another engine, defaulted destructuring, an unused builder and ordinary builders inside the callback.
- [ ] Add `$update` tests for a single live tree, address reuse and immediate release, red first against this step's private session. Each turns green at the step that builds it: single-tree commit here, immediate release at step 7. Step 11 points them at the public call.
- [ ] Borrow the receiver and ordinary inputs. Reject a released receiver even on a no-write return. Validate view tokens for all surviving inputs. Reject a committed donor substitution before reading an old binding. Release an overwritten donor and succeed, then release a still-used donor and require failure. End active borrows before release or address reuse. Run user code outside native access. Expose lazily resolved properties by occurrence, including traversing a root or a subtree. Store overrides separately. Validate a scalar identifier name at both the token and destination before replacing a prior value. In TypeScript accept `class` as an identifier where admitted but reject it as a function name. Verify a bare rename requires no original slot read or constructed leaf, and reading `draft.name.text` later works.
- [ ] Use a revocable proxy over an array. Check `Array.isArray`, indexed reads and writes, `length`, enumeration, spread, destructuring, `at`, `find`, `map`, `filter`, `reduce`, `slice` and copying methods against JS arrays. Results contain the same draft items until exit. Changing membership in a returned array affects the draft only on assignment. An edit to an item it contains is visible immediately.
- [ ] Keep indexed overrides sparse. Specialize `push`, `pop`, `shift`, `unshift` and `splice` on ranges of original positions and inserted items. Compare 2,000 seeded operations with a JS array after every step, including return values, negative starts, clamping, omitted arguments, replacement, truncation, `copyWithin`, `fill`, `sort` and `reverse`. Preserve separators, trailing choices and aligned trivia. Reject a custom `move` in types and at runtime.
- [ ] Remove a saved item, edit a child and reinsert it with comments intact. Repeat after an insertion, across compatible lists and with no reinsertion. A detached edit affects only its eventual placements. Verify two-way swaps by destructuring, temporary duplicate references, final duplicates and cycles. Reusing a draft item aliases it only during staging. Two uses of a construction token get distinct draft items. On `$update` transfer a surviving original once and copy additional placements. On `$with` copy every placement.
- [ ] Validate admitted items on insertion, then density, minimum cardinality and form constraints on the final reachable arrays. Remove and reinsert the only required item. Exercise `delete`, growth by `length` and assignments past the end. Repair holes before exit in one case and require rollback for unrepaired holes or a final empty required list in another. Require no write for an empty splice, a read or a pop on an empty list.
- [ ] Verify concise arrows returning the result of `push`, `splice`, `sort` and assignment in each editor. Ignore other synchronous results, including a different live node. Verify that returning a filtered array alone preserves the receiver. Check inferred returns, indexed swaps, typed array callback parameters and wider grammar inputs on insertion methods. Reject statically known async returns and enforce runtime rejection of thenables even through a synchronous wrapper.
- [ ] Reject async and generator callbacks, use after exit, cross-session values and invalid placements. Throw after a draft write and after extracting a builder. Verify the live slots, views, read and registration stay intact. Revoke draft views, tokens and bound builders on every exit. Assert the return and identity rules in the [operation table](#ownership-and-edit-semantics). Run the same writes on two equivalent fixtures. Compare the `$with` result against the owner after `$update`. Verify no published partial change on either failure path.
- [ ] Drop each displaced slot’s use immediately. A saved array item can still carry its overrides, without a session-wide list of removals. End all saved view access on callback exit. Keep pending payloads in a session-owned `WeakMap` keyed by opaque tokens. Clear the map and session links on exit. Test retained tokens, stale views and builders after success and failure. Removing one use leaves other placements and reusable tokens valid. Draft assignments never free live donor records. Test invalid replacements, repeated writes, clears, moves and abort after a draft displacement.
- [ ] Test 6,400 items with one indexed read and eight fixed-width replacements. Require lazy JS access in both modes. Measure front insertion and one-item removal. Require zero reads of the shifted suffix and no unrelated views during staging. Count separately the items returned by removal and the final run writes. For `$update` require the same run and 6,392 unchanged sibling addresses. Side-only edits and unrelated fixed-slot writes also leave that run intact. A batch requiring a different length writes one replacement run in final order. For `$with` require a separate final run even on a side-only edit. Edit a single borrowed item through `$with` and assert no outer run or siblings are copied. Commit the private session and tests. Activate in step 11.

## 6. Transfer effective values and immutable trivia

**Files** — Common `utils.ts`, `built-arena.ts`, `node-data.ts`, `read.ts`, `leaf-literal.ts`. Arena `side.rs`, `site.rs`, `write.rs`, `built_write.rs` and core `trivia_store.rs`. Add JS `immutable-sides.test.ts`. Extend parity `comments_at_parse.rs` and `trivia_placement.rs`.

**Interface** — Use one placement and transfer operation for direct setters, list edits, `$with`, `$update`, `$trivia.with`, `Arena.copy` and `Arena.view`. Resolve inputs while live, stage prepared changes and record surviving old-to-new slot and item correspondences. Choose independent placement for a new owner. Only the `$update` commit changes live slots.

A standalone side edit returns an independent result. Its draft counterpart returns nothing and stages a change on one occurrence. Test it under both callback forms. Use the grammar’s actual names for each fixture.

```ts
const cleared = node.$trivia.with({ leading: [] })
list.$update(draft => {
  draft.items[1].$trivia.with({ leading: entries })
})
```


- [ ] Reproduce both links from `ArrayExpressionList` and `ArrayExpressionListElements`. For each, trace every reader in the [transfer map](../specs/2026-12-16-textref-rendered-text-design.md#1-transfer-values-before-discarding-either-parsed-link). Test leading and trailing comments independently, a clear followed by another edit, the second of two equal units, a recordless leaf, a standalone root leaf and a forwarded envelope. Include the refusal to strand an inner comment when filling an empty node.
- [ ] Read presence before any empty-array default. Resolve explicit edit, then supplied replacement side, then aligned inheritance. Preserve an explicit empty sequence. Realign leaf and unit sites synchronously using the known edit mapping. Drop deleted sites. A whole replacement list uses retained identity in occurrence order. Copy effective syntax choices without saving a coordinate into the old read.
- [ ] Place a complete fitting leading or trailing layout-only side in the header. Store each other sequence whole in sorted per-holder rows, keyed by site and side. Keep clears distinct where meaningful. Give each occurrence its own row descriptors, lower block, sequences and typed comment records. Never edit a donor or cache a row index across holders.
- [ ] Intern all comment spellings during hydration, including nested typed captures, empty text and captured line endings. Preserve exact delimiters and typed structure. Assign a distinct identity to each placement. Compare ordinary line and block comments plus inner and outer line and block docs against built versions. Check `content().doc().$text()` for the final LF. Place the comment independently, release the input and verify the 4 MiB pad adds no proportional retained storage.
- [ ] Repeat the Java creation comparison, a fresh build against a write through templates, with the read's source released.
- [ ] In `$with` walk the complete surviving receiver once, materializing only final placements. Allocate disjoint records, wrappers, runs, side blocks, child sequences, comment records, TextRef descriptors, arrays and caches. In `$update` keep unchanged local edges in place. Prepare changed runs with a non-owning index for each moved local occurrence. Transfer a surviving edge into one final placement only. Copy external donors and repeated placements iteratively, remapping every structural and descriptor address. For a compatible slice retain the same byte entry and bounds. For an independent leaf placement use the existing spelling admission rule. Cover object arrays, rebuild inputs, hidden wrappers, independently placed pooled leaves, compatible slices and typed comments. Reject active-path cycles. Verify no cross-owner structural references, duplicate owning edges or donor mutations. On error unwind only unpublished entries and staged text holds. Commit transfer helpers and fixtures.

## 7. Give each structural allocation one owner

**Files** — Core `arena.rs`, `engine.rs`, `trivia_store.rs`. Arena `hydrate.rs`, `built_write.rs`, `write.rs`, `count.rs`, `source.rs` and `text_ref.rs`. Common `built-arena.ts` and `engine.ts`. Extend parity `read_census.rs`, `parsed_release.rs`, `pool_bytes.rs`, `arena_from_records.rs` and `release_wide_list.rs`. Include common `create-engine.ts` and `pending.ts`, types `engine-api.ts` and `index.ts`, `packages/rust/tests/commit-scope.test.ts` and `packages/common/tests/file-verbs.test.ts`.

**Interface** — Track one owner per structural allocation and per addressed descriptor. Use a single count per backing entry shared across kinds. Use one ownership ledger for each unpublished operation. The [lifetime map](../specs/2026-12-16-textref-rendered-text-design.md#5-separate-input-descriptor-and-spelling-lifetimes) defines the exact producer and destructor pairs.

| Owner | What it keeps | Terminal action |
| --- | --- | --- |
| Live parse owner | Stable root and optional private directory | Revoke old views and retire the directory on the first changed `$update`. Release remaining storage on disposal |
| Directory | Input entry, positions and starts | Drop those entries once, never walk records |
| Root registration, child cell, item or side placement | One exclusive record | Release once through its shape |
| List cell or side binding | Private run or sequence | On displacement walk and free all removed entries synchronously |
| Leaf cell or nonzero tag 1 target | One exclusive descriptor with one backing hold | Free the descriptor on displacement and release the hold once |
| Inline `SideRecord.at`, direct byte owner or temporary byte hold | One backing entry per use | Drop that hold directly. Evict keys on the last drop before reuse |
| Borrowed child, tag 0, projection or deletion | No owned text | No drop through the borrow |
| Tree owner | One table per compatible group, one private target per row | Unregister projections on replacement. Retire empty groups. Drop a nonzero tag 1 payload once |

- [ ] Build the census over the same 10,299 inputs. Reconcile the historical 81,627 records, four run references already in cells, 4,950 side placements, 602 nested errors and four unplaced directive comments. Omit raw descendants. Require exactly one owning edge per record, run, side, sequence and addressed TextRef. Include list leaves, root leaves, typed comment children and nonzero tag 1 targets. Verify zero navigation rows, structural count mutations and directory-owned records.
- [ ] Exercise success, no-root and abandonment. Transfer the initial source count at `open_read`. Transfer directory and root to the successful handle, drop an unneeded directory once, and return the source once on abandon. Mark ownership when filling each cell. Transfer the first unowned extra into a sequence and copy additional placements. Queue only the tops of discarded subtrees.
- [ ] Validate every shape at hydration, including zero-cell shapes. Route exclusive record drops through `release_record` and list drops through `Held::Run`. Use live, retiring and free states for descriptor allocations as for records. Only backing entries have reference counts and overflow handling. Evict individual native and JS pool and decoded-text keys before reuse. Keep allocator occupancy independent of spelling lifetime.
- [ ] Replace descriptor interning with allocation per placement in both writers using the [descriptor and entry removal list](../specs/2026-12-16-textref-rendered-text-design.md#5-separate-input-descriptor-and-spelling-lifetimes). Remove all descriptor retain/release counts, including per-read chunk holds. Keep byte interning. For copies, acquire a backing hold for each new descriptor or inline span. For transfers, move the existing obligation once. For replacement, secure the new hold before dropping the old one.
- [ ] Place the same spelling twice in one kind, then once in another. With no other users require three distinct live descriptors, one entry with three holds and no descriptor-count operations. Drop one, immediately reuse its address, then release the others in both orders. Check separate spellings in one chunk. Inject failure before and after acquisition, and verify no leaked allocations or double drops. Include a copied source slice and a same-backing rebase.
- [ ] Inject failures during validation, staging and reservation. Undo outstanding text holds and retire only private entries via `retire_placed`, returning the input separately on parse failure. Verify a failed `$with` registers no result and drops no live input. For `$update` reserve release-stack capacity before the first live write. Commit without allocation, callbacks or yielding. Publish prepared slots, transfer each surviving local edge once and destroy the remaining displaced records, runs and sides synchronously by shape. Use a nested run with typed comments and budget one. Before `$update` returns require removed allocations ready for reuse, no queued displaced record and balanced text holds even with a second kind and neighboring spelling. Force reuse, then abort a later operation to rule out duplicate destruction.
- [ ] Remove `CommitScope.keep`, `CommitMark.kept`, `#keep`, `#kept`, adoption exceptions and the `#settle(mark, true)` success path in `Arena.attempt` that implicitly keeps every allocation. Keep disposal-only scopes in both modes. Register parsed and built roots and each changed `$with` result in the innermost scope or the engine outside scopes. A no-write `$with` registers nothing. Calling `$update` preserves the owner’s registration even inside a shorter scope. Check an inner scope releasing only its independent result while the updated outer root survives. On early release unregister them. Check nested scopes, invalid close order, repeated disposal, engine teardown, released borrows and no-write edits of outside owners.
- [ ] For `render(fn)` and `create(path, fn)` select one private result before closing the attempt. For a whole local root move only the registration, preserving its owner identity and unfinished jobs. Revoke aliases through the separate attempt token. Otherwise copy only the selected borrow or outside input. Test a result rendered inside the callback with pending relocation before it moves. Release all other intermediates. Reject a result already disposed in a nested block. Preserve external owners. Cover setup failures and escaped aliases. Keep direct `write` a borrower.
- [ ] Verify `Rendered` owns its private result until disposal. Exercise `createRenderHandle` through repeated saves, first print, disposal without rendering and failure. Keep `Pending` alive through pre-commit diff and all hooks. Exercise `pendingFile` through await, async disposal, delayed hooks, refusal, failed write and abandonment. Verify exactly one final release, even on cleanup error. Commit the lifetime and rollback primitives behind the coordinated switch.

## 8. Define the side and target codecs

**Files** — Arena `side.rs`, `count.rs` and core `arena.rs`, `napi_engine.rs`. Common `record-cell.ts`, `engine-boundary.ts`, `built-arena.ts`. Emitters `__tests__/native-typings.test.ts`. Extend parity `span_text_ref.rs` and `deep_read_words.rs`.

**Interface** — The Rust definition supplies the exported constants. Add fixtures for the [wire contract](../specs/2026-12-16-textref-rendered-text-design.md#4-switch-both-side-codecs-and-the-release-walk-in-one-change). Test the new encoding in isolation before the binding switch.

| Field | Required encoding |
| --- | --- |
| Table | Bit 3, one borrowed address into a table owned by this tree in the old field position, requires a base slice |
| Opaque token | Outer mask bit 30, zero words. Require an inline blank-kind slice of the complete pooled entry at offset zero. No table or active model fields. |
| Trailing choice | Bit 24 present, bit 29 value, no words. Reject value without presence |
| Vacated bits | 10, 11, 14, 17, 18 and 26 stay unused |
| Compound span and link | Blank-kind inline `at`. At most one lower link to rows alone. Keep `AT_SITE` and `DEPTH` |
| Table body | Row count followed by sorted triples of old start, positive UTF-8 length and target address |
| Target | Two words. Tag 0 borrows a strictly descending record in the same tree. Tag 1 with a nonzero payload owns a private TextRef and one backing hold per target. Only tag 1 with payload zero encodes deletion |

- [ ] Add `SideRecord.opaque_token` and the mask and export from the [API review](../specs/2026-12-16-textref-rendered-text-design.md#model-slot-api-review). Update `SideRecord::fields`, `SideFacts`, `mask::ALL`, `RowFields::next_after`, `sideUnderRows`, `CODEC_KEYS` and both release walks. Exercise marked and unmarked spans with the same bytes in Rust and JS. Reject missing `AT`, a whole-string tag, a partial entry, a non-interior kind, active model words, a table, `AT_SITE` or a marker on the lower rows block. No marker payload or extra release.
- [ ] Round-trip a side at 65,533 and 65,534 bytes through native and JS readers. A short linked outer span occupies five words, six with a table. Extended length adds one. Test two successive rebuilds, a missing table, all three trailing states and all variable slot fields.
- [ ] Round-trip [the TextRef fixtures](../../../rust/crates/sittir-core/src/arena/text-ref-forms.json) in both directions. Verify a one-word leaf address and private descriptors of two words for whole strings, three for slices through 65,533 bytes and four for slices starting at a length of 65,534 bytes. Include a short slice at a large offset, a slice of 65,535 bytes and a whole string of that same length. Reject truncated extended lengths.
- [ ] Encode a fixture with native constants and decode it in JS, then reverse the direction. Compare every field offset and the final cursor. Check exclusive transfer of a lower block during cache replacement, separate rows on repeated donor placement and one final drop each of the block and outer backing. Keep a fixture from the old codec and require rejection before decoding at step 11.
- [ ] Reject a second link, an obsolete lower span, unknown target tags, invalid lengths, out-of-bounds or cross-engine addresses and a target referring back to its owner. Reject cross-owner tag 0, cycles and reused target wrappers. Confirm two holders within one owner can project the same local table. Release projections in both orders and test rollback. Never release through a borrowed record address.
- [ ] Commit the codec fixtures and isolated primitives. Keep unaffected word and size assertions. Compare every changed golden word to a named changed field. Do not accept a blanket hash replacement.

## 9. Compose replacements in base-slice coordinates

**Files** — Add common `replacement-table.ts`, arena `replacement.rs` and parity `replacement_projection.rs`. Connect common `built-arena.ts` and core `arena.rs`. Use [the byte model](../probes/2026-12-17-textref/table.mjs) only as an independent oracle.

**Interface** — Given a base slice, an occurrence and the final surviving edits, return a sorted immutable table for a compatible group or a region for structural writing. A reader supplies its slice bounds. It does not consult parents.

- [ ] Pin `[f(x), f(x)]` with only `[9,10)` replaced by `long`. The second call moves from `[7,11)` to `[7,14)`. Assert the first call and a separately constructed owner replacing the same byte with `z` remain independent. Render the second call alone before and after rendering the file.
- [ ] For `$update` first drain only the affected owner’s pending relocations. For `$with` resolve effective text while copying. Group by backing, coordinates and proven occurrence ownership. Use the resolved base-slice coordinates and positive widths, sorted and disjoint. Replace a prior target at the same site, absorb covered rows and fold same-boundary insertions in grammar and side order. Test `[x,y]` → `[f(a),y]` → `[f(b),z]` before any render. An edit inside inserted text updates its enclosing target. Sort and merge once for a callback.
- [ ] Use a one-row bounds check or lower-bound search for the first row whose end exceeds the slice start. Refuse partial crossings, split UTF-8 or CRLF, overlapping ownership and bare zero-width insertions. Widen to an independently renderable owner with both joins proven, otherwise write structurally. Refuse an exact portable transformation if its promise cannot be met.
- [ ] Verify tag 0, tag 1 and deletion in both storages. Compare whole and enclosed projections to fresh bytes, including CRLF, multibyte edits and two independent owners. Register projections by local side address. For `$update` inspect every local group for displaced tag 0 borrows, even when a separately rendered ancestor has dropped its projection and an untouched sibling still projects the table. Before freeing targets, install prepared replacements or invalidate affected base slices and clear stale cache spans. For `$with` keep only rows for the selected receiver. Allocate private targets and remap tag 0 to copied occurrences. Copy nonzero tag 1 descriptors once per new target. Additional projections add zero backing holds. Verify one final release regardless of projection order. Drop disjoint rows, widen or fall back for an interval cut by the receiver boundary and never borrow a source table. Release the source before rendering the copy and repeat in reverse order. Retire empty groups. Initial reads build no table. A 6,400-row body uses 76,800 bytes for triples alone. Commit the projection and composition tests.

## 10. Stage and publish rendered output

**Files** — Core `engine.rs`, `render.rs`, `spacing.rs`, `line_endings.rs`, `file_io.rs` and `napi_engine.rs`. Arena `backing.rs`, `prep.rs`, `prepared.rs` and `replacement.rs`. Common `engine.ts` and `built-arena.ts`. Extend parity `record_render.rs`, `standalone_render.rs` and `template_render.rs`. Add JS `textref-publication.test.ts`.

**Interface** — Both string and file rendering prepare one private output entry, final byte intervals, proposed cache updates and cleanup obligations. A successful default render commits them together. The first implementation exercises relocation to completion within the test call, using the same cursor that step 15 makes resumable.

- [ ] [Standalone token rendering](https://github.com/refactory-lang/sittir/issues/1444). Fix it once, in this step's writer, not on the current one (the user, 2026-12-21, "Main implementation first"). Start from the failing tests and design saved under `sittir-evidence/textref/1444/`: exact writes for a token's and a comment's own bytes, the newline applied to layout as it is written, a copied slice split along the token walk only where its source spelling differs from the preference, and each source's break spelling stamped once at parse as no CR, CRLF only or other. Exact bytes belong to a token or comment that is not a layout member: Python's `newline` scanner token spells a layout break and takes the preference. Read that from the model's kind facts, stamping one if the kind flags lack it, never from token text. A line start that `line_starts_inside_tokens` reports right after a token ending in a break, where the next token starts, is not a break inside a token. First reproduce `5c 0d 0a 22` becoming `5c 0a 22` in both ordinary and forced standalone writes. Fix the writer so the original token bytes survive. Exercise a direct opaque fixture independent of scanner acceptance and a structured value with the same content. Keep lone CR and LF controls. Reuse this regression at the switch.
- [ ] Protect authoritative token bytes in `SourceRecords::render_record_entry`, `arena/built.rs` and generated token writes before `spacing.rs` normalizes text. Exclude exact runs from final newline spelling on all output paths. Test adjacent generated LF and CRLF layout with an opaque token containing CR, LF and CRLF. Check standalone, nested and copied output bytes and final offsets. Forbid cache publication and relocation from overwriting the marked `at`.
- [ ] Establish the spacing oracle. For an eligible token edit in `x  +=  1` require `long  +=  1`. A whole-expression replacement may produce `long += 1` with the surrounding block copied. Check original `東京` at byte 24, the token splice at 27 and standalone position at 3 in the [spacing fixture](../probes/2026-12-17-textref/README.md#spacing-and-positions). The historical full rebuild placed it at 30.
- [ ] Reserve a separate counted output. Copy a compatible clean run, splice complete eligible targets, or structurally emit the smallest safe region. Check lexical and layout joins on both sides, indentation, adopted style, separators, line comments and line endings. A width option alone does not invalidate a copied run. Preserve exact prior bytes where eligible, including on the second default render.
- [ ] Stage leaf, unit and trivia placements and defer closing parents until children are final. Keep comment spelling pooled. Adjust all byte intervals for `line_endings::spell`. Store the actual generated output context and separate occurrences. Never overwrite input positions. Keep incompatible placements on the enclosing output.
- [ ] For a skipped run translate both endpoints. Use displacement for identical bytes, preceding deltas for the start and preceding plus enclosed deltas for the end. Use emitted bounds for a replaced token. Without safe coverage, pool the leaf, retain a small independent copy of required exact bytes, or drop a redundant compound cache only after children and sides stand alone. Never discard an unapplied edit.
- [ ] Reserve job storage, acquire required backing holds and record revocable owner, occurrence and allocation identities plus translation facts. Compare identities without pinning old structure. On successful installation free the displaced private descriptor, if any. Drop the prior backing hold and remove the displaced table projection before returning. Preserve skipped descendant projections. A cache hit preserves outstanding jobs.
- [ ] Test an edit during pending relocation. Run fallible hooks first. Revalidate borrowed inputs and the receiver after the last user call. After validation `$update` finishes only the affected owner’s text relocations in publication order before computing base-slice coordinates. A failed relocation blocks the structural commit, preserves the retry cursor and leaves the existing value and views usable. For `$with` resolve effective intervals in publication order or detach locally. Check the source references, views and pending cursors remain intact. Release the original and verify the result has no dependency on that work. Test an unrelated donor with pending work separately. A placement from it must resolve its effective spelling and intervals or detach locally. Release the donor after commit and prove the destination uses no donor cursor or directory.
- [ ] Fail allocation, target rendering, queue reservation and file output separately. Require no staged default changes, no temporary holds and unchanged current tree and default cache. Verify a per-call override leaves default caches unchanged. Commit the writer and transaction tests before switching the runtime.

## 11. Switch the runtime and remove the old paths

**Files** — All producers and readers in [the migration map](../specs/2026-12-16-textref-rendered-text-design.md#removal-and-replacement-map), including common `source.ts`, `source-stamp.ts`, `exemplars.ts`, `verify-structure.ts`, types `index.ts` and `core-types.ts`, the pinned emitter modules under `emitters/pinned/` (implement migrates their argument-taking calls), `rust/crates/sittir-node-macros/src/views.rs`, core `layout.rs` and `prepare/target.rs`, and `packages/tools/src/` validation, exercise and emission paths.

**Interface** — This is the single production switch. Prepare and review each row independently. Integrate all rows before enabling the new codec. Assign a fresh binding codec version and reject mismatches at initialization in both directions. Do not reinterpret an old field in a running engine.

| Switch as one unit | Remove together | Replacement and proof |
| --- | --- | --- |
| Rebuild, placement and transfer | Both `sourcedRecord` calls, `rebuiltFromParsed`, `#baseNaming` hold, `SIDES` and `sides.tree` drop, parsed-only copy and list exceptions | One staging path with independent publication or a live commit. Recheck both wrappers after the input directory is retired |
| Lookup and deferred work | `places`, `carryPlace`, `sourceHandleOf`, `NodeDataLayout.sides`, Rust source fallbacks, deferred transfer closures, `Arena.defer` and public `settle(at?)` | Owned values and explicit reads. Keep `sides` excluded from generic property forwarding. Keep draft settlement, handle settlement and release batching |
| Recognition and API | Both origin predicates, provenance exports, stamps and marking helpers, address-only classification | One internal true brand where needed plus actual handle validation. Keep `isNode`, error-kind checks, `HoldsTree` and the unrelated arena backing lookup |
| Trivia and edits | Proposed public `$edit` namespace, argument-taking side writers across common, generated, portable, N-API and native published-tree paths, mutable rows, `WRITTEN`, edit tracking, object-side mutation release | Immutable results for `$trivia.with` and `$with`. Owner commits for `$update`. Draft list operations in both callbacks. Zero-argument readers reject a supplied value. Preserve construction-only writes and the private factory helper |
| Cache and invalidation | Written-holder scans, `REPLACED`, old replacement rows and drops, `renderRoot` projection, `publish_render`, displaced bytes, `OnceLock` reconstruction, output mutex and `ArenaChunk::Published` | Compatible holder-local table or structural fallback, ordinary counted output. Preserve `#roots` for live reads |
| Token spelling | Arena `$verbatim` word, placeholder TextRefs and offset-based fallback readers | Owner's pooled `at` and zero-payload bit 30. Keep the wire spelling and kind. |
| Read and query | `READ`, `PARENT`, `NODE`, `RUN`, `HELD_BY_ERROR`, residual rows, row caches, old alias packing, row cursor and error subtree walk | Directory limited to source and positions. Structural sites, input bounds and captured diagnostics. Keep cell-based traversal and query-only children. `slot_hits` uses the same numbered slot decoder as `slot_into` and includes scalar hits |
| Ownership | Aggregate `TEXT_REFS` holds, read naming, structural and descriptor reference counts, descriptor interning, unconditional extra holds, `release_parsed`, residual walk, survivor and `detach_capture` paths | One owner per occurrence and per descriptor, backing-entry counts only, shape destructor, independent position and input drops |
| Scopes and file operations | `scope.keep`, hidden keep-all success and promotion bookkeeping | Disposal-only public scopes, one validated private result for lazy file APIs and immediate release on slot replacement |
| Layout | `source_trailing_delimiter`, the lookup-only kind query and original-gap fallbacks | Capture optional trailing choice at read time, preserve separator and leading default, honor explicit settings |

- [ ] In `render-module.ts::recordLayoutOfSlots` drop the trailing fallback word. Keep `renderVerbatimField` for the object/wire spelling without assigning a physical slot. Remove `record-construction.ts::recordVerbatimPlaceOf` and the offset read in `wrap.ts::emitRecordHandle`. Project `$verbatim` from the marked owner through `record-view.ts`. Skip required-value initialization and enumeration on opaque records. Test that direct reads of unavailable required scalars are refused in both storage modes. Keep the object and portable paths in `portable/read.ts`, `project-values.ts` and the pinned projector consistent. Check Python `opaque-scanner.test.ts` and delimiter handling after holder edits.
- [ ] In the derive, keep `expand.rs`'s object projection, exclude the fallback from numbering and cell lists, and change `hydrate.rs::interior` and `write.rs` together. Replace the failed-match writes of placeholder text and the extra fallback cell with the marked pooled `at`. Guard `views.rs` before reading required fields. Update Rust and TS shape sizes, ranks, offsets, admission, writers and release together. The record keeps the selected kind and its full new size. Verify all 111 baseline interior shapes lose exactly one word and every model ordinal stays fixed. Remove the test adapter.
- [ ] Exercise the [opaque token rules](../specs/2026-12-16-textref-rendered-text-design.md#opaque-token-storage) after input release, forced templates, parent and trivia edits, copy, transfer, rejected partial edits, complete replacement and delayed cleanup. Assert one hold per occurrence, no fallback descriptor, no retained input or stale projection and no diagnostic or child introduced by opacity.
- [ ] Switch direct and filtered query evaluation to the step 2 decoder in the same change. Remove query-time capture matching and parser rerouting. Keep the generated hydration matcher. Rerun the step 2 cases through production entry points after dropping parser state. After a render that shifts output offsets, recheck live input predicates. Edit a scalar through its holder with `$with` and `$update`, force structural output, release the original backing when eligible and compare the surviving values and bytes with a fresh build.
- [ ] Activate `$with`, `$with.slot`, `$update`, draft lists and side replacements in both modes. Wire the public types and every leaf, unit, wrapper and root surface. Consume immutable results in portable callers. Move mutating uses of the previously proposed `$with` to `$update` and reacquire views after success. Migrate all `$edit` callers using the [draft matrix](#5-stage-edits-by-occurrence), verify type and runtime absence and preserve existing list test coverage. Update all three validator transfer sites, `factory-storage.ts`, `output-spellings.ts` and `default-diff.ts`. Track what the harness built in the harness. Preserve rejection of invalid config, cross-language, wrong-engine and stale inputs.
- [ ] Switch the JS codec keys, offsets and masks with the Rust fields, both release walks, macro constructors, N-API exports, generated native declarations and matching binaries. Replace all 69 delimiter calls across Python 22, Rust 19, C# 10, TypeScript 8, Go 6 and Java 4. Verify `__tests__/render-module-emit.test.ts` and `__tests__/native-typings.test.ts`. Regenerate all eight grammars, including regex and SCM.
- [ ] Run existing storage, equality, query, owner, leaf, list, layout and error fixtures plus the new tests through the production entry points. Replace prototype imports and hooks in candidate tests. Replace obsolete version, mutation and row-order expectations with tests of the same user's operation. Keep raw parser parity at hydration. Explain every changed expectation or binary golden individually.
- [ ] Run the [removal checks](../specs/2026-12-16-textref-rendered-text-design.md#removal-checks) against source, emitted code, declarations and actual exports. Include tests with stale native builds. Search by symbol and ownership role to distinguish unrelated names. Validate every paired deletion against the eight map sections. Owner, buffer and turn checks remain assigned to steps 12–15.
- [ ] Prove public behavior before accepting the switch. Verify `$with` preserves the input read and gives its result none. Run the same change via `$update` and verify read retirement. In both cases render twice, inspect comments, allocate a fresh read at recycled addresses and edit again. Repeat with a separate live owner of the same bytes. A fresh value with no source-backed descendants or base slices releases its input dependency before rendering. A live base slice may retain it until publication. Compare all cases against the synchronous reference. Commit the matched switch as one reviewable change. Never deploy a subset of it.

## 12. Give the engine exclusive access

**Files** — Core `napi_engine.rs`, `engine.rs`, `trivia_store.rs`, `trivia.rs`, `render.rs` and `spacing.rs`, arena `prep.rs` and `count.rs`. Common `engine.ts` and `built-arena.ts`. Add JS `engine-release-boundary.test.ts`.

**Interface** — One JS owner enters once through a busy and disposal check. Its call-local mutable borrow splits into arena, buffer registry and work state. The owner releases all borrows and resets the busy flag on every exit.

- [ ] Instrument `arena_bump`, `arena_release`, `settle`, `settle_buffers`, `take_freed`, adoption and disposal. Demonstrate the old release path reacquires the arena and locks the buffer registry. Assert one boundary borrow per batch and zero locks and shared-owner clones on the replacement path. Include failure and attempted re-entry.
- [ ] Replace `Rc<EngineHold>`, the nested `RefCell` and cloned native handle with the same engine object. Refuse re-entry by operation name before borrowing. Replace `Arc<RwLock<ArenaChunks>>` and `Arc<Mutex<Buffers>>` with plain owner fields. Pass the active borrow through the release walk and settlement. Keep protection of already exported memory separate.
- [ ] Remove `ParsedTree.store`, store clones in `Records` and `RecordEntry`, `SourceEntry`, `as_source` and the erased store handoff through rendering. Use the admitted grammar and current call for access. Root leaves carry effective side values. Release a donor root before rendering an independently placed child or pooled comment. Require donor borrows to expire.
- [ ] Rerun release and render paths in both storage modes, including re-entry and disposal after an error. Commit once instrumentation shows no second owner or nested lock. A shared memory guard still protecting a buffer is addressed in step 14.

## 13. Hide raw views and separate private storage

**Files** — Arena `memory.rs`, `view.rs` and `count.rs`, core `arena.rs`, `napi_engine.rs`, common `handle.ts`, `record-view.ts`, `built-ref.ts`, `node-data.ts`, `equals.ts`, `built-arena.ts`, `engine.ts` and emitters `wrap.ts`, `record-construction.ts`. Add JS `arena-allocation-identity.test.ts`.

**Interface** — An addressed handle has an opaque allocation identity with no buffer or owner pointer. The containing handle keeps the JS engine owner usable. Keep word and descriptor liveness and backing-entry counts separate from the payloads. Borrowed handles cannot keep an owner registration live.

- [ ] Reproduce a sibling view outliving its original typed array with a binding-only fixture. Require no reachable public `$words`, raw view, buffer or transfer route, including through child, query or independently built roots. Resolve and validate identity before every access and release. Keep all zero-copy views private.
- [ ] Delete `Words.parsed`, `Bytes.parsed`, `parsed_chunk` and all origin-based lookup and dispatch. Preserve word, byte and TextRef offset units, independent reader and builder cursors and input-length sizing. On a `read_chunk` miss expose word and descriptor data with allocation liveness and identity. Export count metadata alone for private byte entries. Verify no descriptor counts are exported or consulted. Builder byte views still use `built_chunk`.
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

**Interface** — One owner-local queue, one outstanding weak `setImmediate` at most and one budget shared by relocation, whole-root release and detachment. A changed `$update` first drains the affected owner’s relocations synchronously. Slot release also completes before return. An independent `$with` never drains or adopts the source queue. Measure each separately from the scheduled turn budget. The existing microtask still batches handle releases. A turn owns no native borrow once it returns.

- [ ] First drive the synchronous cursor at unlimited budget and at budget one. Require identical bytes and final ownership, including failure and cancellation. Use revocable owner and allocation identities for relocation. Save the occurrence, expected backing, bounds, table, allocation identities and next item by value. Save no owning descriptor reference. A destruction cursor takes exclusive responsibility for a retired allocation and remaining edges. Never keep a borrowed slice, wrapper, pointer or Rust reference across turns.
- [ ] Split `release_one` at `release_dead`. Charge each cell, list item, row, release edge and detachment. Preserve `Releasing.stack` when yielding. A logically dead parent stays unavailable until its children are accounted for. Retire each structure once and never decrement a text hold twice. Yield inside a wide run, long cascade and partially released table.
- [ ] Validate owner before lookup. Resolve the current slot from its holder. Check allocation identity, expected backing, bounds and table before replacing a descriptor. An earlier relocation can install the expected intermediate slice at a new address. Never follow a saved descriptor address. On a stale parent skip its write and inspect children of the same stable structure individually. Coalesce identical obligations only. Secure the successor and its text holds before advancing the old cursor. Keep independent owners valid. Never let an old cursor cross the changed owner’s slot commit. Cancel relocation on actual owner release. Moving a registration keeps its cursors live. Continue destruction from the saved cursor.
- [ ] Test input O → A → B before the first callback runs. Retry a failed detach while preserving publication order for overlapping cursors. Keep release work available to unblock retries. Edit before rendering, after publication but before cleanup and after cleanup. Verify no pending relocation crosses a changed `$update`. An independent `$with` leaves source jobs intact and works after their cancellation on source disposal. Never sweep an unrelated owner’s queue. Reuse a complete output without losing pending work. A skipped leaf still on O must reach B or independent storage. Require no stale restoration and no outstanding O or A holds from B.
- [ ] Schedule after leaving the native borrow. Reacquire once per turn. Retry without a future render, including when the last JS release already ran. On dispose invalidate callbacks and discharge each pending obligation once. Test late callbacks, address reuse, collection without disposal, owner re-entry and shutdown during a pending job. Check fairness with many small jobs alongside a large one.
- [ ] Commit the bounded path when the budget-one and ordinary schedules agree with step 10. Keep forced timing and injected faults test-only. Production exposes no manual drain or settlement requirement.

## 16. Prove the integrated result

**Files** — The production tests above, `tests/acceptance/readme-snippets.test.ts`, `tests/acceptance/examples-run.test.ts`, the affected public API descriptions, examples, glossary and migration notes. Use the [complete acceptance criteria](../specs/2026-12-16-textref-rendered-text-design.md#validation-requirements).

- [ ] Replace the illustrative README example with a self-contained program only when both public callbacks exist. Include a direct rename, a string rename, destructured builders and comment edits. Show a preserved original and changed `$with` result. Demonstrate how `$update` returns void, releases displaced slots synchronously and expires views and input rights on the first changed commit. Show list editing in both callbacks and replace all public `$edit` examples. Document the removal of `isParsedNode`, `isFactoryNode` and `scope.keep()`. Explain borrowed views, private results and the new equality behavior. Remove the illustrative marker from that now-runnable example.
- [ ] Apply the same change through `$with` and `$update` in separate fixtures. Check equivalent rendered output and distinct identity, scope and read behavior. Run the same public scenarios for object and arena storage, fresh and input-backed values, full and subtree renders and both donor release orders. Select the same deep item manually and via indexed, nested and narrowed queries after filtering and page boundaries. Advance the cursor and dispose intermediate views before editing the saved hit. Assert the same physical route and exact edited occurrence. Force address reuse and prove stale borrows fail before dereference or callback entry. Check every surviving spelling, comment, clear, standalone position and second edit after cleanup and address reuse.
- [ ] Re-run the paired padded-input case with actual public calls and no probe hook. Require both comments, no residual link through either wrapper, no manual settlement and no additional render to finish cleanup. Measure live source counts, private bytes, exported allocations awaiting finalization and JS retention separately. Repeat with a separate live text owner and require last-use release.
- [ ] Hold an accessor leaf, a query hit, a standalone leaf and an active draft across an ordinary render and cleanup. Force reuse of the old descriptor address before reading again. Require current spelling, stable occurrence equality and correct subsequent edits. Repeat with two publications before cleanup and verify no old backing holds after the last legitimate reader releases. A changed `$update` still revokes prior borrows.
- [ ] Regenerate a second time on the clean candidate. Require no unexplained changes to tracked output and no missing new modules. Run the commands below and reconcile validation rows and failures by name, grammar and mode. Preserve the separate baseline record. Changes justified by the new contract need replacement assertions.
- [ ] Audit the [removal list](../specs/2026-12-16-textref-rendered-text-design.md#removal-checks) again after the owner and buffer conversion. Include real exports, generated declarations, caller-visible buffer escape and error paths. The old guard remaining necessary on any path, a leak, a stale write, an unexplained regression or a missing supported-runtime check blocks completion. Commit migration documentation and integration evidence.

### Verification commands

Run from the repository root. Use one worktree, detached at each revision in turn, with dependencies installed and output regenerated for that revision. Follow [Development](../../../DEVELOPMENT.md) for the pinned bootstrap and grammar build. Repeat setup after each switch. Do not carry the experimental debug override into release validation.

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
pnpm exec vitest run packages/rust/tests/parsed-release.test.ts packages/rust/tests/with-list-setter.test.ts \
  packages/rust/tests/query-slot-hits.test.ts packages/rust/tests/is-guards.test.ts \
  packages/rust/tests/commit-scope.test.ts packages/common/tests/file-verbs.test.ts
```

For each pipeline-changing commit run the focused checks, compare validator rows and run the full suites. Capture separate reports because the next invocation replaces the prior report. Run the following block at each revision, using the same absolute evidence directory for both. Set `out` to that directory and `label` to `base` or `candidate` before running. Confirm each command completed and each saved report belongs to that invocation. On a validation failure preserve its report, classify it and rerun after the fix.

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

- [ ] On the same committed revision that passed step 16, run `paired-refs` via the dispatch workflow with `feature-ref` set to the candidate SHA, `master-ref` set to the `master` commit the candidate last merged, `runner=ubuntu-24.04-arm`, `profile=release`, `arena=true` and `arena-only=false`. Leave rows and kinds empty for the default matrix. Record any intentional output differences by fixture. Run additional named workers for metrics the default matrix omits. Run `ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3` against that same `master` as a separate control, never as the reference.
- [ ] Calibrate the existing arena versus object criterion with A/A measurements. Compare both storage modes on the same feature build and report the old revision as a separate control. Use identical inputs and output checks. Keep API changes separate from timing differences. An isolated 34 ns table lookup or a standalone replay cannot satisfy this gate.
- [ ] Capture construction, first default render, unchanged repeat, override, cleanup time, longest turn, peak memory and retained bytes after release. Include cold and warmed paths, 64, 1,024 and 6,400 items, one versus eight edits, a side-only edit, donor insertion, unrelated siblings and nested lists. For `$with` account for the entire surviving receiver, preserving its input through the measurement. For `$update` require no run copy on compatible fixed-width replacement. Measure resizing separately. A replacement run of final length 6,400 takes 25,604 bytes before children and is written once per batch. Only `$update` can transfer surviving local record addresses.
- [ ] Compare repeated uses of one pooled spelling, distinct spellings and equal source spellings at different offsets. At 6,400 items distinguish descriptor payload, liveness metadata, allocation overhead and unique backing bytes. Report allocations, transfers and backing-count operations for a full `$with` copy, a point `$update` and a reorder. Exclude descriptor bytes from the historical record-and-run control and report them separately.
- [ ] Separate navigation, query traversal, escaped route storage and commit costs. Vary depth at fixed width and test first, middle and last hits at 64, 1,024 and 6,400 items. Count stack pushes, escaping routes, copied steps and retained JS bytes for zero, one and many results. Require zero route snapshots for rejected candidates and no retained parent views. For a fixed-depth `$update` count route steps and unrelated sibling visits separately from query filtering, text settlement, run resizing and destruction. Require zero owner searches and zero sibling visits to locate the slot.
- [ ] Compare plain JS array proxies with the draft on indexed changes, append, front insertion, removing one item, removing half the list, reverse and sort. Record indexed reads and writes, item views created, JS memory and final run bytes separately. Verify the range operations avoid hydrating the untouched suffix.
- [ ] Measure both operations on the same archived positions and receiver sizes. Compare `$with` against modeled file and subtree payloads. Record actual allocation and timings for each operation separately from the older sharing replay. Compare ordinary nested builds with scoped staging. Report draft work, pending relocation drain, materialization, live slot commit, synchronous destruction, first render, release time, queue backlog, peak bytes and post-drain memory separately. Test 1,024 overwrites in one callback versus separate commits, retained donors, forced budget one and a failed last write. For `$update` require zero outstanding or queued displaced records before return and zero subsequent rollback visits. For `$with` verify disjoint live structure and both release orders. Record throughput, worst-case pauses and regressions.
- [ ] Repeat the 1,024-site comment distribution from 1,024 holders down to one holder. Include first placement, replacing a mixed side, header-only clears and repeated edits before render. Compare the six comment forms with the padding control. Report input holds alongside bytes. Record actual lock counts, owner clones and buffer retirements separately from release time.
- [ ] Publish the paired report and acceptance matrix with revision and runtime identifiers, raw evidence links, semantic differences, regression dispositions and the largest observed turn. Re-run affected checks on any subsequent code change. Mark the migration complete only on the same final build with all removal, lifetime, correctness and performance criteria met.

## Coverage and handoff

| Contract | Tasks | Evidence required |
| --- | --- | --- |
| Identity, capabilities, equality and coordinates | 2, 3, 11, 16–17 | Stable root aliases, revoked views, saved positions, manual and query route parity, address reuse and route cost |
| Both draft operations, generated builders, coercion and list edits | 4–6, 11, 16–17 | Typed consumer, activation tests, allocation and item counts |
| Pooled comments, immutable sides and exclusive ownership | 6–8, 11, 16 | Six forms, padding, independent releases and failure ledger |
| Private TextRefs and shared bytes | 6–11, 13, 15–17 | Descriptor census, encoding boundaries, zero descriptor counts, balanced backing holds and reuse after render |
| Scope exit, borrowed views and immediate slot release | 3, 5, 7, 11, 15–17 | Inert child disposal, expired aliases, one file result, immediate slot reclamation and bounded root teardown |
| Grammar order, aliases, diagnostics and record destruction | 2, 7, 11 | Eight-grammar traversal and matched edge census |
| Span placement, tables, formatting and standalone rendering | 8–11 | Both codecs, independent owners, joins and byte oracles |
| Publication, source retirement and interleavings | 10–16 | Failed file, stale parent, independent copy, drain before update, retries and zero residual dependency |
| Engine access, exported memory and disposal | 12–16 | Real binding traces, GC, teardown and allocation identity |
| Release decision | 16–17 | Matched reports, passing suites, A/A-calibrated ARM64 evidence |

The plan and prototype support review. Runtime performance and safety require the integrated checks above.
