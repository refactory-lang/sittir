# `packages/codegen/src/packages/tools/src/validate` — Function Glossary

Per-function reference for `packages/codegen/src/packages/tools/src/validate/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---


### `packages/tools/src/validate/render-bodies.ts::module`

```text
/**
 * The generated render bodies of a grammar — `packages/<grammar>/.smtree/render-bodies.json`,
 * one body IR per emitted kind — are the validators' catalog of renderable
 * kinds and the source the coverage checker reads a kind's body from.
 */
```

### `packages/tools/src/validate/render-bodies.ts::renderBodiesPath`

#### body

```text
// packages/tools/src/validate/ → ../../.. → packages/
```

### `packages/tools/src/validate/render-bodies.ts::loadRenderBodies`

```text
/** Every emitted kind's body. An absent file (a grammar never generated) throws, naming the path from `renderBodiesPath(grammar)`. */
```

### `packages/tools/src/validate/render-bodies.ts::deriveRuleKinds`

```text
/** The kinds the renderer can handle: those with an emitted body. */
```

### `packages/tools/src/validate/render-bodies.ts::bodyToLegacyRule`

```text
/**
 * A body in the coverage checker's placeholder shape: a slot reference is
 * `$NAME`, a gated arm is a `$TEST_CLAUSE` placeholder whose clause body is
 * the arm, and literal text is itself. The fallback of a gate chain inlines
 * into the surrounding template; an adjacency mark and a seam contribute
 * nothing. `indent`/`dedent` contribute the depth arms' stamped text
 * (`INDENT_TEXT`/`DEDENT_TEXT`) and a token seam contributes its own text —
 * exactly what the retired `whitespace` node contributed.
 */
```

### `packages/tools/src/validate/common.ts::module`

```text
/**
 * validate/common.ts — shared infrastructure across the three
 * corpus validators (`validate-roundtrip`, `validate-factory-roundtrip`,
 * `validate-from`):
 *   - Tree-sitter adapter: `adaptNode`, `treeHandle`, `findFirst`,
 *     `collectKinds`.
 *   - Corpus parser: `parseCorpus`, `loadCorpusEntries`.
 *   - Reparse wrapping: `buildKindToSupertypes`, `wrapForReparse`.
 *
 * Per-validator logic (per-kind assertions, reporting) stays in its
 * own file and imports whatever it needs from here.
 */
```

```text
// Codegen internals reached through the shared surface: types via import-type
// (runtime-erased), runtime values via load() at module top (destructure once,
// call synchronously — no per-call invoke()).
```

```text
// `loadWebTreeSitter` lives in ./engine-loader.ts: codegen-run infrastructure
// stays out of the relocatable validator surface. Imported for the internal
// caller below and re-exported so this module's public surface keeps it.
```

### `packages/tools/src/validate/common.ts::loadPathReader`

Reads a node of a grammar as its vocabulary path: by the generated path function of its kind, or by the one path a kind without a function reads as. `undefined` for a grammar with no bindings.

### `packages/tools/src/validate/common.ts::SlotArity`

```text
// Validator-local slot model. validate/common.ts has no AssembledNonterminal
// instances (it walks already-read napi UntypedNode), so slot descriptors are
// built from bare name strings + locally-derived arity.
// The validator is the ONLY allowed reader of the opaque `origin` fact
// (feedback_metadata_not_behavior.md); the compiler never sees this type.
```

### `packages/tools/src/validate/common.ts::SlotModel::storageKey`

```text
// always `_<name>` (or `$other` for the catch-all unmatched-children slot)
```

### `packages/tools/src/validate/common.ts::NativeEngine`

The public engine a validator reads and renders through, typed for any grammar: `Engine<LanguageAPI>`. One engine per grammar per process, because a coordinate names the tree by the tag its engine minted.

### `packages/tools/src/validate/common.ts::parseHoldsError`

Whether an engine's parse of a source holds an error, a missing token included. A corpus entry that does is upstream syntax the grammar refuses on purpose, and `local.txt` holds its corrected twin. So the counts and censuses that tests keep over the corpus leave its structures to the twin, as the validators skip it.

### `packages/tools/src/validate/common.ts::kindViewOf`

The kind view a validator crosses data through (`KindView`), built from the engine it loaded: the engine's `rebuildWrappers` for `isWrapper`. It is the view the engine's own render uses, so the detached input `selfContainedRenderInput` builds carries the edges the validated render printed.

### `packages/tools/src/validate/common.ts::loadNativeEngine`

```text
/**
 * The engine the corpus validators read AND render through: the grammar's
 * public engine (`createEngine` over its language descriptor), never a
 * second instance. A coordinate names the tree by the tag its engine minted,
 * so a node read through one engine cannot render through another — the read
 * handle and the render must share the instance. That holds for concurrent
 * callers too: the validators of a grammar run side by side, so the cache
 * holds the load itself rather than its result, and every caller awaits the
 * one engine. Caching the result after the load lets each concurrent caller
 * create its own, and a tree read in one engine then fails to render in
 * another.
 *
 * Cached per grammar with the binary mtime: napi modules cannot be
 * re-dlopened in-process, so a binary rebuilt mid-process is refused loudly
 * rather than validated stale. The staleness gate (`assertNativeBinaryFresh`)
 * runs on first load.
 */
```

### `packages/tools/src/validate/common.ts::createNativeEngine`

```text
// Debug binaries have a known segfault class under validation; refuse
// them unless explicitly allowed. Binaries predating the getter report
// undefined — tolerated.
```

### `packages/tools/src/validate/common.ts::createPortableNativeEngine`

A validator's portable surface, on the node storage and render options the run is given, with every built node's structure checked.

### `packages/tools/src/validate/common.ts::loadNativeRender`

The render function of a grammar's cached native engine, `(node) => string`: what the validators and exercise tools render node data with, and, because it is the engine that read the tree, the one that can resolve its coordinates.

### `packages/tools/src/validate/common.ts::fixtureReplayOf`

How a render fixture is replayed away from its tree: the grammar's own native engine renders the fixture's input with the options the fixture recorded (`RenderFixture.options`, the tree's inferred layer). The fixture capture's reproducibility check (`extractParityFixtures`) and the baseline's parity collection (`collectParityFixtures`) both replay through it, so a fixture counts as reproducible by the one test that later scores it. A replay that dropped the recorded options would render at the engine's indent unit and root edges, not the tree's.

### `packages/tools/src/validate/common.ts::FixtureReplay`

A fixture replay: input and recorded options in, the rendered text out.

### `packages/tools/src/validate/common.ts::readNativeTree`

Parses `source` in the engine and returns the raw `{ root, tree }` its diagnostics give, the tree typed as the reader's `TreeHandle`. The engine binds the tree, so nodes wrapped over it stamp the engine. The one place the diagnostics' opaque tree is read as a handle.

### `packages/tools/src/validate/common.ts::cachedNativeEngineProfile`

```text
/**
 * Compile profile of the cached native engine for `grammar` ('debug' |
 * 'release'), or undefined if its engine has not finished loading (or the
 * binary predates the `buildProfile` getter). A debug
 * profile only reaches here via `SMTREE_ALLOW_DEBUG_VALIDATE=1` — the loader
 * above refuses debug binaries by default — so callers that record results
 * (e.g. validation-history) still need to check this explicitly.
 */
```

### `packages/tools/src/validate/common.ts::buildReadHandle`

Returns the public engine's native tree handle without requesting its diagnostic root. A caller explicitly chooses its first read: wrapped shallow data, a deep object root, or native arena hydration. The handle and all rendering share the same cached grammar engine.

### `packages/tools/src/validate/common.ts::readRoot`

A source's tree, whether it can be read, and its root as an engine of the run's storage shows it. An arena run reads through the engine's public `parse`, whose views hydrate from the engine's own records. An object run takes the diagnostic tree handle and views its root through the generated `readNode`, to the depth the caller asks for. An arena engine has no view of plain read data, so the two paths are not interchangeable. An engine keeps a parse's records until its root is released, so the caller holds the answer with `using` and reads nothing from the root after; an object run has nothing to release.


### `packages/tools/src/validate/common.ts::nativeNodeIsKind`

Whether a node is of a kind name: the kind `kindNameFromId` gives its `$type`, else the id itself as text. The validators pass a lookup that names a kind as the corpus does (the from validator's `nativeKindName` maps a shared display to its physical kind), so a node found by kind matches the corpus node it stands for. `wrappedNodesOfKind` and the probe's lane search find nodes through it.


### `packages/tools/src/validate/common.ts::findFirst`

The first named node under `node`, `node` included, whose kind is `kind`, depth first; `kindOf` names a node's kind as in `collectKinds`. Only named nodes match, because tree-sitter can give a named and an anonymous node the same `type` (typescript's named `string` literal and the anonymous `string` keyword in `predefined_type`), and the named kind is the one validated.

### `packages/tools/src/validate/common.ts::buildKindToSupertypes`

```text
Each kind's direct supertypes, from two sources that hold different facts.
node-types.json gives the parser's view, display names included: an alias
site such as typescript's `this` under `primary_type` is listed as
`this_type`, a name the model never holds. The node model gives every
supertype the grammar declares: tree-sitter leaves a supertype that is also
inlined out of node-types.json, so only the model still lists rust's
_declaration_statement or python's _suite. The node-types edges come first,
so a kind both sources list keeps the parser's order.
```

### `packages/tools/src/validate/common.ts::WrapForReparseResult.text`

```text
/** The rendered fragment spliced into the supertype wrapper template. */
```

### `packages/tools/src/validate/common.ts::WrapForReparseResult.offset`

```text
/** Byte offset where the rendered fragment begins in `text`. */
```

### `packages/tools/src/validate/common.ts::wrapForReparse`

#### body

```text
// `kind` is the candidate's CANONICAL source kind (validator candidates
// are bucketed by the wire `$type`'s catalog name), so kind-specific
// wrappers keyed on source names — rust's disjoint `token_tree`
// (macro_rules arm body) vs `delim_token_tree` (invocation/attribute
// arguments) contexts — resolve directly through the lookups below.
// Canonical-hidden architecture (Option Y): the validator may pass
// a canonical hidden kind (`_x`) where REPARSE_WRAPPERS and
// `kindToSupertypes` are keyed on the visible alias-target name
// (`x`) — tree-sitter parser only sees visible names. Pre-strip
// for both lookups, but preserve the original `kind` for kind-
// specific lookups (e.g. `_expression` is itself a wrapper key).
```

#### body

```text
// Kind-specific wrapper first — the SOURCE kind's own context is the
// most specific one known: some kinds only appear in contexts their
// supertype's generic wrapper doesn't produce (rust `mut_pattern`
// surfaces in match/if-let but NOT in plain `let` statements), and a
// source-keyed wrapper must beat the alias-target preference below
// (rust `delim_token_tree` has targetKind `token_tree`, whose OWN
// wrapper is the disjoint macro_rules-body context).
```

#### body

```text
// Alias-target wrapper preference: when `kind` (the canonical source)
// differs from `targetKind` (the tree-sitter-emitted alias target), a
// wrapper keyed on the alias target — if one exists — reproduces the
// original parse position so reparse emits the same aliased kind. That
// keeps AST-match parity for kinds whose alias target doesn't survive
// a generic supertype wrapper (ts `interface_body` → `object_type`
// when reparsed in a `type _X = …;` context).
```

#### body

```text
// An alias-source occurrence sits in its alias TARGET's grammar
// position, so the target's supertype context is an equally valid
// reparse context — reach it when the source kind has no supertype
// edges of its own, and its display is the name the supertype graph
// knows.
```

The wrapper is chosen by the kind being rendered when it is visible, else by the parse kind the fixture targets —
never by stripping underscores, which can land on an unrelated kind (`_number` is not `number`).

The grammar's root kind reparses as written, with no wrapper: `opts.root` names it. A kind with no wrapper of its own and no supertype wrapper returns `null`.

### `packages/tools/src/validate/common.ts::upstreamLanguageOf`

The upstream judge for a grammar name: the parser in `.smtree/upstream.wasm`, the unmodified grammar semmetree builds on, built by the regen with the same CLI. It loads through codegen's `compiler/generated-metadata.ts::upstreamLanguageOf`, so a file whose bytes its record does not name, or an absent one, is refused as `stale-parser`, naming the gen command; no other build stands in for it. An unknown name is refused (`assertGrammar`). `probe kind --shipped`, `loadLanguageForGrammar`'s base parser and the parse tests read upstream through it.


### `packages/tools/src/validate/common.ts::readNodeOf`

The grammar's viewed read (`readersOver`): the root, or the node a coordinate names, read `depth` levels down and viewed, so nodes arrive under their source kind. Both views modules, of records and of objects, are required (`requireGrammarModule`): a module that cannot load, or lacks its `viewNode`, throws, and each validator turns that into its failed run.

### `packages/tools/src/validate/common.ts::SeatTable`

```text
/**
 * `seats[parentKind][slotName][seatKind]`; a list's element seats sit under
 * the slot name `*` because a list's elements arrive as unnamed children.
 */
```

### `packages/tools/src/validate/common.ts::parseNodeModel`

Projects a node model's text into the validators' tables; `loadNodeModel` reads the grammar's file and parses it here, so a test can build the tables from a literal model. `renamedFrom` and `splitFrom` collect each node's provenance by kind. What the record leaves out it fills through codegen's reader (`node-model-read.ts`): each slot's kinds and default value names, and the factory slots of every kind with a factory shape. `displayUnions` comes through as stored. `slotAccessors` maps each kind's slots, by storage key, to the accessor that reads them (`storageKeyOf`, `slotPropertyName`), with `{}` for a kind that has none.

### `packages/tools/src/validate/common.ts::loadBoundNameOf`

The base-to-bound kind name mapping, from the node model's `renamedFrom` through codegen's `boundNameOf`. Fixture lists and parity tables written in base names translate through it.

### `packages/tools/src/validate/common.ts::LoadedNodeModel`

The parts of a grammar's `node-model.json5` that the validators read.

### `packages/tools/src/validate/common.ts::loadCoercers`

A grammar's loose builders by kind, read from its `factories/coerce.ts` by the names the node model gives. A name the module doesn't export is an error that says which kind it belongs to.

### `packages/tools/src/validate/common.ts::readNodeModelFile`

```text
/**
 * Load a grammar's `node-model.json5` and project the validator-facing factory
 * metadata. `factoryShapes` / `factoryFields` are reindexed from the per-node
 * records (pure reshape of serialized facts); `factorySlots` / `fieldAliasMap` /
 * `polymorphVariants` are read verbatim from their top-level sections. The file
 * is plain JSON (emitter uses `JSON.stringify`), so no comment-stripping. Returns
 * empty maps when the grammar is unknown or the file is unavailable — mirrors the
 * legacy `loadFactoryMap` fail-soft behavior so bootstrap runs don't throw.
 */
