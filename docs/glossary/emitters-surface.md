# `packages/codegen/src/emitters/surface` — Function Glossary

Per-declaration reference for `packages/codegen/src/emitters/surface/`: the facts the emitted API is named and wired by, derived after the compiler has finished.

---


### `packages/codegen/src/emitters/surface/ir-surface.ts::isFlatLeafOrKeyword`

```text
/** Does this keyword / pattern kind get a flat `ir.<irKey>` entry —
 *  no copy that gets no generated name (`node-map.ts::isNamelessCopy`),
 *  user-facing (the assemble-time fact: visible, or hidden but an alias
 *  source or a variant child; sittir's own layout kinds are not), not
 *  inlined, with a factory, a legal identifier key and a catalog id?
 *  A hidden pattern whose key keeps its underscore because the bare name
 *  is taken (python's `_string_content` beside `string_content`) still
 *  gets its entry: a strict slot takes only built leaves, so every leaf
 *  a slot stores needs a builder on `ir`. A hidden keyword gets no entry: its value is its kind
 *  id, so a slot takes `TSKindId.<Kind>` and there is nothing to build;
 *  an enum of literals gets none for the same reason, per member. One
 *  predicate for ir's flat-key set, its two emission loops, and the flat
 *  leaf keys `flattenedVariantParents` checks its parent keys against. */
```

### `packages/codegen/src/emitters/surface/ir-surface.ts::hasOneSurface`

```text
A kind with one builder and no strict/coerce pair: a pattern leaf, whose builder takes its text, a
lexed kind whose one slot is its own text (`ownTextLeaf`), whose builder takes that text, or a
kind stored as its id (a keyword or fixed-text token), whose entry is the constant. Every place such a
kind is exposed uses the same raw entry — at the top of `ir`, in a supertype group, and under a parent
as a variant route — so the kind has one entry form wherever it is reached.
```

### `packages/codegen/src/emitters/surface/ir-surface.ts::hasFlatEntry`

```text
Does this leaf or keyword get its own flat `ir.<irKey>` entry: `isFlatLeafOrKeyword`, and not a
token form. The predicate of ir's two flat emission loops.
```

### `packages/codegen/src/emitters/surface/ir-surface.ts::containersOf`

Every node's containing referrers: each slot-bearing compound against the storage kind of each node-ref slot value. A supertype's edge to its member is classification, not containment, so it is not counted.

### `packages/codegen/src/emitters/surface/ir-surface.ts::addReferrer`

Records `parent` as a referrer of `child` in a referrer map.

### `packages/codegen/src/emitters/surface/ir-surface.ts::isSoleContainer`

Whether `parent` is the one containing referrer of `child`.

### `packages/codegen/src/emitters/surface/ir-surface.ts::deriveFlattenedVariantParents`

The supertypes that stand in for a flattened polymorph parent, each with its variant routes, so `ir.<parent>.<variant>` survives the parent losing its own node. A supertype qualifies when the grammar declares it (an undeclared hidden choice gets no ir namespace; see `ir.ts::module`), it has at least two subtypes, every subtype ref carries the `variant` / `variantOf` arm facts naming this supertype, and its ir key is a valid identifier not already taken. Each subtype must resolve to a kind with a raw factory, to another qualifying flattened parent (a nested parent routes to that parent's own route object, `ir.exportStatement.default.from`), or — when it has no factory at all — to a kind-id-stored leaf (a keyword/punctuation kind, not an enum), which gets `leaf: true` instead of a `child`-factory route. A subtype that resolves to none of these (and isn't a pending flattened parent) disqualifies the whole parent. Parents are accepted in rounds until nothing changes, so a nested parent is always listed, and emitted, before the parent that routes to it. The route name is the stamped `variant`, never a suffix recovered from the subtype's name. A route also carries `default` when the arm was declared with `arm.default` — at most one per parent, checked here (a second throws). A nested parent's default only propagates when the nested parent itself resolved a default; an undeclared default at any hop in the chain simply leaves the outer parent with none.

Every route is the child's declared route (`ownerRoutesOf`): the subtype's stamped `variantOf` names this parent, the same fact that admits the parent.


A parent key that is also a flat leaf's key throws, whether or not the
leaf is one of the parent's arms: `ir.<key>` names one thing, and a
parent's key never stands for one of its arms.

### `packages/codegen/src/emitters/surface/ir-surface.ts::flatLeafKindByKey`

Each flat leaf's ir key mapped to its kind, by `isFlatLeafOrKeyword`.

### `packages/codegen/src/emitters/surface/ir-surface.ts::FlattenedVariantRoute`

