# Layout options for built output

**Status:** approved by the user, 2026-12-13 ("Approve as written").
**Scope:** the native writer and the render options of rust and typescript, as built output uses them.

## Intent

No builder takes layout, so a built node's whitespace comes from render options alone: a gap is the site's option, else the grammar's default. The emitters now build their modules with the pinned builders. Their output reads well only as far as options can say how it should look. Options say how each gap is spelled, and nothing more. The user asked for options for two more behaviors of formatted code ("We should have options for these behaviors, right run handling, etc"):

- **Runs.** A blank line where a list's run of one kind ends, as between a file's `use` declarations and its first function, and none between the items of the run.
- **Width.** A list that does not fit its line breaks, one item per line, as `rustfmt` and the typescript formatters do.

Broken lists bring one more need: rust writes a trailing comma in a list only when the list is broken.

This design was written from today's code (the user, 2026-12-13: "Fresh design from today's code"). It carries over the rulings of the October layout-table note (`specs/2026-10-02-layout-table-design.md`) that still hold, and uses that note's prototype and measurements as evidence.

## Goals, non-goals, anti-goals

Goals:
- run options, resolved when a list is prepared;
- a `width` option that breaks lists by one rule, `group`;
- the conditional trailing separator;
- unset options cost nothing and change no byte.

Non-goals:
- **Parsed trees.** Stored layout deviations, `reformat` and detection (`styleFrom`) of runs or width are unchanged (the user, 2026-12-13: "Let's not worry about reformat. Or layout deviations"). A parsed gap keeps what it stores today. The options below reach every gap the render fills from options. In a parsed tree that means the gaps of built or inserted items.
- **Macro bodies.** A token tree's whitespace is content (`specs/2026-10-09-trivia-table-design.md` § 1), so no option reaches it.
- **Typescript object types.** They render with the existing one-line sites, which the emitters supply (the user, 2026-12-13: "One option, accept the rest").
- **Later rules:** `fill`, hugging a single item, column alignment, operator-first breaking of `+` and `&&` lists.
- **Python's width.** A python break outside brackets needs a `\`. So python's lists can break only once its newline context is declared (`layout: { newline: { outside, within } }`). No built output needs that now, so python has no `width` key.

Anti-goals:
- a layout fact stored on a built node, or a builder parameter for layout;
- a second derivation of which gaps may break;
- any cost on a render that sets neither option.

## What exists

- **The writer.** `SpacingWriter` sends every byte through `emit` to its `Output`. It resolves every gap once, in `flush_seam`, by the seam law: strength (`Fallback` < `Cascade` < `Declared` < `Slot` < `Trivia`), then rank (tight, space, newline, blank line, double blank line). A newline arms the indentation, and the first text after it pays depth × the `indent` unit.
- **Lists.** A list renders through `ListView`. Its flanks are sites (`head`, `tail`), which the writer resolves from the options. Its separator spacing reaches the writer as two bare arms (`before`, `after`), and its delimiter as two booleans (`leading`, `trailing`). Prepare resolves all four before the render.
- **Seats.** A list slot's gaps between items are each preceding item's `after` edge. Prepare fills them from the slot's seat table, indexed by the item's kind (`fill_seats`, the `SEATS_<list>` tables). The tables come from addresses such as `'statements:/(function_item)/after'`. A wrapper that has no seat of its own answers for the node it holds (`SeatTarget`).
- **Options.** `render.layout` holds `indent` and `newline`, read by `Options::read_layout`. Sites resolve once per engine and per call. Precedence: the node's stamp, then per-call options, then the tree's inferred table, then engine options, then the grammar's default.

## Runs

**The address.** A run option is a site under a list slot, `(K)/run/after`, with `(_)` as the wildcard:

```ts
source_file: {
	'statements:/(_)/run/after': preference('blankline'),
	'statements:/(attribute_item)/run/after': preference('newline'),
},
```

Run sites exist only where a grammar's `options` block declares them, like every other site. A caller sets them through the same keys.

**Resolution.** Prepare resolves runs before the seats fill:
- Take each pair of adjacent present items whose kinds differ (K, then J).
- The preceding item's `after` edge takes `(K)/run/after`, else `(_)/run/after`.
- An unset run leaves the seat to apply.
- An edge the node already carries keeps its value, as it does against a seat.

The boundary edge meets the next item's `before` edge at the gap, and the seam law decides between them. A kind-specific run beats the wildcard, so `(attribute_item)/run/after: newline` keeps an attribute directly above its item. There is no separate notion of a prefix.

**Same kind** is the parser kind, with a wrapper that has no seat answering for the node it holds, by the descent seats already use.

| items, in order | options | output |
|---|---|---|
| `use a;` `use b;` `fn f() {}` | seats only | `use a;⏎use b;⏎fn f() {}` |
| same | `(_)/run/after: blankline` | `use a;⏎use b;⏎⏎fn f() {}` |
| `#[test]` `fn t() {}` `fn u() {}` | `(_)/run/after: blankline`, `(attribute_item)/run/after: newline`, `(function_item)/after: blankline` | `#[test]⏎fn t() {}⏎⏎fn u() {}` |