```

### `packages/tools/src/validate/common.ts::walkWrappedTree`

Walks a wrapped tree and calls `visit` on each node: the root, then each node its slots hold (`slotValuesOf`), depth first. A node's children come from the slots its kind has in the model (`slotAccessorOf`), each read through its accessor on the node's public surface and never from its `_` storage, so the walk reads object nodes and record views alike. A coordinate is visited once, keyed by its tree handle. An accessor that throws is reported through `onAccessorThrow`, and the walk does not go into that slot.

### `packages/tools/src/validate/common.ts::AccessorThrowRecord`

One accessor that threw instead of returning its slot's value, with the slot's storage key, the accessor, the node's kind id and the message. The slot then has no value in the walk or the materialized data (`slotValuesOf`). The throw always goes to stderr. A caller that collects throws passes `onAccessorThrow` and gets one record per throw as well; `validateReadRenderParse` fails the entry on any.

### `packages/tools/src/validate/common.ts::ValidatorSkip`

```text
/**
 * One untested item, named, with the reason it went untested. Every
 * validator result carries these lists, so that no item leaves a
 * validator without a record:
 *
 * - `skips`: items counted in `total` but neither passed nor failed. The
 *   result's `skip` count is `skips.length`, derived from the list rather
 *   than kept as a separate counter, and `fail` is `total - pass - skip`.
 * - `excluded`: in-domain items dropped before counting (a corpus entry
 *   that does not parse, a candidate with no reparse wrapper or an empty
 *   render, a kind with no from/factory function or no render rule).
 * - `trivia` (from and read-render-parse only): items lost because the
 *   native read dropped an extra (a comment with no named non-extra
 *   sibling to attach to). Kept out of `total`, `pass`, `fail` and `skip`,
 *   and reported as `<stage>-trivia` at severity `warning`, classified
 *   `trivia` with its own shrink-only ceiling.
 *
 * Items outside a validator's domain (anonymous nodes, supertypes, pure
 * leaves, kinds outside the grammar's rule set) are not in either list.
 * `collectValidatorFailuresForGrammar` writes both lists into
 * `validation-report.json` at severity `info`: one `<stage>-skip` entry per
 * skip, and one `<stage>-excluded` entry per (reason, kind) carrying the
 * candidate `count` and the sorted corpus `entries` it came from.
 */
```

### `packages/tools/src/validate/common.ts::IrEntry`

```text
/** One `ir` binding: the bundle's `strict` plus its mount routes by name. */
```

### `packages/tools/src/validate/common.ts::IrSurface`

```text
/**
 * The author-facing factory surface: every kind bound on `ir`, keyed by its
 * canonical kind, plus the seat table that says how a hoisted child is
 * spelled on its parent. A kind without an entry (a privately wired hoisted
 * kind, or one an overlay does not bind) is built through its raw factory.
 */
```

### `packages/tools/src/validate/common.ts::loadStorageKindNameFromId`

```text
/**
 * Storage-identity resolver: id → the canonical catalog kind name
 * (KIND_NAMES). The display resolver below serves the native<->WASM
 * locator, whose names must match tree-sitter's raw `.type` label — an
 * ALIASED id therefore resolves to its parse FACE there, never to the
 * storage kind. Identity decisions (which from/factory pair owns a read
 * node) must use THIS resolver instead.
 */
```

### `packages/tools/src/validate/common.ts::loadIsLeafKind`

The model's own classification of a kind as a leaf (`isLeafModelType`), keyed by kind id through `loadKindNameFromId`.

### `packages/tools/src/validate/common.ts::loadKindNameFromId`

Names a kind id with its display name from the generated `KIND_DISPLAY_NAMES` (not `KIND_NAMES`): it feeds the read/WASM kind-name bridge (`findWrappedNode`, `wrappedNodesOfKind`), which compares against tree-sitter's own `.type` string. The types module is required (`requireGrammarModule`), so a grammar whose module cannot load throws instead of answering nothing, and an id the table does not name throws: the table names every kind id and `ERROR`, so such an id is a defect, never a label to fall back on.

### `packages/tools/src/validate/common.ts::loadKindIdFromName`

The grammar package's generated `kindIdFromName`, from the required types module (`requireGrammarModule`). It throws on a name the catalog does not have, so a caller that reads names outside the catalog wraps it.

### `packages/tools/src/validate/common.ts::loadLanguageForGrammar`

```text
/**
 * Load the best available parser for a grammar: override-compiled
 * WASM if it exists, otherwise the base grammar's WASM from npm.
 *
 * The override WASM is built by every regen (`buildParserWasm`) and lives at
 * `packages/<grammar>/.smtree/parser.wasm`. When present, it carries
 * all field labels from transform()/enrich() patches natively.
 */
```

#### body

```text
// Hash-verify the grammar's generated content before any consumer touches
// it. This is the universal choke point — every validator, every probe,
// every dev tool that loads a grammar funnels through here. See A5 in
// docs/archive/superpowers/conventions/2026-05-15-024-cleanup-rules.md.
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts`

```text
// ---------------------------------------------------------------------------
// nodeToConfig — UntypedNode → factory Config-shape conversion
// ---------------------------------------------------------------------------
//
// Validators read tree-sitter output through the typed read (snake_case `_<name>`
// keys, $-prefixed metadata). The factory signatures take `ConfigOf<T>`:
//   - top-level keys in camelCase (snake→camel on each `_<name>` entry)
//   - `children` in place of $children
//   - leaf values as bare strings (factory leaf signatures are `(text: string)`)
//   - branch values as UntypedNode produced by THAT kind's factory — when
//     `tree` + `factoryMap` are supplied, children are hydrated
//     (`hydrateForConfig`) and reconstructed through their own factory before
//     being installed under the parent's config. This is what makes the
//     factory layer actually exercise construction instead of passing
//     data through verbatim; a declared-type mismatch (e.g. a
//     match_statement.body typed as Block but carrying case_clauses)
//     surfaces at construction time via the child factory's ConfigOf
//     rejecting the shape it was given.
//
// Plain shallow mode (no tree/factoryMap) still works and matches the
// older camelFields behavior so other validators can adopt this helper
// without the recursion cost.
```

`accessorOf` is required: the grammar's slot lookup (`slotAccessorOf`), through which the sides a node's trivia table gives it are materialized before they are built (`tableSides`), so a config is built from materialized data on either wire. `FactoryDispatchOpts` carries the same lookup to `buildFactoryNodeFromReference`.

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::factoryShapes`

```text
/** Per-kind factory signature hint (from the generated `_factoryShapes`
	 * map). `'config'` expects a Config object; `'children'` is rest-
	 * params `(...children)`; `'text'` expects a bare string. Without
	 * this, recursion defaults to `'config'` which breaks children-shape
	 * factories (e.g. python `argument_list`) because they'd interpret
	 * the whole Config object as the single rest-param item. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::fieldAliasMap`

```text
/** Per-field alias-source map (from the generated `_fieldAliasMap`).
	 * Key format: `"parentKind.fieldName"`; value: the source kind the
	 * factory expects. When a child arrives at an alias-declared slot,
	 * its tree-sitter-emitted $type is the alias target; `resolveChild`
	 * consults this map to dispatch the matching source-kind factory
	 * instead. Without it, an aliased field silently dispatches the
	 * wrong factory (e.g. `block` factory on a `_match_block` body). */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::factoryFields`

```text
/** Per-kind list of declared factory Config field names (from the
	 * generated `_factoryFields`). Drives orphan-child promotion: when
	 * a read node has $children but the expected field is missing from
	 * $fields (tree-sitter elided the label — python `list_splat` at
	 * expression-statement position is the canonical case), route
	 * children into the declared fields by position. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::factorySlots`

```text
/** Per-kind slot metadata (from the generated `_factorySlots`).
	 * Drives config-surface normalization for both named and unnamed slots. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::cstNodeKindHint`

```text
/** Validator-supplied CST node-kind fallback for override polymorphs whose
	 * read shape collapsed the discriminating wrapper before factory dispatch. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::firstNamedChildKindHint`

```text
/** Validator-supplied CST fallback for override polymorphs whose native
	 * read collapsed the wrapper child kind before factory dispatch. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::namedChildKindHints`

```text
/** Ordered CST named-child candidates for override polymorphs whose
	 * discriminating wrapper kind is not the first named child. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::_parentKind`

```text
/** Internal — current parent kind during field recursion. Used with
	 * `fieldAliasMap` to form `${parentKind}.${fieldName}` lookups. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::_fieldName`

```text
/** Internal — current field name during field recursion. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::_depth`

```text
/** Internal recursion guard — set by the helper, not the caller. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::kindNameFromId`

```text
/** Resolver for numeric $type → string kind name; every read node
	 * carries a numeric $type. */
```

### `packages/tools/src/validate/common.ts::NodeToConfigOpts::surface`

```text
/** When set, nodes are built through the author-facing `ir` surface and a
	 * hoisted child is projected by its seat instead of built on its own. */
```

### `packages/tools/src/validate/common.ts::ReadNodeLike`

The shape of a read node as the tools consume it: its `$`-metadata (`$type`, `$text`, `$span`, `$parentHandle`, `$childIndex`, `$named`), its unnamed children under `$other`, and its `$_trivia`. It is the one read-node type in tools; the exercise roundtrip and the factory-source printer import it rather than declaring narrower copies.

### `packages/tools/src/validate/common.ts::ReadNodeLike::$type`

The node's kind id (`TSKindId`); a reader resolves it to a kind name through the grammar's `kindNameFromId`.

### `packages/tools/src/validate/common.ts::resolveAliasedKind`

```text
/**
 * Resolve the effective factory kind for a child, unaliasing the
 * tree-sitter-emitted kind when the declaring slot has an alias-source
 * registered in `fieldAliasMap`.
 *
 * @remarks
 * `fieldAliasMap` is keyed `parentKind.fieldName` → `{ targetKind: sourceKind }`.
 * Example: python `match_statement` has `body: alias($._match_block, $.block)`,
 * so `match_statement.body` maps `'block'` → `'_match_block'`. A child with
 * `$type 'block'` arriving at that slot dispatches to the `_match_block`
 * factory (whose config accepts `alternative: CaseClause[]` rather than the
 * plain block's `children: Statement[]`).
 *
 * @param rawKind - The kind as emitted by tree-sitter.
 * @param parentKind - The kind of the parent node, if known.
 * @param fieldName - The field name under which the child was found, if known.
 * @param fieldAliasMap - Per-field alias-source map.
 * @returns The source kind to dispatch, or `rawKind` when no alias applies.
 */
```

### `packages/tools/src/validate/common.ts::resolveChild`

One child of a node as the config takes it. A scalar passes through. Given no tree or no factory map, a child object passes through unchanged: it is the read node itself, which a builder admits. Given both, the child is hydrated (`hydrateForConfig`). A child this validator built (`builtNodes`, which `buildWithFactory` fills with each node a builder returns) is handed on as it is, as a client hands a built child to a builder: `rebuildChildren` builds a case bottom up, so a parent's reference data holds its built children, and rebuilding them from their slots would leave the first build held by nothing. Any other child is built through its kind's factory (`buildWithFactory`), which records the node it built on the caller's `_built` list, so a refused call can dispose it; a kind with no factory of its own is resolved through its single wrapped child. A builder is never handed a node it could not build: an anonymous token object, a kind with no factory and no single wrapped child, and a node nested more than 64 deep each throw, naming the kind and its slot path (`pathOf`).

#### body

```text
// $type may be numeric (TSKindId) or string (hidden/synthetic kind).
```

#### body

```text
// Phase D: kindNameFromId returns the canonical form (e.g. '_type_identifier')
// but factoryMap is keyed by the tree-sitter visible name ('type_identifier').
// If the factory lookup fails and kind starts with '_', try the stripped form.
```

### `packages/tools/src/validate/common.ts::soleWrappedNode`

```text
/**
 * The concrete node inside a factoryless wrapper. A supertype the read stamps
 * over its child (`_non_special_token` over a `string_literal`) has no factory
 * of its own, and holds that child as its one slot value (`wrappedValues`);
 * resolution has to go through it or the child arrives unbuilt. Only a node with a
 * factory of its own is unwrapped: a wrapper holding bare text, or a token
 * with no builder, is left whole, because its text is what names the kind id
 * or the leaf a caller would type.
 */
```

### `packages/tools/src/validate/common.ts::readNodeText`

```text
/**
 * Whether a node holds its own contents rather than being a lazy read stub.
 * A stub carries its coordinate and nothing else; a leaf's text, slot keys,
 * `$children` or `$other` all mean the node has already been materialized.
 */
```

```text
/**
 * The bytes a read node stands for: its source text (`sourceTextOf`), its
 * captured text or else the text of the span it was read at. A node with
 * none reads through its sole wrapped child. Empty only when nothing is
 * known.
 */
```

### `packages/tools/src/validate/common.ts::hydrateForConfig`

```text
/**
 * Hydrate a stub through the grammar wrap's `hydrateChild` (the caller passes
 * it with the tree) before it becomes factory config, so its `_` keys are the
 * model's slots, as the accessors see them, before they are mapped to factory
 * slots. Without a tree or a hydrator, or when the handle lacks the node (a
 * factory-built subtree), the stub is left as is.
 *
 * A child that already carries its own contents is left alone. Re-reading it
 * would return the raw parse node and discard the wrap layer's per-slot kind
 * filter, which is what parks a separated list's separators in `$other`
 * rather than handing them back as elements.
 */
```

### `packages/tools/src/validate/common.ts::materializeDetached`

A wrapped tree as plain data with no coordinates: `materialize` resolves every accessor, then `detachCoordinates` drops what would tie the data to the tree it was read from. It is the input for a render that must not slice that tree: the probe's trace, read-render-parse's deep mode and the detached-render tests.

A node whose kind has slots is detached also where none of them holds anything, as an empty interface body `{ }`: it is a structure, and renders its template. Its copy keeps the keys of its slots with nothing in them, so the one test of a structure (`holdsSlots`) holds for it too. A node of a kind its template alone writes (`KindSlots.nullary`: python's empty suite, rust's `..`) is detached too, which `detachCoordinates` leaves in place: with its place it is written as its source text, which for an empty suite is nothing. Any other node without slots, and a node that states its text, is its text.

Detaching removes the hold on the tree with the coordinates, and a leaf whose slots are projected from its text keeps a text-only coordinate that a render still slices. The result is therefore given the tree of the root it was made from (`holdingTreeOf`), so it renders for as long as it is held.

Each copied node holds the layout of the node it copies by value (`layoutOf`): its sides, its units' sides and its list slots' stored layouts. So the validator's render follows the source layout the way an edit would, rather than falling back to canonical.

### `packages/tools/src/validate/common.ts::holdingTreeOf`

Makes a copy hold the tree its original holds, through slots and trivia, and returns the copy. A parsed object holds its tree under a member only `@semmetree/common` can write, which a spread copies and nothing that copies by string keys does (JSON, `Object.entries`, `detachCoordinates`). A coordinate that holds no tree is refused at render, so each tool that copies read data and still renders the copy passes the tree on here: `materializeDetached`, and the probe's JSON copy.

### `packages/tools/src/validate/common.ts::detachedHoldingTree`

Detaches read data in place and gives it back the tree it held. `detachCoordinates` releases the hold on every node, so the token is read first and held again after. The probe's deep reads use it before a render.

### `packages/tools/src/validate/common.ts::armRouteOf`

```text
/** The mount route a projected config asks for, when one of its slots is an arm seat. */
```

### `packages/tools/src/validate/common.ts::positionalOf`

```text
/** The exact arguments a positional parent takes, when a tuple seat filled its sole slot. */
```

### `packages/tools/src/validate/common.ts::flattenedOf`

What a projected config that carries a spliced group's keys in place of the
group records about that group, or `undefined` for a config with no spliced
group: `true` when the group's factory takes a config (the spliced keys are
that config), else the group's own call arguments. A direct parent takes a
seated positional group the way its emitted factory does, as the group's own
value (`wildcard_import_clause(path)`), never the spliced keys.

### `packages/tools/src/validate/common.ts::readValueKind`

```text
/** The canonical kind of a read slot value: a node's `$type`, or a kind-id leaf. */
```

