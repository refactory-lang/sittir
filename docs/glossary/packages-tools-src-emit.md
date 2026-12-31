# `packages/codegen/src/packages/tools/src/emit` — Function Glossary

Per-function reference for `packages/codegen/src/packages/tools/src/emit/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---


### `packages/tools/src/emit/factory-source.ts::catalogEntriesOf`

```text
The generated-id catalog row shape the lookups in
`packages/codegen/src/compiler/generated-metadata.ts` read: `symbolName` is
the parser's own display name, `literalText` the token's literal text, and
`literalRule` the literal-rule flag — the same three fields
`collectGeneratedKindEntries` puts on `GeneratedKindEntry`. A row missing
`literalText` makes `findEntryForLiteralText` miss every anon-token lookup,
so this must mirror `KindEntryLike` exactly, not just `symbolName`/`anon`.
```

### `packages/tools/src/emit/factory-source.ts::mountArmPrinters`

Attaches a printer (`mountPrinter`) for every arm mount a host kind's seats declare, then recurses into the mounted kind's own arm seats, so a route composed across several hops (`public.scope.path`) has a printer at every step. This mirrors the `ir` surface, where each arm's child carries its own arms under it. The recursion is cut by a kind-keyed cycle guard only, with no depth cap.

### `packages/tools/src/emit/factory-source.ts::mountPrinter`

The printer for a form reached through a parent's mount route (`ir.<parent>.<mount>.strict(...)`, or deeper, `ir.<parent>.<mount>.<mount>.strict(...)`): each argument is printed as a seated config of the host kind (the kind whose seat declares the mount) when it is an object, and as a direct value otherwise. The printed node is the built kind: the parent the call returns, whatever depth the mount sits at. Arguments are printed only up to the last one that is defined, so a form whose optional slot the source left empty prints as `strict()` rather than `strict(undefined)` — the spelling the form's own surface admits.

### `packages/tools/src/emit/factory-source.ts::ModelFacts`

The stamped facts the printer reads on either surface (`PrintContext.facts`), all from `node-model.json5`
through `loadNodeModel`: `modelTypes` (which kinds are pattern leaves and
which are compounds), `subtypes` (to expand a slot's supertypes the way the
coercer's resolver tables are built), `slotDefaults` (the `arm.default`
kind per slot), `bareAccepts` (what each single-slot wrapper or list admits
bare, transitively), `forwardsTo`, `listDefaults` (the delimiter a list
stamps when none is given), `listElementKinds` (each list's element kinds,
for the elements the runtime resolves one by one) and `hoistedKinds`. `nested` is the caller's
choice for a nested compound: its builder call, or a config object.

The per-slot tables (`slotKinds`, `slotRequired`, `slotMultiple`, `slotDefaults`, `slotStorage`) are keyed by a slot's
model name (`slotPropertyName`): the key a printed config names it with, and the name its accessor reads it by, a repeated slot's plural included (`attributeItems`).

### `packages/tools/src/emit/factory-source.ts::rebuildValue`

One argument as the value expression that builds it: a printed node as its own
value plus trivia, a string as a literal, a kind id as its `kinds` member, and the blank
kind id (`blankKindId`, codegen's `BLANK_KIND_ID`) as `null`, the builder's
spelling of the blank arm. Arrays and plain objects are built element by element.

A text leaf's own trivia is left out, since its holder writes it (`leafWrites`). So a printed root that is a lone leaf has none, and rebuilds to its kind and text.

### `packages/tools/src/emit/factory-source.ts::PrintedFacts`

What a printed node was made from, kept beside its value so the slot it
lands in can spell it looser: a text leaf's `text`, a single-slot wrapper's
`inner` value (in its strict spelling, since a dropped wrapper hands it to
the parent's slot), a list's `elements` with the options bag it was given,
and a config-shaped node's `config` as a value.

### `packages/tools/src/emit/factory-source.ts::loosenAt`

Applies the loose rules to what a slot holds once the strict wrapping has
run: a `multiple` slot per element, since the runtime resolves each element
on its own. Without loose facts, or at a slot the model does not declare,
the value passes unchanged.

#### body

```text
// A repeated slot resolves each element on its own; a tuple seat's array
// is one argument list the envelope builder takes as given.
```

### `packages/tools/src/emit/factory-source.ts::loosenValue`

The loosest spelling of a printed node at a slot, in the order the runtime
resolves a value. A transparent envelope holding a text leaf is its bare text
when the envelope is the one the coercer would route that leaf through
(`envelopeReaching`) and the leaf is the sole match among the slot's text
candidates (`textCandidateKinds`). A single-slot wrapper is dropped when its inner value is
not admitted directly and exactly one arm of the slot admits it bare — and
that arm is the wrapper itself, or the runtime would build a different
wrapper. A list envelope with default options is its bare array when the
slot's one branch kind, or its declared default arm, is the envelope (or a
direct wrapper whose sole slot is the envelope, which the runtime unwraps
the same way). A text leaf is its bare string when the slot admits exactly
one pattern kind, or when the one branch kind (or default) that a string
can reach admits exactly one pattern kind at its content slot, or failing
that in its transitive bare-accept set (`leafReachedThrough`). A raw kind id
under a single-slot wrapper drops the wrapper when exactly one arm of the
slot accepts that kind and no enum sits on the slot, since the runtime hoists
an id the way it hoists a node (rule 5) but an enum on the slot would take
the id directly. A config-shaped node with a flat
`ir` key prints as its config object under `nested: 'configs'`: keyless when
the slot has one branch kind, keyed `kind: TSKindId.<Member>` otherwise. A
node carrying trivia keeps its call, since only a call takes `$trivia`.

#### one element

A list envelope with default options prints as its bare element when it holds exactly one element that prints as a call or text, and as the array otherwise. An element that prints as an object or an array keeps the array, since an object at a list slot is one element's config and an array is the elements. Each element is first hoisted out of its seat config (`hoistSeatElement`) and then loosened at the list's element kinds (`looseListElement`), so `[{ expression: ir.identifier("x") }]` prints as `"x"`.

A list it spells as bare items keeps its `elements` facts and its items as arguments, so an owner that forwards to the list prints those items as its own arguments in the loose spelling too, as the strict spelling does.

### `packages/tools/src/emit/factory-source.ts::leafKindsForText`

The leaf kinds among a slot's kinds that a bare string could become: the
pattern leaves whose anchored regex (`leafPatterns`, stamped from the model)
accepts the text, or, when no patterned leaf does, the leaves that carry no
pattern at all. `soleLeafKind` is the unique such kind, or nothing; the
printer spells a text bare only when that unique kind is the leaf the strict
spelling names, since the runtime resolves a string by the first pattern in
slot order and uniqueness is what makes first and only coincide.

### `packages/tools/src/emit/factory-source.ts::listElementKinds`

The kinds a list's elements resolve against on the loose surface, in the
runtime's order of preference: the kinds of the list's element seats
(`elementSeats`, the hidden transparent wrapper such as `_attributed_argument`)
when it has any, else the model's `elementKinds` for the list, either expanded
through the supertypes. A list carries no `slots` in the model, so this is
the element slot whose function the coercer puts each item through.

```text
/**
 * The loosest spelling of a printed node at a slot, by the loose contract's
 * slot-driven rules: a single-slot wrapper is dropped when exactly one arm
 * of the slot admits its inner value bare and that arm is the wrapper; a
 * list envelope is its bare array when the slot's one branch kind, or its
 * declared default, is the envelope; a text leaf is its bare string when the
 * slot admits one pattern kind; a config is its object when nested configs
 * are asked for. A node carrying trivia keeps its call, since only a call
 * can carry `$trivia`.
 */