**Cost.** Codegen emits a run table only for a list slot with a run site. Only those slots compare adjacent kinds in prepare, with one lookup per boundary.

## Width

**Option.** `render.layout.width`: a column count, given at engine level or per call. Unset, the writer is the code it is today. A grammar admits it by declaring, in `grammar.sittir.ts` beside `options`, that a list's gaps may hold a newline: `layout: { newline: 'lists' }` (the user, 2026-12-13). Rust and typescript declare it. A grammar without it has no `width` key, and python later states its contexts in the same key. A tab counts as 2 columns when a line is measured. It is written as `\t`, and no option changes that.

The October note also named a `breaking` key to select the rule. With `group` as its only value it is left out until a second rule ships (the user, 2026-12-13: "Leave it out for now").

**Which gaps may break.** The writer may turn a gap into a line break only when all of these hold:
- the gap is a separated list's head gap (before its first item), a gap after one of its separators, or its tail gap (after its last item). A list with no separator token between its items, like a source file's statements, never breaks;
- the gap has text on both sides, so a list rendered on its own has no head or tail break;
- the gap doesn't follow a separator that is itself a line break;
- the gap's site admits `_newline`;
- no mark that met at the gap was set explicitly: by a stamp on the node, or by an options object that named the site;
- the gap's site isn't typescript's line-sensitive position (after `return`, `break`, `continue` or `throw`, before a postfix `++` or `--`). None of those is a list gap. The legality gate below proves that for every case.

A gap the language allows a break in stays eligible where tree-sitter-typescript misreads or rejects the break. The grammar's scanner and rule are patched instead: `let⏎x = 1` reads as a declaration (`misreads-valid-syntax`), and `({a⏎}: Foo) => T` parses (`rejects-valid-syntax`). The object pattern's sentinel sits before every object pattern's `}`, and grows typescript's parser by about a tenth (parser.c 11.51 → 12.62 MB, parser.wasm 1.94 → 2.12 MB) with no measurable parse-time cost. The user kept it over a closing-brace gap that takes no newline (2026-12-13: "Keep the fix"). A placement in function types alone would take a hidden copy of every rule on the way down to the pattern.

`Options::resolve` records which sites the options object named, one bit per site.

**The `group` rule.** Lists are decided per line, outermost first:
- A list stays flat when its flat text, plus what follows it up to the next place the line can end, fits in `width`.
- A line break inside the list ends that measurement: the list is judged by its first line, so a closure's block body doesn't force a call's arguments apart.
- A list that doesn't fit breaks every eligible gap.
- A list that already holds a line break in one of its own gaps is broken as written, and breaks its other eligible gaps whatever the width.
- Inside a broken list each item starts its own line, and a nested list is judged on that line.

A broken list's items sit one level deeper than the line its opening is on, and its tail returns to that level. This is the writer's rule, not the grammar's depth arms, so it holds in every grammar.

A node rendered on its own is laid out from column 0, as its indentation already is (the maintainer, 2026-11-27). The census renders each item on its own, and an emitter renders a whole module, so both are laid out. This replaces the October ruling that a fragment renders flat (the user, 2026-12-13: "From column 0").

| built | `width` | output |
|---|---|---|
| `send(alpha, beta)` | unset | `send(alpha, beta)` |
| same | 12 | `send(⏎    alpha,⏎    beta⏎)` |
| `f(g(a, b), c)` | 12 | `f(⏎    g(a, b),⏎    c⏎)`: the outer list breaks, the inner one fits its new line |
| `send(alpha, beta)` with `(arguments)/","/after` set by the caller | 12 | `send(⏎    alpha, beta⏎)`: an explicit site isn't adjusted, so the separator gap keeps the caller's space, and the head and tail still break |

## The conditional trailing separator

`Delimiter` gains `TrailingIfBroken` (4, beside `Leading` 1 and `Trailing` 2). It applies only where the grammar spells an optional trailing separator, the condition `Trailing` already has. A list with it writes the trailing separator when the list is broken, by the writer or as written, and not when it is flat. Without a width, a list is broken as written by a line break after its opening or after one of its separators. A break before its closing delimiter alone leaves it flat, since the writer has passed the separator's place before that gap resolves, so `foo(a, b⏎)` keeps no trailing comma (the user, 2026-12-14). With a width, the break output holds the line, so that break makes the list broken as written. Every rust list whose grammar spells an optional trailing separator takes it as its default, with two exceptions. Struct field declarations and enum variants keep `Trailing`, as they had before. Tuple patterns keep `None`, because there a trailing comma is not neutral: it turns a parenthesized form into a one-element tuple. A tuple type takes the default, since `(T)` reads as a parenthesized type of its own. Struct expressions' and struct patterns' field lists keep `None` too, because rustc refuses a comma after their base (`S { a: 1, ..b }`) or rest (`S { a, .. }`), each of which can only come last. All of these are comma lists; `where` predicates are the one unbracketed list, and rustfmt writes their trailing comma too. Without a width, that changes bytes only for a list that is broken as written.