### `packages/tools/src/validate/common.ts::seatForSlotValue`

```text
/**
 * The seat a read slot value occupies on its parent, when the parent is built
 * through the `ir` surface. A node or kind-id value is looked up by kind; a
 * bare text value takes the slot's only text arm; an array takes the slot's
 * elements seat.
 */
```

### `packages/tools/src/validate/common.ts::projectElements`

```text
/** Each element of an elements seat: the group's config object for a group element, a built node otherwise. */
```

The config of a group element carries its seat kind as a mark that is not a key (`withSeatKind`, read back by `seatKindOf`), because a `kind` key would be an unknown slot for the strict factory. The printer reads the mark to tag the element on the loose surface; it never infers the seat from the config's keys.

### `packages/tools/src/validate/common.ts::carryGroupTrivia`

```text
/**
 * A seated group has no ir object, so its own trivia moves onto the children
 * the call builds: leading entries to the first built child, trailing entries to
 * the last. One rule for every seat shape; a group with trivia and no built
 * child at that edge is recorded in `seatedTriviaEdges`.
 */
```

The same rule serves the `elements`, `tuple` and `flatten` shapes; the container is the config (or argument list) the shape projects, and the first and last built values are found in it past array nesting. The entries join the edge child's own by an update of that child. A leaf literal, which holds no comments until it is placed, and a value without `$update` count as no child. The group's sides are `groupSides`, entries resolved through `resolveChild`. Only its comments and `ERROR`s move: its layout runs lie at its flanks, which the list's source flank spells (`sourceFlankOf`), and moved onto a child they would spell that gap twice. `seatedTriviaEdges` is the census hook: it is empty across the five grammars' ir lanes.

### `packages/tools/src/validate/common.ts::projectArmSlot`

```text
/**
 * Project an arm seat child onto its parent's config the way the mount
 * route spells it. A token leaf hands the route nothing: the mount carries
 * the value. A text leaf hands its text. A config-shaped child on a config
 * parent is flattened when the seat merges: its keys join the parent's, and
 * a nested arm inside it extends the route, since a variant minted inside
 * another variant's rule is spelled inside it (`withLeft.withRight`). A seat
 * the model marks `seated` keeps its value whole under the slot — a
 * config-shaped child its config, a one-argument child (direct, or forwarded
 * to a non-spread target) its one argument — which is what the mount route
 * hands the child's builder; any other child hands the route its own factory
 * arguments under the slot, spread into the builder.
 */
```

### `packages/tools/src/validate/common.ts::splitRegisteredSlots`

A config key is the camelCase of its slot name (a kind-origin slot keeps its
name), while the factory slot metadata is keyed by the slot name. A key is
registered when it equals a metadata name or the camelCase of one, so a
multi-word registered slot keeps its option instead of falling into the config.

```text
/**
 * Pulls a kind's registered (spelling/choice) slots out of a projected
 * config — they have no home there any more, only in the factory's
 * trailing options argument — and returns what's left alongside them.
 */
```

With `omitOptionDefaults` (the example printer sets it), a registered value
equal to the slot's `optionDefault` (the grammar default, as a kind id or
spelling text) is dropped rather than passed, so the printed call reads in its
condensed form and the default reaches the node the way it reaches an unset
slot. The validators leave it off: an unset slot takes an engine option where a
passed value does not, so their storage comparison keeps the explicit value.
The options are `undefined` when nothing is left to pass.

#### body

```text
// The common case: nothing to split. Return `config` itself, not a
// rebuilt copy — `nodeToConfig` may have attached non-enumerable
// metadata (e.g. the POSITIONAL marker) that a plain-object rebuild
// via Object.entries would silently drop.
```

### `packages/tools/src/validate/common.ts::factoryArgs`

```text
/**
 * The positional arguments a factory of `shape` takes for a projected
 * config. A config whose arm seat asks for a mount route hands that route
 * the child's arguments directly on a non-config parent.
 */
```

#### body

```text
// `separatedListFactoryOptions` reads `_separator`/`_delimiter` off the
// raw read node by field name alone — a false match when the kind has
// its own unrelated structural field of the same name (e.g.
// member_expression's `.`/`?.` separator). Real list-options slots
// never coexist with a same-named config key, so that's the signal.
```

A spread or list builder takes its options first: a list's come from the read node's separator and delimiter, a spread builder's from its registered slots, split off the config before the elements are read.

A direct factory whose config carries a spliced group (`flattenedOf`) takes
the spliced keys when the group is config-shaped and the group's own value
otherwise.

### `packages/tools/src/validate/common.ts::walkMount`

```text
/**
 * The callable the `ir` surface offers for `kind`: the entry's `strict`, or
 * the mount route's `strict` when the projected config asks for one. A leaf
 * binding IS the callable, with no `strict` of its own, because its strict
 * and loose forms are the same call. A missing route is an error, not a
 * fallback: the seat said the spelling exists. `undefined` when the kind is
 * not bound on `ir`.
 */
```

```text
/** Walk a dotted mount (`withLeft.withRight`) down an `ir` entry. */
```

### `packages/tools/src/validate/common.ts::buildWithFactory`

Builds `referenceData` through `factory` by the calling convention its declared shape implies; on the `ir` surface the same convention is applied to the kind's `ir` binding (or its mount route) instead. A text-shaped kind takes the source span, since external-scanner delimiters can't be rebuilt from children. Otherwise its config is read with `nodeToConfig`, which builds each child through `resolveChild`. Every node built on the way, a config child or an entry of the node's sides (`writeSides`), goes on this call's own `_built` list. When the config, the factory or the side writes refuse, those nodes and the node itself, if it was built, are disposed (`disposeBuilt`) before the refusal is rethrown, so a refused build leaves no record in an arena. When the factory returns nothing (null or undefined), nothing holds them, so they are disposed too. Any other result goes on the caller's `_built` list together with that list: attaching a side can copy it rather than take it, so a later refusal by an ancestor disposes them all, and disposing one its holder already took is a no-op. A result that is an object is also remembered as built here (`builtNodes`), so wherever it turns up as reference data, `resolveChild` hands it on as it is. A constant kind's factory-map entry is returned as it is and recorded nowhere, because this call did not build it. A child handed in already built is not this call's to dispose.

#### body

```text
// $TEXT-templated branch/container (e.g. rust raw_string_literal) —
// the factory accepts the raw source span because external-scanner
// delimiters can't be reconstructed from children.
```

### `packages/tools/src/validate/from.ts::kindIdDiffs`

The comparison of a from() result against a factory result when either is a kind id: a kind stored as its id has no node, so equality of the ids is the whole check. It answers `undefined` when neither side is an id (the structural diff applies), an empty list when the ids match, and one message when they differ. Both the scalarized leaf route and the read-driven route call it, so a from() that returns the wrong constant fails on either.

### `packages/tools/src/grammar-internals.ts::FactoryEntry`

One entry of a factory map: the factory function of a kind, or, for a `constant`-shaped kind (a keyword or punctuation kind with a build entry), the value itself. The dispatch returns a constant entry as it is and calls every other.

### `packages/tools/src/validate/common.ts::tableSides`

A read node's sides from its trivia table (`sideOf`), as trivia data a built value can carry. A comment is hydrated (`hydrateTriviaEntry`), materialized through the slot readers, still holding its tree (`holdingTreeOf`) so a caller that keeps it as data can render its coordinate, and built by the caller's builder, so it is built from the same data, on either wire, as every other node the caller builds; an `ERROR` keeps its text, and a layout run keeps its whitespace member: a written entry with no whitespace renders on its owner's line, so the run is what keeps an own-line comment on its own line. `undefined` when every side is empty.

### `packages/tools/src/validate/common.ts::groupSides`

A read node's sides as the lanes build them: from its tree's table while it holds a tree (`tableSides`), else the trivia a detached copy carries, each entry resolved as a child. `writeSides` and `carryGroupTrivia` both take a node's sides from here.

### `packages/tools/src/validate/common.ts::writeSides`

A factory rebuilds a node from its config alone, and trivia is not config, so the lanes copy a read node's sides onto the value built from it. One `$update` of the built value writes its own sides and those of the leaves it holds (`placedLeafSides`), so a case with comments costs one edit and passes the public path a caller takes. A node read from a tree takes its sides from the tree's table (`tableSides`); a detached copy carries its sides as data, each entry resolved as a child: `rebuildChildren` takes them from the table, and the factory-source emitter seats them from the read. Each entry it builds goes on the `_built` list of the build it serves (`buildWithFactory`), so when a later entry is refused, the earlier ones are disposed with the node.

### `packages/tools/src/validate/common.ts::directFactoryValue`

```text
/**
 * The one positional value a `direct` / `forwarded` factory takes: the
 * kind's sole slot (the model's structural slot record, `factorySlots`),
 * else the first declared factory field, else the first child.
 */
```

### `packages/tools/src/validate/common.ts::isIdentifierShapedFieldKey`

```text
/**
 * Test whether a named-slot key is identifier-shaped and thus a valid factory
 * Config slot.
 *
 * @remarks
 * Promoted anonymous keyword / punctuation tokens use the token's raw text as
 * the storage key (e.g. `_,`, `_:`, `_(`). Factory Config types only declare
 * identifier-shaped slots; spreading punctuation keys pollutes the config
 * without ever being read by the factory.
 *
 * @param key - A raw key (without `_` prefix) from a named slot.
 * @returns `true` if the key matches `[a-zA-Z_]\w*` and should be included.
 */
```

### `packages/tools/src/validate/common.ts::slotOrigin`

```text
/** Read the validator-only `origin` fact off a slot's opaque metadata. The
 *  validator MAY branch on this (it's the deprecated-ish TS read path); the
 *  compiler may not — hence the explicit `readFacts` seam. */
```

### `packages/tools/src/validate/common.ts::getChildFactoryArgs`

```text
/**
 * Resolve the spread-shape factory's single rest-param slot from
 * `nodeToConfig`'s output. `nodeToConfig` only writes the literal
 * `children` key for genuinely UNNAMED ($other-derived) slots — a
 * spread-shape kind whose sole field has a real grammar name (e.g.
 * python `module`'s `statement`) gets that slot's model name instead
 * (`slotKeyOf`).
 * Without `factoryFields`, such kinds always read `undefined` here and
 * the spread call silently invokes the factory with zero arguments.
 *
 * @param factoryFields - Declared factory field list per kind (from
 *   `_factoryFields`). Optional for backward compatibility with callers
 *   that only ever exercise the genuinely-unnamed `children` case.
 */
```

### `packages/tools/src/validate/common.ts::nodeToConfig`

#### body

```text
// $type may be numeric (TSKindId) or string (hidden/synthetic kind).
```

#### body

```text
// Named slots are stored as `_<name>` top-level keys
// directly on the UntypedNode object (de-hoisted storage). Fall back to the
// legacy `$fields` wrapper for backward compatibility with old fixtures.
```

#### body

```text
// Missing declared fields were recovered from surviving named children.
```

#### body

```text
// Assign by position: first N named children → first N declared fields.
```

#### body

```text
// Ambiguous-free anonymous-token fill completed above.
```

#### body

```text
// Residual scalar children on optional singular `children` slots are token
// baggage from the native read path, not structural children for the factory surface.
```

### `packages/tools/src/validate/common.ts::emitValidatorMetrics`

```text
// ---------------------------------------------------------------------------
// Metrics emission helper
// ---------------------------------------------------------------------------
```

```text
/**
 * Single shared call site for `dumpMetrics` so all four corpus validators
 * funnel through one definition (DRY: one source, one derivation). The
 * metrics accumulator is process-wide; each invocation writes the
 * cumulative state, so when vitest runs all four validators against all
 * three grammars in one process the final write contains every per-kind
 * entry observed in that run.
 *
 * Backend selection mirrors `buildReadHandle`: `SMTREE_BACKEND=native`
 * → `'native'`; anything else → `'ts'`. No-op when `SMTREE_METRICS=1`
 * is unset (the underlying `dumpMetrics` short-circuits).
 *
 * @see packages/common/src/metrics.ts for the accumulator + writer.
 */
```

### `packages/tools/src/validate/common.ts::dedupeMismatchesByContainment`

```text
// ---------------------------------------------------------------------------
// Mismatch dedup — ancestor-containment collapse
// ---------------------------------------------------------------------------
```

```text
/**
 * A failing node re-renders as part of every enclosing ancestor kind's own
 * independent round-trip test, so read-render-parse and factory-storage
 * each report the same defect once per ancestor kind — one bug becomes N
 * rows. Collapse to the innermost (root-cause) span per entry: drop a
 * mismatch when another mismatch for the same entry has a span strictly
 * contained within it.
 */
```

### `packages/tools/src/validate/common.ts::separatedListFactoryOptions`

A separated list factory's options bag, built from the list's kind-level separator facts, as `storedSlotValues` reads them: `_delimiter`, a bit flag (leading = 1, trailing = 2), and `_separator`, the chosen separator's kind id. An object node or a copy holds them under those keys; a record view gives its delimiter through its reader. A delimiter-bearing list is always its own separated list kind, so the kind-level keys are the only place these facts live. A read delimiter always passes through, `Delimiter.None` included: the factory's own default is the grammar's declared one, and it applies only when the caller says nothing.

### `packages/tools/src/validate/common.ts::FactoryDispatchArtifacts`

```text
// ---------------------------------------------------------------------------
// Factory-call dispatch — the ONE mapping from a factory's declared shape to
// its calling convention, shared by the factory-storage validator and
// the exercise tool.
// ---------------------------------------------------------------------------
```

### `packages/tools/src/validate/common.ts::buildFactoryNodeFromReference`

```text
/**
 * Dispatch `referenceData` through the factory call convention its declared
 * shape (`factoryShapes[kind]`) implies and return the built node. Throws
 * whatever the factory throws — callers own error recording. Returns `null`
 * when no factory is registered for `kind`.
 */
```

### `packages/tools/src/validate/trivia-placement.ts::module`

The trivia placement census behind `semmetree tool trivia-placement`. It reads, it never changes behaviour. The owner rule is never re-derived here: placement comes from the parsed tree's trivia table. For every extra in a source's tree-sitter parse, the census finds the table entry that holds it. It records the owner's kind and the position (`leading`, `trailing` or `inner`), or `lost` when no side holds the extra. The summary counts each position. The command exits non-zero when any extra is lost, and a test pins every corpus and probe extra of rust, typescript and python to a placement.

### `packages/tools/src/validate/trivia-placement.ts::descendants`

Every node of a tree-sitter tree in preorder, anonymous ones included: the order a descendant index counts, so the n-th node is the one the table's index n names.

### `packages/tools/src/validate/trivia-placement.ts::tablePlacements`

Where the table puts each extra, from every node's three sides (`triviaSide`). An extra the table holds as a coordinate is found by its span. A layout member (python's line continuation) is held as its text, with no span, so it is found by its text, taken in table order: the census counts placements, and two continuations with one text are interchangeable for it.

### `packages/tools/src/validate/trivia-placement.ts::parsedExtras`

The outermost extras of a tree-sitter tree, in document order. An extra's own children are part of its entry, never separate extras.

### `packages/tools/src/validate/trivia-placement.ts::placementReader`

One grammar's parser and native engine, paired so that each source is parsed once for its extras and once natively for its table. Spans and descendant indexes match across the two because both parse the same source with the same grammar.

### `packages/tools/src/validate/trivia-placement.ts::runTriviaPlacement`

The placement rows for one source text, for probes and tests.

### `packages/tools/src/validate/trivia-placement.ts::computeTriviaPlacementCensus`

