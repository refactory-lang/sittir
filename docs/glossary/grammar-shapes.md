# `packages/codegen/src/grammar-shapes` — Function Glossary

Per-function reference for `packages/codegen/src/grammar-shapes/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---


### `packages/codegen/src/grammar-shapes/authoring-rule.ts::AuthoringRule`

```text
/**
 * Authoring-surface input: what the sittir-owned DSL primitives (`seq`/`choice`/
 * `field`/…) accept and compose in `grammar.sittir.ts`. A superset of the recursive
 * grammar-shape rules plus the bare literals tree-sitter allows. Deliberately
 * NOT tree-sitter's `RuleOrLiteral` (whose `Rule` members are MUTABLE, so our
 * readonly-tuple rule shapes aren't assignable to it — that mismatch is what
 * breaks `seq(choice(...))` composition). Our rules ARE `⊑ AuthoringRule`, so
 * they compose into each other.
 */
```

### `packages/codegen/src/grammar-shapes/path-type.ts::module`

Type-level twin of `applyPath` (`dsl/transform/transform-path.ts`): decides,
for one written path and one rule shape, whether the walker would accept it.
It validates the keys an author wrote rather than enumerating every key a rule
admits — enumeration multiplies the alternative spellings of each node (`_`,
`-k`, `name:`) along a path, which is exponential in depth; validation costs
one segment step per written key and needs no depth cap.

The shape it walks is the enriched base the first layer edits, which gen emits
into the grammar's `.sittir/enriched-shape.ts`
(`emit-grammar-shape.ts::emitEnrichedShapeSource`) and `dsl/enrich.ts::EnrichedGrammar`
reads. It keeps the scalar annotations the walker branches on (`symbolSource`,
`aliasSource`, `fieldSource`), and a rule a path enters is looked up in the same
shape (`Rules`). A body the layer itself writes or edits is not in it: such a
rule is walked as its base body.

### `packages/codegen/src/grammar-shapes/path-type.ts::PeelPrec`

PREC wrappers consume no segment, as in `applyPath`.

### `packages/codegen/src/grammar-shapes/path-type.ts::FromEnd`

Resolves a negative index against a member tuple: `-1` is the last member.

### `packages/codegen/src/grammar-shapes/path-type.ts::Step`

One segment against one node: whether the rest of the path holds below where it lands. An index, `-k`, `_` or a quoted literal is positional (`PositionalStep`); `(kind)` and `(kind as name)` match kinds (`KindMatches`), and every match must accept the rest; `label:` steps into a field (`FieldStep`).

### `packages/codegen/src/grammar-shapes/path-type.ts::Segments`

Splits a path on `/`, keeping a quoted literal whole — rust's token-tree
punctuation includes `/` and `/=` as arms, so `"/="/after` is two segments.
Shared with `IsPreferencePath` (`dsl/primitives/preference-path.ts`), the way
`splitSegments` is shared by both runtime parsers.

### `packages/codegen/src/grammar-shapes/path-type.ts::IsPath`

`true` when `applyPath` would accept path `P` on rule `N`, `false` when it
would refuse or throw. Inside, a step's outcome is `true`, `false` for a skip
(`ApplyPathSkip`), which a `_` above passes over, or `'error'` for any other
throw, which nothing passes over. `Minted` (default `never`) is the set of labels earlier
maps in a patch list minted, threaded by `EditsCheck`; `Rules` is the rule map
in which `(kind)` segments, hidden rules and group lifts are entered. The path
`.` is the rule itself. What `EditsCheck` consults per written key.

### `packages/codegen/src/grammar-shapes/path-type.ts::TransformPatchValue`

A single patch value: a rule or literal (tree-sitter's or the grammar-json `GrammarRule` the typed authoring builders return), or a `field` / `alias` / `variant` / `arm.default` / `rule` / `flatten` / `regex` / `narrow` / `lead` / `rename` placeholder.

### `packages/codegen/src/grammar-shapes/path-type.ts::TransformPatchMap`

A patch map for one rule, path key to patch value. Keys are open here; their
validity is decided per written key by `EditsCheck`, from the base the
grammar hands `wire()`.

### `packages/codegen/src/grammar-shapes/path-type.ts::MintedLabel`

A `label:` segment whose label an earlier map in the patch list minted with `field(...)`: the walk stays on the node that map wrapped, or on a FIELD's content. `never` when the segment is no minted label. `ApplyAt` takes it before `Step`: when it holds, the segment holds, even where the `Step` meets the FIELD under its old name. `Minted` holds label names, not the sites the earlier map wrapped, so the walk takes a minted label at every node: under a `_`, a member that map never wrapped passes too, including a FIELD of another name the walker throws on, and the type accepts an edit gen then refuses.

### `packages/codegen/src/grammar-shapes/path-type.ts::LiftSymbol`

A SYMBOL enrich minted for a group it lifted out of its parent (`symbolSource: 'group-lift'`). Every segment passes through it into the lifted body, as `applyPath` continues a parent's path into the lift.

### `packages/codegen/src/grammar-shapes/path-type.ts::VisibleGroupAlias`

An ALIAS enrich wraps around a visible group (`aliasSource: 'visible-group'`). Every segment passes through it to its content, as `applyPath` walks into the group it shows.

### `packages/codegen/src/grammar-shapes/path-type.ts::EnrichedField`

A FIELD enrich added (`fieldSource: 'enriched'`). A `(kind)` segment still matches a symbol under it, where it does not under an authored field.

### `packages/codegen/src/grammar-shapes/path-type.ts::ShownAlias`

A named ALIAS over a SYMBOL: a `(kind)` segment naming the alias's value matches it, and `(kind)/rest` enters the aliased symbol's rule.

### `packages/codegen/src/grammar-shapes/path-type.ts::RuleOf`

The rule a name resolves to in `Rules`, or `never` when the map lacks it, which fails the step that entered it.

### `packages/codegen/src/grammar-shapes/path-type.ts::AllPass`

`true` when every outcome in the union `R` is `true`, `false` for an empty union, and otherwise the failure: a `label:` or `(kind)` segment holds only when it matched at least once and the rest held at every match, since the walker applies the edit at each one. The walker stops at the first match that fails, in member order, and passes on that match's skip or error. A union has no order, so where some matches skip and others err, the skip is the outcome: a `_` above passes over the member, which the walker does when the skip comes first. Where the error comes first the walker aborts, and the type accepts an edit gen then refuses.

### `packages/codegen/src/grammar-shapes/path-type.ts::AnyPasses`

The outcome of `_` over a container's members, `R` the union of each member's outcome: `'error'` when any member's is, as the walker lets through every throw but a skip (`applyWildcardToMembers`); otherwise `true` when any member's is `true`, as the walker skips the members that skip; otherwise `false`.

### `packages/codegen/src/grammar-shapes/path-type.ts::MemberAt`

The member an index segment lands on: an index in range, or a negative one counted from the end (`FromEnd`). Past either bound it is `never`, which fails the step, as `applyPath` refuses an index out of bounds.

### `packages/codegen/src/grammar-shapes/path-type.ts::FirstLiteral`

The first STRING member with the quoted value, as `applyPath` resolves a literal segment on a container; `never` when no member has it.

### `packages/codegen/src/grammar-shapes/path-type.ts::Apply`

Applies the remaining segments to a node: `false` for `never`, a step that landed nowhere, and otherwise `ApplyAt` on the node with its PREC wrappers peeled (`PeelPrec`).

### `packages/codegen/src/grammar-shapes/path-type.ts::ApplyAt`

One node and its remaining segments. No segment left holds. A group-lift symbol (`LiftSymbol`) and a visible-group alias (`VisibleGroupAlias`) pass every segment through, into the lifted body or the alias's content. Otherwise the first segment holds through a `MintedLabel` walk when that walk holds, and else its outcome is the `Step`'s: `true`, `false` where the walker skips, or `'error'` where it throws past every wildcard.

### `packages/codegen/src/grammar-shapes/path-type.ts::PositionalStep`

An index, `-k`, `_` or quoted-literal segment. On a SEQ or CHOICE it selects a member (`MemberAt`, `FirstLiteral`), and `_` holds when the rest holds for any member and errs at none (`AnyPasses`). On a wrapper or an ALIAS only `0`, `-1`, `_` and a literal of its STRING content step to the content. Any other node refuses it.

### `packages/codegen/src/grammar-shapes/path-type.ts::FieldStep`

A `label:` segment. On a FIELD the name must match; another name is the outcome `'error'`, as the walker throws there rather than skip, so no `_` above passes over it. Elsewhere it steps into every field of that name below the node (`FieldMatches`), and every one must accept the rest (`AllPass`).

### `packages/codegen/src/grammar-shapes/path-type.ts::FieldMatches`

Each field named `L` below a node, found through PREC, containers, wrappers and group lifts, without entering a field of another name, a symbol or an ALIAS: the stop set of the walker's `descendThroughNamedField`. Each match yields whether the rest holds in its content. `Seen` stops a cycle through lifts.

### `packages/codegen/src/grammar-shapes/path-type.ts::Entered`

What a `(kind)` match does with the rest of the path: `(kind)` alone holds at the match, while `(kind)/rest` and `(kind as name)` enter the kind's rule from `Rules` and apply the rest there, failing when the map lacks the rule.

### `packages/codegen/src/grammar-shapes/path-type.ts::KindMatches`

Every place a `(K)` segment matches below a node, as the walker's `walkMatches` finds them: a SYMBOL named `K` that no authored field holds, and a named ALIAS whose value is `K` (`ShownAlias`), reached through PREC, wrappers, containers and group lifts, and into hidden rules (`ParserHiddenName`) with the field guard reset. An enriched field (`EnrichedField`) does not count as authored. It never looks inside any other ALIAS. Each match is handed to `Entered`; `Seen` stops a cycle through hidden rules and lifts.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::module`

