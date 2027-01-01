# One QueryPlan evaluator: measurements

These measurements were made for a design that let JavaScript alone test the conditions. It wasn't taken: Rust tests them for code that was read, JavaScript for a value in hand ([queries spec](../../specs/2026-12-25-queries-design.md#10-two-evaluators-one-meaning)).

## `probes/where-cost.mts`

The probe runs `$descendants.ofType(K).where(...)` with the condition evaluated in four places. It uses the same files, conditions and population for each, and every variant ends with the passing nodes hydrated:

| variant | where the condition is evaluated |
| --- | --- |
| native | in the walk (`Plan::holds`), as today |
| spans | the proposal: the walk filters by kind and returns, with each stub in the same call, the byte spans of the values each subject of the plan admits. JavaScript slices them with `spanSlicer`, evaluates the plan compiled once, and hydrates only passing stubs. It needs `prototype-spans.patch` and prints n/a without it. |
| batch | the walk filters by kind; one more native call per batch answers each stub, and only passing stubs hydrate. This is the crossing pattern of a JavaScript evaluator fed by the walk. |
| span | every kind match is hydrated, and JavaScript `holds` reads slots through the accessors: a leaf's `$text`, else the value's byte-span slice |
| `$text` | as span, but with `$text` only (the portable `is` provider) |

It also measures:

- the result counts per variant, where a difference is a divergence in what a slot's text means;
- the per-node cost of one native `planHolds` call against JavaScript `holds`;
- a regex-dialect check, Rust `regex` against ECMAScript `u`, on non-ASCII python names.

**Corpus:**

| grammar | files |
| --- | --- |
| python | the 3.14 standard library's `argparse.py` and `json/decoder.py` |
| typescript | `packages/codegen/src/emitters/wrap.ts` and `packages/common/src/engine.ts` |
| rust | `rust/crates/semmetree-core/src/read_untyped_node.rs` and `render.rs` |

The python conditions are the six from the [measurements of the query API](../2026-10-02-node-query/README.md#a-condition-in-rust-against-a-filter-in-javascript).

**Run** from the root of a checkout whose release addons are built. Apply `prototype-spans.patch` first (`git apply`), then rebuild each grammar's addon (`pnpm run build` in `rust/crates/semmetree-<grammar>`, or `gen --all`):

```
./node_modules/.bin/tsx docs/superpowers/probes/2026-10-08-one-query-evaluator/probes/where-cost.mts [runs]
```

The default is 7 runs. The output is one markdown table per file, then the dialect table.

## `prototype-spans.patch`

The patch against master (d6ecac5a6) that adds the walk's optional `subjects` argument:

- `query::Subject` and `subject_spans` in `semmetree-core`;
- `ParsedTree::descendants_with`, with the batch's `spans` field;
- the napi `descendants` parameter;
- the JavaScript wrapper's pass-through.

It is a measurement prototype, not the implementation. It keeps the native plan beside the spans so that both variants run in one build.

## `outputs/where-cost.txt`

A run on master at d6ecac5a6 with `prototype-spans.patch` applied, 7 runs each, in a detached worktree with freshly built release addons.

- The load average was about 50, so compare columns within a row rather than absolute times.
- One corpus file, `packages/common/src/engine.ts`, is one of the files the patch edits. So its rows count 102 kind matches here, against 99 on unpatched master. Every variant reads the same file within a run.

## The two evaluators in October 2026

| | native `Plan::holds` (`semmetree-core/src/query.rs`) | JavaScript `holds` (`common/src/query.ts`) |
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

## What came out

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

python `argparse.py`:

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