The rows and summary for one grammar's whole corpus. Entries that parse with errors are skipped.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::fullForms`

Each kind's `fullForm` from the node model: the literal delimiters around its one text content.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::root`

The grammar's root kind as the node model records it; `undefined` when no model is loaded.

### `packages/tools/src/validate/read-render-parse.ts::validateReadRenderParse`

An optional run-local profile records the making of each entry's root (the parse, and the deep read when every level is walked), candidate reads, primary rendering and reparsing, plus ordered work and output fingerprints. Deep runs read the root to Infinity before enumeration. Arena runs retain node data in Rust, walk the generated record-cell schema natively, receive candidate coordinates and addresses, and render native candidates; object runs keep their detached candidate path. The shallow lane of an arena run renders the parsed view itself, which is what a user prints; a fixture capture keeps the copy. Enumeration and AST verification remain part of total validator runtime. Fixture capture explicitly exports a self-contained input only when requested.

Reads each corpus candidate, renders it, reparses the render inside its supertype wrapper and compares the reparsed node's AST with the source's. The reparsed node is found at the wrapper's splice offset (`findReparsedNodeAtOffset`), past the candidate's own leading trivia. A candidate that is the tree's root (its kind is the first parse's root node type) is compared against the reparsed tree's root node directly: the root's render carries its source flanks, and a leading whitespace flank is padding tree-sitter starts no node at, so no offset names it. Every other candidate keeps the offset lookup, so a non-root render that starts with whitespace still fails it as `kind not found at rendered offset`.

The shallow lane's candidate keeps its source position, so for a node with no comment the writer prints the node's source bytes. The shallow row of such a node shows that its kind's range is read right, that those bytes parse again inside the wrapper and that its slots can be read; it can't fail where the writer is wrong. The `factory-render-parse` rows don't cover that gap: they build every node under the candidate from its parsed parts, so the writer runs at every level with nothing from source. Neither writes a node from its template while its children are source and a list keeps the source's gaps.

A kind passes when any of its candidates round-trips, so a candidate that only renders badly is outweighed by one that renders well. A candidate that throws is not: an error while its input is read, rendered, measured (`leadingTriviaRenderedWidth`) or captured as a fixture (`selfContainedRenderInput`) is reported with its message and fails the entry whatever its kind's other candidates do, so a broken trivia view or line-gap query surfaces as a failure instead of one fewer fixture.

A read refused anywhere in an entry fails it the same way: a child whose hydration throws while the tree is walked for candidates, or while a candidate is materialized, reaches `onAccessorThrow`, and the entry's refusals are reported as `read:` errors. An entry whose refusal leaves it no candidate to test is a failure, not a `no-testable-kind` skip. The deep and shallow `read-render-parse` rows of `validate counts` therefore count every read refusal in the corpus.

### `packages/tools/src/validate/read-render-parse.ts::wrapRendered`

Rendered text inside its reparse host: the kind's own host (`wrapForReparse`), or, for a split kind that has none, the host of its placement's owner with the placement's source on either side, the offset moved past the prefix. `renderReparse` wraps through it, and the factory row's host check asks it with empty text, so a kind the row counts is one `renderReparse` can wrap.

### `packages/tools/src/validate/read-render-parse.ts::renderReparse`

The shared primary render, reparse and AST verification for read, factory and IR rows. An object input is projected without outer trivia before native render; a render callback supplies already-framed native candidate text without materializing a JS node. Only object inputs need the existing leading-trivia width probes. Output hashing and wrappers remain outside the narrow render timer, and source-node lookup and AST comparison remain outside the narrow parse timer. The returned outcome preserves exclusions, parse failures and structural differences.

### `packages/tools/src/validate/factory-storage.ts::validateFactoryStorage`

An optional profile records read-reference materialization, recursive round-trip construction, primary rendering and reparsing. The separate storage-check construction, candidate enumeration and AST/storage comparisons remain in total validator time. Raw and IR constructors currently produce object-backed built nodes for either parsed storage setting. A case builds its children bottom-up before its root; when the root's build refuses, the children built for the case are disposed (`disposeBuilt`), since no root holds them.

Builds a node through the factory surface (raw builders, or the `ir` binding) from each corpus candidate's read, then checks two things apart. Its storage is compared with the read's (`compareNodeStorage`): the `factory-storage` and `ir-storage` rows. The built node is rendered and reparsed through `renderReparse`, its AST compared with the source's: the `render` result, the `built-render-parse` row. The render runs whether or not storage matched, so a storage defect and a render defect never hide each other. Both builds are given the read tree, so every child is built through its own factory: the storage comparison reads nested content the factory built, never the read's own children, and a builder is never handed a `materialize` copy. A candidate rebuilds through its fold's display when its kind is under a fold, and only a candidate whose builder is no fold and has no factory is skipped: a fold with no builder fails the candidate, since its display is the one way to build its kinds. A factory that throws, the kind's own or a child's, fails the candidate: the error is recorded, the storage comparison has nothing to compare, and the render still runs.

Each candidate tested is one case of its kind, and `total` and `casesByKind` are read from that one count (`KindCases`). The render counts the built nodes it renders the same way, taking a case back out when the kind has no reparse host or the render is excluded.

A built node carries no source identity, so its render cannot fold back to source bytes or classify its layout from the source. A node that does carry one (`placeOf` on it or any node under it) is a render failure.

### `packages/tools/src/validate/built-render.ts::combineBuiltRender`

The `built-render-parse` row: the render results of the raw and the `ir` runs summed, each kind's cases added across them (`casesByKind`), each failure's kind labeled with its surface (`surfaceLabel`: `factory: <kind>`, `ir: <kind>`).

### `packages/tools/src/validate/built-render.ts::BuiltRenderRun`

A storage run's render result while the run goes on: the counts and failures of `BuiltRenderResult`, with its cases in a `KindCases`, from which `finishBuiltRender` reads `total` and `casesByKind`.

### `packages/tools/src/validate/built-render.ts::finishBuiltRender`

The `BuiltRenderResult` of a run: its counts and failures, with `total` and `casesByKind` read from its cases.

### `packages/tools/src/validate/built-render.ts::BuiltRenderResult::flagReordered`

The count of built renders that matched only where a kind's flags came in another order.

### `packages/tools/src/validate/built-render.ts::BuiltRenderResult::spellingNormalized`

The count of built renders that matched only after spelling normalization.

### `packages/tools/src/validate/uncovered-content.ts::computeUncoveredContentCensus`

The census of corpus nodes that hold text no child of theirs covers, read the way the native reader reads them (a deep `readNativeTree` over every validate corpus entry). A node counts when some descendant span intersects its own, and any non-whitespace bytes of its span lie outside every descendant span. Trivia attached anywhere inside counts as covering. Rows group by the kind the node reads as (`$displayType` when present, else `$type`), with the node and entry counts, every distinct uncovered text, and the grammar producers `hiddenProducers` names for the grammar symbol that parsed it.

Such text is carried by a token tree-sitter hides from the node API: an unnamed pattern, a hidden terminal rule, or a hidden external. A reader that captures text only on anonymous, error, or childless nodes loses it, so the target is zero rows.

### `packages/tools/src/validate/uncovered-content.ts::hiddenProducers`

For a grammar symbol, the hidden token producers its rule reaches without crossing a visible node boundary, read from `.smtree/src/grammar.json`. It follows symbols into hidden (`_`-prefixed) and inline rules, and stops at visible symbols and at alias contents. It reports each unnamed `PATTERN` or non-literal `TOKEN`/`IMMEDIATE_TOKEN`, each hidden rule whose definition is a terminal, and each hidden external. Results are cached per symbol.

### `packages/tools/src/validate/uncovered-content.ts::uncoveredRuns`

The trimmed, non-empty text runs of a node's span that no descendant span covers. Descendant spans are clipped to the node's span, so trivia just outside it covers nothing.

### `packages/tools/src/validate/uncovered-content.ts::run`

`semmetree tool uncovered-content`: prints the census per grammar (one line per kind, then each distinct uncovered text with its count), or the census as JSON with `--json`. Exits 1 when any grammar has an uncovered node.

### `packages/tools/src/validate/from.ts::structuralDiff`

Shallow comparison of a `from()` result against the factory's: `$type`, the slots the factory declares, the stored value of every `_<slot>` text slot on either side, and the count of named children. A text slot that differs, or that only one side holds, is a divergence; read metadata such as `$text` is not compared, because `from` on a node of its own kind returns the read node itself.

### `packages/tools/src/validate/from.ts::validateFrom`

A read leaf whose stored kind differs from the kind the corpus shows (an in-place leaf alias reads as the shared anonymous token) is validated by its text: `from(node.$text)` is compared with `factory(nodeToConfig(node))`, and `from(node)` must return the same object. Either the read identity is kept or the row is an error. The scalarized text and constant leaves, which have no node, keep comparing `from(text)` with `factory(text)` through the same closure.

An occurrence the read holds no node for is not a failure. The walk finds the first occurrence of each kind in the WASM tree, and when the native read has no node at its span, `unreadReason` names the model fact that explains it: inside an extra (`native-read-dropped-extra`, reported as trivia); under a parent the model stores as its text (`folded-into-parent-text`, a parent of `factoryShape` `text`, such as regex `zero_or_more` holding its `lazy` `?`); or a grammar symbol the model stores as its kind id (`read-as-unit-variant`, `isUnitModelType`, such as the `\-` a regex class reads as `bslash_dash`). An extra is reported as trivia. Any other kind is retried in later entries, so it is tested directly wherever some entry reads it as a node. A kind no entry reads as a node did not leave the grammar, it is stored inside its parent, so after the walk it is tested through the nearest ancestor of its first occurrence that the read holds, and that ancestor's result is credited to it; it counts toward the total like any tested kind. Each tested kind is one case, under its own name, and `total` and `casesByKind` are read from that one count (`KindCases`); a kind put back to be retried leaves it. An occurrence none of these explains stays an error.

The read and the loose builders belong to one engine storing nodes as objects, whatever storage the run reads, while the strict builders run on the run's storage: a loose builder is handed the read node itself, which an arena engine's builders refuse, and the strict builder is handed plain data materialized from it. So an arena run compares a loose build of object nodes with a strict build of records.

Each occurrence is compared by `validateAt`, which looks the node up by the kind it is read as and credits the pass or error to the kind being tested; the two differ only when an ancestor stands in.

The factory side's config comes from the read node's `materialize` copy, converted by `nodeToConfig` with the read tree and `hydrate`, so each child is built by its own factory and a builder is given nodes, never a materialized copy.

A display several storage kinds share is validated per storage kind (`occurrenceKind`, through `display-families.ts::physicalDisplayKind`): the corpus's kind set, the first occurrence and the ancestor walk name a node by its storage kind, and the native coordinate lookup names a native node the same way (`nativeKindName`). So each storage kind behind typescript's `string_fragment` or rust's `string_content` is checked against its own factory instead of the display's.

### `packages/tools/src/validate/common.ts::nodeToConfig`

A node's named slots are read through `storedSlotValues`: a record view's, or its copy's, through the kind's slot readers, an object node's from its `_`-prefixed keys. The same values decide whether a read leaf's interior is still unprojected.

#### interior projection

A read leaf that carries `$text`, whose shown kind has a token interior and whose stored slots do not yet hold it, is projected through `projectInterior`, the one projection the wrap and the coercer share, and read under the shown kind. A leaf already wrapped as its own kind has its slots and takes the unchanged path.

### `packages/tools/src/validate/common.ts::loadBuilders`

A grammar's strict builders by kind, read from its `factories/raw.ts` by the names the node model gives (`rawFactoryName`). A name the module doesn't export is an error that says which kind it belongs to, so a builder the generator lost fails the run instead of leaving its kind unchecked. A grammar without a node model is an error too (`requireNodeModel`), here and in `loadReparseHosts` and `loadDelimiterSpellings`: taken for empty, it would leave everything unchecked.

### `packages/tools/src/validate/common.ts::loadScopedBuilders`

The grammar's strict builders (`loadBuilders`), each run through the validators' native engine (`scopeBuilders`), so a composite that checks its content parses it back the way a user's build would. The engine is constructed with `verifyStructure: 'runtime'`, so every node a validator builds is checked against its kind's structure row. `loadIrSurface` scopes the ir entries the same way.

### `packages/tools/src/validate/common.ts::loadReparseHosts`

Reads the grammar's reparse hosts from its node model once; `wrapForReparse` reads it.

### `packages/tools/src/validate/factory-storage.ts::loadFactoryModuleForGrammar`

Loads everything factory storage validates against, or the one reason it could not: the raw factory map through `requireGrammarModule` (builders scoped to the existing engine), the validator-only calling conventions and slot metadata from the node model, factory identity from `loadStorageKindNameFromId`, the folds the node model records, and the viewed read (`readNodeOf`). A node whose display is a fold rebuilds through the display's builder, and a fold with no builder fails its row, where any other kind with none is skipped; a copy shown as its source is a fold though its display and storage names are one. Every artifact is required, so a missing module, a module without its declared exports, or a failing types or views module returns `importFailure`, which the validator reports as a failed run rather than an empty 0/0 pass.

### `packages/tools/src/validate/factory-storage.ts::buildFactoryUntypedNode`

Dispatches materialized reference data through the existing factory calling convention, using the walked source kind so alias-source factories preserve their declared identities. Slot metadata, field aliases and CST hints pass through to `buildFactoryNodeFromReference`. A missing factory returns null; a thrown factory records the kind, corpus entry and source in the errors list and returns null so comparison can be skipped.

### `packages/tools/src/validate/factory-storage.ts::ValidateFactoryStorageOptions`

Selects the raw factory or IR construction surface and an optional run-local profiler. Profiling observes the existing read, recursive build, primary render and reparse operations; it does not select a different validation workload.

### `packages/tools/src/validate/factory-storage.ts::storageValueOf`

One stored value of a node as the storage comparison reads it: `$text` through `nodeText`, since a built leaf holds its text as a function and a materialized read holds it as a string; any other key as the node holds it.

### `packages/tools/src/grammar-internals.ts::Hydrate`

The signature of `hydrate` over a grammar's views: a stored value as an accessor would return it, a coordinate read `depth` levels down through the given tree and viewed.

### `packages/tools/src/validate/common.ts::hydrateOf`

The `hydrate` of `readersOver` for a grammar, so a validator hydrates read data on the same path as the accessors.

### `packages/tools/src/validate/gap-census.ts::adjacentPairs`

Each item paired with the one after it, in order: the neighbouring list items whose gap the census measures, and the neighbouring field runs a separator sits between. Its items are objects, so a missing left neighbour is the only `undefined` it meets.

### `packages/tools/src/validate/common.ts::projectSeatedSlot`