A rebuild emitter states no delimiter for a list its source wrote without a trailing separator. The default writes none while the list stays flat, and a list rustfmt left without one is flat. A list written broken without a trailing separator rebuilds with one when it breaks, a semantically neutral difference. A list written with one keeps `Trailing`.

| built | delimiter | `width` | output |
|---|---|---|---|
| `[a, b]` | `TrailingIfBroken` | unset | `[a, b]` |
| same | same | 4 | `[⏎    a,⏎    b,⏎]` |

## The writer

```mermaid
flowchart LR
  R[render bodies] -->|marks, text, list calls| S[SpacingWriter]
  S -->|width unset| T[text output: today's writes]
  S -->|width set| B[break output]
  B -->|a line at a time| O[output string]
```

- **Output trait.** The writer is generic over an output trait in place of `fmt::Write`. The text output implements each method as the write the writer does today, or as nothing. It is implemented once for every `fmt::Write`, so no caller changes. The root dispatch builds the writer in one core function, which chooses the output by whether a width is set. Generated render bodies keep `&mut dyn RenderSink` and are compiled once.
- **List calls.** `ListView` reports where a list opens, which gaps separate its items, and where it closes. Its separator spacing becomes two site ids, resolved through the sink like its flanks. So the writer knows each separator gap's site, what the site admits, and whether it was set explicitly. Prepare then no longer copies the options' arms onto a list's separator fields. That change is byte-identical.
- **Break output.** The break output sits after seam resolution, so the seam law runs once.
  - Outside a list it passes every write through.
  - From a list's opening it records the rest of the line: text, resolved gaps with their facts, and the list calls.
  - At the line's first break, or at the render's end, it applies `group` to the recorded lists and writes the line out.
  - A list decided broken then writes each later eligible gap as a line break as it arrives.
  - Memory is one line's record and the stack of open lists.
- **Cost.** With the width unset the text output is today's code. The list calls are empty functions. The gate is the paired benchmark within its A/A floor. With a width, the October prototype measured the writer at 1.7 to 1.8 times its time, 6 to 7% of a whole render. It is measured again on the build.

## Approaches

| | width | runs |
|---|---|---|
| chosen | **a break output after seam resolution**, one line at a time (the October ruling): no cost unset, the seam law runs once, linear | **resolved in prepare, as seats are** (the October ruling): a static fact, decided once per list |
| rejected | rendering each list twice at its list view (flat into a buffer, then broken if too wide): nested lists render again at every level, and a list can't see what follows it on its line | on a layout table, as first drafted: it needs width's machinery for a fact prepare already has |
| rejected | static sites only: in the emitters' census, 14 of 6,704 bracketed rust lists reproduce with existing sites | |

## API rows

1. `render.layout.width` in rust's and typescript's `Options`, admitted by `layout: { newline: 'lists' }` in their grammars.
2. Run sites, `<list path>/(K)/run/after`, wherever a grammar declares them.
3. `Delimiter.TrailingIfBroken`.
4. Rust's lists with an optional trailing separator default to `TrailingIfBroken`, except struct fields and enum variants (`Trailing`), and tuple patterns and struct expressions' and patterns' field lists (`None`).
5. A node rendered on its own is laid out by width, from column 0.

## Verification

- **Unset is unchanged.** With no width and no run site set, every generated render and every validation row is byte-identical, and the paired benchmark shows no regression beyond its A/A floor.
- **Legality.** Breaking every eligible gap of every list in every validator case, in rust and typescript, leaves every validation count unchanged, except round-trip matches that differ only by the trailing separator `TrailingIfBroken` writes in a broken list. Each of those is listed with that cause.
- **Runs.** Unit tests:
  - a boundary takes its run;
  - a same-kind gap keeps its seat;
  - an unset run leaves the seat;
  - a kind-specific run beats the wildcard;
  - an edge the node carries keeps its value.
- **Width.** Unit tests:
  - a list that fits stays flat;
  - a list that doesn't fit breaks;
  - a list is judged by its first line;
  - a list broken as written breaks the rest;
  - a nested list is judged on its new line;
  - an explicit site isn't adjusted;
  - a tab counts 2;
  - a node rendered on its own starts at column 0.
- **Trailing separator.** A flat list writes none, a broken one writes one, and a list broken as written without a width writes one; without a width, a list whose only break is before its closing delimiter writes none.
- **The census** (`sittir tool rebuild-gaps`) with the emitters' options: rust's bracketed lists and calls, and the blank-line differences, are counted before and after. Each item still differing is listed with its cause.

## Left to the plan

- the output trait's method set and the record's layout;
- the run defaults of each grammar's `options` block, chosen against the census;
- the width each emitter passes: rustfmt's `max_width` for rust, and for typescript whether one is needed while its output goes through the formatter.
