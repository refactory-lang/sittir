# C# keyword sweeps

Checks C#'s parser against upstream's on names spelled as keywords, at every identifier site of upstream's test corpus:

- **accept:** each of the contextual keywords, which C# reads as a name, parses wherever upstream's parser parses it, with upstream's tree;
- **refuse:** each keyword of C#'s reserved set reads as no name, wherever upstream's parser reads it as one.

## Run

From the root of a checkout, after `gen --grammar csharp`, with an output folder of your own:

```bash
out=$(mktemp -d)
probe=docs/superpowers/probes/2026-12-06-csharp-keyword-sweeps
upstream=packages/csharp/node_modules/tree-sitter-csharp
corpus=packages/codegen/fixtures/csharp/upstream
pnpm exec tsx $probe/sweep.mts $corpus $out/contextual.json accept "$upstream/src/grammar.json#rules._reserved_identifier" $upstream/tree-sitter-c_sharp.wasm packages/csharp/.sittir/parser.wasm
pnpm exec tsx $probe/sweep.mts $corpus $out/reserved.json refuse "packages/csharp/.sittir/src/grammar.json#reserved.global" $upstream/tree-sitter-c_sharp.wasm packages/csharp/.sittir/parser.wasm
```

The arguments are the corpus folder, the report to write, the mode, the keywords as `<grammar.json>#<path>` (a choice of strings, or a list of them), upstream's parser, and one or more parsers to check. The contextual keywords come from upstream's `_reserved_identifier`, and the reserved ones from the generated grammar's `global` reserved set, so neither list is written here.

`results/` holds both reports and the printed summary, `summary.txt`, from C#'s grammar as committed with this probe.

## What it counts

- An entry is one test of upstream's corpus, its source only. A site is a name upstream's parser reads in it as an `identifier` (or `implicit_parameter`), leaving out verbatim names (`@class`). A swap replaces one site's text with one keyword. Upstream's parser is the oracle: a swap it reads with an error counts for neither mode.
- An entry the checked parser reads with an error before any swap is listed under `corpusErrors`, and its sites drop out of that parser's count.
- **accept:** a swap fails when the checked parser reads it with an error, or, where its tree of the unswapped entry has upstream's kinds (`sameShapeEntries` counts those entries), when its tree of the swap doesn't. Each failure is listed under `sites` by the site's holder (its parent's kind and field) and keyword.
- **refuse:** a swap upstream's parser reads without an error is refused when the checked parser reads it with one, read as the keyword when no `identifier` spans the keyword (`this`, `null`, a type name), and read as a name when one does. Only the last is a reserved keyword the parser accepts as a name, and each is listed under `sites`. `oracleAsIdentifier` counts the swaps upstream reads as a name, and `refusedWitnesses` gives the first refused lines.