Projects a seated slot's value into its parent's config by the seat's shape.
A `flatten` seat splices the group's own config keys into the parent's and
marks the config (`flattenedOf`): `true` for a config-shaped group, else the
group's call arguments, so a direct parent can pass the group's positional
value. A group present with none of its keys set (python's `c[::]` step
group, rust's `use ::*;` wildcard group) has no flattened spelling: it is
built through its own factory and passed under the seat's key, which the
seated surface accepts beside the flattened keys. An `elements` seat projects each element, and a `tuple` seat takes the
group's call arguments as the slot's value.

### `packages/tools/src/validate/reparse-derive.ts::deriveReparseHosts`

The reparse hosts a grammar's corpus supports beyond its declared ones, derived at validation time and never stored. A kind is hostable when a parent kind whose slots admit it (through hidden wrapper kinds and supertypes) is hostable. Admission compares kind ids: each model kind in a slot (or, for a list kind, among its element kinds) resolves to every symbol the generated `KIND_NAMES` table names with it, and a tree node is matched on its display symbol at an alias envelope and its grammar symbol elsewhere, so a display alias such as `simple_pattern` meets the model's `_simple_pattern` and a name that owns several symbols (a keyword and the alias of it) is not reduced to one. A list, alias or envelope kind holds its content as the node itself, so admission looks through it whether or not the corpus shows it elsewhere; a hidden supertype with no stamp is compared by its model name. The derivation's host lookups pass the adopted variant kinds and the kind itself as target, so a gated parent host serves the variants it gates. Its template is the parent's host with a corpus occurrence of the parent around the kind: the kind's span is replaced by the hole, and the kind's layout lead (the whitespace its text starts with, else the whitespace before its first child) stays in the template so a node that starts at a line break is hosted with that break and text-leaf kinds are not given padding. Samples are the kind's texts in the form a render has: shifted left by the indentation of the line the first character sat on, and left out when that shift is lossy (a continuation line indented less than the first, or a token spanning lines). Breadth first from the declared hosts: each round considers only parents hostable at the round's start, candidates order by shortest context then parent name, and the first template that verifies takes the kind. A template verifies when every distinct non-empty source text of the kind in the corpus (a zero-width instance has no text to place), placed in it, reparses without an error and yields at the hole a node of the kind that is structurally the source node (`astStructuralDiff` is clean), so a host that reads the source differently from its own parent — a raw string's content under an escape-parsing string, a keyword property name read as an identifier — never takes the kind. Declared hosts always win; a kind no verified template reaches stays hostless.

Corpus occurrences and their parents are also indexed under the canonical
model names of their grammar and display ids. Two physical parser symbols can
share a display alias while needing different hosts (Python's ordinary and
for-in-clause lambdas). Their storage-name buckets preserve that distinction. A
storage name the parser hides counts only where its display is shown by more
than one symbol, as TypeScript's import alias has its own copy of the dotted
name (`import x = a.b`) beside the value's and the type's: without a bucket the
copy would take another symbol's host and never be found in the reparse.
In every case
the existing exact grammar-id lookup and structural comparison still verify
every candidate host.

### `packages/tools/src/validate/common.ts::setDerivedReparseHosts`

Merges a grammar's derived hosts under its declared ones in the per-grammar host cache, so `wrapForReparse` sees one table in which declared entries override derived ones.

### `packages/tools/src/validate/read-render-parse.ts::hostlessReason`

Why a kind without a host is excluded from a rendering row: `hidden-kind` when the kind has no node of its own to reparse (it never appears among the grammar's named kinds), `no-reparse-wrapper` otherwise. The two are counted separately so a hidden kind is not mistaken for a missing host.

### `packages/tools/src/validate/read-render-parse.ts::findReparsedNodeAtOffset`

The reparsed node of a kind at the splice offset. The kind is a grammar id wherever the source node is known, since a named rule and the keyword token it wraps share a name and a range but not an id; a name stands in only where there is no source node. Lookups run in order: past the candidate's own leading trivia (mapped through the indentation the host added to the lines before it), at the splice offset itself (a list kind's leading trivia belongs to its first element), and last at a node of the kind that starts inside the whitespace run just before the hole and spans it (a block node starts at the line break before its first line). Each requires the kind.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::besideSourceKindIds`

The kind ids of the copies the node model marks `standsBesideSource`: copies shown as their source that stand beside it in every place that holds them. A node the parser reads by such a rule is a node of its source, as the engine's `decided_kind` has it, so `read-render-parse.ts::readIdentityOf` gives it its display id. Rust's brace macro that ends a statement is one: built and printed alone, it is read back by the source's rule.

### `packages/tools/src/validate/read-render-parse.ts::readIdentityOf`

The id a parsed node reads as: its display id where the model's relaxation table says the node is a relaxed keyword or is shown as an alias of the word rule, where its display is a fold, or where its grammar kind is a copy that stands beside its source (`common.ts::LoadedNodeModel::besideSourceKindIds`), else its grammar id. Host derivation, the reparse lookup and the structural AST compare use it, so a relaxed keyword equals its target and two spellings of one name share a host.

### `packages/tools/src/validate/common.ts::relaxesOf`

The generated reader's relaxation predicate over the node model's `relaxes` table.

### `packages/tools/src/validate/common.ts::collectKinds`

Every named node's kind under `node`, `node` included, as `kindOf` names it (by default `nodeType`).

### `packages/tools/src/validate/common.ts::nodeType`

A node's kind as tree-sitter names it, its `type`: the kind `findFirst` and `collectKinds` use unless given another.

### `packages/tools/src/validate/common.ts::NODE_STORAGES`

The node storages a validation run can read trees as, each an engine `nodeStorage`: object nodes (`object`, the default) or record views (`arena`). `parseNodeStorage` checks a CLI value against it.

### `packages/tools/src/validate/common.ts::parseNodeStorage`

A `--node-storage` value as the node storage it names (`NODE_STORAGES`), refused when it names none. The CLI passes the raw value and calls this behind its lazy import of the tools, so the storages are listed once.

### `packages/tools/src/validate/common.ts::validationNodeStorage`

The node storage this process's validation engines read trees as. It is one setting per process, because the engines are cached per grammar (`loadNativeEngine`) and every validator loads them by grammar alone.

### `packages/tools/src/validate/common.ts::useValidationNodeStorage`

Sets the run's node storage (`validationNodeStorage`), which `createNativeEngine` passes to each engine as `nodeStorage`. It refuses a change once an engine has loaded, since a cached engine reads its trees one way. `runCountsCli` calls it from `--node-storage`, and hands the same value to each isolate worker.

### `packages/tools/src/validate/common.ts::ValidationRenderOptions`

The render options a validation run passes to its engines: the `render` block `createEngine` takes.

### `packages/tools/src/validate/common.ts::parseRenderOptions`

The `--render-options` text as render options. It refuses text that is not JSON or not an object; the engine checks the keys.

### `packages/tools/src/validate/common.ts::useValidationRenderOptions`

Sets the render options every validation engine of the run renders with (`createNativeEngine`, `createStrictNativeEngine`), so a run can prove that a setting leaves every count unchanged. Like `useValidationNodeStorage`, it refuses a change once an engine has loaded. `runCountsCli` calls it from `--render-options`, and hands the same value to each isolate worker.

### `packages/tools/src/validate/common.ts::materializeBuildInput`

A read tree as the plain data a validator hands to builders (`materialize`). Under arena storage, whose builders write records, the data holds the tree it was read from (`holdingTreeOf`), so an untouched child it passes to a builder still has its tree's token and its tree, and a built record links it rather than refusing it. Under object storage the data is `materialize`'s, unchanged.

### `packages/tools/src/validate/common.ts::validationStorage`

The run's node storage. `runCountsCli` records validation history only for object storage: the history compares runs of one wire, and a record-view run is checked against it through its report.

### `packages/tools/src/validate/common.ts::slotValuesOf`

A wrapped node's slot values, one `[storageKey, value]` entry per slot its kind has in the model (`slotAccessorOf`), each read by calling the accessor the model names for it (`storedSlotReader`) and never from the node's `_` storage. An object node and a record view expose the same accessors, so the same call reads a node on either wire. A built object node's accessor gives `[]` for a list whose wrapper is left out; such a slot, for which the node stores nothing, is `undefined` here, as a parsed node's stored read gives it. A list whose delimiter is chosen per instance (`KindSlots.delimiter`) adds its public `delimiter` value under `_delimiter` when it is a number.

A slot the node neither stores nor has a reader for gives no entry. A slot it stores but has no reader for is refused, naming the kind, the storage key and the accessor: the model and the generated node disagree. An accessor that throws gives no entry either, rather than a fall back to raw storage; the throw goes to stderr and to `onAccessorThrow` (`AccessorThrowRecord`), and `validateReadRenderParse` fails the entry on it.

### `packages/tools/src/validate/common.ts::materialize`

A wrapped tree as plain node data (`materializeValue`): each node's slot values, read through the accessors its kind's model slots name, under their storage keys. It reads the same on either wire. A validator's reference data, its factory configs and its render input all start from here.

The copy is a tool-internal render input, never builder input. It keeps its node's source stamp, so a builder would admit it as a node, but it has none of the node's accessors. A factory config is made from it by `nodeToConfig` with the read tree, which builds each child through its own factory.

### `packages/tools/src/validate/common.ts::materializeValue`

One value of `materialize`. An array maps entry by entry, and anything without a numeric `$type` passes through. A node keeps its non-`_` data keys: `$text` as `nodeText` gives it, and `$_layout` with its trivia entries materialized too. It drops its methods and the `_` keys its kind's model slots name, keeping as data a stored member the model has no slot for, and its slot values come from `slotValuesOf` instead, each through `slotValue`: materialized whole by default, or as `materializeShallow` maps them. A node that has a coordinate (`coordinateOf`) gives the copy its layout by value (`layoutOf`), beneath the layout the copy holds itself. That layout carries a list's separator, where its source writes another than the default (`slotSeparatorOf`), and whether the list ended with one (`trailing`), so a list that a printed builder source or a validator rebuilds from the copy has both.

### `packages/tools/src/validate/common.ts::wrappedNodesOfKind`

Every wrapped node of a kind under a root, with its byte span (`spanOf`), in `walkWrappedTree` order. A node's trivia entries (`sidesOf`: leading, trailing, inner) are searched when the node is visited, before its slot children, so a comment kind is found where the tree's trivia table puts it. A trivia entry is hydrated (`hydrateTriviaEntry`) and walked like any subtree. The walk goes through the slot readers, so it finds nodes the same way on either wire.

### `packages/tools/src/validate/common.ts::findWrappedNode`

The first wrapped node of a kind (`wrappedNodesOfKind`), at `span` when the caller passes one. The from validator passes its CST node's span in bytes (`sourceSpans(source).toSpan`), since a WASM node's indices count characters and a read span counts UTF-8 bytes; it passes none for the root. A span is a stamped read fact, so no text is compared. The node comes back as found, wrapped, so the caller reads it without reading the tree again.

### `packages/tools/src/validate/common.ts::WrappedCandidate`

A wrapped node a search found, with its byte span, or `undefined` for a node with none (a built node).

### `packages/tools/src/validate/common.ts::materializeShallow`

A wrapped node one level down: its own data as `materialize` gives it, with each node its slots hold as that node's coordinate (`coordinateOf`), holding its tree, so the render reads the child from the tree. This is the input read-render-parse's shallow lane renders: data whose children are coordinates, the shape a lazy caller sends. A child with no coordinate of its own (a built child, or an alias envelope's content, which shares its envelope's row) is materialized whole instead, since that coordinate would name its holder. The copy holds the root's tree (`holdingTreeOf`). It reads through the slot readers, so it gives the same data on either wire.

### `packages/tools/src/validate/common.ts::wrappedNodesOf`

Every node under a root that the slot readers reach, in `walkWrappedTree` order: the nodes a caller of the public surface holds, on either wire. The trivia profile and the node-shape script count and time these.

### `packages/tools/src/validate/common.ts::slotKeyOf`

The key a config holds a kind's slot under: the slot's model name, read from the factory slot metadata (`FactorySlotMeta.propertyName`), which the node-model reader derives once (`slotPropertyName`). The validators build every config through it and never camel-case or pluralize a slot name themselves. A slot with no metadata throws, naming the kind and slot, instead of falling back to a guessed key.

### `packages/tools/src/validate/common.ts::slotAccessorOf`

A kind's slots for the tools' walkers (`slotValuesOf`, and through it `materialize`, `walkWrappedTree`, the exercise walker's `collectChildren` and the gap census), keyed by the node's stamped kind id through `kindNameFromId` (`KindSlots`): each storage key to the accessor that reads it, from the loaded model (`LoadedNodeModel.slotAccessors`, built from `storageKeyOf` and `slotPropertyName`), and whether the kind is a list whose delimiter is chosen per instance (`LoadedNodeModel.listDefaults`). A walker reads every slot through its accessor, so object nodes and record views give the same values; a stored member the model has no slot for is data and is copied as it is. A kind the model does not have throws, naming the kind, and so does a slot the node stores but has no model-named reader for: the model and the generated node disagree. No walker derives an accessor name from a storage key. `loadSlotAccessorOf` builds it for a grammar from its model and `KIND_NAMES`.

### `packages/tools/src/validate/common.ts::slotNameOf`

A kind's slot, by its model slot name (the storage name a seat table or `factoryFields` lists), to the name a config builds it by and its accessor reads it by, from the loaded model (`LoadedNodeModel.slotAccessors`). The factory-source printer keys a seated slot (`wrapSeatedConfig`) and a trivia entry's content slot through it. A slot the model does not have throws, naming the kind and slot.

### `packages/tools/src/validate/common.ts::wrappedValues`

The values a node holds in its slots, each present one once, for a reader that goes through a node's sole wrapped child (`soleWrappedNode`, `readNodeText`), read through `storedSlotValues`. A built alias envelope holds its content only behind its `content` reader, and has no text or coordinate of its own to answer with, so its content is found this way.

### `packages/tools/src/validate/common.ts::storedSlotValues`

A node's slot values by storage key, the one reader the validator's view/copy split goes through. A record view, or a spread copy of one (it still carries the record's stamp, `recordOf`), stores nothing in data keys, so its values are read through its slot readers (`slotValuesOf`), its list's delimiter included. Any other node, an object node or a data copy, holds them under its `_`-prefixed storage keys. `nodeToConfig`, `wrappedValues` and `separatedListFactoryOptions` all read through it.

### `packages/tools/src/validate/common.ts::pathOf`

The slot path `resolveChild` names when it refuses a child: the steps `memberValueOpts` records in `NodeToConfigOpts._path`, or "the root" for the node `nodeToConfig` was called on.

### `packages/tools/src/validate/read-render-parse.ts::candidateData`

The candidate as its own source span has it. Its leading and trailing sides lie outside the span, where its parent renders them, so a candidate rendered alone leaves both out and keeps its inner side. The full-source lanes render those sides in place. A side the table gives a node can lie where a reparse of the node alone would take it inside (python's comment between `case …:` and its body's first statement is the body's leading side, which a reparsed block absorbs), so keeping it would compare an extra the source node never had. The candidate is an edit of its node (`markEdited`) holding its sides with both outer ones empty, so a parsed candidate renders from its storage rather than as its coordinate, which the render would frame with the sides its tree's table gives it, and a filled side (`$_layout.sides`) never restores them. A record, parsed or built, gives its candidate through `$trivia.with`, which returns the node with both outer sides empty and writes nothing to the record: `$update` would end the parsed view it was called on, and that view could not then be rendered. `renderReparse` applies it first, so the read-render-parse, factory and ir lanes prepare a candidate in one place. The render fixtures the validator captures take their input through it too, so a fixture's input renders to the output it records.

value. An `elements` seat projects each element, a `tuple` seat takes the
group's call arguments as the slot's value, and a `forwarded` seat assigns the
value under the slot key as an unseated slot's value is.

### `packages/tools/src/validate/read-render-parse.ts::loadRenderReparseContext`

Loads the existing grammar wrappers, parser, engine renderer, trivia and AST-comparison metadata for a validator run. Carries an optional run-local profile to the shared render/reparse operations; it does not select a different rendering path.

### `packages/tools/src/validate/read-render-parse.ts::ValidateReadRenderParseOptions`

Selects deep or shallow read validation, optional diagnostics and a run-local profiler. Deep runs explicitly read the root to Infinity before enumeration. Arena deep reads and renders stay native; an explicitly requested fixture callback separately exports a self-contained render input after validation.

### `packages/tools/src/validate/read-render-parse.ts::RenderReparseContext`

Run-local rendering, parser, wrapper and AST-comparison facts shared by read, factory and IR validators. An optional profiler observes primary render and reparse phases. The read validator may supply a native render callback to the shared operation; candidate projection and trivia-width probing apply to object inputs.

### `packages/tools/src/validate/read-render-parse.ts::leadingTriviaRenderedWidth`

The width a candidate's own leading trivia adds to its render, which a candidate render subtracts before it compares spans. A record view answers 0: it renders as its record, which a copy of it would not be, and the copy this measure makes would lose it. The reparse then looks for a record's node behind the comments its text starts with.

### `packages/tools/src/validate/stored-layout.ts::withTreeOf`

Parses a source with a grammar's native engine, hands the tree id to the caller, and disposes the tree after, so each corpus diagnostic (`storedLayoutOf`) reads one live tree per source and leaks none.

### `packages/tools/src/validate/stored-layout.ts::layoutWorkOf`

Reads, for a parsed node, the work its tree's layout reads have done so far: the items the sibling lookups visited, the levels and siblings the lookup cursors moved across, the moves trivia placement made down from its cursor's node, the nodes the depth moves walked, and the times a call was handed the tree, counted natively where the work is done. The growth gates compare these counts at two list lengths, so a quadratic path fails the same way on an idle machine and a loaded one; a timer only measured the machine.

### `packages/tools/src/validate/stored-layout.ts::storedLayoutOf`

How much of its layout the source stores apart from its read-time options, in the storage named (the validation lane's by default): an object tree answers through `storedLayout`, an arena read from its records through `arenaStoredLayout`. The count is the list slots that store a layout.

### `packages/tools/src/validate/stored-layout.ts::runStoredLayout`

The stored-layout rows of a grammar's corpus: what every entry stores apart from its read-time options (`stored`, summed over `storedLayoutOf`), and the entries whose read was refused. The counts are small because a read's gaps come from the read-time options, the tree's inferred layer over the engine's: a source's own conventions are inferred once and store nothing per gap.

### `packages/tools/src/validate/stored-layout.ts::nativeBackendOf`

Loads an active grammar's raw native engine constructor and tree disposal capability for internal layout diagnostics and native-only hydration measurements. Refuses an inactive native backend; callers own the raw tree lifetimes.

### `packages/tools/src/validate/stored-layout.ts::LayoutRefusal`

A corpus entry whose stored layout the engine refused to measure, with the engine's message. `runStoredLayout` counts these as the `layoutStoredRefused` row instead of throwing, so one refused entry does not hide the rest of the corpus.

### `packages/tools/src/validate/stored-layout.ts::StoredLayoutResult`

What `runStoredLayout` returns for a grammar's corpus: `stored`, the layout every entry stores apart from its read-time options summed over the corpus (the `layoutStoredSlots` row), and `refused`, each `LayoutRefusal`.

### `packages/tools/src/validate/stored-layout.ts::withFreshEngine`

Runs one diagnostic call on a new native engine of a grammar's addon and disposes the engine after, whatever the call does. A read that leaves records in the engine's arena (`backerParity`, `arenaStoredLayout`) goes through it, so the records of one source never outlive its call.

### `packages/tools/src/validate/grammar-diagnostics-file.ts::readGrammarDiagnostics`

Reads `packages/<grammar>/.smtree/grammar-diagnostics.json` (written by codegen's `writeGrammarDiagnosticsJson`) as report entries. Every on-disk field is kept; `location` is added from `ownerKind` (and `.slotName` when present). A missing file reads as no entries, since a grammar may not have been generated yet. A file that exists but does not parse reads as one `grammar-diagnostics-read-error` entry naming the path, so a corrupt file is reported rather than counted as clean. The validation report (`writeMergedValidationReport`) and the regen status lines (`regenerateGrammars`) both read through it.

### `packages/tools/src/validate/grammar-diagnostics-file.ts::severitySummary`

One phrase counting diagnostics by severity, most severe first (`SEVERITY_ORDER`), skipping severities with none: `1 error, 2 info`, or `none`.

### `packages/tools/src/validate/grammar-diagnostics-file.ts::SEVERITY_ORDER`

Severities from most to least severe: `fail`, `error`, `warning`, `info`. The order `severitySummary` lists counts in.

### `packages/tools/src/validate/grammar-diagnostics-file.ts::grammarDiagnosticsPath`

The path of a grammar's `.smtree/grammar-diagnostics.json`, the one file `readGrammarDiagnostics` reads. A caller that must tell a grammar with nothing to report from one whose file was never written checks that the file exists here, since the reader returns no entries for both.

### `packages/tools/src/validate/display-families.ts::DisplayFamilies`

The serialized node model's `displayUnions`: each display name with the storage rules tree-sitter shows under it (`DisplayUnionMember`).

### `packages/tools/src/validate/display-families.ts::sharedDisplayStorageKinds`

The storage kinds that share `display`: the non-literal members of its family when there are two or more, else `display` alone. Rust's `string_content` is shared by `raw_string_literal_content` and `string_content`; a family with one storage rule, or whose other members are literal tokens, keeps its display identity.

### `packages/tools/src/validate/display-families.ts::physicalDisplayKind`

The kind a node counts as: `storage` when it is one of the storage kinds sharing `display` (`sharedDisplayStorageKinds`), else `display`. A storage name outside the family keeps the display rather than crediting a member.

### `packages/tools/src/validate/display-families.ts::sharedDisplayEntries`

Node-types entries with each shared display's entry repeated once per storage kind (`sharedDisplayStorageKinds`), named for that kind. Template coverage walks these, so each storage kind's own template is checked against the display's node-types entry.

### `packages/tools/src/validate/parity-fixtures.ts::keysInOrder`

The `JSON.stringify` replacer behind the fixture files (`serializeFixtures`, `serializeLeftOut`): every object is written with its keys sorted, and arrays keep their order. A fixture's input is materialized read data whose key order follows how the walk visited the node, so without sorting a change to the walk would rewrite every fixture file without changing any fixture.

### `packages/tools/src/validate/roundtrip-profile.ts::PhaseMeasurement`

Accumulated milliseconds, invocation count and thrown invocation count for one instrumented operation. Refusals remain part of the observation and propagate unchanged.

### `packages/tools/src/validate/roundtrip-profile.ts::RoundtripProfile`

An optional per-validator-run collector for read materialization, recursive construction, primary render and reparse durations. Separately fingerprints ordered candidate identities and rendered text. It does not change validation results or install a global observer; a caller finishes it once after the run. In `read-render-parse`, `read` is one measurement per corpus entry of making the root the run reads: the parse in either storage, and the deep read when the lane walks every level.

### `packages/tools/src/validate/roundtrip-profile.ts::RoundtripProfile::measure`

Times one synchronous operation, preserving its return identity and propagating its original exception. The finally path records elapsed time for successful and throwing calls alike. An injectable clock permits deterministic accounting tests.

### `packages/tools/src/validate/roundtrip-profile.ts::RoundtripProfile::candidate`

Adds an ordered candidate identity from entry name, source digest, canonical kind and byte span. Source digests are cached within the run rather than rehashing a corpus entry for every candidate; equal display names with different source content remain distinct.

### `packages/tools/src/validate/roundtrip-profile.ts::RoundtripProfile::output`

Fingerprints primary rendered outputs in order, including their source and target kind, records UTF-8 byte and output counts, and lists each output as its candidate and digest (`listed`), so a caller can name the renders that differ between two runs. Hashing occurs outside the render-phase timer.

### `packages/tools/src/validate/roundtrip-profile.ts::RoundtripProfile::finish`

Finalizes candidate and output digests and returns them with phase measurements. Called once per run, outside the validator and operation timers.

### `packages/tools/src/validate/roundtrip-profile.ts::measureRoundtrip`

Runs an operation through the optional collector, or directly when profiling is absent. The same action executes once in either case, so optional instrumentation preserves behavior.

### `packages/tools/src/validate/kind-cases.ts::KindCases`

A validator's case counter, per kind. `add` counts a case (or several) of a kind, `remove` takes one back and throws when none is counted, and `total` and `byKind` read the same counts, so a result's `total` and its `casesByKind` cannot disagree. `byKind` sorts by kind and leaves out a kind whose last case was taken back.

### `packages/tools/src/validate/kind-cases.ts::CasesByKind`

Cases counted per kind, as a validator result and the baseline record them.

### `packages/tools/src/validate/leaf-text.ts::LeafTexts`

The leaf texts of a tree, counted by kind and text: each key is a node's kind name and the text it holds, each value how many such leaves the tree has.

### `packages/tools/src/validate/leaf-text.ts::leafTextsOf`

Counts the leaf texts under a root, the read tree and a rebuilt tree alike: it visits every node through its stored slot values and counts each leaf under the kind name `kindNameFromId` gives its `$type`.

### `packages/tools/src/validate/leaf-text.ts::leafTextDiff`

Compares a read tree's leaf texts with a rebuilt tree's and names the first kind (in name order) whose texts differ, with the texts the read tree holds and the rebuilt one lacks and the texts the rebuilt one holds and the read lacks, or `null` when they agree. A rebuild that loses or adds text under any kind fails; a rebuild that keeps every leaf passes even if it reorders them.

### `packages/tools/src/validate/surface-label.ts::surfaceLabel`

A failure's kind labeled with the surface whose run produced it, `<surface>: <kind>` (`factory: block`, `ir: block`). `combineBuiltRender` labels every built-render failure this way, so the built-render-parse row's `failingKinds` and the validation report name the surface; `kindOfLabel` reads the kind back.

### `packages/tools/src/validate/surface-label.ts::kindOfLabel`

The kind a `surfaceLabel` names, or the entry itself when it carries no surface. A kind name holds no `': '`, so an unlabeled kind reads back unchanged. The baseline check reads the built-render-parse row's failing kinds through it, to compare them with the grammar's `kinds`.

### `packages/tools/src/validate/glossary-keys.ts::GLOSSARY_TREES`

The five source trees the glossary covers, as paths from the repo root. The tool reads only these trees, and a key naming a file outside them is `out-of-scope-file`.

### `packages/tools/src/validate/glossary-keys.ts::GLOSSARY_DIR`

The directory of glossary documents, relative to the repo root. Every `.md` file in it except `README.md` is read for headings.

### `packages/tools/src/validate/glossary-keys.ts::UNDOCUMENTED_DEPTH`

How deep the undocumented count reaches: exported top-level declarations and their direct members, depth two. Nested properties below that are valid keys but are not counted as undocumented.

### `packages/tools/src/validate/glossary-keys.ts::DEFAULT_CEILINGS`

The checked-in ceilings file, relative to the repo root: one ceiling per broken class and one for the undocumented count. A run fails when a count exceeds its ceiling. `--update` only lowers a ceiling and creates the file when it is absent.

### `packages/tools/src/validate/glossary-keys.ts::VALID_CLASSES`

The valid key classes the tool accepts: `ok-bare-unique` (a bare name declared once in the file), `ok-owner-qualified` (a full path matching one declaration) and `ok-module` (a file-level `::module` key).

### `packages/tools/src/validate/glossary-keys.ts::BROKEN_CLASSES`

The broken key classes the tool counts: `ambiguous`, `no-declaration`, `wrong-owner`, `dot-separated`, `placeholder`, `out-of-scope-file` and `file-missing`. Each has a ceiling in the ceilings file.

### `packages/tools/src/validate/glossary-keys.ts::COUNT_NAMES`

The names a run reports counts under, in order: each broken class, then `undocumented`. The ceilings file has one entry per name.

### `packages/tools/src/validate/glossary-keys.ts::ValidClass`

The union of the valid key classes, taken from `VALID_CLASSES`.

### `packages/tools/src/validate/glossary-keys.ts::BrokenClass`

The union of the broken key classes, taken from `BROKEN_CLASSES`.

### `packages/tools/src/validate/glossary-keys.ts::KeyClass`

Any key class: a valid class or a broken one.

### `packages/tools/src/validate/glossary-keys.ts::CountName`

A name a count is reported under: a broken class, or `undocumented`.

### `packages/tools/src/validate/glossary-keys.ts::Declaration`

One declaration the compiler enumerates in a source file: its path within the file (owner names, then the member name), whether it is exported, and whether it is a static member. A static and an instance member of one name are two declarations.

### `packages/tools/src/validate/glossary-keys.ts::GlossaryKey`

One heading key read from a glossary document: the key text and where the heading is (document and line).

### `packages/tools/src/validate/glossary-keys.ts::ClassifiedKey`

A glossary key with its class, and the declaration it resolves to when it resolves to one.

### `packages/tools/src/validate/glossary-keys.ts::Classification`

The result of classifying one key: its class, and the resolved declaration path when the key resolves to exactly one declaration.

### `packages/tools/src/validate/glossary-keys.ts::Measurement`

A full run's result: every classified key, the count per name (each broken class, and undocumented), and the undocumented declarations themselves.

### `packages/tools/src/validate/glossary-keys.ts::Ceilings`

The ceilings file's content: an optional ceiling per count name. A missing ceiling is not checked.

### `packages/tools/src/validate/glossary-keys.ts::Regression`

One count that exceeds its ceiling: the name, the count, and the ceiling it breaks.

### `packages/tools/src/validate/glossary-keys.ts::GlossaryKeysOptions`

The options a run takes: `update` lowers the ceilings file, `table` and `json` choose the output form, `undocumented` lists the undocumented declarations, `ceilings` names another ceilings file, and `root` names the repo root.

### `packages/tools/src/validate/glossary-keys.ts::enumerateDeclarations`

Lists the declarations one source file contains, walked over the syntax tree of a program the checker belongs to. Top-level declarations, class and interface members, enum members, const-object and type-literal properties, and namespace members are enumerated at any depth, each with an export flag. Bound names in destructuring exports and dotted namespaces are walked. Private members are skipped, protected members are kept, and a static and an instance member of one name stay two declarations. A const object is followed only through `as const`, `satisfies` and parentheses. A property of a named const object, at any depth, is left out when its contextual type declares that name: an interface or type-literal member, or a key of a mapped type over `keyof` a declared type. The checker resolves such a property to that declaration, which is dropped only when the enumeration counts that declaring node as undocumented-eligible (exported, depth ≤ 2); otherwise the literal's property stays counted. The walk runs twice per tree: first the declaring nodes, then the literals against them, so a literal never decides from its own copy. Each nested property is decided on its own, against its own contextual type. An index signature declares no name, so its properties still count, and so do properties whose contextual type has no declaration.

### `packages/tools/src/validate/glossary-keys.ts::inGlossaryTrees`

True when a file is a TypeScript source under one of the glossary trees. A key naming any other file is `out-of-scope-file`.

### `packages/tools/src/validate/glossary-keys.ts::enumerateTrees`

Enumerates the declarations of every source file under the glossary trees, keyed by repo-relative path. The files are read through one type-checker program over all of them, so a contextual type declared in another file is seen. Test files and files whose first line is the auto-generated banner are skipped: they carry no authored declarations.

### `packages/tools/src/validate/glossary-keys.ts::readKeys`

Reads every `### \`file::key\`` heading from the glossary documents, with its location. A fence is skipped until a closing marker with nothing after it, so a `ts` line inside a fence does not end the fence early and hide a real heading after it.

### `packages/tools/src/validate/glossary-keys.ts::classifyKey`

Classifies one heading key against the enumerated declarations, in order: a file outside the glossary trees is `out-of-scope-file`; a missing file is `file-missing`; a `::module` key is `ok-module` once its file exists; a bare name declared once resolves; a qualified key resolves only when its full path matches exactly one declaration; a dot-separated qualifier is `dot-separated`; `<unknown>` is `placeholder`.

### `packages/tools/src/validate/glossary-keys.ts::measure`

Runs the whole measurement for one repo root: enumerates the declarations, classifies every heading key, and counts each broken class and the undocumented declarations, which are the exported declarations at depth two that no key resolves to.

### `packages/tools/src/validate/glossary-keys.ts::compareWithCeilings`

Lists every count that exceeds its ceiling. A count with no ceiling is not checked.

### `packages/tools/src/validate/glossary-keys.ts::loweredCeilings`

The ceilings an `--update` run writes: each count's ceiling lowered to the current count when the count is below it, and never raised. A name with no ceiling takes the current count.

### `packages/tools/src/validate/glossary-keys.ts::run`

The `semmetree tool glossary-keys` entry point. It measures the repo, reads the ceilings file, and prints the result in the requested form. With `update`, it writes the lowered ceilings and creates the file when absent. Otherwise it fails when any count exceeds its ceiling, or when a ceiling is not a non-negative integer, which is refused rather than compared as NaN.

### `packages/tools/src/validate/glossary-keys.ts::enumerateSource`

Lists the declarations of one in-memory TypeScript source, through a one-file program and its type checker, for tests that enumerate a snippet rather than a tree. Contextual types declared in other files are not seen; a snippet's own interfaces are.

### `packages/tools/src/validate/glossary-keys.ts::isUndocumentedEligible`

The one definition of a declaration the ratchet counts as undocumented-eligible: exported, and at most UNDOCUMENTED_DEPTH names deep. The declaring-node set and the undocumented count both use it.

### `packages/tools/src/validate/glossary-keys.ts::isContextuallyDeclared`

True when a literal's property name is declared by its contextual type through a declaring node the enumeration counts, and that node lies outside the literal. Such a property duplicates the declaration, so the enumeration leaves it out.

### `packages/tools/src/validate/glossary-keys.ts::FileDeclarations`

One file's enumeration: its declarations, and the declaring nodes the enumeration counts as undocumented-eligible. Internal to the enumerator.

### `packages/tools/src/validate/glossary-keys.ts::SourceEntry`

One source file of a checker program, keyed by its repo-relative path, as enumerateProgram takes it.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::forwardsArguments`

The kinds whose factory forwards its arguments, as loaded from the node model.

### `packages/tools/src/validate/common.ts::ReadNodeLike::$_layout`

The layout of a node read for validation.

### `packages/tools/src/validate/common.ts::ReadNodeLike::$text`

The node's text, or a thunk that produces it.

### `packages/tools/src/validate/common.ts::TypedNode`

A node with a kind id and its slots.

### `packages/tools/src/validate/common.ts::TypedNode::$type`

The node's kind id.

### `packages/tools/src/validate/common.ts::findSpanNode`

The node that covers a given span.

### `packages/tools/src/validate/factory-storage.ts::FactoryStorageResult`

The result of the factory-storage check.

### `packages/tools/src/validate/factory-storage.ts::FactoryArtifacts`

Everything factory storage validates one grammar against, as `loadFactoryModuleForGrammar` loads it: the raw factory map, the node model's calling conventions and slot metadata (shapes, field aliases, fields, slots, derived slots), the parser's kind name for each kind id, the name a node of each kind id rebuilds through (the display, for a kind under a fold), the folds the node model records, and the wrapped read.

### `packages/tools/src/validate/factory-storage.ts::carriesSource`

Whether a built tree still holds something of a parsed tree: a value that holds a tree token (`treeTokenOf`), which keeps a parsed tree alive, or a coordinate (`coordinateOf`), a position to be looked up in one, at the top or anywhere in its slots and its layout. `validateFactoryStorage` fails a case whose built tree holds either (`built node carries source identity`) before it renders it, so what it renders is only what the builders made.

### `packages/tools/src/validate/from.ts::FromValidationError`

An error the from-check reports.

### `packages/tools/src/validate/from.ts::FromValidationResult`

The result of the from-check.

### `packages/tools/src/validate/read-render-parse.ts::AstTolerance`

How far a read-render-parse AST may differ and still count as a match.

### `packages/tools/src/validate/read-render-parse.ts::Placement`

Where a fixture is placed in the render.

### `packages/tools/src/validate/read-render-parse.ts::ReadRenderParseFailure`

A failure of the read-render-parse check.

### `packages/tools/src/validate/read-render-parse.ts::ReadRenderParseResult`

The result of the read-render-parse check.

### `packages/tools/src/validate/read-render-parse.ts::RenderFixture`

A fixture the render check reads.

### `packages/tools/src/validate/read-render-parse.ts::RenderReparseContext`

The context in which a render is reparsed.

### `packages/tools/src/validate/read-render-parse.ts::ownRenderTolerance`

The tolerance the comparison of a node's own render carries: delimiter spellings and the own-side extras, and no flags. A tree's own render keeps its source's modifier order, so a swap in untouched code fails.

### `packages/tools/src/validate/read-render-parse.ts::FlagReorderedCandidate`

A read-render-parse candidate whose AST matched only where a kind's flags came in another order, with the reorders accepted.

### `packages/tools/src/validate/read-render-parse.ts::ReadRenderParseResult::foldedMismatches`

The candidates whose syntax tree did not match while another candidate of the same kind did. They are the reason such a candidate has no parity fixture: a fixture is recorded only for a candidate that matches, and a folded row is that candidate's trace. The fixture-side accounting therefore holds with no separate left-out count, so the folded count is the one ceiling that moves.

### `packages/tools/src/validate/read-render-parse.ts::ReadRenderParseResult::flagReordered`

The candidates that matched only after a flag reorder.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::flagReordered`

The count of portable round trips that matched only where a kind's flags came in another order.

### `packages/tools/src/validate/read-render-parse.ts::AstTolerance::delimiters`

The delimiter spellings the comparison reads, loaded per grammar.

### `packages/tools/src/validate/read-render-parse.ts::AstTolerance::flags`

The flag tokens the comparison reads, loaded per grammar. Where two nodes of one kind hold the same flags in another order and agree on everything else, the comparison passes and records the reorder in `reordered`; a changed set of flags, or a reorder of any other child, still mismatches.

### `packages/tools/src/validate/read-render-parse.ts::AstTolerance::reordered`

The flag reorders the comparison accepted, one note each.

### `packages/tools/src/validate/read-render-parse.ts::AstTolerance::normalized`

The spellings the comparison normalizes before it compares extras and trivia.

### `packages/tools/src/validate/read-render-parse.ts::AstTolerance::ownSideExtras`

The extras a candidate's own source spells on its own side, which the comparison tolerates.

### `packages/tools/src/validate/read-render-parse.ts::OwnRender`

A function that renders a candidate's own source text, which the reparse reads as the candidate spells it.

### `packages/tools/src/validate/read-render-parse.ts::ReadRenderParseResult::spellingNormalized`

The candidates whose render matched only after spelling normalization.

### `packages/tools/src/validate/read-render-parse.ts::SpellingNormalizedCandidate`

A candidate whose render differs from its input only in spelling: its entry and kind, the input and rendered text, and the spellings that normalize it.

### `packages/tools/src/validate/read-render-parse.ts::SpellingNormalizedCandidate::entry`

The entry the candidate belongs to.

### `packages/tools/src/validate/read-render-parse.ts::SpellingNormalizedCandidate::input`

The input text the candidate was read from.

### `packages/tools/src/validate/read-render-parse.ts::SpellingNormalizedCandidate::kind`

The kind of the candidate's node.

### `packages/tools/src/validate/read-render-parse.ts::SpellingNormalizedCandidate::rendered`

The text the candidate renders to.

### `packages/tools/src/validate/read-render-parse.ts::SpellingNormalizedCandidate::spellings`

The spellings that normalize the render to the input.

### `packages/tools/src/validate/read-render-parse.ts::reparseHostKind`

The kind a rendered node is reparsed as. A fold has no host of its own in the grammar, so a node of a fold is reparsed as the grammar kind its source was parsed as; any other node, or one with no source, as its own kind.

### `packages/tools/src/validate/read-render-parse.ts::AstTolerance::admitsOnlyWhitespace`

The kinds whose token admits only whitespace, loaded per grammar from the node model (`LoadedNodeModel::admitsOnlyWhitespace`). Two leaves of such a kind with different text compare equal, and the comparison records the pair in `normalized`. A built or rebuilt list writes its separator's one text and takes its gaps from options, so a blank line the lexer folded into the token (Go's `"\n\n"` terminator) is layout, not content. Only the read-render-parse and built-render-parse comparisons carry it.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::unitKinds`

The kinds that are units in the loaded node model.

### `packages/tools/src/validate/common.ts::IrSurface::unitKinds`

The kinds that are units in the IR surface.

### `packages/tools/src/validate/common.ts::isLeafKind`

Whether a kind is a leaf (has no child slots) in the model.

### `packages/tools/src/validate/display-families.ts::displayStorageKinds`

The storage kinds a display covers, across the families.

### `packages/tools/src/validate/common.ts::createStrictNativeEngine`

Creates the strict native engine for a grammar.

### `packages/tools/src/validate/common.ts::DelimiterFacet`

One delimiter facet as the validators read it: its role, the accessor that reads it, and its spellings when the delimiter has any for it.

### `packages/tools/src/validate/common.ts::DelimiterFacet::accessor`

The accessor that reads the facet from a node.

### `packages/tools/src/validate/common.ts::DelimiterFacet::role`

The facet's role (`DelimiterFacetRole`).

### `packages/tools/src/validate/common.ts::DelimiterFacet::spellings`

The facet's spellings, mapping each spelling to its member, when the delimiter has spellings for it.

### `packages/tools/src/validate/common.ts::DelimiterSpelling`

A delimiter's spelling record: its token interior and its facets by name.

### `packages/tools/src/validate/common.ts::DelimiterSpelling::facets`

The delimiter's facets, by name.

### `packages/tools/src/validate/common.ts::DelimiterSpelling::interior`

The token interior the delimiter reads.

### `packages/tools/src/validate/common.ts::loadDelimiterSpellings`

Loads each delimiter's spelling record for a grammar: its interior, and its facets with their spellings from the grammar's portable build table. A delimiter with no interior is left out.

### `packages/tools/src/validate/common.ts::FlagTokens`

The tokens a kind's flags are written as in a parse: the anonymous tokens by text and the named children by kind. They come from the values of the kind's boolean-storage slots in the node model, so no kind or token is listed by hand.

### `packages/tools/src/validate/common.ts::loadFlagTokens`

Loads each flag-holding kind's flag tokens for a grammar, from the loaded node model. The AST comparison reads them to accept the same flags of one kind in another order.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::flagTokens`