One variant route of a flattened parent: its name, the child kind, whether it
is `arm.default`, whether it is `leaf` (the child has
no factory of its own; `emitPolymorphsOverlay` spells the route as the
child's kind-id expression instead of a factory reference), whether it is
`unbuildable` (the child's text holds a NUL byte, so the builders skip the
route and the guards keep it), and — when the child is itself a flattened
parent — that parent's route key.

### `packages/codegen/src/emitters/surface/ir-surface.ts::isHoistedCompound`

A non-list compound the model seats on its parent. Decides two things in
this emitter: the kind gets a private wiring key (`collectPolymorphWires`)
and its wiring const is not exported (`emitPolymorphsOverlay`). A list is
excluded whatever its annotation says — a group-lifted list carries
`hoisted` but is bundled and bound on `ir` like any list, so its wiring
const must be the export `ir` reaches (its elements seat lives there).

### `packages/codegen/src/emitters/surface/sub-factories.ts::ValueArm`

A sub-factory arm that seats a value directly into the parent's choice slot instead of composing a child factory. Two shapes reach it: a literal branch of the slot (`op: choice('and', 'or')` yields one per string), and a reference to a factoryless value kind, an `AssembledKeyword` or `AssembledPunctuation` whose whole body is a fixed literal, which owns a kind identity but has no factory to call. The arm carries the value's stamped `storage`: its text and, for a value that resolved to a kind, that kind and its id. What the emitter seats is read from the stamp by `valueStorageExpr`; the arm never re-derives it. `variantOf` is the owner the labelled value names, as on `NodeArm`, so a value arm is a form of its host exactly when it names the host.

### `packages/codegen/src/emitters/surface/sub-factories.ts::NodeArm`

A sub-factory arm backed by a child kind reachable through one of the
parent's own non-multiple slots. `child` is always the *direct* child under
that slot, even for a nested entry reached through the child's own arms;
`path` is empty for a direct arm and otherwise holds exactly one name — the
child's own sub-factory entry the arm forwards to (`nestedArmsOf`), itself
nested when the arm reaches more than one hop down.
`leaf` is the deepest kind the entry ultimately builds (undefined when
`child` is the leaf); outer levels name their nested entries from it, so
`visibility_modifier` calls the in-path form `inPath` even though the arm's
direct child is the pub hop.
`variantOf` is the owner the labelled slot value names (a direct arm only), the stamp `hostRoutesOf` reads to tell a form of the host from an arm a container only carries.

### `packages/codegen/src/emitters/surface/sub-factories.ts::SubFactory`

One named narrowing of a parent's factory: `residual` is every parent field
except the chosen `slot` — the slot whose labelled value (`armValuesOf`)
the arm narrows, kept on every entry (direct and nested alike) so a caller
can tell which field the sub-factory narrows without re-deriving it. `depth`
is `DIRECT` (0) for a value arm or a direct kind arm straight off a slot's
labelled value, and one more than the inner entry's depth for an arm
reached through a direct arm's child (`nestedArmsOf`); a name clash is checked only among `DIRECT`
arms (`settle`), since a nested arm's `<host>$<inner>` name is already
namespaced under the host it nests within. `merges` is whether the arm's
wrapper merges its child's config keys into the parent's config: stamped
once by `settle` (`sharedKeysOf`), read by `armConfigKeys`, the polymorphs
overlay's wrapper shape, the test emitter's call spelling and `seatOf`, so
the keys a caller may pass, the wrapper that partitions them and the
validator's spelling cannot disagree.

### `packages/codegen/src/emitters/surface/sub-factories.ts::SubFactoryDiagnostic`

```text
/** What the derivation could not settle silently. `ambiguous` is recorded
 *  instead of an entry: two or more DIRECT arms of one parent land on the
 *  same name — a name clash among NESTED arms cannot happen, since a
 *  nested arm's name is namespaced under the host arm it nests within.
 *  `shared-key` is recorded beside an entry that is kept: a config-shaped
 *  arm whose merged keys (`keys`) are also slots of the parent, so its
 *  wrapper takes the child's config whole under the slot key instead of
 *  merging — the regen log names every such arm. `claimants` lists what
 *  the diagnostic is about — `'<literal>'` for a value arm, `<kind>` for a
 *  direct node arm, `<child>.<path>` for a nested one. */
```

### `packages/codegen/src/emitters/surface/sub-factories.ts::SubFactorySet`

```text
/** The complete result of deriving sub-factories for one node: the
 *  survivors in `entries`, everything dropped (and why) in `diagnostics`. */
```

### `packages/codegen/src/emitters/surface/sub-factories.ts::derive`

The per-kind derivation behind `subFactoriesOf`. Walks every one of the
parent's non-multiple slots — not one chosen slot — and, within each,
every labelled value (`armValuesOf`, the values carrying a stamped
`variant`): the arm follows the slot's stored representation. A value
the slot stores as text or a kind id (`textStorageOf`) becomes a value
arm that seats that id, whether or not its kind has a factory of its
own; otherwise a node-backed value whose child has its own emitted
factory becomes a direct `DIRECT` node arm, and anything else is
skipped. Choosing by factory presence instead would flip an arm's
signature whenever a kind gains a factory while its slot still stores
an id. Each direct node arm then
contributes every arm of its child's own set, nested ones included
(`nestedArmsOf`), and `settle` resolves the collected direct and nested
arms into the final wire set. A node with no labelled value in any slot
derives nothing: a sub-factory arm exists exactly where a variant label
sits at the end of wire, nowhere else.

### `packages/codegen/src/emitters/surface/sub-factories.ts::isCallableArm`

Whether a mounted child can be a node arm. A supertype qualifies when it is variant-bearing (`variantSubtypes`): its callable is its flattened-parent const, reached through `keyByKind`, the same way a nested polymorph is. Any other child needs its own raw factory, emitted, on a slot-bearing compound or a text leaf.

### `packages/codegen/src/emitters/surface/sub-factories.ts::armValuesOf`

The values `derive` walks for one slot. A value mounts one of two ways: a
labelled value (`isLabelled`) mounts unless it is a node-backed member of the
supertype its label names (`isInlinedMember` — an inlined supertype member
is that supertype's own arm, not a second arm of the slot holding the
reference to it) or fails `seatsInlinedLabel` (a label minted by an inline
rule only seats through an unnamed slot; a fielded slot already addresses
inline content by its field name); an UNlabelled value mounts only when its
child is a supertype (`AssembledSupertype.variantSubtypes`) and the slot is
unnamed — a named slot with no label of its own names nothing to walk. A
mounted value whose child is a supertype expands into that supertype's own
labelled subtypes, each carrying the slot value's multiplicity, in place of
the original value — so a flattened parent's variants surface as ordinary
arms of whatever slot holds it; a mounted labelled value with no such child
is pushed as itself.

### `packages/codegen/src/emitters/surface/sub-factories.ts::isLabelled`

Whether a value carries a stamped `variant` name at all — the one
predicate that decides whether a slot value is a sub-factory arm.

### `packages/codegen/src/emitters/surface/sub-factories.ts::kindOfValue`

The kind a value resolves to for identity comparisons: a node ref's
storage kind, or a terminal's `resolvedKind`.

### `packages/codegen/src/emitters/surface/sub-factories.ts::isInlinedMember`

Whether a labelled node-backed value is one of the very supertype's own
subtypes that its label names (`owner = nodeMap.nodes.get(value.variantOf)`,
matched by `kindOfValue` against `owner.subtypes`). `armValuesOf` skips such
a value: it is the supertype's own arm, surfaced when the supertype itself
is walked, not a second arm of the parent slot holding the reference to it.
A terminal value is never one: a fixed token has no builder of its own, so
its value arm is the only route that seats it at the slot.

### `packages/codegen/src/emitters/surface/sub-factories.ts::seatsInlinedLabel`

Whether a labelled value minted by an inline rule (no model node for its
`variantOf` owner) still seats at this slot: only when the slot is unnamed
(`isUnnamed`) — a fielded slot already addresses inline content by its
field name, so the label adds nothing there. A labelled value whose owner
DOES have a node (a real, named rule) always seats, since there the label
means an actual arm that rule declares.

### `packages/codegen/src/emitters/surface/sub-factories.ts::NESTED`

The depth increment for an arm nested one level under its host: a nested
arm's own `depth` is its inner entry's `depth` plus `NESTED` (`nestedArmsOf`'s
`depth: inner.depth + NESTED`), so a doubly-nested arm accumulates two.
Paired with `DIRECT` (0), the depth a directly-reached arm carries.

### `packages/codegen/src/emitters/surface/sub-factories.ts::nestedArmsOf`

The arms a direct node arm's child contributes under it (`innerArmsOf`), renamed `<host>$<inner>` and nested under the host's own `slot`/`residual`, with `path` naming the child's entry and `depth` one more than the inner entry's. A compound child's nested entries carry its own children's arms, so nesting reaches every depth with no cap. The only stop is the kind-keyed cycle guard: a child already on the derivation path contributes nothing, which cuts a kind arming itself (`ambient_declaration`, `parenthesized_list_splat`). `leaf` is the deepest kind the entry builds (`leafOf`). `settle` keeps a host's nested arms only when the host itself made it into the parent's final entries.

### `packages/codegen/src/emitters/surface/sub-factories.ts::innerArmsOf`

The inner arms of a node arm's child: a compound's own sub-factory set (`subFactoriesInternal`), direct and nested alike, or a variant-bearing supertype's variants (`variantArmsOf`), each with that variant's kind as its leaf.

### `packages/codegen/src/emitters/surface/sub-factories.ts::variantArmsOf`

A variant-bearing supertype's arms as sub-factory names: each variant subtype with its variant name in lower camel case. The one source for those names in the overlay: the nested-arm derivation and the wire filter's presence check both read it.

### `packages/codegen/src/emitters/surface/sub-factories.ts::leafOf`

The `leaf` a nested entry records for an inner entry: the inner arm's own
`leaf` when it is itself nested, its child when it is a direct node arm,
nothing for a value arm.

### `packages/codegen/src/emitters/surface/sub-factories.ts::tupleSeatOf`

The shape-4 seat. A singular slot whose one value is a hoisted kind whose OWN
factory surface takes rest parameters (`spread`, or a separated list's
`elements`, which also carries an options bag) has nothing to flatten and no
choice to name, so the slot takes the child's whole argument list as a tuple
and the parent builds it: `ir.structPattern.strict({ type, fields: [a, b] })`.
Only a config-shaped parent needs one. A parent that takes its sole slot
positionally already spreads the child's arguments into its own call, and its
bundle overloads already declare them.

### `packages/codegen/src/emitters/surface/sub-factories.ts::prefixedKey`

The name a flattened group field takes on the parent when its own name collides with another of the parent's slots: the seat's name followed by the field's, capitalised (`binaryIn` + `left` = `binaryInLeft`). The config key and the node-surface member are both named by it, from the seat's config key and accessor respectively.

### `packages/codegen/src/emitters/surface/sub-factories.ts::flattenSeatsOf`

The shape-2 seats: each non-multiple slot of the parent whose value set is
exactly one hoisted, config-shaped kind — excluding a labelled value
(`value.variant !== undefined`), since a labelled value already mounts as
an arm elsewhere (`ir.exceptClause.exception.as`, `…exception.list`);
splicing it too would flatten its one key onto the parent and leave the
arm with no spelling to reach it by. Such an (unlabelled) group is not an
arm — there is nothing to choose between — and has no name a caller would
type; its keys are flattened onto the parent's `strict` by the overlay
(`flattenShape`), present as a whole or absent as a whole: a group binds co-optional slots, all of them with the group or none, and a config gives either the group under its seat or its keys, never both. A parent may seat several such groups, and every one flattens. The seat lists its keys, each as the parent's config key (`key`) for a group field (`field`). A group field that collides with another slot of the parent, or with a field of another group the parent seats, is flattened under `prefixedKey` of its own seat's config key and the field (the group's `left` in seat `binaryIn` is `binaryInLeft`; two groups that both have `step` flatten it once per seat, each under its own seat's prefix), so no two keys meet; a prefixed key that still collides fails the emit, naming both. A key that spells the seat's own slot is not a collision, since the group's value is what that slot reads. A direct-shaped group (one slot, taken positionally by its factory) is a
flatten with one key: the seat records `directKey` and `flattenShape` builds
the group from that key's value alone (python `slice.step`, `except_clause.exception`,
typescript `_import_clause_default_import.import_clause_group`). A forwarded
group is not a seat: the parent's own builder already takes it whole.