```

### `packages/tools/src/emit/factory-source.ts::contentSlotKinds`

For a kind with exactly one required, non-multiple slot, that slot's kinds
expanded: the slot a bare value lands in when the kind's coercer takes the
value bare, and the slot the list coercer resolves elements against when the
kind is the list's transparent wrapper. Nothing for a kind with no such slot.

### `packages/tools/src/emit/factory-source.ts::leafReachedThrough`

The unique leaf a text becomes when routed through `target`: tested first
against `target`'s content slot (`contentSlotKinds`), which is where the
runtime resolves it, and only then against the transitive bare-accept set,
which can collide on leaves reachable deeper down (`field_identifier` under
an expression) that the content slot never offers. The order is what lets
`arguments: ["source"]` print where the transitive set alone said ambiguous.

### `packages/tools/src/emit/factory-source.ts::looseListElement`

One list element's loose spelling: loosened at the list's element kinds
(`listElementKinds`) and the list's `element` default arm, exactly as
`loosenAt` loosens a slot's value. Both list paths call it, the list's own
call when its options are not the default and the bare array a parent's slot
prints, so an element spells the same in either.

### `packages/tools/src/emit/factory-source.ts::listOptionsAreDefault`

Whether a list's options bag restates what the factory stamps on its own:
no separator, and either no delimiter or the list's `defaultDelimiter`. Such
a bag is dropped from the loose call, and the list may then print as a bare
array. A list with no trailing separator also restates a
`Delimiter.TrailingIfBroken` default: flat, the two render the same, and a
width that breaks the list should give it the separator.

### `packages/tools/src/emit/factory-source.ts::placeDirectArg`

A single-slot kind's argument in both spellings: the strict form is what the
argument is when the wrapper is dropped and it lands on the parent's slot,
where the parent's rules decide its spelling afresh; the loose form is its
spelling inside the wrapper's own call.

```text
/**
 * A single-slot kind's argument, spelled both ways: the strict form is what
 * the argument is when the wrapper is dropped and it lands on the PARENT's
 * slot, where the parent's rules decide its spelling afresh; the loose form
 * is its spelling inside the wrapper's own call.
 */