Each kind's flag tokens, from the loaded node model, by kind.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::delimiterFacets`

Each delimiter kind's facets, from the loaded node model, by kind and then facet name.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::delimiterTokens`

The kinds that are delimiter tokens, from the loaded node model.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::derivedSlots`

Each kind's derived slot names, from the loaded node model. A kind with none maps to an empty set.

### `packages/tools/src/validate/common.ts::sameSpelledMeaning`

Whether two texts carry the same spelled meaning under a delimiter spelling: they project to equal content facets, and each input facet agrees under its spellings.

### `packages/tools/src/validate/common.ts::storageEngineOf`

A grammar's engine of the named node storage, built with `createEngine`'s default options, for a check that reads one source through both storages side by side (`storage-parity`). It refuses a stale binary and a debug build as `loadNativeEngine` does, but it is not cached and takes neither validation's storage nor its `verifyStructure: 'runtime'`: a comparison of the storages is made on the engine a caller gets by default. The caller disposes it.

### `packages/tools/src/validate/common.ts::loadObjectEngine`

The cached engine of a grammar that stores nodes as objects, whatever storage the run reads, with the checks and render options of `loadNativeEngine`'s. The `from` check reads through it and runs its loose builders in it; `disposeNativeEngines` disposes it with the others.

### `packages/tools/src/validate/common.ts::loadAdoptingEngine`

The cached native engine the read-render-parse check uses. Its parses adopt each source's style as the engine's options (`adoptStyle`), so it is cached apart from `loadNativeEngine`'s engine, whose options the other validators rely on.

### `packages/tools/src/validate/common.ts::LoadedNodeModel::admitsOnlyWhitespace`

The kinds whose pattern leaf or line-break token the node model stamps `admitsOnlyWhitespace` (`compiler/model/line-endings.ts::admitsOnlyWhitespace`, from the rule tree-sitter sees). Empty when the grammar has no node model.

### `packages/tools/src/validate/common.ts::disposeBuilt`

Disposes a node the validator built, or does nothing for `null`, `undefined` or a value with no dispose. Disposing a child its built parent already holds does nothing more: the parent's own dispose released it. `buildWithFactory` disposes what it built for a refused call with it, and `validateFactoryStorage` disposes each case's roots and, when a case's build refuses, the children it built for that case.

### `packages/tools/src/validate/common.ts::placedLeafSides`

A leaf builder's result holds no trivia, so the rebuild gives a leaf its sides once its holder is built. This lists them: slot by slot and item by item, each item of the reference beside the one the built holder holds, the sides of the reference's leaf (`groupSides`) with the way to that leaf in a draft of the holder, an accessor and, in a list, an index. `writeSides` writes them. It descends into the children the holder's factory built from a config, by the decision `nodeToConfig` made (`seatProjects`), and stops at a child built by a call of its own, which wrote its own leaves. A reference item that is itself a literal (data whose leaves were rebuilt first, as `rebuildChildren` passes it) reads its sides from the reference the literal was built from (`leafSources`, which the text branch of `buildWithFactory` fills).

### `packages/tools/src/validate/common.ts::SidedDraft`

What the validator uses of a draft: the sides of its `$trivia`, which it reads and assigns.

### `packages/tools/src/validate/common.ts::BuiltSided`

A built value whose sides are written by an update. A node has `$update`, and the factory-source printer's `Printed` has one of its own, so `writeSides` and `carryGroupTrivia` serve both.

### `packages/tools/src/validate/common.ts::isTextKind`

Whether a value's kind builds through a text factory (`factoryShapes`), so its holder places it as a leaf: as a literal, an arena site view or an object-storage view alike.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripStage`