#### declared visible wrappers

A group is flattenable when its kind is `seated` (a hidden group) or the reference to it carries `annotations.flattened` (a visible wrapper the grammar declares, `isHoistedAt`). A declared seat is never inferred: only `flatten()` in `grammar.sittir.ts` puts the annotation on a reference.

### `packages/codegen/src/emitters/surface/sub-factories.ts::elementsSeatOf`

The shape-3 seats: every multiple slot — a compound's list slot or a list
kind's own elements — among whose values one is a hoisted,
config-shaped compound (python `comparison_operator.comparators` holding
`_comparison_operator_comparator`; rust's `_type_arguments_elements` holding
`_type_argument` beside the bare types it also admits), or several are, each
with a config key no other has (`keyedApart`: go `source_file.elements`
holding `source_file_arm1`, with `statement`, and `source_file_arm2`, with
`topLevelDeclaration`). Each such group is a seat of its own. When one group's keys
cover another's, a config of the second is also a config of the first, so
neither is seated. A repeated group
cannot flatten, so the slot takes the group's configs among its elements and
the overlay builds each one (`elementsShape`); an element that is not a
config of that group — a built node, a kind id — passes through. A parent
may have several; each gets its own wire, composed in slot order.

### `packages/codegen/src/emitters/surface/sub-factories.ts::seatsConfigChild`

Whether a sub-factory's wrapper takes its child's config whole under the
slot key: a direct (path-empty) node arm whose child is config-shaped and
that does not merge (`merges` false — a key it would merge is also the
parent's). The one predicate behind the config-seat wrapper shape, the
test emitter's call spelling and the seat stamp the node model carries for
the validator, so all three spell the same call.

```text
/**
 * True when the child's own factory takes the seated value as ONE argument
 * — a config object (`'config'`), a thin single-positional-param wrapper
 * (`'direct'`), or one forwarded to another kind's own single-value factory
 * (`'forwarded'`, provided that target isn't itself variadic —
 * `forwardsToSpreadTarget`). `'spread'` (a `repeat`-sourced slot) and
 * `'elements'` (a separated list) are the only genuinely multi-valued
 * shapes here: `ArgsOf<CF>[0]` on a union of overload tuples would collapse
 * a variadic arm into a bare element type, so those (and forwards that
 * chase down to one) keep spreading a whole argument list instead of
 * seating bare.
 */
```

### `packages/codegen/src/emitters/surface/sub-factories.ts::configKeysOf`

A compound's config keys, the one list both the config-shaped arm merge
(`armConfigKeys`) and the flatten seat partition by.

### `packages/codegen/src/emitters/surface/sub-factories.ts::seatOf`

The one derivation of how a hoisted slot value is seated on its parent,
serialized into `node-model.json5` for the tools. Two kinds of seat come out
of it. A wire-backed seat is read from the parent's emitted wire set
(`SeatSource`: the `PolymorphWireSet` the overlay actually prints, after its
own emission and collision filters), never a fresh `subFactoriesOf`, so it is
by construction a route the overlay exports: `arm` with the mount name when the wire set carries a sub-factory
for that value (a node arm on the child, or a value arm on the leaf's
text — marked `seated` when the arm's child is config-shaped but the
wrapper takes its config whole under the slot key rather than merging its
keys (`seatsConfigChild`), which is how the validator knows to spell the
call), `flatten` when the slot
is one of the wire set's flatten seats, `elements` when the slot is one of its
elements seats. A `forwarded` seat is not wire-backed and names no overlay
route: when no wire-backed seat reaches a group whose own builder forwards to
another kind's builder (`classifyFactoryShape` is `forwarded`), the parent's
own builder takes that group whole under the slot key, so the stamp is read
from the group's factory shape and holds whether or not the parent has a wire
set. `undefined` for a value that is not a hoisted kind, or that no
seating reaches. The validators' `ir-storage` and the example emitter consume
the stamp rather than re-deriving it; the census reports every hoisted kind
no seat names.

#### declared visible wrappers

The gate that a seated child be hoisted reads `isHoistedAt`, so a visible wrapper whose reference is stamped `flattened` gets its `flatten` seat recorded in the node model like a hidden group.

### `packages/codegen/src/emitters/surface/sub-factories.ts::textStorageOf`

```text
/** The value's stamped storage when it seats text or a kind id, or
 *  `undefined` when it stores a node — a node-storage value composes a
 *  child factory (a NodeArm) and is never a value arm. Factoryless
 *  AssembledKeyword / AssembledPunctuation references arrive here already
 *  stamped `kindId` by `classifyValueStorage`; everything else that lacks
 *  a factory — supertypes above all — has no value to seat and stays
 *  skipped by the caller's own test. */
```

### `packages/codegen/src/emitters/surface/sub-factories.ts::settle`

Resolves a parent's collected direct and nested arms into its wire set.
Ambiguity is checked only among the `DIRECT` arms: entries sharing a name
are grouped, and a name two or more direct arms claim becomes an
`ambiguous` diagnostic instead of an entry — no declared/derived
fallback-name tie-break survives it, since each labelled value's `variant`
is already its final, owner-relative name (stamped once, at the point it
was labelled), not something `settle` re-derives per consuming parent. A
surviving direct node arm is checked for config-shape key sharing
(`sharedKeysOf`) and, when its child is config-shaped and shares no key
with the parent, marked `merges`; its child is recorded as a `host`. Every
nested (`NESTED`) arm is kept once its host node made it into the settled
direct entries — unconditionally, with no name-clash check of its own,
since a `<host>$<inner>` name is already namespaced by the host it nests
under.

### `packages/codegen/src/emitters/surface/sub-factories.ts::subFactoriesInternal`

The cached derivation behind `subFactoriesOf` and every internal re-entry
(`nestedArmsOf`, `armIsConfigShaped`, `mergedKeysOf`, `armConfigKeys`):
looks up a cached `SubFactorySet` per (nodeMap, `isEmitted` predicate,
kind), but ONLY for a top-level call (an empty `visiting` set) — a nested
derivation always recomputes, since ambiguity and nesting are
context-sensitive (the same kind derived through two different ancestor
chains can settle its arms differently), and a context-free result cached
from one caller must never leak into another's context. A per-(nodeMap,
predicate) in-progress set breaks a true cycle by returning `EMPTY` for a
kind already being derived on the current call stack, rather than caching
that empty result.

