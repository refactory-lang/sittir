# One QueryPlan contract for native selection and portable guards

**Revision proposed 2026-12-22.** The [query API](2026-10-02-node-query-traversal-modification-api-design.md) describes calls. The [native query plan](../plans/2026-12-22-native-queries.md) sequences implementation and verification. This is a design change. The measurements below describe the October prototypes.

**Decision being replaced.** The approved October 8 design retired the native evaluator, returned every candidate's subject spans to JavaScript, left self tests internal and ruled out a native plan cache. This proposal replaces those execution and migration decisions. The native walk can already reject candidates. Returning their spans requires JavaScript access to input text, defeats the [native file path](2026-11-10-native-file-io-and-format-batch-design.md), and cannot deliver a count as a single number. The October Unicode, flag and exact export decisions stand.

**Trade-off.** Keep one typed predicate language and one interpretation of each operation. Rust evaluates live declarative queries. JavaScript still needs an interpreter for values already in hand, including context supplied by a caller and the generator's coverage checks. The cost of two execution sites is explicit. Every operator must pass the same conformance cases at both sites. This revises the earlier goal of a single physical evaluator.


**Measurements:** `docs/superpowers/probes/2026-10-08-one-query-evaluator/` (`where-cost.mts`, and `prototype-spans.patch` for the proposal's walk). The `is` numbers come from the binding-generator prototype's `is-cost` probe. The candidates were measured again in CI, scm among them, on the probe branch `probe/one-query-evaluator` at f998e75fb (`docs/superpowers/probes/2026-10-23-one-query-evaluator/README.md` there).

## October baseline

| | native `Plan::holds` (`sittir-core/src/query.rs`) | JavaScript `holds` (`common/src/query.ts`) |
| --- | --- | --- |
| Caller | the descendant walk, and `planHolds` over addresses: the facet's `where` | the portable `is` guards |
| Nodes it reaches | parsed nodes in a live tree, by handle or address | any node: parsed or built, and context nodes the caller passes |
| A slot's values | the node's non-extra children whose field is in `fields`, or that have no field and whose kind is in `kinds` | the slot's accessor, found by scanning the kind's `querySlots` row for equal routes |
| A value's text | the child's source slice | `$text`, or `fixedText[id]` for a kind-id item |
| Subjects | a slot | a slot or the node's own text (`SelfText`) |
| Regex dialect | Rust `regex` | ECMAScript with the `u` flag |

The two sides already give different answers on the same plan:

- **Dialect.** Python function names `café`, `x٣`, `plain` and `naïve_ünïcode`:
  - `^\w+$` matches 4 names natively and 1 in JavaScript;
  - `\d` matches 1 and 0;
  - `^na` and `^[a-z]+$` agree.
- **Text.** A `$text`-only provider has no text for a structured value or an alias envelope:
  - python `call.function match ^self\.` finds 0 nodes against native's 155;
  - typescript `member.property eq length` finds 0 against 34, and `member.object match ^this\.` 0 against 14;
  - rust `field.field eq kind` finds 0 against 2.

  `is` avoids this only because its compiler steps through alias content to a leaf. A provider that uses a leaf's `$text` and otherwise the value's byte-span slice matches native on all 20 measured rows.

## 1. What runs where

| Input | Work | What crosses into JavaScript |
| --- | --- | --- |
| Live slot, direct-child or descendant view | Rust reads the receiver and executes the ordered declarative prefix. | Only requested results or inputs to the first opaque callback. |
| `where` or `select` recorder | TypeScript validates and lowers operands when building a view. | No candidate node, input slice or cursor. |
| `filter`, `map`, `flatMap` or a terminal callback | JavaScript consumes survivors lazily and evaluates every subsequent step in order. | Only the native prefix's output. |
| Direct portable `is`, caller-supplied context and coverage checks | JavaScript uses `query-holds.ts` with its existing providers. | No native call per guard. |
| Differential tests | Run the same plan over both implementations with independently checked expected results. | Test fixtures and instrumentation only. |

A view has a source, ordered steps and a terminal or iterator. Keep `QueryPlan` as the predicate tree used by `where` and the portable read tests. The enclosing sequence carries kind sets, refinements, predicates, slices, projections and the requested result. A terminal is never a predicate leaf. Neither a JavaScript callback nor a function's source travels in a plan.

### Recording and lowering

1. Resolve the kind set from membership and the grammar's portable rows. A missing portable path yields an empty sequence. A malformed argument fails. Exact paths use membership alone. For refined paths compile the same ordered classifications, conditions, captures, target alternatives and facts as `readsAs`. Do not turn refinement into an implicit per-item `filter`. A missing required context is a diagnostic, as for a context-dependent flag. Preserve working queries until their replacement proves parity.
2. Record each call's operands before walking. Retain `SlotSubject` numbers keyed by the **resolved kind**, `SelfText`, boolean presence, kind membership, delimiter and count tests, `child`, `via` and anchors. Use the generated accessor for the JavaScript provider. Never scan for a matching route. Merge identical predicates with disjoint number maps. When plans genuinely differ, dispatch by kind within the same walk. Reject an invalid shared member. Never treat it as a silent nonmatch.
3. Scalar equality uses the stamped self projection or the explicitly selected subject. Text equality is exact. Numeric comparisons use the declared numeric value. Keyword booleans use presence. A nested existential evaluates its entire body on one item. A slot index narrows the subject before comparison. Keep all values under the applicable anchor. `only` requires exactly one node for a node step. Preserve the empty `and` and empty `or` constants and the scope of `not`, including when `via` reaches nothing.
4. Lower a projection to a single scalar subject and its optionality. Preserve duplicates, absence and order. Retain a reference to the chosen bytes until a surviving result needs to cross. `select(p => p.name).count()` needs no name strings. Check projection availability on every consumed item, even for a count. Skip decoding unneeded bytes. If prefetch encounters an unavailable projection after valid results, deliver those first and surface the diagnostic only when that item is demanded. Never inspect a later item for a terminal that already has its answer.
5. Capture values at view construction. Record a reused callback anew on a new `where` call, even if it closes over a mutable variable. Cache the resulting immutable plan by content. Caching solely by function identity can change the answer. Validate invalid patterns and known shapes at construction, and kind-dependent cases as soon as the kind is known. No silent fallback to candidate hydration.

### Execution and stopping

Run a step on the output of its predecessor. Never commute selection across a window, a projection or an opaque step. Only a prefix with no callback can run its terminal natively. For example, `filter(f).count()` counts in JavaScript and calls `f` with the original indices. A later node predicate uses the JavaScript provider on eligible values. Preserve language and read checks when a callback changes the elements.

| Requested output after a fully declarative prefix | Native stopping rule | Payload |
| --- | --- | --- |
| `some()` | First survivor or exhaustion | One boolean |
| `count()` | Exhaustion or a completed upstream window | One safe integer |
| `find()` or `at(i)` with finite nonnegative index | First or indexed survivor, then stop | Zero or one occurrence or projected value |
| `at(-k)` for positive finite `k` | Exhaust upstream once, retaining the last `k` candidates at most | Zero or one result |
| Iteration or an opaque suffix | Pull bounded batches of survivors until stopped | Result handles with routes, or requested scalar values |

Normalize bounds before running. Impossible indices return `undefined`. A positive slice skips and limits while pulling. A negative end needs a trailing buffer, a negative start needs the final length and a bounded suffix. Size buffers by actual arrivals, never by an untrusted index alone. Do not replay callbacks. For a known empty window, preserve the established observable callback behavior. Growing batch limits of 1, 4, 16, 64 and 256 apply to output items, independent of how many candidates fail. Each iteration or terminal starts fresh.

## 2. Providers, transport and lifetime

### Text, kinds and availability

The [hydrated model slots](2026-12-16-textref-rendered-text-design.md#model-slots-after-hydration) and their shared decoder supply both direct tests and filtered walks. Keep the same public values on object and arena paths. For object storage retain a native queryable read for the declarative walk for exactly the live read's lifetime. Use its existing native representation while available. If it cannot serve the same facts, keep that migration open until a measured native provider can. Do not send JavaScript objects back per candidate or retain a parser solely for queries.

| Subject | Meaning |
| --- | --- |
| Self or slot text on a leaf | Its exact spelling via the live TextRef or the selected unit's fixed spelling. |
| Text on a structured input occurrence, including an alias envelope | The occurrence's original bytes from the live read, including interior punctuation. Input coordinates never index rendered output. |
| Hoisted self or scalar selection | The model's declared projection. A token's interior field can differ from the whole token. A raw spelling test and a field comparison are distinct. |
| Kind and flags | Stamped identity, including units. Use generated presence, count, delimiter and child conditions. Never infer a flag from coincident text. |
| No live input, as in an independent guard | Use available leaf, scalar and fixed spellings. Use a structured spelling only if the model defines an exact accessor for it. Otherwise refuse a test requiring it. Never render or reparse to guess. |

Use `RecordShape.slots` by model number for tests and its traversal order for walking. `slot_hits` and `slot_into` share decoding. Only the node projection contributes structural children. Ordinary scalar text and kindless `TextFlag` hits are visible to predicates. An envelope forwards its content once. A count can contribute multiple hits. Rust `b'a'` has byte presence and content `a` without a child for either.

Keep three cases distinct.

- **Available.** An absent optional field, unset bit or empty list gives zero hits. Presence is false. A zero count succeeds. An empty string has one hit. Boolean false tests available absence.
- **Unavailable on this form.** Respect the active form and opaque `$verbatim` fallback before inspecting an interior. An unavailable subject fails positive tests, including a zero count and a boolean comparison to false. Logical negation of a completed condition still negates it. A requested projection that cannot be read reports unavailability. It cannot impersonate an absent optional field.
- **Invalid.** Unknown operator, invalid slot number, bad shape, corrupt storage, unsupported test or stale read raises a diagnostic. Negation never converts these errors to matches. A generator unable to prove a coverage case keeps it undecided.

### Typed boundary

Compile a validated typed plan once per engine while resident, including its regexes. Key by grammar/model identity, operation order, kinds and all literal operands. Use a bounded engine-local cache. Keep owner, receiver, cursor and project handles out of reusable plans. Bind project operands separately at execution. An evicted handle cannot alias a new entry. A suspended cursor retains its compiled plan independently of the reusable cache, including while a nested query evicts that entry. Release this active state on close. A view can recompile its immutable description before a fresh run. Release the cache on engine disposal.

Use typed input and numeric operations, handles, tags and buffers for the walk. Strings may cross for supplied operands and explicitly selected values. No per-batch JSON, full input string, rejected candidate addresses, span reports or nested subject reports. A scalar or aggregate result requires no occurrence route. An iterator can prefetch a bounded batch of compact results. Hydrate a node only when JavaScript consumes it.

Carry the [receiver's physical route](2026-12-16-textref-rendered-text-design.md#owner-edits) through each cursor. Reuse the batch-local prefix table for emitted occurrences only. Preserve enclosing holders, slot ordinals, wrappers and original list indices. Decode relative to the original receiver, including a nested query. The resume cursor describes where to continue and cannot identify a result. A saved result keeps only its route and revocable link. No batch, former siblings or traversal stack stays reachable through it.

Check the owning read before starting, resuming and exposing buffered items. A write through `$update`, release or engine disposal revokes outstanding reads. A changed `$with` preserves the original input. A failed or no-write edit preserves the token. Close cursor resources on exhaustion, return, throw or revocation. Bound abandoned cursor state to the owner and release it on disposal. Never hold a native borrow while running user code.

### Project operands

The [project contract](2026-12-22-project-context-design.md) supplies binding identity and occurrence answers. A live project receiver may pass a single binding to `where`. Match resolved declarations and uses by current canonical identity. A merged binding matches through either live handle. Reject a retired handle or a foreign project. Check membership in a multi-binding answer once per occurrence. An unresolved answer has no match, even when a candidate has the requested name. Follow no import target automatically.

Resolve the operand when starting the run. On resume reject a changed project context that could change the answers, including admission of another contribution during an opaque callback. A fresh execution reads the new answers. Project checks use the project's own validity mechanism. No binding table is copied into the query cache. Unbound queries and the JavaScript guard path need no project. Keep declaration and use ordering structural under the receiver. The project reverse index separately answers uses across contributions.

## 3. October cost evidence

`where-cost` runs on master's release addons, rebuilt with `prototype-spans.patch`. The patch only adds the walk's `subjects` argument; every other variant runs today's code. Every variant ends with the passing nodes hydrated and wrapped, and the times are medians of 7.

**Caveat on load.** The load average was about 50 during the run. Compare columns within a row, not absolute times. Implementation reruns the probe as its gate.

**Re-measured in CI** on release addons (seven runs per row, Linux x64 and macOS arm64 runners):
- spans run at 0.79–1.30× today's native walk on Linux and 0.83–1.52× on macOS, inside the stop rule;
- every candidate returns native's result count on all 20 rows, and 0 of 3,292 nodes answer differently from native per node;
- per node in hand, JavaScript `holds` costs 0.21–1.18 µs, against 2.5–20.6 µs for native `planHolds` today.

The variants:

| variant | what it measures |
| --- | --- |
| native | today: the walk evaluates the plan, and only passing stubs cross |
| spans | the proposal: the walk filters by kind and returns each stub's subject spans in the same call; JavaScript slices them, evaluates the plan compiled once, and hydrates only passing stubs |
| batch | the walk filters by kind, then one more native call per batch answers each stub (the earlier stand-in for the proposal) |
| span | no pushdown: every kind match is hydrated, and `holds` runs through accessors with `$text`, else the span slice |

python `argparse.py` (the query design's §7.4 conditions):

| condition | kind matches | results | native ms | spans ms | spans / native | batch ms | span ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| def: name eq format_help | 144 | 3 | 1.53 | 1.47 | 0.96× | 1.53 | 4.51 |
| def: name match ^_ | 144 | 107 | 3.15 | 2.93 | 0.93× | 3.05 | 4.17 |
| def: name match ^_ and not ^__ | 144 | 68 | 2.38 | 2.43 | 1.02× | 2.47 | 4.32 |
| def: name eq add_argument or returnType . | 144 | 2 | 1.35 | 1.42 | 1.05× | 1.52 | 4.48 |
| call: function eq isinstance | 657 | 9 | 1.36 | 1.88 | 1.38× | 2.34 | 14.93 |
| call: function match ^self\. | 657 | 155 | 2.94 | 3.34 | 1.14× | 4.33 | 14.80 |

The other files:

| file | condition | kind matches | results | native ms | spans ms | spans / native | batch ms | span ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| python `json/decoder.py` | call: function eq isinstance | 75 | 0 | 0.18 | 0.25 | 1.33× | 0.28 | 1.56 |
| typescript `emitters/wrap.ts` | member: property eq length | 687 | 34 | 1.55 | 1.92 | 1.24× | 2.36 | 15.70 |
| typescript `emitters/wrap.ts` | member: object match ^this\. | 687 | 14 | 1.21 | 1.70 | 1.41× | 2.05 | 14.93 |
| rust `read_untyped_node.rs` | fn: name match ^read | 33 | 4 | 1.73 | 1.56 | 0.90× | 1.68 | 6.37 |
| rust `read_untyped_node.rs` | field: field eq kind | 251 | 2 | 0.49 | 0.66 | 1.36× | 0.94 | 7.72 |

The full table, with every python `json/decoder.py` row, typescript `engine.ts` and rust `render.rs`, is in the probe's `outputs/where-cost.txt`. Spans, batch and span return native's result count on all 20 rows.

- **Spans run at 0.87× to 1.41× native.** The three rows the stop rule would have tripped under batch come in at:
  - `isinstance`: 1.38×;
  - typescript `object match ^this\.`: 1.41×;
  - `add_argument or returnType .`: 1.05×.
- **Why spans beat batch (0.97× to 1.92× in this run).** The spans ride on the walk's own call, so a batch makes one crossing, not two.
- **What spans still pay over native.** Every kind match crosses as a stub with its spans, not only the passing ones, and JavaScript slices and evaluates each. So the gap grows with kind matches that fail: the 1.3–1.4× rows pass 9 of 657, 14 of 687 and 2 of 251.
- **Hydrating every match** (span) costs 1.3× to 16× native, the same gap the query design measured. Dropping pushdown is not an option.
- **Per node already in hand** (the shape of an `is` call), the same plans cost:
  - one native `planHolds` call: 1.3–19 µs, because it parses the plan and compiles its regexes on each call;
  - JavaScript `holds`: 0.4–1.2 µs, through a linear accessor scan.
- **`is` itself** (coordinate's `is-cost`, second run, started at a 1-minute load of 6.3; within about 10% of its first run):
  - 36–78 ns per admitted node on an exact path;
  - 0.52–3.36 µs on a refined one (self text, operator pins, placed and hidden captures, a pinned name);
  - 38–200 ns per node over all nodes;
  - 606 ns per built node.

  The refined rows pay for trying a kind's entries in order, each scanning the slot-table row for its accessor. Stamping the accessor removes that scan.

## 4. What changes in meaning

The October rulings on patterns and flags apply to both execution sites. The following comparisons refer to the original Rust implementation.

- **`where` patterns run as ECMAScript `u`.**
  - `\w`, `\d` and `\b` become ASCII-only.
  - `\s` stays Unicode in both dialects. JavaScript also counts U+FEFF as space, and Rust does not.
  - Patterns that Rust refused (look-around, back-references) are accepted.
  - Use explicit classes for Unicode letters and digits under `u`. The following substitutions cover these common cases.

    | Rust today | ECMAScript `u` |
    | --- | --- |
    | `\w` | `[\p{L}\p{N}_]` (letters, digits and underscore; Rust also counts combining marks and connector punctuation) |
    | `\d` | `\p{Nd}` |
    | `\b` before or after a word | `(?<![\p{L}\p{N}_])` / `(?![\p{L}\p{N}_])`, a look-around Rust would have refused |

    On the probe's names (`café`, `x٣`, `plain`, `naïve_ünïcode`), `^[\p{L}\p{N}_]+$` matches all 4 and `\p{Nd}` matches 1, as Rust's `^\w+$` and `\d` do today.
  - All 12 `#match?` patterns in the three grammars' `bindings.scm` are in the subset where the two dialects agree. The 7 `#eq?` predicates have no dialect. The only `.` (python's `^__(?<stem>.*)__$`) differs only on `\r`, U+2028 and U+2029, which no identifier contains.
  - **Q1, ruled: ECMAScript `u` is the one dialect.**
    - A query using `\w` or `\d` over non-ASCII names can select fewer nodes. Document the explicit classes above on `match`.
    - Not taken: refusing `\w`, `\d` and `\b` so that no pattern changes meaning silently. That would keep the second dialect alive as a rule users must learn.
- **`match` flags.** `slotRef.match` and scalar pattern operands refuse all explicit flags except `u`.
  - **Q2, ruled: flags stay refused in this change.** Admitting them is a surface question of its own.
- **Revised walk limits.** The span proposal counted kind matches. Under this proposal only survivors fill an output batch. Single-result terminals stop independently of batch size.

## 5. Migration and gates

The [implementation plan](../plans/2026-12-22-native-queries.md) replaces the October migration and the parked query portion of the [native file plan](../plans/2026-11-10-native-file-io-and-format-batch.md). Keep the existing operator and flag suites. Add typed fixtures, differential tests, payload counters and lifetime checks before replacing a path. Remove the superseded JSON, parser routing and span experiment only when their production replacements are covered. The historical probes remain available.

Use ECMAScript `u` for every query pattern, with no flags other than optional `u` accepted from the caller. Compile the source once under that dialect in each resident plan. Test native `regress` against JavaScript, including look-around, back-references and Unicode classes. A parity failure blocks rollout of that implementation. Keep token interior matching separate.

Preserve the October performance stop rule for comparable rows over 1 ms at baseline. Stop on a slowdown beyond 2× or on any unexplained difference in ordered occurrences. Record the intentional Unicode changes separately. Measure release builds locally under the TextRef protocol. Keep source-string and rejected-result crossings at zero on declarative queries. The export below is separate.


## 6. scm: a plan exported as a tree-sitter query

Export is a separate future change for tools that run queries themselves. Export only the structural predicate subset over input occurrences. Neither `where` nor `is` executes an exported pattern. Refuse project identity, projections, sequence operators and any predicate with no exact representation.

**Exactness.** An exported query must select the same input occurrences in every supported consumer binding. Otherwise refuse with a diagnostic naming the construct. Examples include
- a negated match over a slot that can hold several values: a predicate tests each captured value on its own, so the query would read "some value fails" for "no value passes";
- `and` on one slot that can hold several values: one capture cannot be two values;
- an anchored step (`first`, `last`, `only`): a query's anchor binds to the parent's named children, not to a slot's values;
- absence of an unfielded slot: a query negates only a field;
- a (kind, slot) a query cannot name: an interior slot (a group of a token's text), an envelope's slot, or a slot of a hidden kind.

**How it compiles.**
- Each conjunct of the plan's disjunctive normal form is one pattern, every literal on a slot shares the slot's capture, and a node holds when any pattern matches it.
- A slot's alternatives come from the kind's generated router, over every (field, symbol) a child can carry, so the query names exactly the children the read routes there.
- A predicate sits inside its pattern's parentheses: written at top level, it would be a separate pattern that holds on every node. An alternation whose branches need different predicates becomes separate patterns.
- A predicate sits only on a capture its pattern requires. The bindings disagree on a predicate over a capture that holds no node (the Rust binding's passes, web-tree-sitter's fails), so no exported pattern leaves one empty. A negated test that holds when the slot is absent gets its own pattern for the absence, a negated field.

**The dialect.** A query has no regex dialect of its own; each binding brings one. The Rust binding compiles `#match?` with Rust `regex`, and web-tree-sitter with ECMAScript without `u`. So the export emits `#match?` only for a pattern that means the same in all three dialects (ECMAScript `u`, Rust `regex` and ECMAScript without `u`), and refuses any other, naming the construct. The shared subset is decided from the pattern's syntax:
- ASCII literal characters and escaped ASCII punctuation;
- character classes of ASCII literals and ASCII ranges, not negated;
- `^` and `$`;
- groups, non-capturing groups and alternation;
- the quantifiers `*`, `+`, `?` and `{n,m}`, greedy or lazy.

Everything else is refused: `.`, `\w`, `\d`, `\s`, `\b`, `\p{…}`, negated classes, non-ASCII literals, look-around, back-references and named groups. Each of these either differs between the dialects or, under ECMAScript without `u`, splits a character outside the basic plane into two code units. `#eq?` has no dialect and is always exact.

**Gates for the export change.**
- Every refusal above is pinned by a test that names its construct.
- The probe's seven patterns are pinned: `^na` and `^[a-z]+$` export, and `^\w+$`, `\d`, `\b\w`, `^[\p{L}\p{N}_]+$` and `\p{Nd}` refuse.
- A parity test runs each accepted plan over the `where-cost` corpus in both the Rust binding and web-tree-sitter and requires the same occurrences as the native query and its oracle.

## 7. Separate decisions

- Choose the export API only when the exact subset has passed its own gates.
- For TypeScript `comment.block.doc` and `comment.line`, test `^/\*\*` and `^//` against the complete comment spelling. Prove the independent guard can read that spelling from model facts or replace the generated test with a demonstrably equivalent field condition. A guard with neither route remains a generation diagnostic. This is a release check for the text provider.
