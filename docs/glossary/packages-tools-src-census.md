# `packages/tools/src/census` — Function Glossary

Grammar-wide censuses run as `semmetree tool <name>`.

---

### `packages/tools/src/census/text-kind-overlap.ts::textKindOverlapCensus`

The loose surface builds a bare string as the first text kind, in lexical rank order, that a slot admits and whose check accepts it. This census lists where that order decides between two kinds: for every slot's candidate text kinds (`slotResolverKinds` over `leafTextChecks`, the checks the emitted registry prints), each ranked pair reports the texts of the lower-ranked kind that the higher-ranked kind also accepts — a string the loose surface builds as the winner. A fixed-text loser is tested by its values exactly; a pattern loser is tested by the texts its kind has in the parsed corpus.

Known limit: corpus samples come from the tree-sitter tree, so a loser the tree never names — a semmetree mint such as a number variant or `char_literal_empty` — has no samples. Such a pair is listed as `UNSAMPLED` rather than counted clean.

### `packages/tools/src/census/text-kind-overlap.ts::corpusTextsByKind`

Every distinct text per node type across the grammar's corpus entries that parse without errors: named nodes and anonymous tokens alike.

### `packages/tools/src/census/text-kind-overlap.ts::formatTextKindOverlapCensus`

One header line with the shadowing and unsampled pair counts, then a `SHADOWS` row per pair (winner > loser, the shadowed texts, the slots) and an `UNSAMPLED` row per pair with no loser samples.

### `packages/tools/src/census/hoist.ts::HoistCensusRow`

One distinct wrapper chain and the holder slots that hoist through it.

### `packages/tools/src/census/hoist.ts::HoistCensus`

A grammar's hoisted surface: how many holder slots hoist and the rows of distinct chains, the most shared first.

### `packages/tools/src/census/hoist.ts::hoistCensus`

Builds a grammar's `HoistCensus` from the node map's wrapper chains.

### `packages/tools/src/census/hoist.ts::formatHoistCensus`

Prints a `HoistCensus`: a heading, then one tab-separated line per chain with its holder count, the chain and the holders.

### `packages/tools/src/census/hoist.ts::HoistCensusOptions`

The census tool's options: the grammar to count.

### `packages/tools/src/census/hoist.ts::run`

The census tool's entry: prints the grammar's hoist census.

### `packages/tools/src/census/rebuild-gaps.ts::RebuildItem`

One top-level item of a generated file: the file, the item's position in it, the language of its parse and its source, as it is compared (a `.ts` item formatted as the project formats it).

### `packages/tools/src/census/rebuild-gaps.ts::RebuiltItem`

What the pinned builders made of one item: the render, or the reason they refused it.

### `packages/tools/src/census/rebuild-gaps.ts::RebuildReport`

The census of a set of items. `items` is `equal` plus the length of `refused` plus the length of `differing`. A refused item names its file, position and message; a differing item adds the first line that differs, with the line it was and the line it became.

### `packages/tools/src/census/rebuild-gaps.ts::gapsOf`

Rebuilds each item with the given function and sorts it: equal when the render is the source byte for byte, refused when the function throws or answers a refusal, differing otherwise. The function is the only thing that touches a build, so the sorting is tested with a fake.

### `packages/tools/src/census/rebuild-gaps.ts::RebuildGapsOptions`

The census tool's options: one grammar's generated files (all of them, and the tools generators' outputs, when none is named), one file instead, and the report as JSON.

### `packages/tools/src/census/rebuild-gaps.ts::run`

The census tool's entry. It lists the tracked files under each grammar's generated roots (`generatedRootsFor`) that carry a generated-file mark, with the tools generators' outputs, sends each file to the pinned child (`rebuildFile`), formats `.ts` items as the project does before comparing, and prints the pin, the workspace commit, the change to the pinned packages since the pin, the totals and the refusals grouped by message. A file the pinned parser refuses is one refused item that names the parse error.

### `packages/tools/src/census/rust-ranges.ts::module`

The statements in which a rust range is compared with rustc's reading of it, shared by the recorder (`scripts/record-rust-ranges.ts`) and the test (`rust-ranges.test.ts`). What follows `..` is its end wherever it can begin an expression, except `{` where a struct literal can't stand, so the reading depends on the operand and on the place. The statements are every start, operator and end in every place.

### `packages/tools/src/census/rust-ranges.ts::RangeContext`

The name of a place a range stands in, a key of the statement templates: a condition, an argument, an index and so on.

### `packages/tools/src/census/rust-ranges.ts::RANGE_CONTEXTS`

Every `RangeContext`, in the order of the templates.

### `packages/tools/src/census/rust-ranges.ts::RANGE_TEXTS`

The text of every range: each start, none included, with each operator and each end. An end that starts with `=` or `.` has a space before it, or it would join the dots.

### `packages/tools/src/census/rust-ranges.ts::rangeStatement`

The statement that holds a range's text in a place.

### `packages/tools/src/census/rust-ranges.ts::inFunction`

A statement as the one statement of a function, the source that rustc and the generated parser both read.

### `packages/tools/src/census/rust-ranges.ts::RangeReadings`

The recorded fixture: the rustc version, per range text the places of each reading, and the statements given one by one with the ranges rustc reads in them. A statement rustc refuses is left out.

### `packages/tools/src/census/rust-ranges.ts::readingKey`

A reading as one text: the source texts of the statement's ranges, sorted, since rustc's tree and the parser's list nested ranges in different orders.
