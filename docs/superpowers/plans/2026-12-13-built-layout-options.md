# Layout Options for Built Output Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** approved by the user 2026-12-13; implemented by sittir-implement and merged on 2026-12-14 as 03e2abe5d. Its full paired session on the final head is still running: a row it finds slower in arena storage is fixed in a PR of its own.

**Goal:** Run options, a `width` option with the `group` rule, and `Delimiter.TrailingIfBroken`, so a built node's layout comes from options alone, at no cost and no byte changed when they are unset.

**Architecture:** The writer becomes generic over an output trait. The text output is today's code, and a break output lays a line's lists out by width after seam resolution. List views carry their separator sites and report where a list opens, separates and closes. Runs are resolved in prepare beside the seats.

**Tech Stack:** Rust (`sittir-core`, generated grammar crates), TypeScript (`@sittir/codegen` options and render emitters, `@sittir/model`, `@sittir/types`, `@sittir/tools`), vitest, cargo.

**Spec:** `docs/superpowers/specs/2026-12-13-built-layout-options-design.md`, approved 2026-12-13. Read it first. The October layout-table note (`docs/superpowers/specs/2026-10-02-layout-table-design.md`) holds the prototype's measurements and is a reference only.

## Global Constraints

- With no width and no run site set, every generated render and every validation row is byte-identical, and the paired benchmark shows no regression beyond its A/A floor.
- No builder takes layout, and no layout fact is stored on a built node.
- Parsed trees, `reformat`, stored deviations and detection don't change.
- Python, go, java, csharp, scm and regex get no `width` key.
- A tab counts 2 columns when a line is measured, and is written as `\t`.
- A node rendered on its own is laid out by width from column 0 (the user, 2026-12-13: "From column 0").
- No `breaking` key ships (the user, 2026-12-13: "Leave it out for now").
- Generated outputs are never hand-edited: regenerate. Rust is edited by hand in the surrounding style. Never run `cargo fmt`; clippy is the gate.
- Hand-written source in the glossary trees carries no explanatory comments. Every new exported declaration gets its glossary entry in the same PR. No task, plan, PR or item number goes in code, glossary or commits.
- Branch `feat/built-layout-options` from `origin/master`, in `scratchpad/wt-implement`. One PR, gated once at its final head. Commit with pathspecs.
- The PR body lists the spec's API rows.

## Review Focus

1. A line comment between two items forces a break in the list's own gap. The list is then broken as written, and its other eligible gaps break with it (Task 5).
2. A broken gap writes the configured line ending (`layout.newline`, `\r\n` included), and columns count from the last break written (Task 5).
3. An empty list never breaks. A one-item list that doesn't fit breaks around its item (Task 5); with `TrailingIfBroken` that item gets its comma (Task 6).
4. A broken list inside a block indents from the block's depth, and its closing token returns to the line its opening is on (Task 5).
5. A run boundary next to a list that the seats can't fill: the last present item and a missing (`None`) item (Task 4).

---

### Task 1: The writer writes through an output trait

Byte-identical refactor; the gate is regeneration and the suites.

**Files:**
- Create: `rust/crates/sittir-core/src/output.rs`
- Modify: `rust/crates/sittir-core/src/spacing.rs` (`SpacingWriter`, `emit`, `flush_seam`, `pay_indent`, `finish`)
- Modify: `rust/crates/sittir-core/src/render.rs` (`render_to_string`, and `write_root`, new)
- Modify: `packages/codegen/src/emitters/render-module.ts` (`renderRootFn`)

**Interfaces:**
- Produces:

```rust
pub trait Output {
    const LAYS_OUT: bool;
    fn text(&mut self, s: &str) -> std::fmt::Result;
    fn gap(&mut self, text: &str, facts: GapFacts) -> std::fmt::Result;
    fn indent(&mut self, unit: &str, depth: usize) -> std::fmt::Result;
    fn list_open(&mut self);
    fn list_gap(&mut self, place: ListPlace);
    fn list_close(&mut self);
    fn trailing_if_broken(&mut self, token: &str) -> std::fmt::Result;
    fn finish(&mut self) -> std::fmt::Result;
}
pub struct GapFacts { pub admits_break: bool, pub explicit: bool }
pub enum ListPlace { Head, AfterSeparator, Tail }
impl<W: std::fmt::Write + ?Sized> Output for W { const LAYS_OUT: bool = false; /* today's writes; list calls do nothing */ }

pub fn write_root(
    ctx: &crate::prepare::RenderContext<'_>,
    word: &crate::spacing::WordMatcher,
    table: &'static crate::render::WhitespaceTable,
    document: bool,
    root: &mut dyn FnMut(&mut dyn crate::render::RenderSink) -> crate::render::RenderResult,
) -> Result<String, crate::render::RenderError>
```