```

### `packages/tools/src/emit/factory-source.ts::printVerbatimText`

```text
Text held by a verbatim slot with no kind is printed as the bare string: a lexed kind's content slot
(`content: "x"`), never as an identifier leaf.
```

### `packages/tools/src/emit/dogfood-targets.ts::DOGFOOD_TARGETS`

The guide's dogfood rebuild targets: real source files rebuilt through the
factory-source emitter and written to `examples/`. Each row gives the grammar,
the repo-relative source file, the file stem, the export-name base, the
surfaces to print (`strict`, `loose`) and the committed render fixture under
`packages/tools/tests/emit/__fixtures__/`.

### `packages/tools/src/emit/dogfood-targets.ts::EMITTER_FIXTURE_TARGETS`

The emitter regression fixtures, in the same row shape as `DOGFOOD_TARGETS`:
small sources under `packages/tools/tests/emit/__fixtures__/` that pin what the
factory-source emitter prints for a shape the guide doesn't teach (keyword
openers, list-seat configs, trivia). They are written to
`packages/tools/tests/emit/__generated__/`, never to `examples/`.

### `packages/tools/src/emit/dogfood-targets.ts::RebuildSet`

One output directory of generated rebuilds: the directory, the root script
that type-checks its files, the ceiling of type errors per file, and the
targets written there.

### `packages/tools/src/emit/dogfood-targets.ts::REBUILD_SETS`

The two rebuild sets: `DOGFOOD_TARGETS` in `examples/` (type-checked by
`type-check:generated-examples`), and `EMITTER_FIXTURE_TARGETS` in
`packages/tools/tests/emit/__generated__/` (type-checked by
`type-check:emit-fixtures`). Each set's ceiling sits in its own directory.
Everything that iterates the rebuilds reads this table: `pnpm run gen:examples`
(`packages/tools/src/scripts/gen-examples.ts`), the freshness and ceiling test
(`generated-examples.test.ts`), which also holds each directory to exactly its
own rebuilds, and the render-bytes test (`dogfood-render-bytes.test.ts`). A new
target is one row in its set's table and nothing else.

A target may carry `renderOptions`, typed as its own grammar's render options
(`LanguageApis[G]['options']`): `DogfoodTarget` is a union keyed on `grammar`,
so a row's options are checked against the grammar it names. The render-bytes
test renders the rebuild through the grammar's engine with them, and compares against the fixture as a file snapshot, so
`vitest -u` rewrites it. The typescript `format.ts` target sets
`indent: '\t'` because its source is tab-indented, so its fixture shows the
render's real differences from the source rather than the indent unit.

### `packages/tools/src/emit/dogfood-targets.ts::DogfoodTargetOf`

One dogfood target of grammar `G`: its source, stem, export-name base, surfaces,
committed fixture and optional `renderOptions` of type `LanguageApis[G]['options']`.

### `packages/tools/src/emit/dogfood-targets.ts::DogfoodTarget`

`DogfoodTargetOf<G>` for every grammar in `LanguageApis`, as a union keyed on
`grammar`. Checking `target.grammar` narrows its `renderOptions` to that
grammar's options.

### `packages/tools/src/emit/dogfood-targets.ts::DogfoodRebuild`

A `DogfoodTarget` without its `surfaces`, plus the one `surface` it prints and
the derived `exportName` and `file`. It is distributed over the target union,
so each rebuild keeps its grammar's option type.

### `packages/tools/src/emit/dogfood-targets.ts::GENERATED_REBUILDS`

Every target of `REBUILD_SETS` expanded one row per surface, with the derived
export name (`rebuild<Name>Generated` for strict, `rebuild<Name>Loose` for
loose) and the derived file in its set's directory (`<dir>/<stem>.generated.ts`,
`<dir>/<stem>-loose.generated.ts`).
The spelling rule lives here alone; a consumer never rebuilds a name.

### `packages/tools/src/emit/dogfood-targets.ts::DogfoodRebuild::exportName`

The name the rebuilt factory is exported under in the generated file.

### `packages/tools/src/emit/dogfood-targets.ts::DogfoodRebuild::file`

The path of the generated file the rebuild target writes.

### `packages/tools/src/emit/dogfood-targets.ts::DogfoodRebuild::surface`

The dogfood surface the rebuild covers: `strict` or `loose`.

### `packages/tools/src/emit/factory-source.ts::hoistSeatElement`

A seated element whose config sets nothing but the seat's one required slot
is that slot's value: the list builder takes the value bare and seats it
itself, on the strict surface as on the loose one. The seat is the one the read marked on the config. An optional multiple slot
given an empty array counts as unset, since the read projection spells an
absent repeated slot as `[]` (`attributeItem: []` beside `expression`) and
the strict factory builds the same node without it.

```text
/**
 * A seated element whose config sets nothing but the seat's one required
 * slot is that slot's value: the list builder takes the value bare and seats
 * it itself, on the strict surface as on the loose one.
 */