### `packages/codegen/src/emitters/surface/sub-factories.ts::subFactoriesOf`

Top-level entry: derives the sub-factory set for a kind with an empty
visiting context (`subFactoriesInternal`), so every nested derivation
reached transitively starts its own ancestor-chain tracking fresh from
this call.

### `packages/codegen/src/emitters/surface/sub-factories.ts::sharedKeysOf`

The keys a config-shaped arm would merge (`mergedKeysOf`) that are also
residual keys of the parent; `undefined` when the arm is not config-shaped
(`armIsConfigShaped`) and so never merges. An empty list means the arm
merges its child's config keys into the parent's config
(`ir.callExpression.unaryExpression({ operator, operand, arguments })`); a
non-empty one means the wrapper takes the child's config whole under the
slot key instead
(`ir.callExpression.macroInvocation({ function: { macro, arguments }, arguments })`),
since a merged config could not say which of the two owners a shared key
fills. `settle` stamps the answer on the entry as `merges` and
records the non-empty case as a `shared-key` diagnostic.

### `packages/codegen/src/emitters/surface/sub-factories.ts::mergedKeysOf`

The keys a node arm would merge into the parent's config if it merged: a
direct arm's child config keys, or for a flattened arm the nested entry's
residual keys unioned with what the nested step contributes
(`armConfigKeys` recursed). Computed without asking whether the arm merges,
so `sharedKeysOf` can test those keys against the residual.

### `packages/codegen/src/emitters/surface/sub-factories.ts::armIsConfigShaped`

Whether an arm's call takes a config object. It does for a direct node arm
whose child is `config`-shaped. For a nested arm, the answer is the answer
for the child's entry it forwards to, recursed to whatever depth that entry
reaches. A value arm never does.

### `packages/codegen/src/emitters/surface/sub-factories.ts::armConfigKeys`

```text
/** The config keys a sub-factory's arm accepts as a config object; empty
 *  when the arm's call takes its residual fields positionally instead —
 *  callers read the entry's `merges` themselves to tell the two
 *  apart, this function never re-derives or reports the calling
 *  convention. A value arm always returns `[]` — a seated value has no child
 *  to read config keys from. A direct node arm (empty `path`) returns
 *  `[]` when it does not merge (`merges`: not config-shaped, or a
 *  key shared with the parent's residual); otherwise it returns the child's own field config keys. A
 *  flattened arm (non-empty `path`) looks up the child's sub-factory named
 *  `path[0]` (threading `opts` through the lookup so it agrees with
 *  whatever `isEmitted` the caller resolved the arm under — a mismatched
 *  default here would let the nested lookup diverge from the entry the
 *  caller actually built) and returns that sub-factory's residual keys
 *  unioned with what the nested step itself contributes: when the nested
 *  arm's own child is `config`-shaped, that's `armConfigKeys` recursed
 *  one level deeper (the nested sub-factory destructures its child's
 *  fields individually, so the merged config needs each of those fields
 *  by name); otherwise — a nested value arm, or a node arm whose child
 *  is `text`/`direct`/`forwarded`/`spread`/`elements`-shaped — the nested
 *  sub-factory calls its own child wholesale (`C(k)` / `C(...k)`, never
 *  destructured), so the merged config needs the nested arm's own slot
 *  key as one explicit prop instead (empty contribution for a value arm,
 *  which needs nothing beyond its residual). When that sub-factory is
 *  itself nested (non-empty `path`), its own keys (`armConfigKeys`
 *  recursed) are appended, so a deeper arm accepts every key along its
 *  path. `visiting` guards this
 *  recursion against the mutual cycle `derive → armConfigKeys →
 *  subFactoriesOf → derive → …` can otherwise walk into: a flattened
 *  step's own `subFactoriesOf` call always starts a fresh (empty)
 *  `visiting` set, so without a caller-supplied one a cycle spanning
 *  several distinct kinds is invisible to any single call's local
 *  tracking — `derive`'s call site seeds it with its own ancestor chain
 *  for exactly this reason. */
```

### `packages/codegen/src/emitters/surface/sub-factories.ts::claimantOf`

```text
/** Renders one `SubFactory` as the diagnostic-facing string that names it
 *  in `SubFactoryDiagnostic.claimants` — the single formatter every
 *  diagnostic builds from, so no two ever disagree on how a claimant reads. A
 *  value arm renders as `'<literal>'`; a node arm renders as
 *  `<child.kind>` joined by `.` with every name in `path` — `<child>` for
 *  a direct arm (empty `path`), `<child>.<path…>` for a flattened one, so
 *  a claimant several levels deep still names the full chain instead of
 *  just its first hop. */
```

### `packages/codegen/src/emitters/surface/sub-factories.ts::emittedElementsSeats`

The elements seats of a kind (`elementsSeatOf`) whose group has an emitted factory. It is the one answer to "which config-shaped groups does this list seat as elements": the overlay emitter wires a seat for each, and `listBuiltTypeSurface` adds each group's config to the list's argument rows, so the entry and its types cannot disagree.

### `packages/codegen/src/emitters/surface/sub-factories.ts::forwardsToSpreadTarget`

```text
/**
 * True when the forwarded target itself accepts a `repeat`-sourced spread
 * (chasing through a chain of forwards, since a forward can target another
 * forward). Mirrors the `targetOverloads` wrapper in factories.ts: every
 * forwarded factory re-exposes its target's own constructor surface as
 * extra overloads, so a node forwarding to a `'spread'` target inherits
 * that target's variadic overload (the `buildSuiteBlock`-style "bare
 * `Block` or `...children`" pair) even though its own slot is single-valued.
 */
```

### `packages/codegen/src/emitters/surface/ir-surface.ts::KindEntries`

The catalog's kind entries as the derivations read them: absent when the grammar has no generated id tables, in which case no kind is filtered by catalog entry.

### `packages/codegen/src/emitters/surface/ir-surface.ts::IrKeyedNode`

A kind `ir` exports under a key of its own: `key` is the `ir` property key; `exportName` is the module-level export identifier, `key` suffixed with `_` when the key is a reserved identifier (e.g. `arguments`), since a reserved word is legal as an object property but not as a top-level export.

### `packages/codegen/src/emitters/surface/ir-surface.ts::irKeyedNodes`