Generated, one per registered grammar: the upstream `src/grammar.json` reduced
to `{ name, rules, supertypes }` and emitted `as const satisfies
GrammarJson`, so every STRING stays a literal, every rule name a literal key
and every array a readonly tuple. A `resolveJsonModule` import would widen all
three and destroy the discriminants and tuple indices the type-level deriver
and `IsPath` depend on. `packages/<grammar>/base.ts` re-exports the upstream `grammar.js`, which
tsconfig `paths` types as this shape (see `emitUpstreamDeclarationSource`). Never hand-edited: `emit-grammar-shape.ts` rewrites
it and `grammar-shape-fresh.test.ts` fails when it is stale.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::upstreamDeclarationFile`

Where a grammar's declaration of its upstream module lives:
`grammar-shapes/upstream/<specifier minus the tree-sitter- prefix and .js>.d.ts`.
The specifier must be a `tree-sitter-<name>/…/grammar.js` package specifier so the
one `tree-sitter-*` entry in the root tsconfig `paths` maps every grammar to its
declaration; a base that names anything else fails at emit.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::emitUpstreamDeclarationSource`

The declaration itself: the module's default export is the grammar's shape type, branded with its enriched shape (`dsl/enrich.ts::WithEnrichedShape`), so `EnrichedGrammar` of the base reads the rules the first layer edits. tree-sitter ships no `.d.ts`, and a `@ts-expect-error` on the import would hide every later import failure, so the untyped module is given its type at the boundary instead. Node ignores `paths` and loads the real `grammar.js`. Its imports are type-only, so the source hash, which follows runtime imports, does not take the generated enriched shape into any module's closure.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::grammarShapeFile`