The stage a round-trip failure reached: read, build, render, reparse or ast.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripFailure`

A round-trip failure: the entry, the stage it reached, and its message.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripFailure::entry`

The corpus entry that failed.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripFailure::stage`

The stage the failure reached.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripFailure::message`

The failure message.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripFailure::rendered`

The rendered text at the failure, when there is one.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripCarried`

A corpus entry whose round trip carried something past the structure, with what it carried.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripCarried::entry`

The corpus entry.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripCarried::carries`

What the entry carried.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult`

The round-trip result for a grammar: the totals, the carried entries, and the errors and AST mismatches.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::total`

The number of entries, without the excluded ones.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::pass`

The number of entries that round-tripped.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::astMatchPass`

The number of entries whose syntax tree matched.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::carried`

The entries that carried something past the structure. The validation report has one row of code `portable-round-trip-carried`, at severity `info`, for each node an entry keeps, with its kind and, as the message, the reason. It holds the nodes a parse error keeps too, with the reason `error`.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::excluded`

The entries whose source doesn't parse cleanly, with the reason `parse-error`. They are read, so `erred` names the nodes kept for the error, but not built back: a broken source has no clean tree to compare. They aren't in `total`, and the report has them as one `portable-round-trip-excluded` row at severity `info`.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::errors`

The failures that stopped an entry. Each is a `portable-round-trip-error` row of the validation report, labelled with the entry and the step it stopped at.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::astMismatches`