```

### `packages/tools/src/emit/factory-source.ts::wrapSeatElement`

A seated element that stayed a plain config after `hoistSeatElement`: the seat's rules (`wrapTextLeaves`, and through it `loosenAt`) decide the spelling of its slots, the way a seated config inside a parent's config is already treated. The seat is the one the read marked on the config (`seatKindOf`); a config with no mark is left as it is.

On the loose surface the config also carries the seat's kind id as its `$type` tag (`$type: kinds.<Seat>`, built by `rebuildValue`; the tag is the one `$`-key `rebuildValue` keeps, `isTagEntry`) when the seat has a slot to hoist (`seatHoistedSlot`). Such a list's element slot takes the hoisted value bare beside the seat, so it has several candidate kinds, and a config there is dispatched by its tag. A seat with nothing to hoist is the element slot's only candidate, and its config stays untagged.

### `packages/tools/src/emit/factory-source.ts::isTagEntry`

Whether a config entry is a kind tag: the `$type` key holding a `Printed` tag. `rebuildValue` drops every other `$`-prefixed key of a plain object, since those are node metadata; the tag is the one that prints, and a real node's numeric `$type` never qualifies.

### `packages/tools/src/emit/factory-source.ts::seatHoistedSlot`

The one required slot of a seat kind, or nothing when it has none or several. It is the slot whose value a list takes bare (`hoistSeatElement`) and the fact that makes the seat share its element slot with that slot's kinds (`wrapSeatElement`), so both read it here.

### `packages/tools/src/emit/factory-source.ts::PrintContext::source`

```text
/** The source the read came from: the bytes a span addresses. */
```

### `packages/tools/src/emit/factory-source.ts::ModelFacts::kindIdOfName`

```text
/** A kind's parser id; an alias shares its target's, and the runtime admits by id. A kind's own name comes before another kind's display name: in Rust, `block` is the block, not the keyword token displayed as `block`. */
```

### `packages/tools/src/emit/factory-source.ts::Printed.$_trivia`

```text
/** Set by the construction funnel from the read node this was built from. */
```

### `packages/tools/src/emit/factory-source.ts::rawNodeValue`

#### body

```text
// A fixed-text leaf stores its kind id in place of its text.
```

### `packages/tools/src/emit/factory-source.ts::isListOptions`

```text
/**
 * A separated list's options bag, which its factory takes ahead of the
 * elements. It reaches the generic printer too: a tuple seat hands the
 * parent's slot the child's WHOLE argument list, so the bag arrives as the
 * first entry of an array rather than as a positional argument.
 */
```

### `packages/common/src/node-data.ts::triviaOf`

```text
/**
 * A node's attached comments as text. A trivia entry carries its text when the
 * reader captured one; otherwise its span addresses the bytes in `source`.
 */
```

### `packages/tools/src/emit/factory-source.ts::storesKindId`

```text
/**
 * A slot whose storage is `verbatim` holds text, never a kind id, so the
 * literal-text resolution chain does not apply to it: that chain answers
 * "which literal token spells this", and it falls back to the full name chain,
 * which matches any identifier that happens to share a rule's name (python's
 * `list` as a type annotation became `TSKindId.List`, rendering `[]`).
 */
```

### `packages/tools/src/emit/factory-source.ts::textLeafValue`

```text
/**
 * The text a slot value stands for when it is text: a bare string, or a read
 * leaf — a node with `$text`, no storage and no attached trivia — which the
 * reader hands over as itself, coordinate included. A leaf carrying trivia
 * keeps its node form so the trivia prints with it.
 */