The single derivation of which compound and list kinds `ir` keys, and under what names. A kind qualifies with both a raw factory and a coercer, compound or list class, not factoryInline, and a catalog entry. A non-list compound without a surface of its own (`ownSurface` false: a seated form) is excluded here rather than at `classifyFromEmission`: a form has a coercer and belongs on its parent's wire, but never gets a top-level `ir` key of its own. Lists are exempt because a hoisted separated list owns a public surface. An AssembledAlias is excluded: it is a transparent wrapper, so every position that holds one takes its content and builds the alias through its raw factory (`aliasContentAdmission`).

### `packages/codegen/src/emitters/surface/ir-surface.ts::bundleKeyedNodes`

The keyed kinds that get a bundle: those without one surface (`hasOneSurface`), as stamped on the node map.

### `packages/codegen/src/emitters/surface/ir-surface.ts::ownTextKeyedNodes`

The keyed kinds that have one surface, the complement of `bundleKeyedNodes` over the same derivation (`irKeyedNodes`), as stamped on the node map. They have a raw factory, a coercer for the slots that hold them, and a catalog entry.

### `packages/codegen/src/emitters/surface/ir-surface.ts::ArmRouteSet`

One parent's arm routes: its key (`parentKey`), every sub-factory `subFactoriesOf` derived for it (`candidates`), those that route (`subs`), its alias wires (`aliases`), and what was dropped and why — the sub-factory diagnostics and the context-mismatched nested arms (`mismatched`) — for the emitter to report.

### `packages/codegen/src/emitters/surface/ir-surface.ts::ArmRoutes`

The arm routes of every keyed parent (`byKind`), with the facts they were settled against: the key map (`keyByKind`), the bundled kinds, the flattened variant parents by kind, the emission predicate and the kind entries.

### `packages/codegen/src/emitters/surface/ir-surface.ts::deriveArmRoutes`

The single derivation of which sub-factories and alias forms route under a parent — the route part of the polymorph wires, so the overlay's wires (`collectPolymorphWires`) and the model's builder paths read one fact.

`keyByKind` gives each parent its key: its bundle export name; for a hoisted compound with no bundle key, its `factoryName` (`_visibilityModifierPub`) — a private key, never exported, that exists so a parent's arm routed two hops down through the hoisted form (`visibilityModifier.inPath`) has a child to reference; and for each flattened variant parent, its const's key, so an arm whose child is a variant-bearing supertype resolves to that const.

A parent's children are visited first (DFS post-order). A value arm and a direct node arm always route. A nested arm (path through its child) routes when the child has a key and the child's own settled arms carry the referenced step: the child's context-sensitive derivation under this parent can name entries the child's own top-level set resolved away. A child with no arms of its own falls back to its variants (`variantArmsOf`) when it is a variant-bearing supertype; any other child is a context mismatch. Alias wires (`variantAliasWires`) are settled against the routed subs.

### `packages/codegen/src/emitters/surface/ir-surface.ts::memberKeyFor`

`memberKind`'s short key within `supertypeKind`'s group namespace:
`dsl/arm-names.ts`'s `supertypeMemberName`, camelCased. A
member that reduces to the empty string or to the supertype's own name
falls back to the bare kind before camelCasing, so no member key is ever
empty or a stutter of its group's name.

### `packages/codegen/src/emitters/surface/ir-surface.ts::flattenedVariantParents`

The flattened variant parents, as stamped on the node map (`deriveFlattenedVariantParents`).

### `packages/codegen/src/emitters/surface/ir-surface.ts::armRoutesOf`

The arm routes, as stamped on the node map (`deriveArmRoutes`).

### `packages/codegen/src/emitters/surface/ir-surface.ts::IrMember`

One entry of an `ir` table: its key, the kind it builds and the factory export it is (`F.<factory>`).

### `packages/codegen/src/emitters/surface/ir-surface.ts::IrGroup`

A supertype's group namespace (`ir.<key>`): the supertype and its members, each re-keyed by its supertype-stripped short name (`memberKeyFor`).

### `packages/codegen/src/emitters/surface/ir-surface.ts::IrVariantParent`

A flattened variant parent placed on `ir` under its key, on the same path as every other bundle.

### `packages/codegen/src/emitters/surface/ir-surface.ts::IrPlan`

Everything `ir` exposes, in emission order: the supertype groups, the variant parents, and the flat members — bundled node factories, keyword factories, own-text leaves and leaf node factories.

### `packages/codegen/src/emitters/surface/ir-surface.ts::irPlanOf`

The `ir` plan, as stamped on the node map (`deriveIrPlan`).

### `packages/codegen/src/emitters/surface/ir-surface.ts::deriveIrPlan`

The single derivation of what `ir` exposes. Only a declared supertype gets a group, and a flattened parent gets none: a group would name members by subtype suffix and shadow the parent's variant routes. A flattened parent that is a member of another supertype's group appears there as its route object (`ir.statement.impl` is `ir.implItem`).

A group lists a surface-hidden member only when it is a punctuation leaf with a builder (`isBuilderTextLeaf`), which gives `ir.layout` its members; any other surface-hidden member stays out of the group. A member's factory is the flattened parent's const, the member's own raw factory when it has one surface, or its bundle export.

A group whose name is a flat key throws, as does a flattened parent whose key is a flat leaf's key (`deriveFlattenedVariantParents`): two surfaces never share one `ir` key. A flat member whose key a group took stays off the flat table.

The flat node-factory members come from the same keyed nodes the bundle module and the overlay wires consume (`irKeyedNodes`), so `ir`, the bundles and the wires' key map can never disagree on which kinds are surfaced or under what key. Keyword and leaf members are the flat leaves (`hasFlatEntry`): leaves have no coercers, so no bundle entry exists for them.

### `packages/codegen/src/emitters/surface/ir-surface.ts::OwnerRoute`

One step of a builder path: the node that builds a child and the name the child takes under it.

### `packages/codegen/src/emitters/surface/ir-surface.ts::OwnerRoutes`

A node's routes to its builders, each list in grammar declaration order (node-map order, never the order a walk visits them). `all` holds every route an `ir` path takes to the child's own builder: the declared routes, the contained route, every alias wire and every supertype-group membership; the alternates are composed from it. `declared` holds the routes through an owner that declares the child as its own form. `contained` holds the one route through the child's sole containing referrer, and `grouped` the one supertype group the child is a member of, when there is only one.

### `packages/codegen/src/emitters/surface/ir-surface.ts::ownerRoutesOf`

Collects `OwnerRoutes`. A flattened parent declares each of its variant routes. Every host's arms and alias wires come from `hostRoutesOf`. A value arm builds its host around a stored value, not a child, so it routes nothing; each other form declares its child. Only seated children are declared or contained through arms. An arm whose host is the child's sole containing referrer (`isSoleContainer`) is also the child's contained route; a child with more than one such route has none. An alias wire's value is the child's own builder whether or not the child is seated, so every alias wire is in `all`; an arm that is neither declared nor contained builds its host around the child and is not a route. Each member of a supertype group is routed through the group under its member key.

### `packages/codegen/src/emitters/surface/ir-surface.ts::soleRoutes`

The kinds with exactly one candidate route, each with that route.

### `packages/codegen/src/emitters/surface/ir-surface.ts::isNamespaceArm`

Whether a direct arm is a namespace with no call of its own: its child is a variant-bearing supertype with no default variant. Such an arm is emitted as an object holding only its nested arms, the shape the flattened-parent const of a defaultless supertype has, so the arm is never a call through a `.strict` that does not exist. It is never an owner route.

