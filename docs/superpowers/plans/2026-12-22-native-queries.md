# Native queries implementation plan

**Design approved 2026-12-22.** The [queries spec](../specs/2026-12-25-queries-design.md) owns the calls, their meaning and how they run. This plan replaces the October migration and takes the query transport work from the [native file plan](2026-11-10-native-file-io-and-format-batch.md).

**Execution.** `sittir-cloud` does steps 1 to 6, and [batched node edits](#batching-node-edits) stay with `sittir-prototype` (the user, 2026-12-24). Step 7 needs an ARM64 machine for its timings, which `sittir-cloud` doesn't have, so who runs it is settled then. Three parts that the [TextRef switch](2026-12-18-textref-rendered-text.md) doesn't touch start now, from `master`: the expected results of step 1, and `Rest` and the pattern rules in step 2. The rest follows the switch. Steps 3 and 4 don't run beside the switch plan's steps 12 to 14, which change `engine.rs`, `engine.ts` and `napi_engine.rs` too. `sittir-brainstorm` reviews the changes. **Status 2026-12-25:** the expected results of step 1, and `Rest` and the pattern rules of step 2, are on `master`. The three evaluators agree on units there, and a binding whose anchor could mean something else in a read than in a query is refused. The view of a repeated keyword, `eq(false)` and a zero count in step 2 are done too, and so is the table test for the facts both providers state today. The other tasks below are open. Check the integrated baseline before adding work already delivered by the switch.

## What must work

```ts
const ids = root.$query(rs.kinds.Identifier)
const xs = ids.where('x')

xs.find()                           // the first matching occurrence
xs.at(-1)                           // the last
xs.count()                          // 7
xs.some()                           // true
```

Use this Rust input for the acceptance test. Run all four terminals on a live read with no project.

```rust
fn consume(value: i32) {}

fn main() {
    let x = 1;
    let x = x + 1;
    {
        let x = x * 2;
        consume(x);
    }
    consume(x);
}
```

Expect all seven occurrences of `x` in structural order, including the three declarations. Check the first declaration and the argument of the last `consume` separately. One native count returns one number with zero node wrappers. A lazy JavaScript `filter` gives the same spellings but must read the candidates. Prove both statements by observation, independently of wall time.

## Delivery and dependencies

| Increment | Requires | Deliverable |
| --- | --- | --- |
| Expected results | Nothing | Independent fixtures, in the form's slot order |
| Baseline and conformance | Integrated TextRef switch, expected results | Counters and reproducible measurements |
| Shared facts and providers | Baseline, generated model numbers | Identical values, kinds, availability and pattern semantics |
| Native transport | Providers and generated bindings | Bounded compiled plans and typed results |
| Traversal | Native transport and live routes | One call per batch with a continuation by value |
| [Built and changed trees](#built-and-changed-trees) | The queries spec's sections 2, 9 and 10; timings on ARM64 | The same queries on code that was built or edited |
| Typed selection | Traversal | Whole-text shorthand, portable refinements and compound conditions |
| [Portable conditions](#portable-conditions) | Nothing of the above | One condition for every language, by the vocabulary's names |
| Windows and terminals | Typed selection | Only requested items or aggregates cross |
| [Batched iteration](#batching-node-edits) | Query terminals and existing routed drafts | Synchronous per-hit callbacks and one ordinary root update for a changed tree |
| Project queries and edits | Project register for predicates and private candidate for writes | Shared selection and atomic multi-root publication |
| Cutover | Relevant preceding increments | Remove legacy paths after parity, lifecycle and cost checks |

Use reviewable commits with failing tests first, then implementation, regeneration and the gates below. Keep a new public overload and its working execution path in the same release. Keep a record of the exact base revision and evidence for each increment.

- [ ] Reuse the shared decoder, hydration, physical routes and read revocation from TextRef. Verify the simultaneous switch of both slot consumers before changing them. No second slot decoder, parser routing or query-specific owner scheme.
- [ ] Reconcile the [file boundary](../specs/2026-11-10-native-file-io-and-format-batch-design.md) with the native text I/O changes. Whichever change lands second merges both versions of the file spec and plan, retains the transfer of query work here and tests the combined path. File verbs need no query cache. Keep one crossing guard.

Paths below use **types** for `packages/types/src/`, **common** for `packages/common/src/`, **emitters** for `packages/codegen/src/emitters/` and **core** for `rust/crates/sittir-core/src/`. New test paths are proposed. Extend existing suites where they already cover a case. Regenerate through the emitters. Never patch a generated package.

## 1. Establish the reference results

**Files** — `packages/common/tests/query-conformance.test.ts`, `packages/python/tests/query.test.ts`, `packages/rust/tests/query-slot-hits.test.ts`, `rust/crates/sittir-parity-tests/tests/query_plan.rs` and a local driver beside the [original probe](../probes/2026-10-08-one-query-evaluator/README.md).

- [ ] Record the starting behavior of `query.ts` in common. Separate the kind and shared predicate prefix from per-kind `planHolds` batches, later slicing and the `readsAs` callback on refined portable paths. Measure the exact revision before assuming any of these still cost a crossing. Separate source construction, recording, first execution and reuse.
- [ ] Give selected occurrences stable fixture labels using their enclosing slots and physical list indices. Write independent expected labels and scalar results. Compare direct accessors, today's explicit traversal, the JavaScript interpreter and the new native path on identical input. Include a leaf, units, duplicated text, nested calls, a list wrapper, an alias envelope and trivia. Check ordered multiplicity, including a deliberately swapped pair with the same count. Write the expected order as the form's slot order (`RecordShape::order`), which the switch makes both walks follow. Today they return children in source order. The two orders agree on every upstream source of all eight grammars in both storages (measured 2026-12-24), so no case is marked as an expected failure, and a corpus test keeps them equal. Slot numbers are a third order. They differ from the slot order in C#'s `InterpolatedStringExpression` and `ImplicitArrayCreationExpression`, so a loop over a node's accessors is no reference for the order.
  - **Written 2026-12-24, except the new native path**, which joins the comparison when it lands. `query-conformance.test.ts` holds the labelled fixtures, and compares the accessors, today's walk and both evaluators on them in both storages. `packages/tools/tests/query-walk-corpus.test.ts` compares the walk with the accessors at every node of every grammar's corpus, and names the one kind whose accessors list its nodes in another order. The array's slot order puts its commas last, though the form writes them first, and no walk returns those commas.
- [ ] Add test-only counters at the walker, encoder, adapter and wrapper. Count visits, sibling scans, plan and regex compilations, resume operations, crossings, candidate and output records, route words, result bytes, source reads, wrapper creations and native walk allocations remaining at call return. Establish zeroes with an empty query and positive controls with a consuming callback. A guard that misses an intentionally leaked rejected record fails.
- [ ] Run the probe corpus on the same pinned inputs in both checkouts. Record the original 20 conditions over Python `argparse.py` and `json/decoder.py`, TypeScript `wrap.ts` and `engine.ts`, and Rust `read_untyped_node.rs` and `render.rs`. Save input revisions or hashes separately from the code under test. Adapt the driver to current public APIs. Never apply the historical span patch to production.

**Exit** — A wrong order, missing duplicate, wrong spelling or unrequested payload independently turns a test red. Preserve the baseline for the final comparison.

## 2. Generate one set of facts and align providers

**Files** — types `portable-build.ts`, `query.ts` and `node-surface.ts`, emitters `client-utils.ts`, `node-projection.ts` and `overlays/portable/read-tests.ts`, codegen `bindings/plan-holds.ts`, core `query.rs` and the TextRef slot reader. Extend `packages/python/tests/query-slot-table.test.ts` and `packages/rust/tests/is-guards.test.ts`.

- [ ] Make a table test fail if a slot number, accessor, `$text()` capability, cardinality, keyword spelling or active form differs between the model and either provider. Stamp from the shared model. Include supertype members, enum units, helpers and two kinds whose `name` has different numbers. Exclude `$verbatim` from the numbered slots. Reject a missing or duplicate ordinal in generation.
  - **Done 2026-12-25 for the facts a provider states today.** `packages/tools/tests/slot-facts.test.ts` compares the generated node model with the JavaScript slot table and with the fields of the Rust node structs, for every kind of all eight grammars: the number, the storage key and the kind of a keyword in both, the accessor, the keyword and the blank arm in JavaScript, and the cardinality in Rust. Each fact is also changed on purpose, and the test names it. Neither provider states the `$text()` capability or the active form yet, so both are added with the switch's shared slot facts.
- [ ] Extend the predicate union and both exhaustive interpreters together. Preserve `SelfText`, `eq`, `match`, `present`, `is`, `child`, `via`, delimiter, minimum count and boolean composition. Add indexed subjects and the remaining count comparisons. Keep the outer pipeline separate. Reject malformed operators or ill-typed operands before entering the walk. Test a corrupted numeric slot separately from a legal slot unavailable on this form.
  - **The item at a place and the comparisons of a count are done** (2026-12-27), in the recorder and every evaluator. `eq` and `match` take the place as `at`, and `count` an upper bound `below` beside `min`. Every condition on a slot tests what the slot's getter gives (the user, 2026-12-27): the recorder steps through the wrappers that the generated `querySlotPaths` names. The slot's own view does so too since 2026-12-28, held against the getter by `query-views-corpus.test.ts`. `some` is built, with the rule of 2026-12-27 for a kind without the slot; the rule of 2026-12-28 (`not` complements) is open, and so is the node's own text.
  - **A delimiter test reads a node that wraps a list two ways today.** JavaScript reads the wrapper's `delimiter`, which forwards to its list, and the native evaluator reads the list alone. On rust's `g(1u8, 2,)` a test for the trailing comma holds on `Arguments` in JavaScript and fails natively. Both hold on `ArgumentsElements`, and `QueryPlan` says the node is the list. `query-open-differences.test.ts` states this answer and the one below on a unit of no width, so the change that settles one fails there.
- [x] Match TypeScript's `StepAnchor` by adding `Rest` alongside `First`, `Last` and `Only` to native `Anchor` and its transport. Apply `rest` before nested tests in `child` and `via`. Require `[]` for both `[]` and `[a]`, `[b]` for `[a, b]` and `[b, c]` for `[a, b, c]`. Test a matching first item and no matching later one.
  - **Done 2026-12-24, with units counted.** Every evaluator misread a `child` step over a list that holds units. The JavaScript ones dropped them before the anchor, so python's `@property def x(self, /)` read as a getter and lost its `/` when built back. Rust kept them, and tested the parser's kind instead of the id the read stores. All three now narrow by the anchor first and test a unit by its stored id. A counted keyword is as many units as it is written, which the JavaScript ones read as none.
  - [x] **A view of a repeated keyword yields the keywords one by one** (the user, 2026-12-25), each as its kind id. The accessor keeps its count. Three slots repeat a keyword: python's `ImportPrefix.dots`, and `commas` on C#'s `ImplicitArrayCreationExpression` and `TypeArgumentListUnbound`. The type of such a view is the keyword's kind, and its recorder member takes `eq(true)` and `eq(false)`, as it did at run time already.
- [x] Replace the old lowering of `eq(false)` as `eq(true).not()` with a test for available absence, the leaf `absent`. The three rows of the [boolean truth table](../specs/2026-12-25-queries-design.md#keywords-and-slots-a-form-doesnt-have) are pinned in the recorder, the portable read tests and every evaluator, with an export of another form as the node without the slot. The explicit negation still holds there. A portable read test for a slot that holds nothing uses the same leaf.
  - **No answer over the corpora changes.** In all eight grammars and both storages every keyword slot is there on every node of a kind that lists it, and a condition is recorded for one kind at a time. The last row is reached where one test meets nodes of several kinds, as `n.slot.some(p => …)` will.
- [ ] Read `RecordShape.slots` through the shared decoder in direct and descendant evaluation. Test present empty text, unset and set `TextFlag`, a counted unit, an absent optional field, an empty list, an unavailable interior and one forwarded envelope content. Prove Rust `b'a'` exposes `byte` and `content` but adds no phantom descendants. Compare node-only and predicate walks on both storage modes. A zero count on an unavailable slot must fail.
  - **A zero count fails there in every evaluator** (done 2026-12-25), pinned in `query-conformance.test.ts` in both storages. It held in JavaScript before. No plan a grammar emits counts to zero, so no answer over the corpora changes.
- [ ] Resolve text through current leaf bytes, fixed unit spelling or the structured occurrence's immutable input bounds. Check UTF-8, CRLF, escaped tokens, an alias sharing its content's interval and the distinction between a token spelling and its interior. For the original pinned corpus verify the historical structured matches of 155, 34, 14 and 2 where a leaf-only provider returned zero. Record revisions if rebuilding a different corpus. Test TypeScript doc and line comment guards on independent values. Require exact evidence or a generator diagnostic. Keep undecidable coverage cases undecided.
  - **A unit of no width reads two ways today.** In object storage the native evaluator reads its empty span, and everything else its fixed text. In typescript's `foo()\nbar();` the first statement's `terminator.eq('\n')` holds in arena storage and fails in object storage, and `eq('')` the other way round. **Its kind's fixed text is right** (the user, 2026-12-25). `sittir-prototype` settles it in the switch's step 11, where queries read from the records alone.
- [x] Use ECMAScript Unicode patterns in both interpreters. Refuse look-around, back-references and inline flags in the recorder, and translate every other pattern to Rust's `regex` for the native one (the user, 2026-12-24). On `café`, `x٣`, `plain` and `naïve_ünïcode`, require `^\w+$` to find only `plain`, `\d` to find none, `^[\p{L}\p{N}_]+$` to find four and `\p{Nd}` to find one. Cover astral characters, boundaries, U+FEFF, U+0085, U+2028 and invalid Unicode escapes. Rust's ASCII `\B` also matches inside a character of several bytes. Reject `i`, `m`, `s`, `g`, `y` and every flag except `u`. No flag still means Unicode. Compare diagnostics as well as successes. Leave token interior regexes alone.
  - **Compare the translation with JavaScript** on generated patterns, counted repeats inside repeats among them. A pattern both accept must give the same answer. Give a pattern `regex` finds too large, and a property it doesn't know, a diagnostic that names it.
  - **Done.** `sittir-core`'s `pattern.rs` translates, `@sittir/common`'s `patternRefusal` refuses in the recorder and in the generator's `#match?`, and `query-patterns.test.ts` compares the two on 132 patterns and about 2,500 generated ones in Node and Bun. A wider comparison gave no wrong answer on 59,357 random patterns, less the refused ones, and 10,317 of nested repeats. Every property both sides know has the same characters, but for those Unicode 17 added or reclassified.
  - **Node differs from the standard on `\B`.** Its engine also tries the middle of a surrogate pair, where `\B` holds, so `/\B/u` matches `a🎉b` in Node's own `RegExp`. Bun and the native evaluator follow the standard, which tries whole characters alone. No plan a grammar emits uses `\B`.
  - **Why no library that speaks ECMAScript:** `regress` 0.12.0 was tested on 2026-12-24. It loses the count of an inner loop on backtracking, so `(?:(?:a?a){2})+a` doesn't match `aaa` (its issue 219), and `(?:(?:a?)*)*?z` on `a` takes all the memory there is.

**Exit** — The direct guard, native evaluator and independent oracle agree on shared predicate fixtures. The integrated walk follows after transport lands. Record changes from the old Rust dialect and boolean lowering separately. A disagreement with JavaScript on an accepted pattern blocks the change.

## 3. Compile and move only the requested data

**Files** — core `engine.rs`, `query.rs` and `napi_engine.rs`, common `engine.ts`, `engine-boundary.ts` and `query.ts`, emitters `grammar-runtime.ts`, `__tests__/native-typings.test.ts` and `__tests__/native-crossings.test.ts`.

- [ ] Pin the typed boundary in Rust round trips and TypeScript decoding tests. Specify version, tags, widths, endianness where raw bytes are used, lengths, optional values and range checks in one schema. Keep text operands separate from numeric operations. Reject bad tags, truncation, excess indices, inconsistent route tables, integer overflow and incompatible addon bindings.
- [ ] Compile an immutable description into a private engine-local handle. Supply the receiver at execution. Include model identity, operand values, regex source, ordered steps and terminal in the structural key. Test equal plans, different captures and grammar collisions. Repeated execution compiles each resident plan and pattern once per engine.
- [ ] Keep the [TextRef branch's callback regression](https://github.com/refactory-lang/sittir/commit/dec434b857b94451a810004bd88b62d65b78654a). With a known kind, reuse a callback across `where` calls as its captured name changes from `a` to `b`. Each view keeps its own recorded plan across repeated runs. Check both a walk and a slot. The switch owns the recording fix.
- [ ] Bound the cache by entries and retained bytes. Measure chosen limits and document eviction. Refuse stale or foreign handles. Run another query inside a callback with cache capacity one. Verify that the original view can recompile from its immutable description and resume at the right item. No persistent entry owns a source, receiver, closure, JS node or continuation.
- [ ] Define the batch interface with a start site, plan handle, requested limit and optional continuation by value. Use a synthetic producer until the walker is integrated. Return aggregate data or compact batches of items with route indices where applicable. Remove repeated JSON parsing, regex compilation and address serialization. No function body or user callback crosses. Leave no native walk or borrow open at call return.
- [ ] Update the crossing guard with `caller input` for supplied operands and `query results` for requested outputs. Delete `legacy query JSON` entries as `descendants` and `planHolds` migrate. If the guard lands later, supply payload assertions here and port the signature entries when integrating. Inspect actual payloads even when types hide object members. When the walker and file verbs are integrated, test `read(path)` with a multibyte file, no interceptor and a selective query. Assert no source fetch, rejected address, candidate text, subject span report or full input string.

**Exit** — A synthetic count reply round-trips as one number without a candidate batch. Verify this end to end when terminals land. Evicting every reusable plan and releasing the engine returns retained allocations to baseline.

## 4. Resume each walk and preserve the occurrence

**Files** — core `query.rs`, `arena/run_nodes.rs` and `napi_engine.rs`, common `query.ts`, `handle.ts` and `record-view.ts`, `rust/crates/sittir-parity-tests/tests/query_plan.rs`, `batch_routes.rs` and `packages/common/tests/query-lifetime.test.ts`.

Both object and arena walks on `feat/textref-switch` [already return per-hit routes](https://github.com/refactory-lang/sittir/commit/fb47e85f02fbba37e15aab974a772e704b1278a7). Start with `batch_routes.rs` passing. Preserve the prefix table and per-item route indices through the transport change.

- [ ] Implement the three source modes over the shared model. Visit slot values in the form's slot order, direct children at depth one, and descendants in depth-first pre-order excluding the receiver. Select descendants of rejected parents. Test a kind whose slot numbers differ from that order (C#'s interpolated string), a repeated list, a unit and a scalar. Match object and arena sequences. Require evidence of native access on each path. If object storage cannot supply it, isolate and measure the missing provider before cutover. No retained parser or per-candidate round trip as a substitute.
- [ ] Keep temporary cursors local to one call. Resume after the previous batch's last hit by returning its walk route and any window counters to the next native call. Rebuild the needed frames under the original receiver. Keep the existing `BatchRoutes` prefix table local to each reply. Verify that the object path `treeEntries` and the arena path `recordEntries` compose each returned suffix with the original receiver, even after the batch origin changes. Never substitute the continuation for an individual result's physical route.
- [ ] Check the second `x` in `[f(x), f(x)]` via manual navigation, a nested query, a filtered view and every page size. Include a first match at physical index 6,399. Require equal occurrences and a borrowed update that changes only that site. Retain one result and prove it keeps neither its batch nor the siblings. Check wrappers, envelope content and a form with hidden holders.
- [ ] Force limits 1, 4, 16, 64 and 256, then the growing sequence through 65,536. Check for duplicates, skipped results and rescans. Exercise no matches, early exit, interleaved iterators, throw, iterator return, owner release and engine disposal. After a hit, change the root through `$update`, force address reuse and require refusal before exposing a buffered item or resuming. A changed `$with` keeps the input walk valid. A failed or no-write operation preserves it. Assert zero retained native traversal state at every return, even if the iterator never requests another batch.
- [ ] Rerun the [wide-list reproduction and branch measurements](https://github.com/refactory-lang/sittir/issues/1215#issuecomment-7979330810) at 2,000, 8,000, 32,000 and 128,000 arguments in each storage. Keep parsing outside timing. The branch grows the batch limit fourfold from 1 to 65,536. At 128,000 arguments the recorded drain dropped from 27.7 s to 3.1 s for object storage and from 14.0 s to 1.0 s for arena, with first-hit timings essentially unchanged. These are branch measurements. Recheck first-hit latency, peak bytes and full drain against that baseline. Count list advances, siblings revisited, position lookups and resume work for full iteration and selective matches. Vary depth separately. A resume still lists children on its path. Measure this remaining cost above the cap and flag regressions. Do not assume linear scaling for arbitrary widths.

**Exit** — Direct and paged results have identical ordered routes. Returning the last result in a wide list never requires a second traversal to discover its enclosing sites.

### Upward navigation and live handles

Target the [upward navigation contract](../specs/2026-12-25-queries-design.md#upward-navigation). These tasks follow the shared walk and route work. Keep the existing editor and ownership model. The steps elsewhere in this plan use the current recorded `where` and JavaScript `filter` names. When recorded conditions move to `filter` (the user, 2026-12-28), the same meaning holds for a condition inside another and at the top. Test missing fields under negation, impossible conjunctions, and narrowing relative to the input. Keep arbitrary JavaScript callbacks separate from recorders.

- [ ] Pin slot parity first. In **common** `query.ts`, `viewedItems` uses `getterItems` from `record-view.ts`. Leave `slotItems` available for portable reads. Compare getter and slot view across both storages and all grammars in `packages/tools/tests/query-views-corpus.test.ts`. Include forwarded arguments, a getter returning a list node, an absent value and repeated keywords. For the second of two equal arguments, compare the getter, slot view, predicate and descendant walk against the same independently labelled parent and physical edit route.
- [ ] In **emitters** `types.ts` and `wrap.ts`, **types** `node-surface.ts` and `engine-api.ts`, and **common** `utils.ts`, expose `$query()` on live branches and leaves regardless of creation or source layout. Keep snapshots separate. Replace parsed-only assertions in `packages/python/tests/query.test-d.ts`. For built and changed roots, use current owned slots instead of old parse addresses. Test both entry points, equivalent parsed and built inputs and an edit that changes the expected answer.
- [ ] In **types** `query.ts` model route availability on `QueryFacet`, and relation steps on occurrence-preserving `View`, `Recorder` and `ItemRecorder`. In **common** `query.ts` use one incoming-route test for facet reads, membership, keys and descriptors. Keep direct traversal off every materialized handle. Assert equal types and runtime members for accessor, slot, walk, upward, `find`, `at`, iterator and callback results. Reject direct node traversal and preserve the existing hydration and equality paths.
- [ ] Share read-only validation with `routeTo` in **common** `object-storage.ts` and `built-arena.ts`. Resolve keyed object cells or arena record edges and leaf sites. Retain hidden steps for editing, using the visible child walk to identify the parent. Give each `Entry` a lazy route reference before hydration. Distinguish batch start from an unavailable route. Keep unit holder context only in the stream. Reject stale routes after release or address reuse.
- [ ] Extend **types** `query-plan.ts` and **core** `query.rs` for recorded relation tests. In `engine.rs` borrow the receiver prefix and active stack before emitting hits. Carry the enclosing cursor into nested slot tests. For residual tests thread aligned prefix references through **common** `query.ts`, `engine.ts`, **core** `napi_engine.rs` and both storage paths into `plan_holds_over`. Keep local-only plans unchanged. Compare native and JavaScript evaluation, including an async outer and a synchronous inner function named main where only the inner has that name.
- [ ] Expand upward views as ordered declarative steps before hydration. Stop source pushdown at each change of subject. Restore the original receiver prefix and unfinished ancestor position across page boundaries. Check page size one, duplicate parents, subtree starts, root boundaries, negative windows, projected values, repeated unit kinds, destination edits and stale reads. Measure visits, retained routes and wrappers for rejected candidates, short-circuit tests and deep walks. Do not retain a separate ancestry structure.

### Built and changed trees

Target [built or changed code](../specs/2026-12-25-queries-design.md#code-that-was-built-or-changed) and the rules on it in [section 2](../specs/2026-12-25-queries-design.md#2-where-a-query-starts). Owner `sittir-engine-api`. JavaScript walks the nodes that were built or changed, and Rust searches each part that stands as it was read. A tree that was only read keeps today's path. No generated table is read at run time. Where the steps of [upward navigation](#upward-navigation-and-live-handles) ask for `$query()` on built and changed roots, this is the work.

Each step starts with a failing test, in both storages.

- [x] **Timings on the ARM64 runner,** before anything is built, since those at hand come from a busy Mac. On python's `argparse.py` and one file each of typescript and rust: the nodes met after one edit, a walk of a built tree in object storage and over arena's records and one native call against one for each untouched part. If arena's walk over records is not at least as fast as object storage's walk, stop and report.

  Measured on 2026-12-29 ([run](https://github.com/refactory-lang/sittir/actions/runs/52648146135), three turns, the fastest pass of each, in ms). Arena is faster only when its walk makes nothing for a cell. A walk that asks for the words of each record anew is about three times slower than object storage's.

  | | python | typescript | rust |
  | --- | --- | --- | --- |
  | nodes in the built tree | 18,001 | 12,001 | 8,001 |
  | object storage | 0.60–0.64 | 0.32–0.36 | 0.34 |
  | arena, words of each record asked for anew | 1.58–1.70 | 0.97–1.19 | 1.06–1.07 |
  | arena, a chunk's words looked up once | **0.30–0.31** | **0.27** | **0.15–0.16** |

  | | python, 46 parts | typescript, 130 parts | rust, 255 parts |
  | --- | --- | --- | --- |
  | object storage, one native call | **5.9** | **3.8** | **16.8–17.0** |
  | object storage, a call for each part | 7.2–7.3 | 7.1 | 23.8–23.9 |
  | arena, one native call | **5.3–5.4** | **3.3–3.4** | **14.3–14.4** |
  | arena, a call for each part | 6.6–6.7 | 6.5–6.6 | 20.9–21.0 |

  Nodes a walk meets after one edit, over an edit at each node of the file: python half of them at most 97, never more than 167, of 15,307; typescript 146 and 183 of 9,065; rust 194 and 319 of 39,159.

- [x] **Expected hits, written down first.** For a built tree, a copy from `$with`, a copy from `$withEdits` and a tree after `$update`: the hits of `$children`, `$descendants`, `ofType`, a slot and each operator of `where`, in order. Include an edit at the root, an edit in the deepest node, two edits in one list, an untouched part moved to another place, a hole, a repeated keyword, a word held as its kind and a leaf.
- [x] **Which stored entries are hits,** as generated code: a node or a leaf always, a word held as its kind number where its slot shows that kind as named. Take the fact from the model, the one `CellShape::shows_named` has in Rust. On the corpora of all eight languages the walk over stored slots and the native walk give the same hits on read trees.
- [x] **The walk.** In **common** `query.ts` give `Source` a second provider beside the native one. In object storage it reads the stored slots, in arena storage the records, by generated code for each kind. It makes a node for a hit only: a count over a built tree makes none. In arena storage it makes nothing for a cell either: the places of a kind are constants in the generated code, and a chunk's words are looked up once in a walk. Each hit has the route an edit of it needs. An `$update` of a hit of a built or changed tree changes that place alone.
- [x] **One native call with several starts.** `descendants` and `arena_descendants` take a list of starts, and the resume path says which start it stopped in. The parts come back in the order of the walk. Page sizes 1, 4 and unlimited give the same hits, and a page may end between two parts. A window and `find()` stop at their item without searching the parts after it.
- [x] **The evaluator.** `plan-holds.ts` moves from the generator to where both it and `@sittir/common` can import it, so that JavaScript has one. It asks a node for its slots by name: the recorder keeps the accessor's name beside the slot's number. First settle the one difference a caller can meet, the spelling of a word such as python's `UR'a'` prefix ([issue 730](https://github.com/refactory-lang/sittir/issues/730), owner `sittir-cloud`).
  - **Done.** The evaluator reads a word as it is written, as Rust does, so a changed node doesn't meet that difference. The portable guards still do.
- [x] **The two tests that hold the evaluators equal** ([section 10](../specs/2026-12-25-queries-design.md#10-two-evaluators-one-meaning)). (a) In all eight languages and both storages, every operator on every slot of every node of the corpora, through Rust and through JavaScript on the same read tree, with no list of exceptions. (b) Edit a tree, search it, print it, parse the print and search that: the same hits. Texts of nodes with parts are compared where the print is the text.
- [x] **Text conditions.** On a built or changed node with parts the condition tests its rendered text. Count the renders: one for each node asked, none for a condition that asks no such text, and none for names, literals and keywords.
- [x] **Types.** In **emitters** `types.ts` every built node with slots gets `$query`, and its views hold built nodes. For a kind with an empty form (`EmptyMatchBlock`) the query is typed by the full kind instead of `this`, in all eight languages, so that the empty form still fits where the full kind is asked for. Without it the generated overloads don't compile. Cover C#'s kind with an empty form that a trial by script missed. Turn round `onlyParsedNodesQuery` in python's `query.test-d.ts`.
- [x] **What ends a query.** An `$update` ends the queries on a built or changed tree as it does on a read one. `$with`, `$withEdits`, an edit that fails and one that writes nothing end none. A draft has no `$query()`. Inside its function a query on the node itself answers with the code as it was, before and after the draft's first write.
- [x] **At the end.** Repeat the first step's timings with the built code. A paired run shows no slowdown of queries on read trees, in either storage. Arena is not slower than object storage on any row. Then the spec's "not built" marks go, with the numbers.

  Measured on 2026-12-31 ([run](https://github.com/refactory-lang/sittir/actions/runs/52913906641), five turns, the middle of their medians, in ms), each cell object storage / arena storage. The built trees are those of the first step.

  | | python | typescript | rust |
  | --- | --- | --- | --- |
  | built, a search that finds nothing | 6.49 / **2.94** | 3.56 / **1.56** | 2.39 / **1.59** |
  | built, a condition on every call | 9.22 / **6.06** | 6.28 / **4.34** | 2.42 / **1.60** |
  | built, a loop over every node | **24.0** / 51.2 | **8.55** / 9.44 | **5.22** / 5.95 |
  | one edit, a search that finds next to nothing | 7.38 / **6.39** | 7.42 / **5.60** | 21.0 / **17.5** |
  | one edit, a condition on every call | 9.65 / **7.24** | 8.43 / **6.08** | 26.9 / **19.1** |
  | one edit, the first call | 0.44 / **0.37** | 1.45 / **1.12** | 0.61 / **0.53** |
  | one edit, a loop over every node | 158 / **45.1** | 121 / **28.4** | 426 / **115** |

  Arena is slower only in a loop over every node of a built tree. The walk is faster there too, but making each node costs more, with or without a query ([issue 1904](https://github.com/refactory-lang/sittir/issues/1904)).

  Against the merge base, queries on a tree as read take ×0.96 to ×1.03 in both storages. Building with no query takes ×0.91 to ×1.01 in object storage. In arena it is likely a little slower, and the cause is not found:

  - [A timing of our own](https://github.com/refactory-lang/sittir/actions/runs/52927630104), 20 turns, gives ×1.016 python, ×1.025 typescript and ×1.010 rust after queries have run, and ×1.022, ×1.039 and ×1.075 in a process that has run none. With the built packages of the two trees traded between their folders, the difference stays with the code and not the folder.
  - [The paired benchmark](https://github.com/refactory-lang/sittir/actions/runs/52928392630), construction rows in rust alone: 7 equal, 36 inconclusive, 0 slower. Its noise on the build rows, 3.5% to 444%, is too wide to show a difference of this size.
  - Replacing `query.js`, `engine.js` with `create-engine.js`, `built-arena.js` or `utils.js` by the merge base's, one at a time, removes it in none of the cases.

## 5. Expose typed selection and eliminate implicit JavaScript filters

**Files** — types `query.ts`, `engine-api.ts` and `node-surface.ts`, common `query.ts`, `utils.ts` and `engine.ts`, emitters `wrap.ts`, `client-utils.ts` and `overlays/portable/read-tests.ts`, core `query.rs`, `packages/python/tests/query.test-d.ts` and `packages/common/tests/query-conformance.test.ts`.

- [ ] Write positive and negative type tests before adding overloads. Require the exact narrowed type from `node.$query(K)`, `engine.query(node, K)` and the explicit `$descendants.ofType(K)`. Add bare descendant verbs and iteration to the no-argument facet. Preserve slot priority over a colliding verb, explicit `$descendants` access, slot views, `$children`, detached view verbs, portable namespaces, union narrowing and project placement. Test a leaf through both entry points, a draft, a lost read, an unknown argument, an unsupported portable path and the JSX `children` slot.
- [ ] Delegate shorthand to the existing traversal source and kind logic. Replace `ofTypeSteps`' implicit refinement callback with generated plans preserving `readsAs` row precedence and facts. Check exact, nonexact, nested, namespace, no-path, hidden capture, pinned operator and context-dependent cases against the guards. A required context that cannot be supplied must produce a documented refusal. An unavailable portable path remains empty. Keep every previously valid path working through migration.
  - Conditions after such a selection are [portable conditions](#portable-conditions), with tasks of their own.
- [ ] Decide a claim that depends on the enclosing node with that node: in `ofType` the walk passes it, and in a guard the view's route finds it. Start with python, where the `decorated_definition` around a `def` decides `declaration.member.method.static` and `.class` by `@staticmethod` and `@classmethod`, and the accessors by `@property` and `@x.setter`. Until then `is` and `ofType` answer from the `def` alone, so a static or class method answers as `declaration.function` (the user, 2026-12-23: "Accept for now"), and a test pins the rows. Require a guard to agree with `read` for a node reached through its decorated definition and for one a query returned.
- [ ] Lower `where('x')` and `where(p => p.$text.eq('x'))` identically, and likewise `where(/^get/)` and `where(p => p.$text.match(/^get/))`. Exercise a Rust match arm's `match` slot. Restrict self tests to kinds exposing `$text()`. Verify both TypeScript errors and JavaScript refusals on an incompatible union, primitive items, a TypeScript private name `#p` and a Rust lifetime `'a`. Diagnostics for the last two name `content` and `name` respectively. Verify the explicit slot tests pass. Reject numeric and boolean shorthand, a plain boolean return, mutation and arbitrary recorder calls.
- [ ] Lower `slot.some(cond)`, `slot.at(i)` and `slot.count()` comparisons. On two parameters with facts `(x, required)` and `(y, optional)`, require “some x” and “some optional” to hold independently while “some optional x” fails. Include a nested child, negated existential, empty reach, first, last, only, rest, out-of-range index, delimiter flags and count thresholds around zero. Test boolean accessor values separately from keyword hits.
- [ ] Extend `compileFor`, `sharedPlan` and `pushdown` for per-kind dispatch. Keep differently numbered fields and genuinely different predicates in one ordered scan. Exercise two colliding grammar ids, an empty intersection and a later condition after a type guard. Count zero hydrations for rejected entries even when their kinds take different branches.

**Exit** — Type errors are matched by runtime diagnostics where observable. Every supported refinement and recorded condition stays native until a user callback. The older explicit traversal remains equivalent.

### Portable conditions

Target [conditions on a portable path](../specs/2026-12-25-queries-design.md#conditions-on-a-portable-path) and the [fields only a condition has](../specs/2026-09-13-bindings-and-vocabulary-design.md#37-fields-only-a-condition-has). The [trial](../probes/2026-12-31-condition-fields/README.md) has the declarations, a reader that finds them, the checks, 68 examples and what wasn't tried. Three pull requests. The third stands alone and can go first.

**First: the fields in the vocabulary.** Owner `sittir-vocab`, [issue 1829](https://github.com/refactory-lang/sittir/issues/1829). No read and no build changes.

**Files** — types `vocabulary/utils.ts` and the vocabulary files of the trial's `declarations.diff`, codegen `bindings/pinned-vocabulary.ts` and `bindings/vocabulary.ts`, tools `vocabulary/plan.ts`, `packages/tools/tests/feature-guard.test.ts` and `packages/types/tests/vocabulary-consumers.test-d.ts`.

- [ ] Start with the failing tests: each mistake of the trial's `mistakes.mts` with its message, and a fixture vocabulary with a field of one step and one of two.
- [ ] Add `BoundTo`, `Name.Receiver` and `Name.Anonymous` to `utils.ts`. The reader keeps fields apart from slots: `Vocabulary.slots(path)` never lists one, and `Vocabulary.fields(path)` lists nothing else. Whoever reads slots today, the inventory, the map and the generated packages, sees no difference.
- [ ] Put the checks into the plan of `vocabulary-features`, beside its other issues, for each language's composition.
- [ ] Declare the fields of the spec's table and the two markers, each as an optional member. `identifier.qualified` keeps its slot `name` for now, so `BoundTo<'property.name'>` already finds it. Its own field comes with the rename below.
- [ ] Leave the fields out of the types of structures (`NamedModifiers`), so that `V.Structure` of `expression.member` has no `name`. Pin it with a type test, together with a structure that gives one and is refused.
- [ ] Regenerate all languages. Expect the fingerprint of the vocabulary to change and nothing else. Anything more is a finding, and the work stops there.

**Second: conditions by the vocabulary's names.** Owner `sittir-engine-api`, [issue 1840](https://github.com/refactory-lang/sittir/issues/1840).

**Files** — types `query.ts`, common `query.ts` (`ofTypeSteps`, `whereStep`, `knownKinds`, `recorder`), emitters `overlays/portable/read-tests.ts` and the portable module it writes, core `query.rs` where a plan needs a step it lacks, `packages/common/tests/query-portable.test.ts` and a corpus test in `packages/tools/tests/`.

- [ ] Start with the failing tests, in both storages: every row of the trial's `examples.txt` as a condition and turned round with `not`, the two tables of the spec, and the spec's first example in all six languages. `nodes.ofType(P.expression.call).where(c => c.callee.some(t => t.name.eq('f')))` has to run unchanged in each of them. So has `c.arguments.count().eq(0)`, which finds `g()` in each. Python's `Call`, typescript's `NewExpression` and c#'s `ObjectCreationExpression` hold the argument list as one node, and a count by the grammar's slot gives 1 there.
- [ ] Generate for each path and each grammar kind how every name of the path is reached, from the claims the portable read is made from, so that the two can't differ. It is generated code: no table is read at run time. A field is followed at generation, through the kinds its slot can hold, and ends in one test for each of them.
- [ ] Record with the names of the last `ofType`: the path's after a portable path, the grammar's after one of its kinds. Pin both orders on typescript's `function g(): T`, with `'T'` and with `': T'`. After a portable path, a name the path doesn't declare is refused, and the message names the vocabulary's word where the grammar has the slot under another (`function` is `callee`). A name that a form lacks gives that form a test that fails.
- [ ] Compare what the portable read gives: the text it gives, or the code of a value with a path. For `name`, follow the spec's table, without decoding anything.
- [ ] Type it. After a portable path `where` gets the path's names from the vocabulary's map, and a node that is returned keeps its grammar type. Pin a name the path doesn't have, a grammar's slot name and a field as errors.
- [ ] Rename a qualified name's last part from `name` to `segment` in the same change (the user, 2026-12-29), and declare `name?: BoundTo<'segment.name'>` there. A condition on `name` then works before and after, and callers change once. The claim names the slot for both APIs, so the direct API's `name()` becomes `segment()`: list the languages and kinds as an API row.
- [ ] Give the two name markers their reader: a condition on `name` of a receiver or a lambda fails, and one that could hold for nothing else is refused with the reason.
- [ ] Over the corpora of all languages, take every text a portable read gives in a slot, ask for it with `eq`, and find the node it was read from.
- [ ] Measure on ARM64: building a view, and a condition over a large file against the same condition on the grammar's kind. For a path that the kind alone decides, a node that fails is never made in JavaScript.

**Third: a test that isn't returned is refused.** Owner `sittir-engine-api`, [issue 1942](https://github.com/refactory-lang/sittir/issues/1942).

**Files** — common `query.ts` (`cond`, `whereStep`, `itemsMeeting`, `shapeSome`), the JSDoc of `where` and `some` in types `query.ts`, `packages/common/tests/query-conformance.test.ts`.

- [ ] Start with the failing tests, in both storages and inside `some` too: `a && b`, `a ? b : c` and a first test that is made and not used are refused, and the message names `.and()`, `.or()` and `.not()`. Two tests made first, one of them picked by a flag, are refused, and the same with each made in its own branch works. `a || b` is accepted and tests `a` alone.
- [ ] While the function runs, every test it makes goes on a list, and `and`, `or` and `not` take those they join off it. If another than the returned one is left, refuse. A `where` inside the function keeps a list of its own, and a function that throws leaves none behind.
- [ ] Name the lint rule `@typescript-eslint/no-unnecessary-condition` in the JSDoc, since `||` can't be seen.
- [ ] Measure a view with one test and with three. On a laptop the trial went from 1.3 to at most 2.0 µs and from 2.8 to at most 4.4 µs, and nothing is added for a node.

## 6. Windows and terminals

**Files** — common `query.ts`, types `query.ts`, core `query.rs` and `napi_engine.rs`, `packages/common/tests/query-terminals.test.ts` and the crossing tests.

- [ ] Preserve source order in `splitPlan` and the runner. Make `slice` a real native step. On `[a, x, x, b]` the first-item window followed by a test for `x` is empty. Filtering first and then taking that window yields one `x`. Check chained slices and compare against Array for omitted bounds, fractions, negative zero, `NaN`, infinities, oversized indices and negative start/end combinations.
- [ ] Implement terminal demand before iteration. `some()` stops at the first survivor. `count()` counts all survivors up to an upstream limit. `find()` and nonnegative `at` stop at the requested item. Negative `at` and end-relative windows retain only necessary suffix state. Test `at(-1)` and an index larger than the input without preallocating by index. Check last-item behavior on zero, one and many matches.
- [ ] For paged end-relative slices, test native counting of each slice's input to normalize its bounds. Pass only numeric bounds and counters alongside the resume route. Test a selective predicate between two windows and several pages. No candidate reports cross. Keep any single-call trailing buffer local to that call.
- [ ] Send `filter`, `map`, `flatMap` and callback terminals through the ordered JavaScript suffix. Test indices, side effects, a type guard, an element from another language, a thrown error, nested traversal and early return. A callback before a slice sees its original inputs. A callback after the slice sees only the window. Compare the recorded call trace to the existing lazy runner. Run no callback twice for a negative index.
- [ ] Run the payload matrix below on each applicable source and storage, including a matching last item and no matches. Check both ordinary parsing and native file input when available. Verify `map(f => f.name())` reads only the definitions that pass the native predicate.

| Declarative case | Returned node routes | Materialized JS nodes | Other returned data |
| --- | --- | --- | --- |
| `where('x').some()` or `count()` | 0 | 0 | One boolean or number |
| `where('x').find()` or `at(-1)` | 0 or 1 | 0 or 1 | Absence tag on miss |
| `slice(10, 20)` consumed fully | At most 10 | At most 10 | Continuation data only |

**Exit** — Assert output cardinality, bytes and hydration counts alongside visible results. Verify iterator prefetch stays bounded even when the consumer abandons the sequence.

## Project predicates and batched iteration

The [evaluator](../specs/2026-12-25-queries-design.md#6-in-a-project) handles selection. The terminal handles the edit scope. Deliver [single-owner batching](#batching-node-edits) in this plan after the TextRef switch, independently of the resolver. Integrate project predicates with the [project register](2026-12-22-project-context.md#phase-1--project-and-lexical-resolution) and project writes with the private candidate. These are consumers of the existing editor. The TextRef implementation plan, switch gates and owner protocol stay unchanged.

- [ ] Extend the type and terminal suites from steps 5 and 6. Check `node.$query().where` against `$descendants.where`, including slot collisions. Implement `project.$query()` and `project.$query(K)` through the same view and narrowing. Include each root once, an admitted copy after donor release, nested views, transparent roots, and eventually unspelled references. Reject detached predicates and unsupported feature calls in types and at runtime, even with zero hits.
- [ ] Extend `QueryPlan`, native and JavaScript providers and generated typings together. Bind operand occurrences separately from cached plans. Run the [Phase 1 examples](../specs/2026-12-25-projects-design.md#7-examples) with forced one-item batches, a scan, the reverse index and a callback before a predicate. Check all roles, subtree self, direct scope, free dependencies, ambiguous sites, alias identity and diagnostics. Change captured targets between calls. Reject foreign and stale inputs and stale continuations. Verify aggregates hydrate no JS nodes.

### Batching node edits

**Work in** the query terminal and node dispatch in common, the node and query typings, generated forwarding methods as needed, and the terminal and conformance tests from steps 5 and 6. Follow the [occurrence rules](../specs/2026-12-25-queries-design.md#7-edits-at-a-hit) and [batched iteration](../specs/2026-12-25-queries-design.md#8-edits-in-a-loop). Reuse the [existing routes](../specs/2026-12-16-textref-rendered-text-design.md#routes-on-borrowed-views), draft machinery and synchronous `$update`. Keep the scope in JavaScript and the mutation machinery out of the native predicate plan.

- [ ] Before adding four own methods to each node, record a baseline for the read and build paths in both object and arena storage. Use the local release benchmark setup in step 7. Keep the fixtures and driver for the paired run below.
- [ ] Start with a failing two-hit test forced across a one-item page boundary. Trace callback order, captured counter, ordinary reads, draft expiry, real root updates and commits. Demonstrate that a live update per hit invalidates the second result and that deferring the user callback produces the wrong trace.
- [ ] Give query `forEach` a synchronous dispatch path scoped to the owner. Use the receiver's owner and original physical route. Cover saved aliases, manual navigation, forwarded accessors, nested selection, independent owners and projected values. Restore dispatch on every exit, including a throwing callback. Check standalone edits still commit immediately. Spreading, ordinary iteration and array `forEach` create no scope.
- [ ] With two matches, run `for (const id of ids) id.$update(edit)` outside a batch. Check the first edit commits, the second callback never runs and the next pull throws exactly `Query input changed during iteration. Use query.forEach(...) to batch edits or project.transaction(...) for project edits.` Test a buffered second hit and a page boundary in both storages. Check the same loop inside a project transaction and the equivalent query `forEach` both succeed. Check disposal still reports its own cause.
- [ ] Intercept `$update(fn)` before it enters the live editor. Invoke `fn` immediately with an isolated draft and scoped builders. Capture only the resulting edits and required input identities, then expire every draft and builder at callback exit. Verify each invocation starts from the original input, ordinary reads stay unchanged and no hook, getter or callback is replayed at publication.
- [ ] Generate the holder write from the saved physical route. Switch on the concrete holder kind, then on its slot ordinal. Emit direct property assignments, list index assignments or `splice` calls as in the spec. Inspect generated output for a hidden holder and a repeated slot. Verify the generated code needs no runtime dispatch table, dynamic slot name or search for the item by value.
- [ ] Run each of `$replaceWith`, `$remove`, `$insertBefore` and `$insertAfter` alongside its explicit holder draft write on separate identical inputs. Compare accepted types, coercion, errors, bytes, comments and donor first placement. Select the second of two equal siblings by accessor, iterator and filtered query. Cover hidden wrappers, optional clearing, kind changes, empty inserts, root and standalone root-list refusals, required removal and final list minimum.
- [ ] Capture item changes and insertion anchors while each isolated draft is available. Fold successive operations on that draft into its final sequence. Run the spec's `testFor(fn)` example across pages and assert both appends survive in match order. On an empty destination, let each draft prepend `h` and append `t` with its match number. Expect `[h1, h2, t1, t2]`. Combine splices and structural calls on both sides of a removed item. Check repeated insertions of one donor produce separate placements.
- [ ] Compose inside out by original routes. Cover separated matches, different parents and nested children retained, moved, copied or dropped. Compare exact bytes and comments. Never use callback indices as list positions. Verify a reorder alone and a reorder with an edit inside a retained child succeed. A reorder combined with a separate insertion, removal, replacement or reorder on that list must abort the batch.
- [ ] Overlap two queries in a transaction. Remove the same import twice and require one removal. Coalesce two optional clears, equal normalized scalar writes and the same unchanged replacement input. Refuse unequal values, distinct equal-spelled occurrences, removal versus replacement and incompatible edits to one replacement. Check last assignment wins within one draft.
- [ ] On successful outer exit, close the walk and apply the composed writes through one ordinary `root.$update` on a changed tree. Bypass interception for that internal call only. Count zero live updates during callbacks, one root commit for a changed batch and none for empty, read-only or no-write runs. Confirm that earlier views and suspended walks expire only at commit. Recheck edited contents from the root without assuming the old input read survives.
- [ ] Abort on a callback throw, caught nested failure, conflict, invalid last edit, thenable, reentrant draft write or stale input. Force owner disposal and address reuse. Check valid inputs survive failed edits and that cleanup never revives disposed views. Test in object and arena storage. Compare a 6,400-item point edit and resize with the ordinary root editor. Measure read-only allocations, crossings, staging and release to detect copying or rebuilding a list per match.
- [ ] Repeat the baseline with the four methods installed and no edits invoked. Time creation of read views from a fixed parsed tree, construction from builder inputs and a complete deep read separately. Hold equal node counts live and report retained bytes per node and peak bytes alongside elapsed time, before and after, in each storage. Use the same host, runtime and inputs for seven repetitions per revision. Include a paired run on ARM64. Record median and spread, including costs below the timing gate. Keep these measurements separate from batch timings and the TextRef runner.

### Project integration

- [ ] Hand the same captured changes to [the project candidate](2026-12-22-project-modules.md#task-7--stage-private-updates-and-preserve-established-targets) by contribution. Group an implicit query batch with a direct edit inside `project.transaction`. Use two private roots and an unchanged dependent. Fail on the last root and require zero visible changes. On success require one project publication. Never commit live project roots in sequence.
- [ ] Run the conformance, terminal, project and type fixtures and both parity configurations below for each applicable increment. A missing optional feature is a tested refusal.

## 7. Cutover and release evidence

- [ ] Run the targeted checks as their suites land. Use the existing [TextRef verification](2026-12-18-textref-rendered-text.md) for ownership and route tests. Regenerate before testing changed native signatures. Run the complete repository gates below for each pipeline-changing commit. Save separate baseline and candidate validation reports for both storage modes before the next run overwrites them.

```sh
pnpm exec vitest run packages/common/tests/query \
  packages/python/tests/query.test.ts packages/python/tests/query-slot-table.test.ts \
  packages/rust/tests/query-slot-hits.test.ts packages/rust/tests/is-guards.test.ts
pnpm exec vitest run packages/codegen/src/emitters/__tests__/native-typings.test.ts \
  packages/codegen/src/emitters/__tests__/native-crossings.test.ts
cargo test -p sittir-parity-tests --no-default-features --test query_plan
cargo test -p sittir-parity-tests --no-default-features --features arena --test query_plan
```

```sh
set -e
: "${out:?use an absolute evidence directory outside the checkout}"
: "${label:?use base or candidate}"
mkdir -p "$out/$label"
git rev-parse HEAD > "$out/$label/revision"
SITTIR_REGEN_FORCE=1 pnpm run validate:native
cp packages/tools/validation-report.json "$out/$label/object.json"
pnpm exec tsx packages/cli/src/cli.ts validate counts --node-storage arena
cp packages/tools/validation-report.json "$out/$label/arena.json"
pnpm run validate:history
pnpm run build
pnpm run type-check
pnpm test
cargo test --workspace --no-default-features
cargo test --workspace --no-default-features --features sittir-parity-tests/arena
```

- [ ] Compare validation rows for all grammars and both modes. Expect no unexplained movement. Run the current native query driver on built release packages locally. Keep query timings out of the paired TextRef runner. Use the same machine, corpus, settings and seven repetitions on each revision. Report median and spread for cold compilation, warm reuse, first hit, drain, no-hit, direct guards and aggregates, plus peak and retained bytes. Include the wide list and fixed-width depth series.
- [ ] Stop on any unexpected ordered result, callback trace, invalidation, payload or validation difference. Identify every intended Unicode and boolean change. Stop when a comparable baseline row over 1 ms exceeds twice its baseline time. Investigate superlinear work using visit counters even if elapsed time passes. Keep failing evidence for review. Do not infer speedups from the historical probe.
- [ ] Remove the old JSON entry points, candidate batch fallback and obsolete provider code only after the paths they served pass. Preserve direct portable guards, the independent interpreter, public callback verbs and both spellings of traversal. Verify generated declarations and shipped native binaries together. Update JSDoc, the relevant [glossaries](../../glossary/README.md) and [consumer examples](../../use-cases-and-examples.md) with availability, Unicode migration, flags, lifetime, ordering and costs.
- [ ] Attach the supported operation matrix, refusals, before/after measurements, per-storage results and known limitations to the implementation review. Publishing this plan completes no runtime task.

## Optional predicate syntax experiment

**Status · 2026-12-29.** [Opt-in probe and verification](../probes/2026-12-29-query-operators/README.md) on `probe/query-operators`. The user chose a call-site translation trial and excluded runtime source parsing. This replaces the earlier function-source comparison. No production integration is approved. The experiment does not gate native selection.

- [x] Translate marked, single-expression `where` arrows before type checking. Preserve precedence, grouping, nested scopes and captured values at view construction. Test the two truthy-object failures, negation, a changed capture, shadowing, a getter and an attempted side effect. Refuse unsupported marked syntax. Leave JavaScript `filter(fn)` and unmarked code untouched.
- [x] Check strict diagnostics on the emitted source and compare each serialized native plan and ordered result with an explicit recorder and independent expected hits in both storages. The trial checks 13 pairs per storage, including holes. It adds no runtime parser or new wire operation.
- [x] Exercise `p => p == needle` to `where(needle)` only on a checked stand-in with `$text(): string`, a string operand and a string overload. Reject a missing prerequisite. Neither whole-text shorthand nor its native execution ships in this trial.
- [ ] Before proposing integration, verify whole-text semantics on actual views when available. Check editor diagnostics on original sources, mapping of errors, cold parse cost, cached compilation and build dependency size. Obtain a separate API decision for any build integration. Keep explicit recorded tests available. Tree-sitter query export remains independent.
