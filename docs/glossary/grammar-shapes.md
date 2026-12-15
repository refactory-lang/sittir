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
`-k`, `name:`) along a path, which is exponential in depth and stalled the
compiler on `grammar-shape.rust.ts`; validation costs one segment step per
written key and needs no depth cap.

The shape it walks is the post-enrich one (`EnrichRule`), because the runtime
walks the enriched rule. Where runtime enrich mints structure the type model
does not — exclusive field-choice distribution adds arms to a choice — the
model is a lower bound and the walk turns permissive rather than rejecting.

### `packages/codegen/src/grammar-shapes/path-type.ts::PeelPrec`

PREC wrappers consume no segment, as in `applyPath`.

### `packages/codegen/src/grammar-shapes/path-type.ts::Opaque`

A child the model cannot see below. Every further segment is accepted under
it. Produced for an index beyond a choice's modelled arity, since enrich may
have distributed more arms onto that choice at runtime.

### `packages/codegen/src/grammar-shapes/path-type.ts::Leaf`

A string member reached by a literal segment: nothing descends further.

### `packages/codegen/src/grammar-shapes/path-type.ts::Kinds`

The symbol names a `(kind)` segment can match from a node: symbols anywhere
below it, through PREC, containers and the single-content wrappers, but not
below a FIELD (the walker refuses a symbol inside a named field) and not
through an ALIAS (the walker does not enter one).

### `packages/codegen/src/grammar-shapes/path-type.ts::FromEnd`

Resolves a negative index against a member tuple: `-1` is the last member.

### `packages/codegen/src/grammar-shapes/path-type.ts::StepMembers`

One segment against a container's members: `_` is every member (the rest of
the path then has to hold for at least one of them, which the distributive
walk gives for free), an index or negative index is one member, a literal is
a string member. `Beyond` is what an out-of-range index yields — `Opaque` for
a choice, `never` for a sequence, whose arity enrich never changes.

### `packages/codegen/src/grammar-shapes/path-type.ts::Step`

One segment against one node, returning the child it lands on or `never`.
Mirrors the dispatch in `applyPath`: a FIELD takes `0`, `-1`, `_`, its own
`name:` and a literal of its content; ALIAS and the repeat/token wrappers take
`0`, `-1`, `_` and a literal; a `(kind)` match is terminal and lands on the
symbol itself. On a node that is no FIELD, a `label:` segment lands on the content of every field named `label` below it (`FieldBelow`), as `descendThroughNamedField` walks; a label no such field carries is no step unless an earlier map minted it (see `Walk`).

### `packages/codegen/src/grammar-shapes/path-type.ts::Segments`

Splits a path on `/`, keeping a quoted literal whole — rust's token-tree
punctuation includes `/` and `/=` as arms, so `"/="/after` is two segments.
Shared with `IsPreferencePath` (`dsl/primitives/preference-path.ts`), the way
`splitSegments` is shared by both runtime parsers.

### `packages/codegen/src/grammar-shapes/path-type.ts::Walk`

Steps every segment; `true` when all resolve. A union child (from `_`, or from a `label:` that finds several fields) distributes, so a member on which the rest fails drops out as `never` and the path holds if any member accepts it — the walker's skip-on-failure rule. `Minted` is the union of field labels that earlier maps in the same patch list introduced with `field(...)`. Beside the step `Step` takes, a `label:` segment whose label is in `Minted` may also stay on the same node (`MintedLabel`): the earlier map wrapped that node in the field, and the fielded content is the node itself. A FIELD with a different name still rejects, and a label no earlier map minted and no field below carries rejects, in the first map as in any other.

### `packages/codegen/src/grammar-shapes/path-type.ts::IsPath`

`true` when `applyPath` would accept path `P` on rule `N`, `false` when it
would throw; `Minted` (default `never`) is the set of labels earlier maps in a
patch list minted, threaded by `EditsCheck`. What `EditsCheck` consults per written key.

### `packages/codegen/src/grammar-shapes/path-type.ts::TransformPatchValue`

A single patch value: a rule or literal (tree-sitter's or the grammar-json `GrammarRule` the typed authoring builders return), or a `field` / `alias` / `variant` / `arm.default` / `rule` / `flatten` / `regex` / `narrow` / `lead` / `rename` placeholder.

### `packages/codegen/src/grammar-shapes/path-type.ts::TransformPatchMap`

A patch map for one rule, path key to patch value. Keys are open here; their
validity is decided per written key by `EditsCheck`, from the base the
grammar hands `wire()`.

### `packages/codegen/src/grammar-shapes/path-type.ts::NamedFields`

The contents of every field named `L` below a node, through PREC, containers and the repeat and token wrappers. A field of another name, a symbol and an ALIAS stop the walk, and a field named `L` is not entered further: the stop set of `walkMatches`, which `descendThroughNamedField` walks with.

### `packages/codegen/src/grammar-shapes/path-type.ts::FieldBelow`

A `label:` segment on a container, a token or a wrapper: `NamedFields` of the node for that label, `never` for any other segment.

### `packages/codegen/src/grammar-shapes/path-type.ts::MintedLabel`

The walk that keeps a `label:` segment on the node it names when an earlier map minted that label and the node is no FIELD; `false` otherwise. `Walk` takes it beside `Step`'s own step.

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
