# `packages/tools/src/compare` — Function Glossary

Comparisons of two trees of this repository, run as `semmetree tool <name>`. A tree is a git ref or a checkout. These commands report; none of them is a gate.

---

### `packages/tools/src/compare/repo-tree.ts::RepoTree`

One tree to compare: the label a report prints for it, and a read of a file by its path from the repository root.

### `packages/tools/src/compare/repo-tree.ts::RepoTree::read`

The bytes of one file of the tree, given by its path from the repository root.

### `packages/tools/src/compare/repo-tree.ts::RepoTree::directory`

Where the tree's files are on disk, when it is a checkout. A git ref has none, so a comparison that has to load a tree's packages takes checkouts only.

### `packages/tools/src/compare/repo-tree.ts::repoTreeNamed`

Names a tree. No name is the checkout the command runs from. A path holding a `.git` is that checkout, as its files are on disk. Anything else is a git ref, resolved to its commit once so every read is of the same commit; a name that is neither fails. A ref reads only committed files, which is why a comparison of built outputs that are not committed needs checkouts.

### `packages/tools/src/compare/parsers.ts::compareParsers`

Parses the same source files with a grammar's parser from two trees. Parsers are read from each tree's `parser.wasm`; the files are the ones on disk under the given directories with the grammar's file types, in path order. Every file found is counted once: left out by the sample, too large, left at the time limit, or parsed with both, and a parsed file is clean on both, in error on both, or in error on one side. Trees are compared only for files clean on both; a file in error on one side is listed by the line its first error starts on.

A renamed kind or a flattened list never makes two spans overlap partly, so each such pair is a disagreement about structure. A misread that keeps its span does not overlap, and shows instead as a base kind whose spans the head reads in more than one way; a kind split into forms by a grammar change shows there too, which is why the report counts those files apart.

### `packages/tools/src/compare/parsers.ts::createSpanComparison`

Accumulates, over files, what two named-node trees of one source disagree on: spans that partly overlap, grouped by the two kinds and the head's parent kind, and for each chain of kinds the base has at one span, the chains the head has there. Every named span of either tree falls in one of: the same kinds; a base chain the head reads in more than one way; a base chain the head always reads as one other chain, or never as a node, which a rename and a misread that always happens look alike in, so each is listed for a reader to accept; or a span only the head has, tallied by its head chain. `restructuredFiles` are the files with a partial overlap; `rereadFiles` the files where a kind has a reading other than its most frequent one; `addedFiles` the files with a span only the head has.

### `packages/tools/src/compare/parsers.ts::NamedSpan`

A named node of a parse reduced to its kind, its span and its named children. The span counts bytes, as every span does.

### `packages/tools/src/compare/parsers.ts::namedSpans`

The `NamedSpan` tree of a parsed tree, over the source's `sourceSpans`. The parser is given a JS string, so its node offsets are string indices, and `sourceSpans` turns them into bytes.

### `packages/tools/src/compare/parsers.ts::ParserComparison`

A whole comparison, as `--json` writes it: the two trees' labels, the file totals, the files that differ, the grouped disagreements and the one-sided errors.

### `packages/tools/src/compare/parsers.ts::CompareParsersOptions`

The grammar, the two trees, the directories and extensions, the time limit in seconds, the largest file parsed and the sampling step.

### `packages/tools/src/compare/parsers.ts::formatParserComparison`

The text report. Its first line says how many files differ in structure, how many more give a kind a less common reading, and which newly fail to parse; the totals that reconcile follow, then the groups, each section cut to the row limit with the number left out.

### `packages/tools/src/compare/parsers.ts::runCompareParsers`

The command: compares, prints the report, writes the JSON when asked, and exits 0 whatever it found.

### `packages/tools/src/compare/public-names.ts::runComparePublicNames`

Lists, per grammar, the public names that one of two checkouts has and the other does not: its kinds, every builder and form on the default and the strict surface and whether each can be called, its guards, and each node interface's accessors. It takes checkouts, not git refs, because a tree's modules have to resolve their dependencies to load. It reports and exits 0.

### `packages/tools/src/compare/public-names.ts::publicNamesOf`

One grammar's public names in one checkout, read from its generated modules: `ir` of `ir.ts` and `ir-strict.ts`, which an engine serves as `build`; `is`; `TSKindId`; and the accessors in `types.ts`. No engine is created, so a checkout needs no native build. The portable namespaces are not included.

### `packages/tools/src/compare/public-names.ts::namesIn`

Every member of a builder or guard namespace as a dotted path, at any depth, and which of them can be called. It reads enumerable own properties, which every builder and form is, so a builder named like a function's own `arguments`, `name` or `constructor` is listed; a member already on the path is not entered again.

### `packages/tools/src/compare/public-names.ts::compareNames`

What went and what came in each group of names, the builders a surface keeps that stopped or started being callable (a kind whose builder gives way to its forms keeps its name), the node interfaces only one side has, and for kinds both have, the accessors that went or came, with kinds that changed alike in one row, and every accessor that keeps its name and whose return type text changed.

### `packages/tools/src/compare/public-names.ts::formatNamesComparison`

One grammar's report, or one line saying its public names are the same.

### `packages/tools/src/compare/public-names.ts::namesDiffer`

Whether a comparison found anything.

### `packages/tools/src/compare/public-names.ts::accessorsOf`

The accessors of each exported interface of a generated `types.ts`: its members whose type is a function of no arguments, with the text of what they return.

### `packages/tools/src/compare/public-names.ts::PublicNames`

One grammar's public names in one tree.

### `packages/tools/src/compare/public-names.ts::PublicNames::accessors`

Each node interface's accessors, by interface name.

### `packages/tools/src/compare/public-names.ts::NameGroup`

One group of public names that is a flat list.

### `packages/tools/src/compare/public-names.ts::NAME_GROUPS`

The groups that are flat lists of names, in report order.

### `packages/tools/src/compare/public-names.ts::Accessor`

An accessor's name and the text of its return type.

### `packages/tools/src/compare/public-names.ts::NamesComparison`

One grammar's whole comparison, as `--json` writes it.

### `packages/tools/src/compare/public-names.ts::ComparePublicNamesOptions`

The grammars, the two checkouts, how many names a row shows and where to write the JSON.