```

### `packages/tools/src/emit/factory-source.ts::soleLeafKind`

```text
/**
 * The single leaf kind of a slot whose guard the text satisfies, if exactly
 * one does. A bare string resolves at runtime to the leaf kind whose pattern
 * it matches, so a leaf spells bare safely only when that kind is unique.
 */
```

### `packages/tools/src/emit/factory-source.ts::textCandidateKinds`

The kinds a bare string can name at a slot: the slot's kinds plus the text leaves each transparent envelope arm reaches (`textLeavesThrough`), the same set the coercer's `_resolveBareText` ranks.

### `packages/tools/src/emit/factory-source.ts::envelopeReaching`

The first slot kind that is a transparent envelope reaching `leaf`, or none when the slot admits the leaf directly: the envelope the coercer wraps a bare string of that leaf in.

### `packages/tools/src/emit/factory-source.ts::bareTextAdmitted`

```text
/**
 * Whether a read leaf's text prints bare at a slot: the slot admits exactly
 * one pattern kind, which is the kind the strict spelling would name too
 * (the first text leaf of the slot), so a bare string builds the same leaf.
 */
```

The pattern kinds counted are the slot's text candidates (`textCandidateKinds`), so a leaf a transparent envelope arm reaches counts as admitted.

### `packages/tools/src/emit/factory-source.ts::admitsDirectly`

```text
/**
 * Whether a slot admits a printed node as it is. The runtime's resolver
 * tables are keyed by parser id, so an alias (`_shorthand_property_identifier`
 * over `identifier`) admits the node its target would.
 */
```

### `packages/tools/src/emit/factory-source.ts::buildsUntypedNode`

```text
/**
 * Whether a kind's value is node data the coercer can route by its `$type`:
 * an enum or keyword leaf is stored as a bare kind id, which the runtime only
 * accepts where the slot itself admits the kind, never through a wrapper.
 */
```

### `packages/tools/src/emit/factory-source.ts::bareArrayItems`

```text
/**
 * The items a printed value stands for when it is a list envelope with
 * default options, directly or through a single-slot wrapper whose sole slot
 * is that list — the array the runtime builds the envelope from.
 */
```

### `packages/tools/src/emit/factory-source.ts::wrapSeatedConfig`

```text
/**
 * Text leaves inside a seated config belong to the group, not the parent: a
 * spliced or flattened-arm key and an element-seat object carry the child's
 * slot names. Wrap with the parent's slot map first so its own slots win,
 * then with each seat's kind for what the parent does not declare.
 */
```

#### body

```text
// A tuple seat carries the child's options bag as its first entry; one
// that restates the child's default says nothing the loose call needs.
```

A `forwarded` seat leaves the config as it is: the parent holds the group's
value under the slot key, so no key of the parent's belongs to the group.

#### body

```text
// A seated arm's config is the child's own: its keys are the child's
// slots, so the child's rules decide their loose spelling.
```

### `packages/tools/src/emit/factory-source.ts::PlacedArg::strict`

```text
/** The value as the strict surface spells it at the kind's sole slot. */
```

### `packages/tools/src/emit/factory-source.ts::PlacedArg::loose`

```text
/** The same value as the loose surface spells it there. */
```

### `packages/tools/src/emit/factory-source.ts::expandSlotKinds`

A slot's kinds as the loose surface sees them: supertypes expand to their subtypes and an alias kind to its content kinds, since an alias is never spelled at a slot — its content is.

### `packages/tools/src/emit/factory-source.ts::printingFactoryMap`

Each entry is a `PrintingEntry`: the printer, stamped with its kind's parser id (`kindId`, resolved once by `kindIdOf`). A hidden kind's entry is also registered under its public name, and carries the hidden kind's id there, the one the parser issues.

An alias kind's entry returns its argument unchanged, and the parent's builder wraps it. Content that is a kind id stays a printed kind id (`kinds.WildcardPattern`), so it isn't read as text and wrapped in a text leaf.

A `constant`-shaped kind, a keyword or punctuation kind with a build entry, prints as that entry (`build.passStatement`): the entry is the kind id, so there is no call to spell. A text-shaped keyword or punctuation kind (`PrintContext.keywordKinds`), one with no build entry, prints as its kind id (`kinds.Semi`). Every other text kind prints its text as the one argument.

#### body

```text
// A hidden text kind has no factory on `ir` (the model's key for it
// names nothing emitted): it hands its text to the parent, whose
// slot prints it through the public text kind it declares.
```

#### body

```text
// The strict wrapper re-exposes its child's rest parameters; the loose
// one takes one input, so the spliced arguments ride as its array.
```

#### body

```text
// A registered slot outside this direct/forwarded value (some OTHER
// field of the kind — direct/forwarded classification skips
// registered slots) rides as a trailing options argument.
```

#### body

```text
// A registered slot rides as a trailing options argument outside
// the config object — `entry` is fully variadic, but this branch
// only read args[0] until now, silently dropping it.
```

A spread builder given a leading options object (a plain object, never a printed node) prints it first, then its items.

### `packages/tools/src/emit/factory-source.ts::printingIrSurface`

The printing counterpart of a grammar's `ir` bindings: every kind's `strict`, plus one entry per mount name its seats declare, and under each the mounted kind's own arm mounts (`mountArmPrinters`), printing `ir.<parent>.<mount>….strict(…)`. A mount prints the built kind with the id stamped on the kind's printing entry (`PrintingEntry.kindId`), never one looked up by the map key, which may be a hidden kind's public name. Handing this to `buildFactoryNodeFromReference` as the surface makes the printer take the same seat projection the validators take, so the emitted spelling is the one `ir-storage` builds rather than a second derivation of it.

### `packages/tools/src/emit/factory-source.ts::PrintContext::builderPathOf`

Where a kind's builder sits under the engine's `build`, member by member, from the model's `builderPaths`; `undefined` for a kind with no builder of its own. A variant of a flattened parent has the parent's path and its form's name after it (`exportStatement`, `declaration`, `from`). A kind with a path of one member stands on `build` itself, and only such a kind is written as a nested config (`isFlatKind`).

### `packages/tools/src/emit/factory-source.ts::seatFormTree`

```text
/**
 * Apply the seat key-move to every node of an already-materialized tree,
 * bottom-up so a child is seated before its parent reads the slot.
 */