### `packages/codegen/src/emitters/surface/ir-surface.ts::FormRoute`

A form of a host: the member name `ir` and `is` both nest it under (`name`), the child kind it builds and tests (`child`), and, when the route seats the child in one of the host's arms instead of building the child's own node, that arm's property name (`seat`), which the host's form guard reads, and the forms nested under it (`forms`, `nestedFormsOf`). An alias wire builds its own node and has no seat.

### `packages/codegen/src/emitters/surface/ir-surface.ts::HostRoute`

One entry of `hostRoutesOf`: a `FormRoute`, what reaches it (`via`: a direct node arm, an alias wire or a value arm), and whether it is a form of its host (`form`).

### `packages/codegen/src/emitters/surface/ir-surface.ts::hostRoutesOf`

A host's direct routes, in sub-factory order and then its alias wires: its direct node arms (no path, not a namespace arm) and the value arms that are forms of it. Whether an arm is a form is `armIsForm`. The child's own `variantOf` need not name the host: an unseated child keeps its own (python's `class_pattern` under `_simple_pattern`). A value arm that names another kind was inlined from that kind and is no form of where it sits (python `keyword_pattern.true`, which names `_simple_pattern`). A value form's child is the node of the kind its storage holds (`valueKindOf`). Node and value arms carry the property name of the slot they sit in (`seat`). An alias wire is a variant child of its host that no slot arm claims (`variantAliasWires`), so it is always a form; it builds its own node and has no seat. `ownerRoutesOf` declares the seated forms, and `deriveFormRoutes` keeps every form, so the routes `ir` declares and the guards `is` nests are read from one list.

### `packages/codegen/src/emitters/surface/ir-surface.ts::deriveFormRoutes`

Each host's forms from `hostRoutesOf`, keyed by host kind, each with its `seat` when it has one and the forms nested under it (`formRouteOf`); a host with none is absent. The nesting is a tree per host, read from the host's own settled entries, so `is` builds a guard per route from it, not one shared guard per kind.

### `packages/codegen/src/emitters/surface/ir-surface.ts::formRoutesOf`

The form routes, as stamped on the node map (`deriveFormRoutes`). The `is` emitter nests `is.<kind>.<form>` from them, beside `ir.<kind>.<form>`, and `seatedFormKinds` walks them.

### `packages/codegen/src/emitters/surface/ir-surface.ts::valueKindOf`

The node of the kind a value form stores, which the form's guard expects in its seat. A value form's stored kind has a catalog row (`armIsForm`), so a form whose kind has no node is an inconsistent model, and it throws rather than leave the form without a guard.

### `packages/codegen/src/emitters/surface/ir-surface.ts::armIsForm`

Whether a host's arm is one of its forms: its stamped `variantOf` names the host, and a value arm stores a named kind, read from the stored kind's catalog row (`findOwnKindEntry`). A value arm that stores an anonymous token (its row says `anon`) is an enum value of its host, not a form: its `ir` route stays a shortcut that builds the token, and it has no guard. A value arm with no row (a bare literal, or a node map stamped without id tables) is no form either, since a guard would have no kind id to test. `hostRoutesOf` asks it of every arm, and a census of the guards asks the same function.

### `packages/codegen/src/emitters/surface/ir-surface.ts::seatedFormKinds`

The kinds whose builder path passes through a seat. Walking a kind's path from its root, each hop is a flattened parent's variant, an alias wire, or a form route that seats its child in one of the host's arms (`FormRoute.seat`). The first two build the child's own node; a seated hop builds the host. When some hop is seated, what the route at the kind's builder path builds is a host, and its guard tests that host, so the `is` emitter gives the kind its one self-test flat at its type key instead. A path no route reaches, or one that ends at another kind, throws.

### `packages/codegen/src/emitters/surface/ir-surface.ts::AliasWire`

A form wire with no seat: the child is a variant of the parent that no slot arm claims (`variantAliasWires`), so the wire is the child's own factory pair exposed under the parent, not a transformation method. It builds the child's node, not the parent's.

### `packages/codegen/src/emitters/surface/ir-surface.ts::variantAliasWires`

A parent's variant children that no slot arm claims. A parent's `variantChildKinds` can name a kind that `derive`'s per-slot walk (`armValuesOf`) never labels: regex `term_group` and scm `escape_sequence` are the elements `term` and `string_content` repeat, and a multiple slot carries no arms; typescript `ambient_declaration_module` is the content after `declare`. Each resolves to its node (visible key, else `_`-prefixed), takes the name the variant child already carries, and wires as the child's own factory pair. The route builds the child's own node, not the parent, so it has no seat, and no route that seats the parent chains through it (`innerArmsOf` reads the child's own sub-factories only). Arms already claimed by a sub-factory (same child kind or same name) are skipped: when the arms sit in a real choice slot (rust `token_tree`), the seated path owns them.

### `packages/codegen/src/emitters/surface/ir-surface.ts::buildsHost`

Whether a form route builds its host rather than the form's own node: a route with a seat builds the host with the form in that seat, and one without (an alias wire) builds the form's node. `seatedFormKinds` reads it to tell a seated hop on a builder path. What continues under a seat is read from the host's entries (`nestedFormsOf`), which are all seated.

### `packages/codegen/src/emitters/surface/ir-surface.ts::hostRouteOf`

One sub-factory of a host as a route: a value arm whose value is a form (`armIsForm`), with the node of the kind its storage holds as its child (`valueKindOf`), or a direct node arm (no path, not a namespace arm). Both carry the property name of the slot they sit in (`seat`). Anything else is no route of the host.

### `packages/codegen/src/emitters/surface/ir-surface.ts::nestedFormsOf`

The forms a seated route reaches inside its child, read from the host's own settled entries: a direct child sub-factory (a value arm, or a node arm with no path; read from the arm, never from the name, since a rule name may itself hold `$`) is a nested form when the host carries the entry `<prefix>$<name>` for it and the sub is a form of the child (`armIsForm`). These are the entries `ir` emits under the route, and they stop where `nestedArmsOf` stops at a kind already on the derivation path, so a recursive form (`group` inside `group`) nests once and `ir` and `is` reach the same paths. The child's alias wires are never entries, so nothing nests through an alias wire.

### `packages/codegen/src/emitters/surface/ir-surface.ts::formRouteOf`