The entries whose syntax tree did not match. Each is a `portable-round-trip-ast-mismatch` row of the validation report.

### `packages/tools/src/validate/portable-round-trip.ts::watchedTokens`

The tokens of a parse tree that a differing tree must keep, in order (see `runPortableRoundTrip`).

### `packages/tools/src/validate/portable-round-trip.ts::runPortableRoundTrip`

Runs the round trip over a grammar's corpus entries and returns the result. The portable surface parses what it builds back: under arena storage a built record holds only nodes of its own engine, and a structure can keep a node. A strict engine parses each entry too, for the source's errors and to hear why a node is kept, which a portable parse doesn't say.

An entry's tree matches when the reparsed render gives the same tree, or when a differing tree reads as an equal portable structure and has the same tokens in the same order; the second kind counts as spelling-normalized too. The tokens are the leaves of each parse tree with their exact text, a whitespace or line-break leaf included and a zero-width one not, without the grammar's unnamed `,` and `;` tokens and without the quote characters of a delimiter pair, which is a node's first and last token carrying the same quote; a prefix stays, and a quote that opens no pair, such as a rust lifetime's, stays. A token gained counts against the match as a lost one does, since a change of spelling such as rust's `crate` built as `pub(crate)` loses none. Comments are tokens, so a dropped or moved comment counts.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripArmless`

A corpus entry whose vocabulary path has no build arm: the entry, the kind it reads, and the path.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripArmless::entry`

The corpus entry.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripArmless::kind`

The kind the entry reads.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripArmless::path`

The vocabulary path with no build arm.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripCarry`

A carried fact of a round trip: the portable carry with the kind it belongs to.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripCarry::kind`

The kind the carried fact belongs to.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::armless`

The entries that have no build arm for a path.

### `packages/tools/src/validate/portable-round-trip.ts::PortableRoundTripResult::spellingNormalized`

The count of entries whose round trip matched only after spelling normalization.

### `packages/tools/src/portable/admission.ts::portableAdmission`

Runs the admission check over the given grammars, all binding grammars by default. It types each grammar's portable module, reads every view's yields, and compares the kinds each read site admits with the kinds its reads give. It returns the resulting `AdmissionReport`.

### `packages/tools/src/portable/admission.ts::generatedMap`

A grammar's portable map and exact sets as the generator writes them now, without writing them. The admission count and the test of raw reads compare the types with these, so neither passes on a map left over from an earlier generation.

### `packages/tools/src/portable/admission.ts::AdmissionReport`

The result of the admission check: the read sites counted, how many are role-armed, which admit an unknown kind, which admit a kind no read gives, and which own slots hold such a kind.

### `packages/tools/src/portable/admission.ts::AdmissionReport::untyped`

The read sites whose type admits an unknown kind, by site.

### `packages/tools/src/portable/admission.ts::formatAdmission`

Renders an admission report as the lines the command prints: the read-site summary, each over-admitting site, each unknown-admitting site, and each own slot with its excess kinds.

### `packages/tools/src/portable/admission.ts::PortableAdmissionOptions`

The options for the admission command: the grammars to check. Undefined checks every binding grammar.

### `packages/tools/src/portable/admission.ts::PortableAdmissionOptions::grammars`

The grammars to check.

### `packages/tools/src/portable/admission.ts::run`

The admission command: prints the formatted report and returns 0.

### `packages/tools/src/portable/admission.ts::AdmissionRaw`

One grammar's raw-node arms, by group. `kind` and `value` count the claimed kinds that a raw arm in the per-kind group or the per-value group admits, each kind once however many slots admit it. The admission ratchet gates these counts. `perSlot` counts the arms themselves, one per slot that admits a kind. A slot that reads a list through a container counts its items' arms, so lifting one list onto several holders raises `perSlot` but not the gated counts. The report keeps `perSlot`, and nothing gates it.

### `packages/tools/src/portable/feature-guard.ts::guardRows`

The rows where a grammar's bindings and its composition disagree: a path or slot the bindings hold from a feature the grammar doesn't compose, and one a composed feature owns that the bindings hold nowhere. Of the paths a fact gives (`path-facts.ts::pathFacts`) it asks for each value once, at any kind, and for each line for one path that this line gave, never for every pair of the two. A path that another line gave at the same kind doesn't answer for it: a method's `private` doesn't show that the line for its private name is held. A slot counts only at the paths that take it (`Vocabulary.slots`), so a refinement that declares an inherited slot `never`, as a raw pointer does a reference's `lifetime`, asks for no claim there, and the path above it still does. Nor does a slot on a path the grammar doesn't compose: accessor annotations give a `type` to a getter and to an auto-accessor, and python has only the getter. A path here means all of a kind's `gates`: a refinement of a kind the grammar doesn't compose asks for no claim either.

### `packages/tools/src/portable/feature-guard.ts::heldBy`

What a grammar's bindings hold: the paths they claim, and the slots they capture, route, imply by a modifier or read as a hole. A split count, the number of a list's items that sit in its first place, is held where the generated build table stamps one, since it is counted from the list's two routes and no capture names it.

### `packages/tools/src/portable/feature-guard.ts::UNHELD_SLOTS`

The slots of a composed feature that the guard doesn't require a grammar's bindings to hold, as `path.slot` keys. Every other slot a composed feature owns is a `composed-not-claimed` row when the bindings hold none of it.

### `packages/tools/src/validate/backer-parity.ts::backerParityOf`

Reads one source of a grammar through arena storage's two backers. A fresh engine's record check (`backerParity`) answers how many nodes the record backer answers apart from the tree backer, and the first. The one per-source read of the backer comparison: `computeBackerParity` sums it over a corpus's files, and `storage-parity` calls it on every validation corpus source of every grammar.

### `packages/tools/src/validate/storage-parity.ts::StorageCheck`

The five comparisons `storage-parity` makes, each a named output: `snapshots` (each source's root snapshot, error count and node sequence), `renders` (each node rendered untouched), `backerParity` (arena storage's record backer against its tree backer, node by node, by `backerParityOf`), `rebuilds` (each list rebuilt from its own items through its list slot's setter, then rendered) and `writeBacks` (each non-empty side written back with its own entries on a fresh parse, then rendered).

### `packages/tools/src/validate/storage-parity.ts::SourceFacts`

What one storage reads of one source for the checks that compare object storage with arena storage: the error count; the root snapshot; each node in walk order (the root, then `$query().$descendants`) with its kind name, its untouched render and, for a list, its rebuild; and each non-empty side of each node with its entry count, whether an entry is an ERROR, and its write-back. A value whose read throws is kept as `throws: ` and the first line of the message, so a throw in one storage is a difference like any other.

### `packages/tools/src/validate/storage-parity.ts::StorageDifference`

One fact of one source on which object storage and arena storage disagree: where it sits (the node's index in walk order, its kind, the side) and each storage's answer. On a write-back, `holdsError` is set when either storage's side holds an ERROR entry; the accepted differences key on it.

### `packages/tools/src/validate/storage-parity.ts::BackerDifference`

A source whose arena record backer answers a node apart from its tree backer, with the counts `backerParityOf` gives; or the first line of what that read threw.

### `packages/tools/src/validate/storage-parity.ts::Difference`

Any difference `storage-parity` reports, told apart by `check`: a `BackerDifference` for `backerParity`, a `StorageDifference` for the other four checks.

### `packages/tools/src/validate/storage-parity.ts::StorageParityReport`

`storage-parity`'s whole result for the grammars it read: how many of each check's units it compared (sources, nodes, the records' nodes, lists, sides), and every difference.

### `packages/tools/src/validate/storage-parity.ts::AcceptedDifference`

A known difference between the storages that the gate accepts: its shape (`matches`), its name, which says what differs, and a ceiling per grammar. A grammar it names no ceiling for has ceiling 0, so the same shape in another grammar fails.

### `packages/tools/src/validate/storage-parity.ts::AcceptedCount`

How many differences of one accepted shape one grammar has, against that grammar's ceiling for it.

### `packages/tools/src/validate/storage-parity.ts::StorageVerdict`

The gate's reading of a report: each accepted shape's count in each grammar against its ceiling, the differences no accepted shape matches, and whether the report passes.

### `packages/tools/src/validate/storage-parity.ts::StorageParityOptions`

The grammars to compare (none named: every stable grammar) and whether to print the report and its verdict as JSON.

### `packages/tools/src/validate/storage-parity.ts::ACCEPTED_DIFFERENCES`

The differences between the storages the gate accepts, each at the count measured where it occurs. It is empty: the two storages agree on every check, so any difference fails. A ceiling only falls: a count under its ceiling is reported so the ceiling can be lowered, and a count above it fails.

### `packages/tools/src/validate/storage-parity.ts::storageFactsOf`

Reads a source through one engine and collects its `SourceFacts`. A list is rebuilt through the one setter among its kind's query slots (`loadSlotAccessorOf`); a list kind with no such setter or with more than one throws, so a change to the model shows up instead of the list being skipped. Each side is written back on a fresh parse of the source, so no write-back reads another's result.

### `packages/tools/src/validate/storage-parity.ts::differencesOf`

Compares two storages' facts for one source and lists every disagreement: the error count, the snapshot's first differing path and the node count, then for each node in walk order its kind (a snapshot difference), its render and its rebuild, then each side present in either storage, keyed by node index and side name.

### `packages/tools/src/validate/storage-parity.ts::verdictOf`

Gives each difference to the first accepted shape it matches and counts them per grammar read, as `checkCodeCeilings` counts codes. It passes only when no difference is left unaccepted, no count is above its ceiling, at least one source was read and at least one layout run measured alike, so parity cannot pass on nothing.

### `packages/tools/src/validate/storage-parity.ts::run`

The `semmetree tool storage-parity` command. It compares the two storages on each grammar's validation corpus (`loadCorpusEntries`, what the paired runner's validation kind reads) and prints, for each check, how many of its units are apart, then each accepted count against its ceiling and each unaccepted difference with both storages' answers (or the report and its verdict as JSON). It exits 1 unless the verdict passes.

### `packages/tools/src/portable/misfits.ts::misfitsOf`

The places where a grammar map does not fit the vocabulary: each `fitsNoDefault` of `V.Fits<map>`, as `path.member`, sorted. A tsrs probe under the given tsconfig, with `noErrorTruncation`, assigns their union to `never`, so its one error lists every member, where an assertion of the map shows only the first. `sources` adds files beside the probe, for a map a test writes itself. Any other error in the program throws, listing each error's line, so a map that doesn't type-check never counts as fitting.

### `packages/tools/src/portable/misfits.ts::portableMisfits`

A grammar's misfits (`misfitsOf`) under its package tsconfig, read from its committed portable map without regenerating. The misfit ratchet (`packages/tools/tests/portable-misfit-ratchet.test.ts`) holds each count exactly at its ceiling in `portable-misfits.ceiling.json` beside it: a rise fails, and a fall asks for the ceiling to be lowered. Every grammar with a portable map has a ceiling.

### `packages/tools/src/portable/input-census.ts::readsByPath`

The structures the reads of a grammar's corpus hold, by path: every `$path` structure with no node in it, one for each shape a path reads in (which slots it has and what kind of value each holds), the shortest of each shape, shortest first. It is where the inputs of a census over build functions come from, so that they are inputs a caller could have.

### `packages/tools/src/portable/input-census.ts::functionsByPath`

The build functions of a portable engine by dotted path, families and their members alike.

### `packages/tools/src/portable/input-census.ts::inputCensus`

What a language's portable build functions build, compared with what their types take, over inputs made from the language's own corpus. The corpus is read node by node, and each path keeps its shortest read of each shape. A build function gets each of those reads, only its path, its path with a `$value` of each type, a bare value of each type in place of the structure, and the read again with one thing changed: a slot left out, a text, a number or a boolean in a slot, a list emptied, doubled or given for one value, and one value given as a list of none, one and two, a structure without its `$path`, the bare value of one that has it. A name in a read, or in a structure one or more levels down, is replaced by a reserved word, and so is the `$value` of a structure whose value is a text: with the first word the build refuses there and with every one it takes. Each path and slot is tried once in the read itself and once in every slot that holds a structure of that path, since a slot may build it as another kind, which refuses other words. A name, and any other leaf that has a builder, is also replaced by the node that builder returns. With `everyRead` it also gets one read of every path in every slot, and with `everyWord` every word at every such name. A read its function can't build is tried as it is and not changed, since every change would fail for the same reason.

The build judges by building. The type judges by one type-check of a file with a call per input: a call with an error is refused. An input that both take or both refuse is only counted; the others are `onlyType`, which would fail or write wrong code when run, and `onlyBuild`, which a caller could not write. A function no corpus source reads as (`unread`) is tried only with its path and the bare values.

### `packages/tools/src/portable/input-census.ts::InputCensus`

The census of one grammar: how many build functions it has, those with no read in the corpus, how many inputs both the type and the build take and refuse, and the rows only one of them takes.

### `packages/tools/src/portable/input-census.ts::InputRow`

One input that only one side takes: the path and slot it was changed at, what was changed, the input as source text, the other side's refusal, and what the build made of it (`outcome`): its refusal, or the text it built.

### `packages/tools/src/portable/input-census.ts::InputExceptions`

What `packages/tools/portable-input-exceptions.json` holds for a grammar: the differences between the type and the build by their reason, those found only with every read in every slot (`everyRead`) or every word at every name (`everyWord`), and the build functions no corpus source reads as. A difference names the path and slot, how the input differs, and what came out: the build's refusal, or the text it built. Another defect at the same place is so a new difference. The list can only shrink. A new difference is a type or a build to correct, and it goes on the list only when it can't be, with its reason.

### `packages/tools/src/portable/input-census.ts::inputExceptions`

The exceptions of every grammar with a portable build, read from their file.

### `packages/tools/src/portable/input-census.ts::censusChanges`

How a census differs from the exceptions listed for it, one line each: a difference that isn't listed, with its input and the refusal; a listed one that no longer shows; a build function that lost its reads or gained some. Empty when they agree. A difference counts once per path and slot, change and outcome, however many inputs show it, so a new corpus entry adds a line only where it shows something new. The exceptions found only with `everyRead` or `everyWord` are expected too when they are given.

### `packages/tools/src/portable/input-census.ts::PortableInputCensusOptions`

The census command's options: the grammars (every one with exceptions listed by default), whether to put every read in every slot or every word at every name, and whether to print every row as JSON.

### `packages/tools/src/portable/input-census.ts::run`

The census command: prints a line of counts per grammar and the changes against the exceptions, and returns 1 when there are any. With `everyRead` a grammar takes up to a minute and 2 GB, and `everyWord` doubles the inputs, which is why the test runs without them.

### `packages/tools/src/validate/encode-stack.ts::heightKinds`

The structs of `node.rs` with a field stamped `#[height]`, read with semmetree's rust engine. A file with none is refused.

### `packages/tools/src/validate/encode-stack.ts::codecBounds`

`RECURSION_LIMIT` and `ENCODE_STACK_BUDGET` as `codec.rs` declares them, read with semmetree's rust engine. A missing one is refused.
