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
would refuse or throw. `Minted` (default `never`) is the set of labels earlier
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

A `label:` segment whose label an earlier map in the patch list minted with `field(...)`: the walk stays on the node that map wrapped, or on a FIELD's content. `never` when the segment is no minted label, so `ApplyAt` takes it beside `Step` and the path holds when either does.

### `packages/codegen/src/grammar-shapes/path-type.ts::LiftSymbol`

A SYMBOL enrich minted for a group it lifted out of its parent (`symbolSource: 'group-lift'`). Every segment passes through it into the lifted body, as `applyPath` continues a parent's path into the lift.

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

The declaration itself: the module's default export is the grammar's shape type.
tree-sitter ships no `.d.ts`, and a `@ts-expect-error` on the import would hide
every later import failure, so the untyped module is given its type at the
boundary instead. Node ignores `paths` and loads the real `grammar.js`.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::grammarShapeFile`

Path of a grammar's generated shape file, keyed by the registry name.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::upstreamGrammarJson`

Resolves the upstream `src/grammar.json` beside the `grammar.js` that a
package's `base.ts` imports, through the realpath so the pnpm-store entry that
production loads is the one that is read.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::emitGrammarShapeSource`

The shape file's text for one grammar, its rules written by `asciiJson` and formatted with the repo's oxfmt config. Formatted text holding a character past ASCII is refused (`assertAsciiSource`) before it is returned to be written.
Supertypes are emitted under `supertypes`, the key grammar.json and
tree-sitter's normalized grammar both use. Run the file directly to rewrite
every grammar's shape.

### `packages/codegen/src/grammar-shapes/emit-grammar-shape.ts::shapePackages`

The grammars one run of the emit script writes: the ones named on its command line, or every grammar with a base entry when none is named. `bootstrap-grammar` names only the new grammar, so a bootstrap does not write the shape files of grammars that keep theirs uncommitted.