A route as a `FormRoute`: its name, child and seat, and, for a direct node arm, the forms nested under it (`nestedFormsOf`, keyed by the route's entry name).

### `packages/codegen/src/emitters/surface/ir-surface.ts::FlattenedVariantParent`

A variant's parent after its flattening.

### `packages/codegen/src/emitters/surface/sub-factories.ts::FlattenedSeat`

A seat after its flattening.

### `packages/codegen/src/emitters/surface/sub-factories.ts::FlattenKey`

The key a flattened seat is named by.

### `packages/codegen/src/emitters/surface/sub-factories.ts::FlattenSeat`

The function that flattens a seat.

### `packages/codegen/src/emitters/surface/sub-factories.ts::Seat`

A seat of a node: a slot a sub-factory fills.

### `packages/codegen/src/emitters/surface/sub-factories.ts::SeatSource`

Where a seat's value comes from.

### `packages/codegen/src/emitters/surface/spliced-envelopes.ts::splicedEnvelopeOf`

The spliced envelope of a nonterminal slot, or undefined when the slot has none.

### `packages/codegen/src/emitters/surface/sub-factories.ts::Seat::call`

The mount call the seat makes, when it has one.

### `packages/codegen/src/emitters/surface/sub-factories.ts::Seat::nested`

The nested arms of the seat, from the seat's direct hosts.

### `packages/codegen/src/emitters/surface/sub-factories.ts::mountCallOf`

The portable mount call a sub-factory makes.

### `packages/codegen/src/emitters/surface/sub-factories.ts::FlattenedSeat::always`

`true` on a flattened seat whose members always merge into the parent rather than nesting under the key.

### `packages/codegen/src/emitters/surface/sub-factories.ts::Seat::always`

`true` on a flatten seat that always merges its group's members into the parent rather than nesting them under the key.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::WrapperChain`

One holder slot's wrapper chain: the holder kind, the slot, the accessor that reads it, the wrappers it passes through by display kind (`wrappers`) and by stored kind (`storage`), and each wrapper's one slot (`slots`). The single stamp every hoisted surface reads: types, getters, `$with` setters, factories, loose `from`, the validators' config reconstruction and the `is` guards.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::wrapperChainOf`

The chain a holder slot hoists through, or `undefined` when the slot reads as its own wrapper: each wrapper holds one slot of nodes only and the slot holds one wrapper kind, the chain stops where a list sits in a list, and a hidden or leaf-holding wrapper is not hoisted. A wrapper spells only fixed tokens besides its slot, except an optional trailing separator written right after the slot (`isTrailingSeparator`), which it keeps.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::wrapperChainsOf`

Every holder slot's chain in a node map, in node order: the census of the hoisted surface.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::wrapperChainFor`

The chain of the slot named `slotName` of the kind `holder`, from a table built once per node map.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::wrapperChainOfSlot`

The chain of a slot object, from the same per-node-map table as `wrapperChainFor`.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::chainWrapExpr`

The arrow expression that wraps a hoisted value in its chain, innermost first: a list wrapper takes the items spread, a single wrapper takes the value, and a value read as a list wraps each item. When the chain can be empty, an empty value builds the emptied chain, or nothing for an optional holder. `from` starts the wrap at a later hop, for a value that is already the wrapper above it.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::hoistedCardinality`

The required, multiple and non-empty facts of a hoisted slot: required when the holder slot and every wrapper slot are, multiple when the slot or any hop holds a list, non-empty by the slot itself when it is a list, else by the chain's last slot.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::chainReadsAsList`

Whether a hoisted slot reads as a list: the slot is multiple, its last wrapper slot admits a list kind, or any hop is a list or holds one.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::endsAChain`

Whether `slot` is the last slot of some chain: a slot the hoisted surface reads its content from, so its own accessors keep the stored shape.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::isListHop`

Whether hop `hop` of a chain is a list or holds one: its wrapper is a list node or the wrapper's slot is multiple. The one per-hop list fact: `chainWrapExpr` spreads items at such a hop, `hoistedCardinality` makes the hoisted slot multiple, and `chainReadsAsList` reads the slot as a list.


### `packages/codegen/src/emitters/surface/wrapper-chain.ts::writtenSlotOf`

The wrapper's slot that `rule` writes: the slot its field names, else the slot its rule id names (`slotWrittenAt`). The wrapper walk's one answer to which slot a member writes, read by `isTheSlot` and `isTrailingSeparator`.

### `packages/codegen/src/emitters/surface/wrapper-chain.ts::isTrailingSeparator`

Whether `rule` is an optional trailing separator: an optional member that writes an option (a slot bound to a preference) whose every value is a fixed punctuation token (`compiler/model/node-map.ts::AssembledPunctuation`). An optional keyword option there (`async`) is no separator: a rebuild through the value would take the option's blank default and drop the keyword, so it stops the chain. The wrapper walk passes over one written right after the wrapper's one slot, as a list's optional trailing separator is passed over: the separator stays on the wrapper, a set through the wrapper keeps it, and a new build's options decide it. Typescript's `setter_parameters` holds its one parameter and an optional trailing comma this way, so the setters read their `SetterParameter` through it. An option anywhere else in the wrapper still stops the chain.

### `packages/codegen/src/emitters/surface/surface.ts::SurfaceFacts`

What the surface holds of a node.

`builderPath`: the path from `ir` to the builder for this kind (`ir.lineComment.docOuter` is `['lineComment', 'docOuter']`), undefined when no builder exists. `deriveSurface` writes it once the plan is known (`resolveBuilderPaths`); consumers read it through `surfaceOf` rather than resolving a path from names.

`builderPathAlternates`: every other `ir` path that builds this kind, present only when there is one: each owner route composed through each of the owner's own paths, and every supertype group the kind is a member of. A kind two owners declare (python `parenthesized_import_list`, under `futureImportStatement` and `importFromStatement`) lists both, and through each of them the `simpleStatement` group path to that owner. Paths under `strict`, `coerce` and the `synonym` role map are not routes.
### `packages/codegen/src/emitters/surface/surface.ts::surfaceOf`

The surface facts of a node. A node whose surface was not derived throws rather than reading as having no builder.

### `packages/codegen/src/emitters/surface/surface.ts::exportedIrKeyOf`

The node's `irKey` when the `ir` plan exports the node, undefined otherwise. The key stays on the model, naming the kind whether or not an `ir` member exists; the surface decides which of them do.

### `packages/codegen/src/emitters/surface/surface.ts::deriveSurface`

Derives the surface once, after compile: the `ir` surface goes on the node map's bag and each node's builder paths on its own. A second call on the same node map throws.

### `packages/codegen/src/emitters/surface/surface.ts::readFacts`

```text
/**
 * Read opaque facts back as a typed record. VALIDATOR / DIAGNOSTICS ONLY —
 * never call from compiler logic or an emitter's branching path.
 */
```

### `packages/codegen/src/emitters/surface/surface.ts::IrSurface`

What the model decided about `ir`: the keyed kinds (bundled and own-text), the flattened variant parents, the arm routes, the form routes, the plan, the kinds the plan exports and the spliced envelopes each slot takes.

### `packages/codegen/src/emitters/surface/surface.ts::irSurfaceOf`

The derived `ir` surface; a node map whose surface was not derived throws rather than deriving one on the spot, so every emitter reads the one surface the compilation decided.

### `packages/codegen/src/emitters/surface/ir-surface.ts::deriveIrSurface`

Derives the `ir` surface from a compiled node map. The derivations read hydrated slot values (the sub-factory walk's merge and seat shapes do), and each takes the previous ones' results. The kinds the plan exports (`exportedKindsOf`) and the spliced envelopes follow from the plan.

### `packages/codegen/src/emitters/surface/ir-surface.ts::exportedKindsOf`

The kinds the plan exports under a key of their own: the supertype groups, the flattened variant parents, and the bundle, keyword, own-text and pattern members.

### `packages/codegen/src/emitters/surface/ir-surface.ts::resolveBuilderPaths`

Resolves every node's builder path and alternates from its `OwnerRoutes`. The builder path is the node's own exported `irKey`, else its first declared route that resolves, else its contained route, else, when it is seated, its one supertype group; each route is composed through its owner's builder path. Every path is the node's own exported `irKey` followed by each route in `all` composed through each of its owner's paths, and the alternates are those paths other than the builder path, each spelled once. Paths are computed once per kind, so a route back into a kind being resolved has no answer: it throws, naming the cycle, rather than cutting the route and caching a result that depends on which kind was resolved first.

### `packages/codegen/src/emitters/surface/spliced-envelopes.ts::splicedEnvelopesOf`

The nonterminal slots a spliced envelope applies to, each with its envelope kind, across the whole node map. An envelope counts only when the plan exports it.

### `packages/codegen/src/emitters/surface/trivia.ts::COMMENT_IR_KEY`

The `ir` key a loose trivia string is built through: every grammar's `comment`.

### `packages/codegen/src/emitters/surface/trivia.ts::TriviaSibling`

A non-default arm of a polymorph with a full form: `lead`, the start-anchored regex of how its text can begin, `texts`, the same alternatives as literal texts when every one of them is a literal, and `builder`, the `ir` key that builds it (named in the refusal). A sibling with a pattern among its alternatives has no `texts`: it, and every sibling after it, is refused at runtime only, never at type level.

### `packages/codegen/src/emitters/surface/trivia.ts::LeadAlternative`

One way a kind's text can begin: a literal text or a pattern source. `siblingLeads` derives both the runtime regex and the typed `texts` from one list of these, so the two refusals read one fact. A pattern counts as literal only through a kind's `fixedLiteralText`; a pattern terminal never does.

### `packages/codegen/src/emitters/surface/trivia.ts::TriviaForm`

The kind a loose trivia string builds, the literal delimiters its full spelling carries (`open`, `close`; empty when the arm has none on that side), the coercer that builds it (the kind's `fromFunctionName`, which `ir.comment`'s coerce flavor also calls), and the sibling arms whose start a loose interior must not have.

### `packages/codegen/src/emitters/surface/trivia.ts::defaultTriviaForm`

The loose trivia form: the `comment` kind itself, or, when it is a supertype, its `arm.default` subtype; `open` and `close` are that kind's `fullForm` delimiters. Rust `line_comment` (`//`), python `comment` (`#`), typescript `comment_line` (`//`); none has a close. Undefined for a grammar with no `comment`; a default arm with no full form, or with a spelled delimiter, throws. There is no ranking across trivia kinds: a block or html comment is built only through its strict builder.

When the default comment kind is a polymorph, every other arm is a sibling (`siblingLeads`). A loose interior that starts the way a sibling can is refused, because its rendered text would read back as that sibling, or at best be ambiguous with it. The check needs no lexer precedence: whether a sibling could start there is enough. Rust `line_comment` refuses `/…` (doc_outer), `!…` (doc_inner) and `//…` (extra_slashes); python `comment` and typescript `comment_line` have no siblings.

### `packages/codegen/src/emitters/surface/trivia.ts::spelledTriviaTable`

The comment kinds a trivia position can tell apart from text spelled in full, or the reason the grammar has no such table; `undefined` when the grammar has no `ir.comment`. A trivia position holds every comment kind, so text given to it does not say which kind it is. Where each kind opens with fixed text and no opening begins another's (`spelledFormsClash`), the opening picks the kind, and that is the only thing about the text that is inspected. The forms are the kinds of the `ir.comment` supertype that have a full form, each with every fixed text it may open and close with, ordered longest opening first, which is the order the run time matches in.

A grammar whose `ir.comment` is one kind has nothing to choose between and gets a reason, not a table: its text goes to that kind's coercer as before. A kind with no full form takes no text and is left out.

The table does not replace the default: text that matches no form is the default comment kind's content (`defaultTriviaForm`), so `' x'` is a line comment in every grammar that has one. What happens inside the picked kind is that kind's own surface. A polymorph parent picked by `//` still refuses text that reads as one of its other arms.

The node model carries the table (`spelledTrivia`), where `sittir tool spelled-trivia` reads it.

### `packages/codegen/src/emitters/surface/trivia.ts::spelledFormsClash`

The sentence naming two kinds a trivia position cannot tell apart by how they open, or `undefined` when every pair is told apart. Two openings clash when one begins the other, which includes being equal, or when either is empty: a kind that opens with nothing (one whose only fixed text is a suffix) is opened by any text. Every spelling of a kind is checked against every spelling of each other kind.

### `packages/codegen/src/emitters/surface/trivia.ts::siblingLeads`

The non-default arms of a polymorph, each with its leading regex (the `leadSources` alternatives, compiled by `leadingRegex`) and its builder; none for a kind that is not a polymorph. A full-form coercer refuses an interior that starts the way one of them can. An arm with no `ir` key throws. The regex escapes the literals and groups the patterns; `texts` is set only when every alternative is a literal.

### `packages/codegen/src/emitters/surface/trivia.ts::leadSources`

The alternatives a kind's text can begin with (`LeadAlternative`): each literal, each pattern, and each symbol resolved through the node map. A kind that can begin empty throws, since any text could read as it, and so does one the node map cannot read.

### `packages/codegen/src/emitters/surface/diagnostics.ts::renderAsEntryRecords`

One blocking `render-as-entry-missing` record per external scanner token that has a factory and no text shape, named by the external rule and, when the token is read as another kind, by that kind too. The textless leaf kinds come from the built-from-text classification of the node map, so the check needs the surface derived; the externals and the kinds they are read as come from the evaluated grammar (`raw`), which still names the externals as the grammar's author wrote them. Records owned by a dead enrich mint are dropped (`withoutOrphanedGroups`).

### `packages/codegen/src/emitters/surface/diagnostics.ts::SurfacedCompilation`

A compilation after its surface is derived and checked: `compilation` carries the grammar diagnostics with the surface-side records in place (a compilation with none is returned as it came), and `blocked` is the records among them that stop generation.

### `packages/codegen/src/emitters/surface/diagnostics.ts::SurfacedDiagnostics`

The grammar diagnostics with the surface-side records in place, and the records among them that block: what a gate that has no compilation (a diagnosis alone) reads.

### `packages/codegen/src/emitters/surface/diagnostics.ts::DiagnosisToSurface`

What `surfaceDiagnosis` reads: the grammar diagnostics, the blocked subset, and the assembled model when there is one (`AssembledDiagnosis`). A gate's outcome and a `GrammarDiagnosticError` both have this shape.

### `packages/codegen/src/emitters/surface/diagnostics.ts::surfaceDiagnosis`

The same check over a diagnosis the front half assembled, whether or not the compile gate passed it, for `tool grammar-diagnostics` (which diagnoses an evaluated grammar without compiling a package) and for the generation gate when `compileGrammar` rejects a grammar: the surface-side records join the list beside the compiler's, and the ones that block join `blocked`, so one run reports every blocker. It completes the node map first (`completeNodeMap`), since the surface is derived over a hydrated map. A diagnosis with no assembled model (a blocker found before the front half ran) is returned as it is.

### `packages/codegen/src/emitters/surface/diagnostics.ts::surfaceCompilation`

Derives the compilation's surface once, if it is not derived yet, and runs the surface-side checks on every call: the records are computed once per node map and kept, and the blocking decision is made again from the current expectations and allowed codes, so a retry over the same compilation blocks as the first call did. The records go into `grammarDiagnostics` at `surfacedCompilerAt`, where the compile-time check used to put them, and they block as any grammar diagnostic does: `blockedRecords` over the grammar's expectations and the allowed codes. Both the generation gate and `generate` call it, so a compilation that reaches generation unsurfaced is checked the same way.

### `packages/codegen/src/emitters/surface/diagnostics.ts::interiorBacktrackingRecords`

The records for the regex of each structured token's interior (`interiorOf`), checked without its anchors. It is built from the slots' patterns and the literals between them, so a pattern that is safe alone can still back-track against its neighbour; the surface side owns it because the interior is an emitter fact, and the compiler's check never sees it.