```

### `packages/tools/src/emit/factory-source.ts::seatFormChild`

```text
/**
 * A read stores an arm's value under the child's own kind (`_delim_token_tree_paren`)
 * when the parent's slot carries no label. Move it to the slot the seat names
 * so `nodeToConfig` sees a declared slot and the seat projection applies.
 */
```

### `packages/tools/src/emit/factory-source.ts::spellTriviaTree`

Spells every text-only trivia entry of a read tree (`spelledTriviaEntry`), bottom-up like `seatFormTree`, before the tree is printed.

### `packages/tools/src/emit/factory-source.ts::spelledTriviaEntry`

A trivia entry the reader gave only its text (rust's regular `/* a */`, whose content the parser gives no node) is rewritten to the shape a read of its content would have: the factory's field holds the slot's default content kind, with the interior the kind's `fullForm` delimiters leave (`fullFormInterior`). So it prints through its strict builder, `ir.blockComment.strict(ir.blockCommentContent(" a "))`, never as a coercion. A text leaf kind keeps its text. A kind with no full form, text its delimiters don't match, or no default content kind throws rather than guessing.

### `packages/tools/src/emit/factory-source.ts::fullFormInterior`

The text between a full form's `open` and `close` delimiters, over each pair of their alternatives, or `undefined` when no pair frames the text.

### `packages/tools/src/emit/factory-source.ts::sideValues`

The sides of a printed node that hold entries, each with its entries as an array value: what `withTrivia` puts in one call and `leafWrites` in one assignment each.

### `packages/tools/src/emit/factory-source.ts::withTrivia`

A value with the sides of a printed node after it, in one call that names each side holding entries: `.$trivia.with({ leading: […], inner: […] })`. Whitespace entries print as the member they name; `seatTableSides` decides which of them reach the print.

### `packages/tools/src/emit/factory-source.ts::seatTableSides`

Seats each read node's sides (`sidesOf`: its tree's trivia table, through the source identity a materialized copy keeps) as the trivia the source emitter prints, walking the same storage keys every other tree walk does (`isStorageKey`). Printed builder code carries content, not format: every layout member (`TriviaFacts.layout`: whitespace, depth and continuation members) is left out of every side, and the code renders under the options. Comments are content and print. A side left with nothing prints nothing, and a node left with no side loses its trivia entirely, since an empty trivia block would stop the print collapsing a wrapper into its content.

### `packages/tools/src/emit/factory-source.ts::writtenValue`

A printed node's call, or its `emptyCall` when it carries inner trivia. Only an empty node owns inner entries, and its no-argument call is the overload typed as the empty form, the one whose `$trivia` has `inner`; `strict({})` is typed as the plain form.

### `packages/tools/src/emit/factory-source.ts::PrintedFacts::emptyCall`

The no-argument call of a config-shaped node whose config printed empty.

### `packages/tools/src/emit/factory-source.ts::EmitSurfaceOptions::surface`

```text
/** `strict` prints `.strict(...)` calls; `loose` prints the bundle calls with every coercion the loose contract admits. */
```

### `packages/tools/src/emit/factory-source.ts::EmitSurfaceOptions::nested`

```text
/** On the loose surface, whether a nested compound prints as its builder call or as a config object. A call that passes options stays a call: a config object has no place for them. */
```

### `packages/tools/src/emit/factory-source.ts::rebuildOf`

The value expression that rebuilds a parsed root through the grammar's builders: the root goes through the validator's dispatch (`buildFactoryNodeFromReference`) with a factory map whose entries print instead of build. A root kind with no factory is refused.

### `packages/tools/src/emit/factory-source.ts::emitFactorySourceText`

The rebuild is data until its emitter writes it (`rebuildOf`, then `emitters/pinned/rebuild.ts::emitRebuild`), and the text is formatted like every other generated module. The generated file binds the engine once to a variable named by `engineBinding`, `const rs = await rust.createEngine();`, and calls through it: every printed factory path is `<engine>.build.<path>` and every kind id `<engine>.kinds.<Member>` (`rebuildValue` for the ids, `builderOf` for the calls). A rebuild that uses neither awaits the engine unbound.

Both surfaces print from the same `ModelFacts`; `PrintContext.surface` decides only what the surface itself differs in: the `.strict` call spelling, and the coercions the loose contract admits (bare text, dropped single-slot wrappers, bare arrays, `$type`-tagged seat configs). Hoisting is not a loose coercion, so it reads the facts on both: a seat element that sets one required slot is that value (`hoistSeatElement`), an options bag restating the list's default delimiter is dropped (`listOptionsAreDefault`), and an owner takes its list's arguments (`ownedListArgs`).

The factory map handed to the dispatch holds, for a `constant`-shaped kind, the printed value of its build entry (`constantsAsValues`), the same shape a runtime factory map holds; every other kind keeps its printing function.

#### body

```text
// Keyed by the model's own kind names: a slot names a hidden kind
// with its underscore, and a public spelling would collide with a
// visible kind of the same name (`_identifier` over `identifier`).
```

### `packages/tools/src/emit/factory-source.ts::ownedListArgs`

The arguments an owner prints in place of its list's call: an owner is a kind that forwards to a list (`forwardsTo`), and its factory takes the list's own arguments, so `owner(list(a, b))` is spelled `owner(a, b)`. One case keeps the list's call: the list carries trivia of its own, which the owner's call would have nowhere to hold. Seat config elements and an options bag go to the owner as they would to the list.

The `forwardsTo` fact is the only test: a list is spread into a call only when its owner forwards to that exact child, so a hoisted list with no seats is spelled through its owner's arguments, options included, and a direct choice that holds a list keeps the list's own call.

On the loose surface a slot whose kind is the owner keeps the owner's call (`PrintedFacts.ownsList`) where `loosenValue` would otherwise drop the owner as a single-slot wrapper and leave the list's call.

### `packages/tools/src/emit/factory-source.ts::engineBinding`

The names a generated file uses for its engine and for the language descriptor it imports. The engine is named after the grammar's first declared file type (`rs`, `ts`, `py`), read from the descriptor's `fileTypes`, the one place that fact is stamped. A grammar that declares none is named after the grammar. When the engine's name is the grammar's name (no file type, or a file type equal to the name, as with `scm`), the descriptor import takes `<grammar>Language` so the two do not collide.

### `packages/tools/src/emit/factory-source.ts::Printed`

A builder call standing in for the node it builds: the call as a value expression (`value`), its arguments (`args`), the model `kind` it builds and, as `$type`, that kind's parser id. Every kind the printer builds has one; `kindIdOf` resolves it and throws, naming the kind, when the id is missing, so a broken id table stops the emit instead of printing a node no reader recognizes. The validator writes the sides of what it builds by an update (`BuiltSided`), so a printed call answers `$update` too, and keeps the sides it is given in `$_layout.trivia` for `withTrivia`.

### `packages/tools/src/emit/factory-source.ts::kindIdOf`

A kind's parser id through `ModelFacts.kindIdOfName`, throwing `emit-factory-source: <kind> has no parser id` when it has none. Every kind the printer builds is one the parser issues, so a missing id is a broken table, reported where it is found rather than printed as an untyped node.

### `packages/tools/src/emit/factory-source.ts::EmitFactorySourceOptions`

The options the factory-source emitter takes.

### `packages/tools/src/emit/factory-source.ts::EngineBinding`

The binding of one engine to its native entry.

### `packages/tools/src/emit/factory-source.ts::ModelFacts::forwardsArguments`

The kinds whose factory forwards its arguments.

### `packages/tools/src/emit/factory-source.ts::Printed::$_layout`

The layout trivia the printed node carries.

### `packages/tools/src/emit/factory-source.ts::Printed::$type`

The printed node's kind id.

### `packages/tools/src/emit/factory-source.ts::ModelFacts::unitKinds`

The kinds that are units in the model.

### `packages/tools/src/emit/factory-source.ts::leafWrites`

A leaf builder's call takes no trivia, so a holder writes its leaves' trivia in a draft: one `draft.<accessor>.$trivia.<side> = […]` per side holding entries, the accessor by config key, or by the kind's one slot (with the item's index for spread and elements shapes, counted over the elements the printer prints: every argument but the options `listArgs` sets apart, a seated config element included). The slot names are looked up only when a leaf carries trivia. A leaf with trivia that no accessor reaches (one inside a seated config) is refused rather than printed as code that cannot run. A list draft reaches its item by index directly, as in `draft[index].$trivia.leading = entries`.

### `packages/tools/src/emit/factory-source.ts::withLeafWrites`

A holder's printed call with its leaves' trivia written (`leafWrites`), still one expression: `ir.functionItem({…}).$withEdits((draft) => draft.name.$trivia.leading = […])`, which returns the holder with its comments. The wrapped call keeps its kind but none of the call's arguments or facts, so no owner takes its list's arguments (`ownedListArgs`) and no loosening rebuilds the call from them (`loosenValue`): either would print the holder without the writes. A holder with no such leaf prints as it did.

### `packages/tools/src/emit/factory-source.ts::isTextLeaf`

Whether a printed value is a text leaf's builder call (it carries its text in `facts.text`): the calls whose trivia their holder prints (`leafWrites`).

### `packages/tools/src/emit/factory-source.ts::listArgs`

A list call's arguments split into its options and its elements, the one test the printer and `leafWrites` share. For `elements` only a leading `isListOptions` object is the options; for `spread` any leading plain object without `$type` is. Every other argument is an element, a seated config element included, so a leaf's index among the elements is its index in the built list.

### `packages/tools/src/emit/output-spellings.ts::OutputSpelling`

A kind and slot whose output is spelled as the grammar writes it.

### `packages/tools/src/emit/output-spellings.ts::OutputSpelling::kind`

The kind name.

### `packages/tools/src/emit/output-spellings.ts::OutputSpelling::slot`

The slot name.

### `packages/tools/src/emit/output-spellings.ts::OUTPUT_SPELLINGS`

The output spellings, per grammar: which kinds and slots spell their output as written.

### `packages/tools/src/emit/output-spellings.ts::OUTPUT_SPELLINGS::python`

The Python grammar's spelling entries.

### `packages/tools/src/emit/output-spellings.ts::OutputSpellingSite`

The storage key of an output spelling site.

### `packages/tools/src/emit/output-spellings.ts::OutputSpellingSite::storageKey`

The storage key of the site.

### `packages/tools/src/emit/output-spellings.ts::OutputSpellingSites`

Looks up the output spelling site for a kind.

### `packages/tools/src/emit/output-spellings.ts::outputSpellingSites`

Builds the output spelling sites for a grammar.

### `packages/tools/src/emit/output-spellings.ts::OutputSpellingCheck`

The check that a printed output keeps its grammar spelling.

### `packages/tools/src/emit/output-spellings.ts::OutputSpellingCheck::grammar`

The grammar the check runs for.

### `packages/tools/src/emit/output-spellings.ts::OutputSpellingCheck::source`

The source text the check renders.

### `packages/tools/src/emit/output-spellings.ts::OutputSpellingCheck::sites`

The output spelling sites the check consults.

### `packages/tools/src/emit/output-spellings.ts::OutputSpellingCheck::kindNameFromId`

Maps a kind id to its name.

### `packages/tools/src/emit/output-spellings.ts::OutputSpellingCheck::render`

Renders a node to its output text.

### `packages/tools/src/emit/output-spellings.ts::refuseRespelledOutput`

Refuses a printed output whose spelling differs from the grammar's. A node is judged by the source under its own span (`spanOf`), which the materialized copy it is given keeps in its layout from the parsed node; a node with no span is not judged.