Path of a grammar's generated shape file, keyed by the registry name.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::upstreamGrammarJson`

Resolves the upstream `src/grammar.json` beside the `grammar.js` that a
package's `base.ts` imports, through the realpath so the pnpm-store entry that
production loads is the one that is read.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::grammarShapeEmitInput`

The facts of one grammar's shape file: the constant's name and its type alias's, both from the grammar's name, and the upstream `grammar.json`'s name, rules and supertypes (an empty list where it states none). No other key of `grammar.json` is carried.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::emitGrammarShapeSource`

The shape file's text for one grammar: the pinned `grammar-shape.ts` emitter spells the upstream rules as literals, and the repo's oxfmt config formats them. Formatted text holding a character past ASCII is refused (`assertAsciiSource`) before it is returned to be written.
Supertypes are emitted under `supertypes`, the key grammar.json and
tree-sitter's normalized grammar both use. Run the file directly to rewrite
every grammar's shape.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::shapePackages`

The grammars one run of the emit script writes: the ones named on its command line, or every grammar with a base entry when none is named. `bootstrap-grammar` names only the new grammar, so a bootstrap does not write the shape files of grammars that keep theirs uncommitted.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::enrichedShapeFile`

Where a grammar's enriched shape lives: `ENRICHED_SHAPE_FILE` under the package's `.sittir/`. `run-codegen` writes it when the evaluated grammar carries a first-layer base and removes it otherwise; `.gitignore` keeps it tracked, since the upstream declaration imports it.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::emitEnrichedShapeSource`

The enriched shape's text for one grammar: the rules of the base the first layer edits (`compiler/types.ts::RawGrammar::firstLayerBase`), with the scalar annotations `IsPath` branches on, emitted `as const` with its type, written by `asciiJson` and formatted like the grammar shape (`formattedSource`). There is no `satisfies GrammarJson`, since `GrammarRule` carries no annotations. `enriched-shape-fresh.test.ts` fails when the committed file is stale.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::ENRICHED_SHAPE_FILE`

The file name of a grammar's enriched shape under its `.sittir/`: `enriched-shape.ts`.