- `SpacingWriter<'a, O: Output + ?Sized>` replaces `SpacingWriter<'a, W: fmt::Write + ?Sized>`. Every byte goes through `O`: text, gaps, indentation. No caller of `SpacingWriter::new` changes, since every `fmt::Write` is an `Output`.

- [x] **Step 1: Add `output.rs`, make the writer generic over `Output`, and route `emit`, `flush_seam`'s write, `pay_indent` and `finish` through it.**
- [x] **Step 2: Add `write_root`, and emit `render_root` as one call to it** (`renderRootFn`). `write_root` builds the writer from `ctx` as `render_root` does today.
- [x] **Step 3: Regenerate every grammar and verify.**
  Run: `pnpm run validate:native`, then `pnpm exec tsx packages/cli/src/cli.ts validate history --diff <base report> <head report>`, then `cargo test --workspace --no-default-features`.
  Expected: only the eight `render_root` bodies move in generated files; history exits 0; cargo passes as at the base.
- [x] **Step 4: Commit** (`refactor(core): the writer writes through an output trait`).

### Task 2: List views carry separator sites and report their lists

Byte-identical.

**Files:**
- Modify: `rust/crates/sittir-core/src/view.rs` (`ListView`, `ListView::render`)
- Modify: `rust/crates/sittir-core/src/render.rs` (`RenderSink`: three list calls)
- Modify: `rust/crates/sittir-core/src/spacing.rs` (forward the list calls to the output)
- Modify: `packages/codegen/src/emitters/render-module.ts` (`buildTypedTemplateBody`'s list view, `spacingFieldExprs`, the prepare lines that copy separator arms)
- Test: `rust/crates/sittir-core/tests/view.rs`

**Interfaces:**
- Produces: `pub struct SeparatorSpacing { pub stamped: Option<KindId>, pub site: Option<SiteId> }`. `ListView.before` and `ListView.after` take it in place of `KindId`. `RenderSink::list_open`, `list_gap(ListPlace)` and `list_close` default to nothing and are forwarded by `SpacingWriter` to its `Output`.
- An unset side resolves through `RenderSink::site_at` at the strength a separator arm writes with today. Prepare stops copying the options' arms onto a list's separator fields, so a value on the node is one the wire or the source gave.

- [x] **Step 1: Write the failing test** `a_separator_with_no_stamp_resolves_its_site_and_a_stamped_one_keeps_its_arm` in `tests/view.rs`. With options setting the site to `newline`: a view whose `after` is `{ stamped: None, site }` renders `a,\nb`, and `{ stamped: Some(SPACE), site }` renders `a, b`.
- [x] **Step 2: Run** `cargo test -p sittir-core --test view` and expect a compile failure on `SeparatorSpacing`.
- [x] **Step 3: Implement the view, the sink calls and the emitter change.** `ListView::render` calls `list_open` before its head gap, `list_gap(ListPlace::AfterSeparator)` at each gap after a separator, `list_gap(Head)` and `list_gap(Tail)` at its flanks, and `list_close` after its tail.
- [x] **Step 4: Regenerate and verify as in Task 1, Step 3.** Expected: render bodies and prepare move, no render byte moves, history exits 0.
- [x] **Step 5: Commit** (`refactor(core): a list view resolves its separator by site`).

### Task 3: Resolved options record the sites an options object names

**Files:**
- Modify: `rust/crates/sittir-core/src/options.rs` (`ResolvedOptions`, `Options::resolve`)
- Modify: `rust/crates/sittir-core/src/spacing.rs` (the gap's facts: `explicit`)

**Interfaces:**
- Produces: `ResolvedOptions::is_named(&self, site: SiteId) -> bool`, true for each site an engine or per-call options object named, even when it named the default value. A grammar default names nothing.
- A gap is `explicit` when any mark that met there came from a named site or from a stamp on the node (strength `Slot` or `Trivia`). `GapFacts.admits_break` is the gap's site admitting `_newline`.

- [x] **Step 1: Write the failing test** `resolve_records_each_site_the_options_object_names` in `options.rs`'s tests: resolving `{ arguments: { '","/after': <the default arm> } }` names that site, leaves its neighbour unnamed, and the grammar defaults name nothing.
- [x] **Step 2: Run** `cargo test -p sittir-core options::tests` and expect a failure on `is_named`.
- [x] **Step 3: Implement** a bitset by site id beside `sites`, filled in `resolve`, and the `explicit` fact in the writer's pending-gap state.
- [x] **Step 4: Run** the same command and expect a pass. Regenerate and confirm no byte moves.
- [x] **Step 5: Commit** (`feat(core): resolved options know which sites the caller named`).

### Task 4: Run sites

**Files:**
- Modify: `packages/codegen/src/dsl/primitives/preference-path.ts` (the `run` segment before `after`)
- Modify: `packages/codegen/src/compiler/model/site-preferences.ts` (run sites, keyed by list slot and kind)
- Modify: `packages/codegen/src/emitters/render-options-rs.ts` (`runTableName`, the `RUNS_<KIND>_<SLOT>` tables beside `SEATS_<KIND>_<SLOT>`)
- Modify: `packages/codegen/src/emitters/render-module.ts` (`seatLoops`: a `fill_runs` call before each seated slot's `fill_seats`)
- Modify: `rust/crates/sittir-core/src/prepare.rs` and `prepare/target.rs` (`fill_runs`, `RunSlot`)
- Test: `rust/crates/sittir-core/tests/prepare.rs`, `packages/codegen/src/dsl/__tests__/options-block.test.ts`, `packages/rust/tests/run-options.test.ts`
- Glossary: entries for every new exported TS declaration

**Interfaces:**
- Consumes: the seat machinery (`SeatTarget`, `fill_seats`, the seat tables).
- Produces:
  - `pub fn fill_runs<'i, T: SeatTarget + 'i, const ADJACENT: bool>(items: impl Iterator<Item = Option<&'i mut SlotValue<T, ADJACENT>>>, table: &[Option<SiteId>], wildcard: Option<SiteId>, ctx: &RenderContext<'_>)`.
  - The address `'<slot>:/(K)/run/after'`, with `(_)` as the wildcard. It is declared only in a grammar's `options` block and appears in `Options` under the list's kind, as a seat's key does.
  - Codegen emits a run table and a `fill_runs` call only for a slot with a run site.

- [x] **Step 1: Write the failing tests** in `tests/prepare.rs`:
  - `a_run_boundary_takes_the_ending_kinds_run`
  - `a_same_kind_gap_keeps_its_seat`
  - `an_unset_run_leaves_the_seat`
  - `a_kind_run_beats_the_wildcard_run`
  - `an_edge_the_node_carries_keeps_its_value`
  - `a_run_is_never_written_after_the_last_present_item`, with a `None` item between two present ones (Review Focus 5)

  Each test asserts the `after` edge arms of three or four items: use, use, fn and attribute, fn, fn, as in the spec's table.
- [x] **Step 2: Write the failing codegen test** in `options-block.test.ts`: `'statements:/(_)/run/after': preference('blankline')` under `source_file` reads as a run site of `source_file.statements` with the wildcard kind.
- [x] **Step 3: Write the failing end-to-end test** `packages/rust/tests/run-options.test.ts`. Build `use a; use b; fn f() {}` with the rust builders. Render with run options `(_)/run/after: blankline`, `(attribute_item)/run/after: newline`. Expect `use a;\nuse b;\n\nfn f() {}`. For `#[test] fn t() {} fn u() {}`, expect `#[test]\nfn t() {}\n\nfn u() {}`.
- [x] **Step 4: Run** `cargo test -p sittir-core --test prepare` and `pnpm vitest run packages/codegen/src/dsl/__tests__/options-block.test.ts packages/rust/tests/run-options.test.ts`. Expect failures on the missing segment and on `fill_runs`.
- [x] **Step 5: Implement.** In `fill_runs`, the item's kind is its seat kind (the `SeatTarget` descent). Run before the seats, writing through the same `get_or_insert` the seats use.
- [x] **Step 6: Regenerate. Run the tests and expect a pass. Confirm no render byte moves with no run site declared.**
- [x] **Step 7: Commit** (`feat: run options, resolved in prepare beside the seats`).

### Task 5: `layout.width` and the break output

**Files:**
- Modify: the grammar config's type and reader, beside `options` and read as `readOptionsBlock` reads it: a top-level `layout` key, `{ newline: 'lists' }`. Like `options`, it never reaches tree-sitter's `grammar()`.
- Modify: `packages/types/src/options.ts` (`WidthOption`, inside `LayoutOption`)
- Modify: the options emitters that write `layout` today (`indent`, `newline`): they write `width` for a grammar that declares it
- Modify: `packages/rust/grammar.sittir.ts`, `packages/typescript/grammar.sittir.ts` (`layout: { newline: 'lists' }`; typescript's two patches in Step 6)
- Modify: `rust/crates/sittir-core/src/options.rs` (`Options::read_layout`, `ResolvedOptions.width: Option<u32>`)
- Create: `rust/crates/sittir-core/src/break_output.rs`
- Modify: `rust/crates/sittir-core/src/render.rs` (`write_root` and `render_to_string` choose the output by `width`)
- Modify: `packages/tools/src/validate/` (the `validate counts` command: `--render-options <json>`, passed as per-call options to every render the validators make)
- Test: `rust/crates/sittir-core/tests/break_output.rs`, `packages/rust/tests/width.test.ts`, a type test that python's `Options` has no `layout.width`

**Interfaces:**
- Consumes: `Output`, `GapFacts`, `ListPlace` (Task 1); the list calls (Task 2); `explicit` (Task 3).
- Produces:
  - `pub struct BreakOutput<'o, W: std::fmt::Write + ?Sized>` with `pub fn new(out: &'o mut W, width: u32, newline: &'o str) -> Self`, implementing `Output` with `LAYS_OUT = true`.
  - A grammar that declares `layout: { newline: 'lists' }` has `layout.width`, with no width by default (the user, 2026-12-13). A grammar without it has no key.
  - `read_layout` refuses a width that isn't a positive integer, naming the key.
- The rule, in `BreakOutput`, as the spec gives it:
  - Outside a list, every write passes through.
  - From a list's opening, the output records the rest of the line.
  - At the first line break, or at `finish`, it decides the recorded lists outermost first. A list is flat when its flat text, plus what follows it up to the next place the line can end, fits in `width`. A line break inside the list ends that measurement. A list whose own gap holds a break is broken as written.
  - A broken list writes each eligible gap (head, after a separator, tail; `admits_break` and not `explicit`) as the line ending, its items one level deeper than its opening's line.
  - After the decision, a broken list still open writes its later eligible gaps as breaks as they arrive.
  - A tab counts 2 columns.

- [x] **Step 1: Write the failing tests** in `tests/break_output.rs`. Lists are built through `ListView` over a `BreakOutput`:
  - `a_list_that_fits_stays_flat`: `send(alpha, beta)` at 20.
  - `a_list_that_does_not_fit_breaks`: at 12, `send(\n    alpha,\n    beta\n)`.
  - `a_nested_list_is_judged_on_its_new_line`: `f(g(a, b), c)` at 12, giving `f(\n    g(a, b),\n    c\n)`.
  - `a_list_is_judged_by_its_first_line`: an item whose text holds a line break doesn't force its list apart.
  - `a_list_broken_as_written_breaks_its_other_gaps`.
  - `an_explicit_site_is_not_adjusted`: `send(alpha, beta)` at 12 with the separator site set explicitly to a space gives `send(\n    alpha, beta\n)`.
  - `a_tab_counts_two_columns`.
  - `a_node_rendered_on_its_own_starts_at_column_zero`.
  - Review Focus 1: `a_line_comment_between_items_breaks_the_list_as_written`.
  - Review Focus 2: `a_broken_gap_writes_the_configured_line_ending`.
  - Review Focus 3: `an_empty_list_never_breaks_and_a_one_item_list_breaks_around_its_item`.
  - Review Focus 4: `a_broken_list_inside_a_block_indents_from_the_blocks_depth`.
- [x] **Step 2: Write the failing end-to-end test** `packages/rust/tests/width.test.ts`. A built `send(alpha, beta)` renders `send(alpha, beta)` with no width, and `send(\n    alpha,\n    beta\n)` with `{ layout: { width: 12 } }`. Add the type test for python's `Options`.
- [x] **Step 3: Run** `cargo test -p sittir-core --test break_output` and `pnpm vitest run packages/rust/tests/width.test.ts`. Expect failures on the missing output and option.
- [x] **Step 4: Implement** the declaration, the option, `BreakOutput` and the choice of output.
- [x] **Step 5: Regenerate. Run the tests and expect a pass.**
- [x] **Step 6: Patch typescript's two misread breaks**, each in its own commit, red first (the case fails to read today). The language allows both breaks, so the gaps stay eligible. Both fixes are in the scanner, made in typescript's tracked copy `packages/typescript/common/scanner.h`, which the generated scanner includes. Each one adds a never-emitted external to its rule, declared with the existing role verb as `role($._x, 'sentinel')`, the glossary's word for a zero-width external (upstream rust's `_error_sentinel` is one). Link resolves a reference to a sentinel as nothing, where it already reads the other external roles. So the reference reaches only tree-sitter's grammar, and sittir's model has no kind, slot or factory for it. The role primitive's glossary entry gains the role. The sentinels sit after sittir's layout externals, and the scanner's token enum lists every external in the grammar's order. Each change gets an entry in the copy's header naming its cause word and witness. Upstream's package stays unpatched, because it is the judge every witness is read against.
  - `({a\n}: Foo) => T` is a parse error upstream: the scanner withholds the semicolon before `}:` only when `}` is on the same line. A scanner-only fix can't work, because the scanner gets the same valid tokens there as after `return`, `break` or `debugger` before a `}` in `c ? () => {\nreturn\n} : b`. So a second never-emitted external goes optionally before `}` in `object_pattern`, and the `}:` check after a line break applies only when that external is valid. `object_pattern` is reauthored with `rejects-valid-syntax` and the witness. The three ternary bodies are controls that keep their reading. Also try gating upstream's same-line `}:` check on the same external: upstream misreads the one-line `c ? () => { return } : b`, the same check misfiring. If gating fixes it with no other read moving, it rides this commit with its own witness. If it moves anything else, report it.
  - `let\nx = 1` reads upstream as the identifier `let` plus an automatic semicolon. A hidden external that the scanner never emits goes optionally after `let` in `lexical_declaration`, as sittir's layout kinds already are. When it and the semicolon are both valid, the scanner withholds the semicolon if the next line starts a binding (an identifier, `{` or `[`), keeping the `in`/`instanceof` handling. A word in the grammar's `global` reserved set (`if`, `return`, `function`, …) isn't a binding, so the semicolon stays; a test fails if the scanner's word list differs from that set. The rule edit is reauthored with `misreads-valid-syntax`, MisreadWitness kind `lexical_declaration`, read `expression_statement`. In the GLR parse, the identifier reading may still survive beside the declaration. If it does, report which reading wins before adding a dynamic precedence.
  - Each commit reports its parser-conflict count and `parser.c` size before and after. Each parse change is an API row in the PR body.
- [x] **Step 7: The legality gate.** Run `pnpm exec tsx packages/cli/src/cli.ts validate counts rust typescript --render-options '{"layout":{"width":1}}'` and compare every count with the same run without the option. Expected: equal counts in both grammars. At width 1 every eligible list breaks.
- [x] **Step 8: Commit** (`feat(core): lists break by width under the group rule`).

### Task 6: `Delimiter.TrailingIfBroken`

**Files:**
- Modify: `packages/model/src/delimiter.ts` (`TrailingIfBroken: 4`, and its namespace type)
- Modify: `rust/crates/sittir-core/src/types.rs` (`Delimiter`), `view.rs` (`ListView.trailing`)
- Modify: `packages/codegen/src/compiler/model/node-map.ts` (`delimiterMembersFor`: admitted wherever `Trailing` is)
- Modify: `packages/rust/grammar.sittir.ts` (every rust list whose grammar spells an optional trailing separator defaults to it, by the wildcard kind as rust's other defaults are declared, else per list)
- Modify: `packages/tools/src/emit/factory-source.ts` (a source list without a trailing separator states no delimiter when the default is `TrailingIfBroken`)
- Test: `rust/crates/sittir-core/tests/view.rs`, a type test in `packages/rust/tests/` that `TrailingIfBroken` is admitted exactly where `Trailing` is

**Interfaces:**
- Consumes: `Output::trailing_if_broken` (Task 1). The text output writes the token when the list is broken as written, meaning one of its own gaps wrote a line break. The break output writes it when its list is broken.

- [x] **Step 1: Write the failing tests**:
  - `trailing_if_broken_writes_nothing_on_a_flat_list`: `[a, b]`.
  - `trailing_if_broken_writes_the_separator_on_a_broken_list`: width 4 gives `[\n    a,\n    b,\n]`.
  - `trailing_if_broken_writes_it_on_a_list_broken_as_written_without_a_width`.
  - Review Focus 3: a one-item list at width 1 gives `[\n    a,\n]`.
  - The type test.
  - `a_rebuild_states_no_delimiter_for_a_list_without_a_trailing_separator`: `rs.build.typeArguments("Edit")`, with no `delimiter: Delimiter.None`; a source list written with a trailing comma still states `Delimiter.Trailing`.
- [x] **Step 2: Run** them and expect failures on the missing member.
- [x] **Step 3: Implement**, then regenerate. Moved bytes are expected only where a rust list is broken as written and its default changed from `None`: list each such site in the commit message.
- [x] **Step 4: Run** the tests and expect a pass.
- [x] **Step 5: Commit** (`feat: a trailing separator only when its list is broken`).

### Task 7: The emitters' options, and the census

Outcome: the census passes no width and no run default, since neither lowers the count against the emitters' unwrapped output, so Step 6 had no defaults to commit. The width is chosen with the census pin, in the emitters plan.

**Files:**
- Create or modify: the emitters' render options, one constant (`PINNED_RENDER_OPTIONS`, per grammar). It goes where the model package's rule places a constant tools reads.
- Modify: `packages/tools/src/census/rebuild-gaps.ts` (render each item with that grammar's options)
- Modify: `packages/rust/grammar.sittir.ts`, `packages/typescript/grammar.sittir.ts` (run defaults)
- Modify: `docs/superpowers/plans/2026-12-09-emitters-on-pinned-builders.md` (Task 4 notes, its Layout bullet, Step 4)

- [x] **Step 1: Run the census at the base** (`pnpm exec tsx packages/cli/src/cli.ts tool rebuild-gaps -g rust --json`, then the same for typescript). Record `differing` by cause.
- [x] **Step 2: Choose rust's width.** Run the census at widths 80, 100 and 120, and take the width with the fewest differing items. Put it in `PINNED_RENDER_OPTIONS.rust.layout.width`. Typescript's output goes through oxfmt, so it gets a width only if the census shows one helps.
- [x] **Step 3: Choose the run defaults.** Declare run sites in each grammar's `options` block where the census's blank-line differences show a run boundary. Start from `source_file`'s statements in rust: `(_)/run/after: blankline` and `(attribute_item)/run/after: newline`. Keep each default that lowers `differing`.
- [x] **Step 4: Rerun the census and record.** In the emitters plan's Task 4 notes, give the before and after counts by cause. The Layout bullet says the emitters pass rust's width. Step 4 notes which of its bracketed lists and calls are now equal. Each item still differing keeps its cause.
- [x] **Step 5: Regenerate. Run `pnpm run validate:native` and compare with `validate history --diff`.** Rows move only where a declared run default reaches a built render that validation makes; list each.
- [x] **Step 6: Commit** (`feat: run defaults and the emitters' width, chosen against the census`).

**Outcome at this PR (2026-12-13):** no width and no run default lower `differing`, so none is declared. Rust's differing items are 2,475 with no width, 4,008 at 120, 4,403 at 100 and 5,043 at 80. Typescript's are 2,495 with none and 2,811 at 100. The census's rust references are the emitters' own unwrapped output, and it compares one top-level item at a time, so it can't show a width's or a `source_file` run's effect. The counts go to the emitters plan's Task 4 notes, where rust's width (rustfmt's `max_width`) and the run defaults are chosen once the census's pin holds references they can be judged against.

### Task 8: Gate and PR

- [x] **Step 1: Three-way verification at the final head.**
  - Targeted probes: the end-to-end tests of Tasks 4 to 6.
  - `validate history --diff` across all grammars: every move listed in Task 7 Step 5, and nothing else.
  - The full unit suite, `cargo test --workspace --no-default-features`, clippy, both type checks, lint and `sittir tool glossary-keys`. Isolate any new failure by stash and rerun.
- [x] **Step 2: Performance.**
  - Paired benchmark against the master reference (`tool paired-reference`, then `tool paired-refs`) with no width set: within the A/A floor.
  - Measure the writer with rust's chosen width on the census's largest files, and report the ratio in the PR body.
- [x] **Step 3: Codex adversarial review; fix what it finds or place it.**
- [x] **Step 4: Open the PR.** The body starts with "Owner: sittir-implement". It lists the API rows:
  - `render.layout.width` in rust and typescript, admitted by `layout: { newline: 'lists' }`;
  - the run sites;
  - `Delimiter.TrailingIfBroken`;
  - rust's lists defaulting to it;
  - a node rendered on its own laid out by width;
  - `validate counts --render-options`.

  It also gives the census table from Task 7. Tick this plan's tasks and its Status line. Report to sittir-brainstorm for the merge question.
