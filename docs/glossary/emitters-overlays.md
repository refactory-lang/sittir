# `packages/codegen/src/emitters/overlays` — Function Glossary

Per-function reference for `packages/codegen/src/emitters/overlays/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---

### `packages/codegen/src/emitters/overlays/polymorphs.ts::seatCount`

How many seats an entry carries, of every kind: flatten, elements, tuple and forwarded. `seatBearing` reads it, so a forwarding owner with forwarded seats is itself reached through its entry by its parents.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::seatBearing`

```text
/**
 * A child whose own overlay entry carries seats must be reached through that
 * entry, not its raw builder: the raw builder takes the unseated shape, so a
 * mount or seat wired to it would hand a seated argument (a group's config, a
 * tuple) straight to a slot that cannot take it. A seat is also what puts a
 * `strict` on the entry: a wire set of arms alone is a bare mount namespace
 * with none, and a leaf has no `strict` at all because its strict and loose
 * forms are one.
 *
 * A child in a cycle with its parent cannot be declared first, so it keeps
 * its raw builder: the seated form has no spelling that would resolve there.
 */
```

### `packages/codegen/src/emitters/overlays/polymorphs.ts::walkArms`

```text
/** Every arm entry a kind emits, nested ones included, with the key path each sits at. */
```

### `packages/codegen/src/emitters/overlays/polymorphs.ts::composeAcrossSlots`

```text
/**
 * Arms of one slot chain onto arms of another. A kind with two arm-seated
 * slots has to name both in one call — python `except a, b:` needs the
 * exception's `list` and the suite's `block` — and each arm on its own is a
 * whole route wrapping the parent, so a caller could otherwise pick only one.
 * A later slot's arms are emitted again under each earlier arm, applied to it:
 * `ir.exceptClause.exception.list.block.strict(…)`. The applied route needs a
 * name, since a call expression has no `typeof` for the parameter types.
 */
```

### `packages/codegen/src/emitters/overlays/polymorphs.ts::composeSeats`

```text
/**
 * Fold a kind's seats onto its own factory and give the result a name. Every
 * mount route then builds on that name instead of the raw factory, so a mount
 * carries the parent's seats rather than dropping them: `case_clause` seats
 * its patterns as a tuple AND mounts its suite, and both spellings must work
 * in one call.
 */
```

Each seated entry point is a function: one refusing overload, generic over its whole argument row (`refusingParam`), over a plain implementation that calls the composition. A constant typed by a generic rest signature could not take the composed function, whose parameters are fixed.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::shape`

#### body

```text
// The parent collapsed to a direct/value factory around some OTHER
// slot (a registered slot never counts toward that classification),
// so `ArgsOf<PF>[0]` is that slot's own value — not a config object
// this arm's key could ever have lived in. This arm's own key must
// itself be a registered slot, set only through the trailing
// options argument the parent factory now takes.
```

#### body

```text
// No key routes to the child, so the partition below would send
// every key to `rest` and hand the child an empty object. Say
// that directly instead of emitting a loop guarded by `false`.
```

### `packages/codegen/src/emitters/overlays/polymorphs.ts::tupleShape`

```text
/**
 * The method behind a tuple seat. The child's whole argument list rides the
 * parent's slot as an array, so a separated list keeps both its options bag
 * and its elements. An already-built child still passes through: an array in
 * that slot is the seated form, anything else is the parent's own input. Where
 * the slot is optional the seated form takes `undefined` too, so an input that
 * states the list only sometimes is one input.
 */
```

### `packages/codegen/src/emitters/overlays/polymorphs.ts::refusingConfig`

A form builder's config parameter in its refusing form, followed by the parent's options (`optionsOf`). The config is generic as a whole, which loses TypeScript's excess-property check, so it passes its own type as the declared input: the walk then refuses an undeclared key as well as an untyped node. An optional config is the rest tuple `refusingParam` writes, with the options inside it.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::optionsOf`

The trailing options parameter of a form builder, typed by its parent's options.

### `packages/codegen/src/emitters/overlays/portable/node-model.ts::emitPortableNodeModel`

`node-model-portable.json5`: a bound grammar's routes (`bindings/routes.ts::GrammarRoutes`), written beside `node-model.json5` and kept out of it, since the low-level model never reads them. Per kind, in kind order: the vocabulary kind it reads as by default; its read entries, most specific first, each with its placement, pins, compiled test (`read-tests.ts::readTestOf`) and template; its members, each with its route and build path (`null` where a member cannot be built back), and `flag` and `spelled` where the route carries them (a spelled flag has no path, yet a build reaches it by picking the kind); and its container unwrap. A slot is written by name; the slot itself is in `node-model.json5`. After the kinds, the `namespaces` section (`namespaces.ts::namespaceSection`). The pins stay beside the test because a build reads them; the predicates do not, since the test is their only reader-side form.

### `packages/codegen/src/emitters/overlays/portable/node-model.ts::readEntryRecord`

A read entry as the routes model writes it: its vocabulary path, placement, pins, compiled test and template.

### `packages/codegen/src/emitters/overlays/portable/node-model.ts::slotRecord`

A member route as the routes model writes it: its name and route kind with `routeRecord`'s facts, and `flag` and `spelled` where the route carries them.

### `packages/codegen/src/emitters/overlays/portable/node-model.ts::routeRecord`

A member route's own facts as the routes model writes them, by route kind: a slot by name, a `delimiter` route's items and lone-element kinds where it has them, and `null` for a build path it has none of.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::readTestOf`

A read entry's test, as the `PortableCondition`s that must all hold, lowered from the facts `routes.ts::testedFactsOf` selects. A condition's holder is the tested node when `up` is 0, else its `up`-th enclosing context node, the one at the same place as the entry's `within` kind; each `via` step is a slot by its numbers (`SlotSubject`), anchored as `routes.ts::slotAnchor` reads the pattern, and the plan holds over all the nodes the steps reach together, its own subject the last slot or the reached node itself (`SelfText`). The test on an item of the node's own list (`statedConditionOf`) comes first: most nodes have nothing in that list, which rules the claim out before its other slots are walked. Each pin is an `eq` on its slot of the claimed node, except on a slot that holds one keyword's presence (`PresenceKeywordOf`), where the slot's value is a boolean: a pin of that keyword is a presence leaf (`present`), and a pin of any other text, which no node could hold, refuses the entry. Each predicate's `CaptureSite` is resolved kind by kind, and a text comparison (`comparesText`) of a capture of an alias kind (model `modelType: 'alias'`) steps on through its one content slot, repeatedly, so its own text is compared where it lives (a kind test compares the alias node's own type, so it does not step in), as the parser sees an alias's text (`aliasContent`): the holder's slot for each selector (`bindings/routes.ts::slotFor`), and the next holder the selector's kind. Every slot becomes its number through `SlotSubjectOf`, the native node's own slot numbering (`render-module.ts::nodeSlotNumbers`), so a test reads a slot the way the native read routes it. A comparison of the node's own text an enum member's fixed text already decided (`ReadEntry.spelled`, `routes.ts::comparesOwnText`) is left out. Each child test (`bindings/routes.ts::ChildTest`) compiles as a predicate at its site (`childPredicate`), an exact count as two counts, and an absent slot as the negated presence of the slot on the node that would hold it (`absenceConditionOf`). Conditions that compile alike are kept once. Only the comparisons `comparisonOf` knows compile. Any other predicate, a capture under a wildcard, or a slot with no number refuses the whole entry, naming the kind, the vocabulary path and every reason. A partial test would classify nodes the entry does not claim.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::loweredPlan`

A condition's steps and its plan as one plan, each step a `child` around what follows. A condition speaks of all the nodes its steps reach together, so a `not` stays outside the steps: it holds where no reached node passes, and also where the steps reach none. Python's comparison chain is such a case: its claim denies one kind to the only operator there is, and two operators are a chain too.

How a part without `not`, `and` or `or` goes behind the steps is the caller's (`lowers`). A generated reader keeps the steps' anchors, which it reads over all items of a slot; a condition names places (`modifiers.ts::conditionPlanOf`).

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::ownFactOf`

The fact an entry states through an item of the node's own list (`ReadEntry.stated`): the list's slot, the test on the item, the slot that spells it and the two texts it compares. `portableFactOf` makes the same record from a list of the node around it. The test is the one the read table's condition for the entry has in its step into the list, so the item a reader takes out is one the condition held on. What the claim also tests on the node (`besides`) goes into `own`: the modifier of `@override` above a method named `f` alone must not be read above `g`. A reader skips it for the one fact that states the path it has already picked. An entry whose list no slot of its path holds is refused.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::slotsTestedPresent`

The slots a read entry's own tests prove to be there, named as a route names them (`camel` of the capture): `#eq?`, `#match?` and `#kind-eq?` on a capture fail where the node lacks it, so the entry never reads such a node. The check on required slots counts such a slot as given, though the grammar makes its field optional.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::absenceConditionOf`

The condition that a slot below or beside the read node holds nothing: its steps lead to the node that would hold it, and the plan is an `absent` leaf on the slot, so an item of a kind without the slot fails it, as the negated field's pattern names the kind. A site no slot answers gives the reason as a string. It runs on the same node as the condition whose capture the site leads to, so a container's fact tests one item for both the text it holds and the slot it leaves empty.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::childPredicate`

A child test as the predicate that compiles it: a text test is `eq`, an excluding test `not-kind-eq` over the excluded kinds, a kinds test `kind-eq` over its kinds, each at the test's site. A kinds test with no kinds reaches a slot that holds no node kind, and is refused with that reason.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::slotSubjectOf`

`SlotSubjectOf` over an assembled node map: a kind's slot, found by its model name, by its number among the kind's native node slots (`render-module.ts::nodeSlotNumbers`), keyed by the kind's stamped id, the numbering the language's slot functions answer with too (`client-utils.ts::querySlotRows`).

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::SlotSubjectOf`

A slot of a kind by its number (`SlotSubject`), or nothing for a slot the kind's node has no field for.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::Steps`

The slots, by their numbers, from a read entry's holder down to a predicate's capture, and the kind found there.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::stepsOf`

The steps from the kind a capture site starts at (the claimed kind, or an enclosing one `up` levels out) down its selectors, each anchored as `routes.ts::slotAnchor` reads its selector in its holder. The walk is `routes.ts::heldStepsDown`, the one the bindings use to pick the forms a claim reaches; this adds only the slot numbers. A step under a wildcard, one no slot of its holder takes, or one whose slot has no number gives the reason the predicate cannot compile instead.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::aliasContent`

The single content slot of an alias kind, as the step that reads through it, and the kind it holds when that is one kind.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::conditionOf`

A predicate as a portable condition, or the reason it cannot be one (`comparisonOf`). The capture's steps are followed, through any alias's content; the last step is the comparison's subject slot, or, when the capture is the node itself, sits behind an alias, or its last step is anchored, the node itself (its text, or its type).

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::comparesText`

Whether a predicate compares one capture's text (`eq`, `match`) rather than its kind: such a comparison takes exactly one text, and through an alias it reaches the content that holds the text.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::comparisonOf`

The plan a predicate compares with, given the subject it reads, or the reason it cannot compile: `eq` and `match` of one capture against one text, and `kind-eq` and `not-kind-eq` of one capture against kind names, which become an `is` of the ids of every kind a node of those kinds reads as (`readAs`), negated for `not-kind-eq`. A kind with no id is refused, and so is a pattern one of the plan's evaluators cannot answer (`@semmetree/common`'s `patternRefusal`), which would otherwise fail only when a query runs the plan natively.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::readAs`

The kinds a node of a kind can carry as its type: the kind itself and, for an enum kind, each member's kind, from the model's stamped enum members. The typed reader holds an enum node as its member's kind (a `private` modifier reads as `private_keyword`, not `accessibility_modifier`), so a type test on the enum kind admits every member. A branch's `variantOf` parts are not members: a variant of a branch is a part of its owner.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::PlanOn`

A comparison waiting for the subject it reads.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::PresenceKeywordOf`

The keyword a slot of a kind holds the presence of, or nothing for any other slot.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::presenceKeywordOf`

`PresenceKeywordOf` over an assembled node map: a kind's slot, found by its model name, read by `shared.ts::keywordPresenceValue`, the fact the language's slot functions answer with too (`client-utils.ts::querySlotRows`).

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::TypeOf`

A kind name's kind id, stamped from the generated id tables, or `undefined` for a kind with none.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::namespaceTree`

The tree of every vocabulary path a grammar reads (`NamespaceNode`), segment by segment and sorted. Each node's kinds are derived once from the read entries whose paths satisfy its facts through `portablePathHasFacts`. A crossing is admitted beneath each path that names its facts, even when another refinement separates its segments.

An alias the language holds gets a node where some read lies at or under what it reaches. A node's `targets` (`aliasTargets`, kept to those with reads) add their kinds to it, so a namespace holds what its aliases place beneath it.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::descendants`

Every node below a namespace node, each before its own descendants. The alias pass and the portable surface walk the tree with it.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::namespaceSection`

The `namespaces` section of `node-model-portable.json5`. Per depth (`NamespaceLevel`): the paths there, the distinct kinds whose read entries name a path of that depth, and the paths refining a path some entry reads (`expression.binary.add` under a read `expression.binary`). A change to the tree shows up in these numbers when the file is reviewed.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::NamespaceNode`

One level of the portable namespace tree: its dotted path, the kinds whose readings carry every fact it names, the `$path`s of the structures its guard holds for (`structurePaths`), and its child levels by segment.

Its `targets` are what the aliases at or beneath it reach in this language.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::StructurePaths`

The `$path`s a path's guard holds for: every `$path` that is one of `under` or lies under one, and each of `also`.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::structurePathsAt`

The `$path`s of the structures a guard of a path holds for. A structure is data without a language, so they are the vocabulary's: the path itself and what lies under it, and what the language's own aliases place there (`aliasTargets`), each a root in `under`; and in `also`, the kind paths that state the path's facts in another order (`declaration.member.method.public.static` at `declaration.member.method.static`), which no root covers. A grammar's own readings play no part, so a structure another language read is answered too. The structures module tests them at run time and `PortableStructurePaths` types them.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::readsStating`

The paths a language reads that state a path's facts, the broadest of them: one whose facts another of them already states is left out, and of two that state the same facts in another order one stays. A path of the contract's tree that no reading is spelled under (csharp's `declaration.member.operator.public`, read as `…operator.conversion.explicit.public`) has its surface guard written from the language's guards at these.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::MutableNode`

A namespace level while the tree is built.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::joinPath`

A path one segment deeper, from the root's empty path or a dotted one.

### `packages/codegen/src/emitters/overlays/portable/namespaces.ts::depthOf`

The number of segments in a path; the root is depth 0.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::keywordTestOf`

The test that a slot holds a keyword: a presence leaf when the slot is a boolean slot holding only that keyword (`presenceKeywordOf`), a text comparison when it holds the keyword among others. A read entry's pin and a flag's keyword both lower through it; a keyword a boolean slot cannot hold is refused.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::ownTextClaimsOf`

The read claims that test a node's own text, by path and kind id. A kind's claim carries `fixed` and `pattern` when its one read entry for the path has one condition, a `match` on the node itself, and the kind spells one text slot between fixed text. The generated build then tests the whole text before it builds, so `comment.block.doc` refuses `hello`, which would write `/*hello*/`. A claim without them is one the generated build can't check, and the emitter refuses that arm.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::distinctReadEntries`

The read entries an emitter writes, each read once: the first, in the order given, of the entries that share a vocabulary path, a container list (`claim.within`) and their tested facts (`routes.ts::testedFactsOf`), refining every path any of them refines (`ReadEntry.refines`). Two claims can read a kind alike, a claim on the name a kind is shown as beside the kind's own claim; the routes keep both, since each claim's placement is accounted from its entries, and the node model's read list (`emitPortableNodeModel`) and the surface's read records (`emitPortableSurface`) write their read once.

### `packages/codegen/src/emitters/overlays/portable/read-tests.ts::commentTextsOf`

For each comment path and kind, what stands in the kind's content that is no part of the comment's text: a doc path's mark, which its claim's `#match?` states as a literal opening and which follows the kind's own opener there, and the line break of a kind that ends at one (`lineTerminated`). A doc claim that tests no text claims a kind whose mark is a token of its own. A doc claim whose literal opening states no mark stops generation, since the text could not be told from the mark. A plain comment path (`comment.line`, `comment.block`) also states where its text would read as a doc comment (`plainDocStartsOf`), which a build keeps plain with a space in front, and the mark that closes the kind, which that test reads after the text.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::modifierPlansOf`

One kind's flags, each as the plan that tests it on a node of the kind. A member flag lowers its route: each step before the last becomes a `child` step over that step's slot by its number, at the place its anchor names (`throughStep`), and the last slot gives the leaf, presence for a flag slot, `keywordTestOf` for a keyword, and an `is` over the slot for a captured kind. A `delimiter` route tests the list's Trailing stamp; where one element alone still writes the separator (`SlotRoute.items`), the stamp counts only beside two items or more, or beside one item of a kind the list writes alone without it (`SlotRoute.singleElementNoTrailingKinds`, an `is` over the items). The `is` exists only on a list that has such kinds, and runs only when the count fails. A flag the kind's own form spells (`SlotRoute.spelled`) always holds, `{ op: 'and', of: [] }`; any other route with no path is refused. A claim flag lowers its read test when the test is node-local (no placement, no context condition); otherwise it depends on the node's context and is `null`, which a query refuses by name. A claim flag whose test still compares the node's own text, one no fixed text decided, is refused: a where plan reads no node's own text. A flag declared by several routes lists each distinct plan once and `or`s them. A flag both declared on the node and by a contextual claim is refused, as is a route that reaches no slot.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::ModifierPlansInput`

What `modifierPlansOf` plans one kind's modifiers from: its slot routes, the modifiers its claims declare, and how a slot's subject, a keyword's presence and a kind's type ids are read.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::conditionPlanOf`

A read test's condition as a plan that a query's condition asks. It names an item of a list by its place (`at`) and not by an anchor, because the two count differently: a query's anchored step counts the nodes of a slot, as tree-sitter does, and the read counts every item, a text or a hole included. A step to the only item also counts the items. No plan can name every item but the first, so a test with such a step is refused.

A comparison of a reached item's own text becomes one on the slot that holds it, which the native walk can evaluate.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::Refuse`

Stops the generation because no plan can test a modifier, and says why.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::isNative`

Whether the native walk can evaluate a plan: no comparison in it reads the tested node's own text. A test of the node's own kind is native.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::slotModifiersOf`

The flags each kind's slots can test, by stamped kind id and slot accessor, over the nodes `client-utils.ts::querySlotRows` rows (a kind id and at least one slot), so the two tables key the same slots. A slot's kinds are the concrete parse kinds of the values its accessor returns, so those of the innermost slot when it reads through other nodes (`kindsOf`; `emitPortable` passes `valueParseKindsOf`, then `expandToConcreteParseKinds`, then `memberKindsOf`, since a slot that holds an enum stores its member's kind id, which is the kind whose fixed text spells the flag). For each flag one of them declares (`flagPlansOf`'s plans, by kind name), the entry is a `SlotFlagTest`: its `types` are the ids of every kind whose plan always holds (`isAlways`: `and` over no plans, a flag the kind's fixed form spells), expanded as `ofType` expands a kind (`typesOf`), and its `kinds` are the stamped ids of the kinds whose plan reads their own slots, which the recorder tests with that plan on the node the slot holds. One kind that declares it through its context (`null`) makes the flag a refusal naming that kind (`SlotFlagRefusal`), since no plan the slot's owner runs can read the held node's context; the first such kind in the slot's order wins over the rest. A slot with no flag has no entry, and a kind with no such slot has no row. Two nodes stamped with one kind id must agree on the row. A row carries its node, so the surface declares the readable flags on the node's interface without finding it again.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::SlotModifiersInput`

What `slotModifiersOf` reads: the nodes, the kinds each slot holds, each kind's modifier plans, and a kind's own id beside every id it is read under.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::SlotModifiersRow`

The modifiers one node's slots admit, by slot and then by modifier name.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::SlotModifier`

One slot's entry for one flag: the sorted ids of the kinds the slot can hold that always carry it and of those that carry it by their own slots (`SlotFlagTest`), or the refusal naming the kind that declares it through its context.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::isAlways`

Whether a flag plan always holds: `and` over no plans.

### `packages/codegen/src/emitters/overlays/portable/modifiers.ts::ClaimModifier`

A claim that declares a flag (`ClaimFact.modifier`), as `flagPlansOf` reads it: the flag, its entry's read test, and whether the entry is placed under other kinds.

### `packages/codegen/src/emitters/overlays/portable/index.ts::emitPortable`

A bound grammar's two portable outputs from one route resolution: `node-model-portable.json5` (`emitPortableNodeModel`) and `src/portable/index.ts` (`emitPortableSurface`). Both use the same read tests and kind ids, so the reviewed model file and the runtime table cannot drift. A read test's kind tests carry kind ids from the same id tables (`TypeOf`). It also lowers each kind's flags (`flagPlansOf`), a captured kind expanded by membership as `ofType` expands it (`membershipKindsOf`, so an enum kind stands for the member ids a read stores), into the surface's `queryFlags`; two kinds that share a kind id must lower to the same table. A kind with a node interface (`shared.ts::isSlotBearingCompound`) also lists its flags, those that do not depend on the node's context, by its type name (`flagTypes`); a kind read as a kind-id leaf has no node to declare them on. Those flags reach a query through the slots that hold the kind instead: `slotFlagsOf` expands each slot's flags into `querySlotFlags`, and each node interface lists, by slot accessor, the flags a slot test can read there (`slotFlagTypes`: every flag of the slot that is not refused).

### `packages/codegen/src/emitters/overlays/portable/index.ts::PortableOutputs`

The portable overlay's two emitted files: the routes model (`node-model-portable.json5`) and the typed surface (`portable/index.ts`).

### `packages/codegen/src/emitters/overlays/portable/index.ts::PortableOutputs::map`

The grammar's map with its exact sets (`PortableMapOutput`), from the same routes as the other portable outputs.

### `packages/codegen/src/emitters/overlays/portable/surface.ts::emitPortableSurface`

`src/portable/index.ts`: the types of a bound grammar's portable surface. It holds no value. `PortableIds` names, per path, the union of the kind ids read at or under it (`namespaceTree`). `PortableKindsAt` and `PortableIsAt` type each path's `kinds` node (its `$path`, or at a vocabulary namespace its `$namespace`) and guard (`PortableGuardAt` over `NodeGuardTypes`, which names the path's ids, the grammar's node union from `./types.js` and its `TSKindId`, so a node or kind id of another language, or a node widened to a bare `$type`, is refused at compile time, and a kind id narrows to the path's ids), both with their child segments, each referring to the next path by key. A path is reached only by its full path: no segment is linked under a further ancestor. `PortableKinds` and `PortableIs` are the roots. `PortableTested` names, per path, those of its ids that the guard has to look into, by the same test the generated guard makes (`guardedPathsOf`); a path whose kinds all decide it has no entry. `SurfaceGuardTypes` adds the structures a portable surface's guards also take. A path whose kind has modifier steps is typed by `PortableGuardSteps` instead, and `PortableLeads` names the paths its steps lead to (`leadsOf`); the kinds beneath it stay its members as they are. `PortableTexts` names, per path, the texts its guard takes: the fixed text of each kind read at or under it, a literal's excepted, and the texts a claim reads there (`textsClaimedAt`). In `./types.js` it fills the grammar's `PortableReads` with its `PortableIds` (`interface PortableReads extends PortableIds {}`), merged by declaration into the empty interface the types module declares, so a parsed node's query views narrow a portable kind by the paths this grammar reads, and a grammar without bindings, which has no portable module, keeps it empty. It also declares each flagged kind's flags on its node interface there (`readonly __flags__?: …`, `flagTypes`), merged by declaration, so a recorder's `is` takes only the flags the view's kind declares (`types/src/query.ts::FlagOf`), and declares each slot's readable flags beside them (`readonly __slotFlags__?: { readonly <accessor>: … }`, `slotFlagTypes`), so a slot's `is` takes only those (`types/src/query.ts::SlotRef`). The grammar's `api.ts` imports this module, and its index imports `api.ts`, so the declaration is in every program that imports the grammar package, portable surface used or not.

### `packages/codegen/src/emitters/overlays/portable/surface.ts::fixedTextsOf`

Gives the texts a path reads as: the fixed texts of its kinds, but not those of kinds that hold a value (python's `True`), which read as the value, and the texts its claims fix (`textsClaimedAt`). The surface types a path's guard and bare text by it (`PortableTexts`), and the generated build takes just these texts in place of the path's structure (`refuseOtherPath`).

### `packages/codegen/src/emitters/overlays/portable/read-table.ts::portableReadTable`

A bound grammar's read table (`PortableReadTable`): each path's kind ids, each kind id's read entries in read order (placement kinds nearest first, `null` for a wildcard, and the compiled test), its container-spelled facts, every fixed kind's text, the modifier plans, and the plans of the values its paths keep. Kinds the parser shows by one name share one id, so their entries are written once under it and a path's ids are listed once each. A kind that is read and has no kind id fails generation, naming it.

### `packages/codegen/src/emitters/overlays/portable/read-table.ts::PortableReadTableInput`

What `portableReadTable` states, by kind name, before the kinds are resolved to ids.

### `packages/codegen/src/emitters/overlays/portable/path-values.ts::pathValuePlansOf`

The plan of each value that a kind's path can keep, such as `static` or `private.protected`, so that a condition asks for it as for a modifier the structure lists. The plan holds on exactly the nodes that the guard of that value holds for: both decide by `portablePathHasFacts`, so a wider access holds for the narrower ones too.

A kind also gets a plan for the values it never keeps itself, where another kind read under the same vocabulary kind, or under one above it, keeps them. That plan never holds. Without it, a condition over all methods would be refused because one kind of method can't be private. The plan is `null` where a claim that needs the node's container can keep the value, since a condition sees the node alone. Generation stops on a value that no plan can test.

### `packages/codegen/src/emitters/overlays/portable/path-values.ts::PathValueInput`

What `pathValuePlansOf` needs: each kind's claims that the node alone decides, the paths of its claims that need the container (`placed`), the vocabulary kind and the values of a path, and whether a slot holds one value (`HoldsOne`).

### `packages/codegen/src/emitters/overlays/portable/path-values.ts::pathValuePlan`

The plan that holds on a node whose path one of the kept paths is, for one kind's claims. The read takes the first claim that holds and that no holding claim refines. Put in an order with the refining claims first, this is a list in which the first claim that holds decides. So the value is kept where one of its claims holds and no earlier claim of another value does.

Written out, that repeats itself a lot, so the plan leaves out what something else in it already decides: a claim that can't hold beside the value's own (`areApart`), a condition that another implies (`looksInto`), and a claim that a wider one covers. What the remaining claims share is written once (`factored`), and so is each step into a slot (`joined`).

An exclusion that several claims share is written once around them (`sharedIn`, `planOfRows`). So claims that alternate between keeping the value and not give a plan as long as the claims, where one exclusion list per claim would grow with the square of their number.

It is refused where no order exists: a claim then wins over another only when a third one holds as well. Where `holdsOne` says no, a slot counts as a list, which makes the plan longer and never wrong. The unit test compares plan and read over claims taken at random.

### `packages/codegen/src/emitters/overlays/portable/path-values.ts::HoldsOne`

Whether a slot holds at most one value, for every kind the subject names. One value has one text and one kind, so two different texts can't both hold there, and two questions about that value can be asked in one step. In a list they can be about two items.

### `packages/codegen/src/emitters/overlays/portable/path-values.ts::Asked`

What `pathValuePlan` needs beside the claims: whether a slot holds one value, and how to refuse.

### `packages/codegen/src/emitters/overlays/portable/path-values.ts::withPathValues`

A kind's listed modifiers and its path's values under one name each. Where a name is both, for two forms of one kind, either one answers, and it depends on the context where the listed one does.

### `packages/codegen/src/emitters/overlays/portable/path-values.ts::askedPlansOf`

The plans a condition can ask for, by kind, from a written read table: the listed modifiers with the path's values. The reader keeps to the listed ones alone (`PortableReadTable.modifiers`), since it writes the path's values as the path.

### `packages/codegen/src/emitters/overlays/portable/guarded-paths.ts::guardedPathsOf`

The paths a language's guards are written for, each with the kinds that decide it and those that need the node. A kind decides a path when every path it can read as holds the guard's path; a kind that can also read as none decides nothing. The guards and `ofType` are both written from it. A path a claim reads texts at or under has those texts too (`textsClaimedAt`).

### `packages/codegen/src/emitters/overlays/portable/guarded-paths.ts::ClaimedText`

A text and the path a claim reads it as, where the text is the whole of a node with slots, so no kind is fixed to it (python's `str` in an annotation, `type.primitive.string`).

### `packages/codegen/src/emitters/overlays/portable/guarded-paths.ts::claimedTextsOf`

A grammar's claimed texts, one for each arm of the build table that states its text (`PortableBuildArm::text`). The guards, the types of the portable surface and the generated build all take them from here.

### `packages/codegen/src/emitters/overlays/portable/guarded-paths.ts::textsClaimedAt`

The claimed texts whose path lands at or under a path or one of its `targets` (`portableRowHasFacts`), sorted, each once: those its guard takes though no kind spells them.

### `packages/codegen/src/emitters/overlays/portable/guarded-paths.ts::textKindsOf`

The kinds each token text spells, for a guard given a text. A literal's text is a value, not a word of the language, so literal kinds are left out.

### `packages/codegen/src/emitters/overlays/portable/stepped-kinds.ts::steppedKindsOf`

The kinds of a grammar whose modifiers need steps (`needsSteps`), with their modifiers. The builders, the guards and the types of both are written from this one list, so they offer the same steps.

### `packages/codegen/src/emitters/overlays/portable/stepped-kinds.ts::steppedGuardsOf`

What the guards' modules need of each such kind: the values its paths keep and the names it lists.

### `packages/codegen/src/emitters/overlays/portable/stepped-kinds.ts::listedModifiersOf`

For each name that some kind lists, the grammar kinds whose node can have that modifier, each with the test from the read table. The reader's `$modifiers` and the queries' `is` are written from the same tests. A modifier of a node's surroundings has no test on the node (`null` in the table), so no node answers for it. The list isn't divided by kind: a step's guard asks the kind's own guard first.

### `packages/codegen/src/emitters/overlays/portable/surface.ts::PortableSurfaceConfig`

What the portable surface is emitted from: the grammar's node union type name (`grammarNodeTypeName`), its paths nested by segment (`root`), the kind-id expression of a kind, which of a path's kinds its guard has to look into (`isTested`), the kinds with modifier steps (`stepped`), the name of the grammar's map, which lists each path's modifiers, what gives a path's texts (`fixedTextsOf`), the type names that declare each kind's flags, and those that declare each kind's readable slot flags.

Its `aliases` are those the grammar's composition holds: each gets a node with `$namespace`.

### `packages/codegen/src/emitters/overlays/portable/portable-map.ts::PortableMapInput`

What a grammar's portable map is written from: the read routes, the grammar input, the node map, the kind entries and the build table.

### `packages/codegen/src/emitters/overlays/portable/portable-map.ts::PortableMapInput::routes`

The grammar's read routes: for each kind, the vocabulary entries it claims and the member routes of each.

### `packages/codegen/src/emitters/overlays/portable/portable-map.ts::PortableMapInput::input`

The grammar input the bindings were derived from, which supplies the model the reads are typed against.

### `packages/codegen/src/emitters/overlays/portable/portable-map.ts::PortableMapInput::nodeMap`

The node map that gives each kind its type name and, through the kind entries, its kind id.

### `packages/codegen/src/emitters/overlays/portable/portable-map.ts::PortableMapInput::claims`

The build's `claims` (`PortableBuildOutput::claims`).

### `packages/codegen/src/emitters/overlays/portable/portable-map.ts::PortableMapInput::covered`

The read entries no node of their kind reaches, which the exact sets leave out: a base entry whose refinements cover every case of its kind (`covered.ts::familyCoverageOf`), and an entry whose child tests its kind can't pass (`routes.ts::holdsChildTests`).

### `packages/codegen/src/emitters/overlays/portable/portable-map.ts::PortableMapInput::kindEntries`

The kind enumeration entries, which give each kind its id.

### `packages/codegen/src/emitters/overlays/portable/portable-map.ts::PortableMapOutput`

A grammar's map (`GrammarMapOutput`) with the exact sets its slots are typed from and the paths the grammar reads as structures and as text. The build and the projection emitters take the same sets, so a slot's type, its build and its read agree.

### `packages/codegen/src/emitters/overlays/portable/portable-map.ts::emitPortableMap`

The one derivation of a grammar's exact sets and of the map written from them: `exactReadsOf`, `exactSetsOf` over those reads, then `emitGrammarMap`.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::GrammarMapOutput::fits`

The source of the map's fit assertion, written to `PORTABLE_FITS_TEST`. The map module carries no assertion of its own, so it type-checks while it still has misfits.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapInputsOf`

Per path in the portable map, the input shapes that path accepts, sorted by codepoint. A text-built path always accepts a bare `string`, and a number or boolean path accepts its scalars (`scalarInputsOf`), so a slot whose type holds it admits a bare number or that bare boolean. A path whose scalar build is shared with another path's build also accepts `{ readonly $path; readonly $value }` for the owning path.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapNodesOf`

Per path, the sorted discriminant ids of the kinds that read it. Each read kind contributes its discriminant to every path its read reaches (`readPathsOf`), so a path's `nodes` entry lists the kinds that yield it.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapDecided`

Per path, the slots whose structure without `$path` is read as one decided path, with that path. The map writes them as `decided`, and the build emitter takes the same entries as its input.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::ScalarInput`

The TypeScript type a path's bare scalar takes in the map's inputs: `number` for an integer or a float, `bigint` for a bigint, and, for the value a literal arm reads, `true` or `false` for a boolean and `number` for a number.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapDecidedOf`

Derives `MapDecided` once, from the exact sets: for each path and slot, the slot's only path built from a structure (a vocabulary kind with no `$value`), when the read views it. A slot with several, or with one the read doesn't view, has none.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::scalarInputsOf`

Per path the build table builds from a scalar, the sorted TypeScript types of those scalars (`ScalarInput`): the types of the numbers its `builds` arms take, and, for a path whose every arm is a literal arm that reads a value, the type of each arm's value (`scalarInputOf`). The map's inputs admit them at the path, so a slot whose type holds a number path admits a bare number and one that holds a boolean path admits that bare boolean, and the generated slot function's parameter takes the same types.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapFactsOf`

The facts each path's `$at` can name, from the build table: per path whose arms spell facts, each fact and its spellings' texts, deduplicated, both in codepoint order. The grammar map's `facts` types each spelling from its text: one part as its literal, a text split at holes as a template literal with `${string}` where each hole sits (the setter's `` `${string}.setter` ``). The fact names alone travel on through the typed output to the emit input, where the generated build refuses an `$at` that names a fact its arm doesn't set.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapFacts`

What `mapFactsOf` returns: per path, each fact the path's arms spell and the texts of its spellings, each text in the parts around its holes.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapFormsOf`

Each path's forms, from the facts (`FormFact`) of each of its build arms. A path has one form for each set of routes an arm places (its `owners`), and one more for each way to meet what a route is stated beside (`requires`, and the other keys of an optional branch). The facts come from three places:

- The arm's pick tests: the members they require present or absent, the members a kinds test narrows, and a member a `spelled` test states, typed as its text.
- The arm's routes: a list holds at least one or two items by the least `minimum` of its routes, and one at most where every route seats a single item, or a single value in a slot that takes one value or a list. A member the arm has no place for is absent, or an empty list where the vocabulary declares a list. A member is required where its presence is what tells the form from another one that puts something else in the same place: rust's closure has a `body` or `statements`.
- What a route is stated beside: python's `exec` takes `locals` only with `globals`.

Two forms that differ only in one member's presence are written as one that leaves it open, and a form that another one covers is dropped (`joinedForms`). A form that requires a member the vocabulary doesn't have at the path would admit an input that lacks it, so it is left out as long as another form remains. It stays where the path is read from several kinds and the member is a slot, since a slot can hold the path by that kind's name and read it so. A path whose arms are all told apart by a text states `never`, since no structure of it builds. What only the path's modifiers decide is not stated: a union over `$modifiers` would make every read of the path a union.

A path with a form that states nothing is left unformed, so its read and input stay as the vocabulary declares them. It also returns the slots a kinds test names that have no exact set.

`arms` holds the same forms for each arm of a path in `ExactArms`, by kind, with every slot narrowed to what that arm holds. A build arm belongs to the kind of the node it builds; a kind no build arm of the path builds states what its slots hold alone. An arm whose forms are the whole path's is left out, and a slot holding it reads as the whole path. A kinds test narrows a slot to the paths one of the slot's readers of those kinds reads as: a plain rust struct's tuple arm tests for tuple fields, which its reads never give, so that form's `fields` holds nothing.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::FormFact`

One thing a form says of a member: that it is `required` or `absent`, that its list is `empty`, `nonEmpty`, holds `twoOrMore` items or `atMostOne`, or that it is `typed` more narrowly than the path declares it.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::FormFacts`

A form as the set of its facts, keyed by their JSON, so that two forms are compared fact by fact.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::joinedForms`

The least list of forms that admits what the given forms admit: a form whose facts include all of another's is dropped, and two forms that differ in one fact, a member required in one and absent in the other, or a list never empty in one and empty in the other, become one form without that fact. It repeats until neither applies. Without it a path with several optional places would be written as every combination of them, and an error message or a hover would list them all.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapForms::arms`

The forms of each arm of a path, by the kind it is read from. The map writes at the path, as `$arms`, those that some read type in it names (`namedArmsOf`). A folded copy has no name of its own, so its arm is named after the kind it is folded into and its kind id (`pair$468`), as its type is (`emitters/types.ts::foldMemberNameOf`).

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapForms::neededLists`

For each build arm of a path and each of its forms, the slots that take a list and that the form's type asks for (`NeededLists`). The generated build refuses one that is left out by name, where it would otherwise write an empty list. Type and build read the same facts here: a slot the vocabulary requires, one the arm's pick test requires, or one whose presence tells the form from another.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapArmsOf`

The type of each thing a slot's exact set holds: a path as `V.Read`, `V.Text` or both, or as `V.Structure` where the slot reads no bare text (`ExactSet::structured`), a text, a scalar, `null` for a hole, an unmapped kind, and the low-level nodes a raw arm keeps. A path is read with a third argument, the kinds of the arms the slot holds, where the map states a form for each of them and the slot holds only some of the path's arms, or an arm of the path is picked by its holder. A builder takes such an arm apart from the path's others, so a slot that holds them all reads them apart too: a java constructor's body holds method calls (`f(x)`) and constructor calls (`<T>this(x)`), and one record of both would not say which of them takes type arguments, nor be the builder's input. `held` collects those reads by their text, and `namesOf` gives the same names per path a slot takes, which the build's item types use.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapArms::held`

Each read type written with arm names, by its text, with the path and the kinds it names.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapArms::namesOf`

For each path a slot reads by its arms, the names of those arms.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::namedArmsOf`

The arms the map has to state: those the read types in it name, and those the forms of these arms name in turn. A read type that names an arm with no stated form stops generation. Stating every arm would write forms no type reads.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::GrammarMapOutput::slotArms`

Per path and slot, the arm names of each path the slot reads by its arms (`MapArms::namesOf`). The build emitter writes them into its item types (`PortableEmitSlot`), so a builder's items and the read at the same place name the same arms.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::tailsOf`

The tails of the paths one slot admits: for each admitted path, its shortest dot-suffix that no other admitted path ends with or is, when that is shorter than the path itself. A path the slot takes only as text (one that isn't `viewed`, such as Python's `type.primitive.string` in an annotation) is given by no `$path` there, so it has no tail and makes no other path's suffix ambiguous: `string` still names `literal.string`. A slot admitting one path has no tails, and a path that is another admitted path's suffix (`x` beside `a.x`) keeps only its full name, as `a.x` does. Rust's return `expression` gives `expression.binary.arithmetic.add` the tail `arithmetic.add`, since `expression.assignment.compound.add` also ends with `add`.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::spellingsOf`

One slot's tails by admitted path: every `$path` other than its own that names it there.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapTailsOf`

Derives `MapTails` once, from the exact sets (`tailsOf` over each slot's paths), beside `mapDecidedOf`. A slot that takes a family's default form also takes it by the head's path (`headOf`), so `identifier.simple` has the spellings `simple` and `identifier`, and in a slot of its own `identifier` alone. No other path of the slot gets the head as its tail: rust's `macro.identifier.metavariable.identifier` is `metavariable.identifier` beside a plain name. `slots` holds the slots that take tails, and `every` all the grammar's slots: a slot only in `every`, as the name of python's special methods, whose text the map narrows, takes the head's path and no other tail. A tail that is the full name of another path in the grammar fails generation with `portable-emit-tail-is-path`, on every path, so a `$path` that names a path always means that path.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapTails`

Per path and slot, each admitted path that has a tail, with its tail. The map writes them as `tails`, which the input types read as another `$path` spelling of that path in that slot, and the build module writes each as another `case` label in the slot function. Nothing maps a tail at run time.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::scalarInputOf`

The `ScalarInput` of the value a literal arm declares: `true` or `false` for a boolean, `number` for a number.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapFoldNarrowings`

The two questions the portable map asks of fold narrowings (`mapFoldNarrowingsOf`): `typeOf`, the type text of the narrowings one position admits together, and `rawOf`, the narrowings a kind under a fold takes in a slot's set.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapFoldNarrowingsOf`

Answers `MapFoldNarrowings` from the codegen's fold narrowings (`emitters/types.ts::foldNarrowingsOf`). `typeOf` writes one narrowing as its name and several as one object type: the first's `$type` and, for every accessor any of them narrows, a read that `Extract`s each narrowing's read in turn, a narrowing that leaves the accessor alone contributing the fold's own read. `rawOf` gives, for a kind under a fold, the combinations a slot's set admits for that fold (`ExactSet.narrowings`) that include the kind's own narrowing, else that narrowing alone; it is undefined for a kind with no narrowing.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapNarrowings`

The narrowings the portable map holds per path: for each slot whose set admits a child path under narrowings that differ by arm, that child with the combinations every arm admits (`ExactSet.narrowings`, kept only for children the set holds). The map imports every narrowing type these name. A child with no combination is typed `never`, so the slot takes a structure of it and no node.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapNarrowingsOf`

Collects `MapNarrowings` from the typed slot sets, leaving out every slot with no narrowed child and every path with no such slot.

### `packages/codegen/src/emitters/overlays/portable/refused-texts.ts::refusedTextsOf`

The words each slot of each path refuses, for the types of the portable build, read from the table the build functions are generated from. A word counts at a slot only where no form of the path takes it there and at least one refuses it, so the types refuse nothing that builds. It is taken where it is the text of a token, where a form of the path is told by it (`labels: ['default']`), and where the leaf the text becomes doesn't refuse it. A slot whose text is rewritten before it is built refuses none.

`root` holds what differs for a path that is built on its own, where the forms only a holder builds don't count: java's `super` is a callee only in a constructor's first statement. What one place of a slot takes and another refuses passes the types, and the builder refuses it.

### `packages/codegen/src/emitters/overlays/portable/refused-texts.ts::RefusedTexts`

The words a slot refuses, and the modifier with which it takes them all (`unless`), since the builder then rewrites the text.

### `packages/codegen/src/emitters/overlays/portable/refused-texts.ts::SlotTexts`

The refused words by path and slot. A plain name's own are at `$value`.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::MapWrappers`

The wrappers the portable map holds per path: for each slot, the kinds of the nodes it takes around what it holds, `decorated_definition` in the `statements` of python's `file`. A slot that takes none is left out, and so is a path with no such slot. The map's `wrappers` types what a slot takes as input. A read returns the structure inside, with the wrapper's slots and modifiers on it, so the types of reads never name a wrapper.

### `packages/codegen/src/emitters/overlays/portable/grammar-map.ts::mapWrappersOf`

Collects `MapWrappers` from the build table, through the seats the build itself places a built wrapper by (`kindsWithWrappers`), so the types and the run time take the same nodes. A kind that one of the slot's paths already builds is left out.

### `packages/codegen/src/emitters/pinned/portable-build.ts::emitPortableBuild`

The portable build module's entry in `EMITTERS`: it writes the module with `emitPortableModule` through the builders it is given and returns the program as the root to render, its diagnostics naming the module they are about.

### `packages/codegen/src/emitters/pinned/portable-build.ts::emitPortableModule`

Writes a grammar's portable build module through the pinned TypeScript builders: a function per path the emitter compiles whole, each slot placed through its slot function, and only the helpers and imports those functions use. It returns the program with the diagnostics of what it left out. A grammar with fold narrowings gets `NarrowingMember` imported from the surface package beside `SupertypeSurface`: a root path function's type is inferred when no arm is a narrowed kind, and an inferred type that holds a fold's narrowed surface holds that key, which the declaration of `portableBuild` can name only when the module imports it (python's `pattern.element.spread.map`, once its pattern reads through a fold). A fold's builder returns that surface too, so a module where a root path's arm builds a fold (`PortableEmitInput::folds`) imports the key as well (typescript's `type.expression.binary.logical.or`, built by `or_type_expression`). The emitter cannot see which inferred types hold it, so it imports it for every such grammar or module; only declaration emit reads it. A path it can't compile whole is left out with `portable-emit-unfit-slot`, never written with an empty body. An arm that builds only in a holder's slot has no path function to leave out: a path whose every root arm is such an arm (`seated`, with no builder) is skipped, and an arm that a slot function reaches and that can't be compiled gets the same row under its own path, since that slot refuses the structure at run time. An arm with neither a builder nor a `seated` call shape is a fixed-text kind's, a `literal` arm's among them: it builds as its kind id, the token the low-level builders take as it stands.empty`, `identifier.super`, typescript's `default` where it reads as `identifier`). Such an arm that takes slots, presets or flags is left out. A path that picks among such arms by a text tests the text its input states: a text kind's root takes the text itself (typescript's `type.primitive`), a path its override reads as text takes that text too (typescript's `expression.meta`), and a holder, whose structure cases have already narrowed the value to a structure, tests its `$value`. The last arm keeps a text test, as it keeps a literal one: an arm that takes nothing has nothing else to refuse with, so a structure that states none of the texts is refused. It keeps its presence test too when that test needs a slot its kind leaves optional (a route whose first step is optional): rust's `S { a }` and `S(a)` each need their own list, so a construction that gives neither list or both is refused rather than built as the last arm. A root that no arm builds raises `noFormBuildsError` with each arm's presence test, so the refusal says which slots each form needs. A path whose input states no text to test is left out. A preset walks its steps as a slot does (`descend`), so it may sit any number of steps deep and behind a mount, a keyword as its kind id or a text through its leaf builder. A modifier's `unset` presets fill their keys where the structure does not state it: typescript's `optionalChain` writes `?.` when stated and `.` when not. A count seat's slot function takes a number and wraps it through the seat's containers, refusing anything else as `unbuilt`; the builder it reaches refuses a count below the slot's least. A builder whose config holds an optional branch (`PortableBranch`) is called on whether the branch's needed slot is stated, the branch absent or present as a whole; an arm that routes a branch slot through more than one step, or routes one without the needed key, is left out.

Where every seat of a slot that takes a value is inside the same mounted or flattened container, that container is a step of the route like any other, so the arm's holder is built through it (`entered`): rust's doc comments, python's slice step. A flattened container that holds slots of its own fills them from the structure it wraps, so the slot function returns an object of the container's keys, which the holder's input spreads, and a node of the kind around both goes under the key the route names: rust's `fn f(#[a] self)`, whose receiver and attribute are two keys of the parameter list.

A container that holds slots of its own (python's decorated definition, typescript's labeled statement) fills them from the structure it wraps, and an arm's facts spelled there join that slot's items at the index `$at` records, in the spelling `$at` names by its stamped text (the first spelling when it names none). Where an arm fits seats that wrap it differently, the generated code takes the first seat whose containers hold every such slot the structure states or a set fact fills; a slot no seat holds is refused with `unrouted`. Where the seats' containers set flags on the arm's kind (rust's `#![allow(x)]` sets `inner` on its attribute), it takes the seat that sets exactly the flags the structure states, and builds the element without them (`withoutFlags`), so the arm's own flag check never sees a flag its seat spells. A container's `through` keys and a seat's refined kinds belong to the read: the build wraps in each container's builder and places a node by its kind. The root does the same over the bare node, the container that spells the arm's facts when it has any, and each chain of containers that sets a flag on the arm's kind (`modifierSeatsOf`) or holds a slot of the path, so a root path with a fact set, or with a flag or a slot that a container spells, builds that container itself: rust's `expression.call.macro` with `terminated` builds `a!();`, and python's `declaration.function` with `decorators` builds the `decorated_definition`. Such a path's function returns the node its caller's input leads to: it is declared with one signature (`StatedInput`, `WrappedBuild`) over a body that takes the plain input, so nothing is asserted and nothing runs more. A path that always fills its container (python's getters, whose `@property` is a fact) returns the wrapper's type alone. A node or a text placed by its kind skips a seat whose container holds a slot that is never empty, since nothing would fill it. A slot the vocabulary takes as one value or a list, held by a grammar slot of one value with no seat that holds many, refuses a list (`unlisted`), so the slot function only ever sees one value.

An arm picked by the kinds a slot builds (typescript's `(a, b)` against `(a)`) tests the slot's items through a kind function generated for that slot (`<path>$<arm>_<slot>$kind`). It switches over what the arm's seats admit: a text by the seats' tokens and leaf choice, a number by the slot's takers, a node by its `$type`, a structure by the same ordered arm choice its slot function places it with, so the kind and the placement have one derivation. Where an arm fills the slot from more than one place, an item passes when any of them takes it: the arm of java's `switch` that runs statements holds one statement itself, or any in a block. An empty list has no item to tell, so it goes to an arm that may hold none, never to one that needs an item, unless every arm needs one; then the first arm's own message says so. Java's `for (;;)` is the list form with nothing in it, not the form that declares a variable. A path no seat of the arm fits has no kind there. Such a path is not reported as an unplaced arm when the holder's own kinds test excludes it: a pick sends it to another arm, and where the seat holds only that arm the build refuses it. A node goes to the first seat that lists its kind. An item type admits the number forms of every route the owner gives that slot, since the arm function receives the owner's whole input. Where the build keeps a list branch for a slot of one value, the `listed` guard narrows to `V & readonly never[]`, so the branch type-checks. A text wrapped into a wrapper path fills its one required slot, as a one-item list when that slot is a list; a slot is required when the vocabulary requires it or its builder field takes no absence.

A structure whose path builds from a scalar (`builds`) takes its arm by its `$value`, in a slot as at the root: a bigint the bigint arm or else the integer arm, a safe integer the integer arm, any other number the float arm, each among the scalar arms the slot's seats fit. An arm that needs another slot beside the number comes before them and takes the structure where that slot is given (java's `5f`, a float with a suffix and no point). An arm whose builder takes a config writes its other slots, its presets and its flags beside the parts that spell the number: python's `1.5j` is a float with the flag `imaginary`. An arm whose builder takes only the number has no place for them, and generation fails there, as it does for a flag that a delimiter or a template writes, so a flag the types admit is never dropped. A float arm refuses a bigint. A path the vocabulary declares a text kind (go's `type.primitive.boolean`, claimed through `type_identifier`) gets no structure case, since its input is only its text; the slot's item type keeps its text and its node types.

A slot whose route has a `minimum` builds its items through `atLeast` (`packages/common/src/portable/facts.ts`), which refuses a shorter list as `<path>.<slot> requires at least one element`, or `two elements`. An arm whose builder takes options calls it with the slot values alone, so each option takes its preference default, except where the arm itself fills an option key (python's comprehension `for` sets `trailingComma` from its flag), which goes to the options argument. A flag that sets a delimiter on the arm's own list builder passes `{ delimiter }` before the elements when set (python's bare tuple `a, b,`); a flag that sets one on a list inside a slot passes it to that list's builder, and is refused when the list holds nothing, since a trailing separator follows an item (python's `print a,`). A list through a container that may be left out is left out when its first item is `undefined`, except on an `emptyContainer` route, where only an absent slot leaves the container out and `[]` builds it empty. A list slot with a seat outside its list container (python's wildcard import `*`, java's one untyped lambda parameter) builds a list of one item that only that seat takes as the item alone, and every other list in the container. Where that seat holds a kind with a fixed text, the text stands for the kind (java's `default ->`, whose label is `default`). Slots whose routes share their first step build that step's container once, holding each of them: rust's `unsafe { a; b }` builds one `block` with its `statements` and `trailingExpression`. Inside it, a route with one step left is a list when its own seat holds many. A list route that is `anchored` builds the slot it names as its own first item: that slot's route, from the step where the list's route ends, builds one item of the list, written as the list builder's first argument when the slot is given, and the list alone when it is not (python's `body: input.doc === undefined ? … : b.suiteBlock(b.block(doc(input.doc), ...statements))`). Where two routes of one slot divide its list, in an arm of one form or in every form of the arm, each takes its own part: by the count the structure states where the table names one (`split`), otherwise by what the items are (a type alias's two `where` clauses, an associated type's bounds and its `where`), where the items of one of the two routes can be named by their paths, kinds and tokens and no kind sits in both. One of the two may be a place for a single item: the part with its items takes at most one, and in a slot that only says whether a fixed text stands there it is written as whether the item is given (`PortableSeat::presence`). Only the forms that hold both places divide the list; a form with one place takes it whole. A part that is empty leaves its container out. An arm that fills a step directly and also builds through it fills one slot twice and is left out, except through a `merge` mount: where the arm's routes go on through one key by one mount's builder, one route fills that key whole and the table mounts one arm there, the arm builds both ways. A built node in the whole route goes through the holder's own builder, refusing the routes through the mount. A structure of the mounted arm's path goes through the mount's builder, with the mounted arm's slots read from that structure, its other members refused as `unrouted`, and the routes through the mount filled inside it (java's `a.<T>m()` builds `b.methodInvocation.arm({ object, property, typeArguments, arguments })`). A mounted arm that sits at a key of its holder (`keyed`) is built the same way, its own slots placed behind the mount's step: python's `{-1: a}` builds `b.keyValuePattern.negative({ key: 1, value })`, while any other key goes through `b.keyValuePattern`. An arm that falls short of that shape is left to the checks above. The same holds for a key filled by a child with a builder of its own: a route that gives the child whole and routes that go on through its builder are both built where one arm builds that child, the whole child from a node or a structure of its own path, with the slots the holder reads out of it filled inside (java's `outer.<T>super(1)`, whose callee is a member access that also holds the call's type arguments). Where two forms of an arm each hold a list in one slot, the items tell which one builds: the first form whose seats take every item, by the item's path, kind or token. An empty list goes to the form whose list may hold nothing (java's `() -> x` builds the typed parameter list, `(a, b) -> x` the one of names). An arm with `spelled` tests owns the values they name. Where a slot's seats, or the root, don't take that arm, the arm choice first refuses a structure holding those values, with a message naming the slots whose seats hold the arm; it never passes the structure to another arm. It refuses only a value no arm that fits there spells: java's method call takes `super` as its object through one form and not through another, so the text is no reason to refuse it. A check that only picks among forms gives no form instead of throwing.

An arm a holder picks (one with `holders`) cases only the paths its own seats place, the seats of the slots its container owns among them (python's decorators, which `decorated_definition` fills for the definition it wraps): the others leave its slot's item type, their nodes with them, rather than being cased only to be refused (`heldOf` computes each arm's dropped and held paths once, for the cases and the item types alike). A slot's item type is the union of what any slot with the same paths takes (`InternedUnions`), with the members that name its own path beside it: the narrowings of the nodes a fold's path takes in that slot. A seat's item type narrows each held path's input to the arms that place it there (`ArmInput` over those arms' `$Slots`), and an arm whose slot holds a narrowed path narrows in turn, up to the root path functions. Inside a slot that is narrowed, every arm, holder or not, drops the paths its seats don't place. A path's root arms share one narrowing, the root input's. Arms that one seat picks between by the value, or that one owner's arms place in one slot, form a group the types can't tell apart: their arm functions and slot functions take the union of the group's narrowings, so each accepts whatever can reach it, and each still refuses at run time what its seats don't place (the `identifier.qualified` arms typescript picks between by the qualifier's kind; rust's `pattern.expression.call.construct`, whose tuple-struct and struct arms hold `identifier.qualified` in the expression and the type family). A seat's item type and an exported path function's parameter stay the union of only the arms that place the path at that seat. A group member states every slot its group narrows: its own items; the text its arms test for where none of them routes the slot (go's `default` clause states `labels: ['default']`), `never` where they don't test it either (they refuse it as unrouted); or else the group's. A slot function's parameter is its group's `$Slots` entry where the group narrows the slot, and its own item type elsewhere. How far a narrowing climbs is worked out apart from the writing: a pass records each slot whose item type it writes, and `settle` applies `heldOf` to those records until nothing changes. The module is written again while a pass finds one more function that fails, or was written with other narrowed slots than its own records give. So it takes two or three passes, however long its chains of holders are.

An arm's function, or the kind function of a slot, is written before the body that calls it goes on (`writtenFirst`), because what a body chooses depends on which of them can be built at all. Where a body names one that isn't written yet, it stops (`NamesUnwritten`); `writeFirst` writes that function, from its own list of the ones it has started, and then writes the body again. What the body had finished stays: its slots' functions, and in an unfinished one each case of the `switch` over the paths (`keptCases`), so a slot with many paths still writes each case once. A path's root function stops and is written again in the same way (`withNamesWritten`): besides the path's own arms, it names those of the container it builds for a fact. The functions of the generated module call each other along paths of more than a hundred arms, and written one inside the other they would need that depth of stack. A slot's own function is still written where a body names it: one slot function leads to another only through a container that holds slots, and the table spells those inside the seat, so they nest no deeper than the table does. A function that is started and not finished counts as one that can be built; if it fails after all, the next pass knows.

A slot's function belongs to one route. Where an arm has several routes for a slot, or several containers hold a slot of that name for it, each has its own function, numbered in the order of the table (`slotFunctionStem`): python's class decorators have two, one for each container of a decorated class.

A route with `reads` places only what its read keeps. Before a route's steps become the containers it is wrapped in, each seat not inside a container of its own keeps only the kinds, leaf and tokens the route reads: the read walks the steps to the value itself. So python's docstring places a string and refuses a text, a number or another node. A seat inside a container narrows the same way unless the route reads its outer container whole (`readsWhole`): python's `statement.if` refuses a block on its elif route's else seat.

After each path's function it marks it as taking one argument (`counted`), which is what its type declares. The mark is made by the module itself, as it loads, so a table any engine scopes carries it (`scopeBuilders` hands the table to a strict engine that never loads the portable surface); the mark costs a property per path, and only code that loads the module pays it. The function itself is unchanged by it.

A node of the default qualified name given to a slot that holds another form of it is placed as that form. Where that form has a builder of its own, the node is built again from its parts, with its comments. Where both share a builder the node is passed on as it is, after a check of each part for which the slot's form has no place: in rust a path may end in `super` and a type may not. Forms that a shared builder makes count as one another's kinds in that comparison.

A kind with modifiers (`PortableEmitInput::modifierSteps`) also gets its steps: three functions after the path functions, which stay as they are. `<kind>$path` is a `switch` from the values a chain has chosen, one bit each, to the path that keeps them, `<kind>$steps` has a getter per modifier, and `<kind>$step` is the build behind one. Their size grows with the modifiers and the paths, not with the orders. Every order of the same values leads to the path's own function, which the tree at the end of the module holds under the path's own order, each already given its steps. A chain that lists names builds through the path's function with those names added to its input (`listing`). Three interfaces carry the same facts for the types (`ModifierSteps`): `Builds`, `Leads` and `Wraps`.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::RouteParent`

What a route needs of the kind it builds: the kind's name, whether its builder has an options place, and whether that builder can be called without a value. A route that sets an option takes the builder's own value, so its value may be left out in the same cases.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::routeParentOf`

`parent` as a `RouteParent`. Only a builder that takes exactly one argument has no options place; one that takes any number keeps it.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::wrappedArrow`

The lines of an arrow with `helper(` before it and `, given)` after it. The arrow's own text is untouched, so a route's function is the same with or without a mark.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::countedArrow`

A route with fixed places, marked with `required` places of its own plus the parent's options place.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::forwardingArrow`

A route that passes every argument on to `target`, so it takes what `target` takes (`countedLike`). Without the mark nothing would refuse its extra arguments, since a call one builder makes to another is not checked.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::Frame`

One holder of an arm's build as the emitter writes it: its builder, and by key what fills it, a `Filling` or another `Frame`. The tree of an arm is made while its function is generated and is gone once the calls are written; the generated code holds only calls and conditions. It holds the expressions the build is generated from. `mount` is the deepest mount a step entered on the holder, and it is the builder then; `optionalMount` holds what goes through a mount that may be left out, so the holder is built through it only where something in it is present. An optional group whose slots lie flat in its holder is held there too and marked `group`: it has no builder of its own, and its keys are filled together or not at all. A frame with a `form` stands for the input a keyed mount takes under its key, and `holder` is the frame it was entered from. `kept` marks a holder that is built whatever its slots hold, since a preset is in it. `step` keeps what the step that made the frame says of its key: that it may be left out, the builder of the form that holds nothing, that its kind gives its holder arguments, that it is one item of a list.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::descend`

Walks an arm's steps from a frame to the one that holds the last step's key, making the frames it lacks. Every route, preset and modifier takes this walk, so each kind of step has one case: a flattened step is passed by, or enters the holder's `group` where it may be left out, a mounted one makes the holder build through the mount (`enter`), and any other goes to the frame at its key. `certain` says the walk is a preset's, which keeps every holder on its way. A mount outside the one already entered goes to the holder that is built through that one, and one inside it takes over. Two routes meet in one frame where they name the same builder there or the frame is already built through a mount; anything else is two builders for one key and is refused.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::place`

Adds a part to a key of a frame. Two slots that each give a list to one key join there, in the order their routes come; two that each give one value are refused.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::Part`

What one source puts at a key: an expression or the items of a list, the condition it is present under (`Presence`; none when it always is), the expression that takes its place when it is absent and its key may not be left out (`missing`), and, for a slot, the test that it is given a text and what builds that text through a named builder (`text`), which a `TextBuilder` at the key uses. `text` is `false` for a slot that takes no text, whose value then goes in as it is: a text given there would otherwise reach the builder of the container it stands in. A part whose value is an object holding its key and those beside it is `flat`, and is spread into its holder's input. `slot` is the slot it comes from, `needs` the groups of slots its route is only stated beside, one of each, and `order` the place its kinds have among those the list at the key names (`PortableSlotStep::order`).

### `packages/codegen/src/emitters/pinned/portable-frames.ts::Presence`

The condition a part is present under, stated the way round the generated code reads best: a slot by its absence, a modifier by its being stated.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::Delimiting`

A modifier that sets delimiter bits on the list a frame builds.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::containerSteps`

The containers around a list as steps from the key that holds the outermost, which keeps what its own step says of it. So a list's containers and its route's steps are one walk, and one rule leaves them out.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::writeFrame`

Writes a frame as its builder's call. It holds the one rule for what an absent slot leaves out: a frame whose entries are all absent is left out where its key may be, or built in the form that holds nothing where its step names one (`empty`); the outermost such frame decides, which is the first optional slot on the way. Where the key can't be left out, the frame is written and its absent parts say so (`missing`). An `emptyContainer` route is no case of its own: its part is absent only when the slot is, never for an empty list, so the empty container is kept. Whether anything in a frame is present is asked of its leading slots only, those not stated beside another slot in it. A frame with one leading slot is guarded once, outside, and its inner calls take that part as present, which is what lets the guard narrow the type. A holder with an optional mount is written once per leading slot of the mount, each under that slot's guard, and once more without it, so every call has a type of its own. A list that may be absent guards the whole call, not its arguments: an array literal inside a conditional argument would widen the kind ids in it to `number`.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::writeFlat`

Writes a frame that has no builder as an object of its keys: the value of a container that lies flat in its holder, with the slots the container holds itself. The holder spreads it.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::FrameCode`

What the tree needs to write code, and all it knows of the language it writes: a builder call, an object, an array, a list whose items keep their literal types (`fixed`), a list that is known to hold one item where a condition says so (`filled`), a conditional, a conjunction, a negation, and the shapes and options of the builders. The emitter gives it the pinned builders' nodes; a test gives it strings.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::Given`

An argument or list item: an expression, or one whose elements are spread.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::Filling`

The parts of one key and the builders its text goes through. A key that holds a list takes them all, in the grammar's order where each part has one (`inOrder`), otherwise what the arm presets first, then its modifiers, then the slot's items. A key that holds one value takes the slot's where it is stated and the preset's where it is not.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::inOrder`

The parts of one key in the order their list is written: by the place each part's kinds have in the grammar (`Part`'s `order`), and at one place a preset before a modifier before a slot. The slots keep the order their routes come in, so a slot whose place lies before that of an earlier slot stands behind it. Where a part has no place, as at a key that holds one value, the order is by source alone.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::Source`

Who puts a part at a key: the arm's preset, one of its modifiers, or a slot. A part with none is a slot's.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::TextBuilder`

A builder a preset or a modifier names at a key a slot fills too: a text given to the slot is built by it, anything else is placed as it is, since a structure or a node there already is the kind the builder makes.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::buildText`

Gives a key a `TextBuilder`. Where the key already holds a frame of that builder, the preset only keeps that frame.

### `packages/codegen/src/emitters/pinned/portable-frames.ts::leavesOut`

Whether an absent slot leaves anything out on its way: some step's key may be left out, or its slot has a form that holds nothing.

### `packages/codegen/src/emitters/pinned/code.ts::PinnedGap`

A construct the pinned builders can't express: a pinned builder refused what the emitter gave it. It is an `Unfit`, so the path it sits in is not generated, and the root reports it as `emit-pinned-gap` instead of an unfit slot. There is no string or parsed-snippet fallback; the fix lands in `@semmetree/typescript` and a later commit bumps the pin.

### `packages/codegen/src/emitters/pinned/code.ts::pinnedGapsOf`

The pinned builders as the emitter calls them: every builder, at any depth, rethrows its own refusal as a `PinnedGap` naming the construct (`b.arrowFunction.callSignature`) and the pinned sha. An `Unfit` passes through unchanged.

### `packages/codegen/src/emitters/pinned/code.ts::regexOf`

The pinned builders' node for a seat's pattern: a regex literal when its source is ASCII (`isAscii`), else a parenthesized `new RegExp` over its source and flags as `stringOf` strings, which matches alike and has the same `source`. The same choice `regexLiteral` makes for emitters that write text.

### `packages/codegen/src/emitters/pinned/code.ts::stringOf`

The pinned builders' single-quoted string of `text`: a backslash, a quote, a newline, a carriage return and a tab as their escape sequences, and each UTF-16 code unit past ASCII as a `\u` escape sequence (`unicodeEscape`), so the rendered string is ASCII and reads back as `text`. Every string the portable build emitter writes goes through it.

### `packages/codegen/src/emitters/pinned/code.ts::codeKit`

The syntax helpers every emitter that writes a module through the pinned builders shares, over the builders it is given (`pinnedGapsOf` of the pinned engine's): identifiers, member and call expressions, a builder reference under `b`, strings (`stringOf`), numbers, object literals with quoted keys only where a key is no identifier, binary, typeof and ternary expressions, `return`, blocks, `if`, `const` declarations, generic, union and `ReturnType` types, single-parameter arrow functions, `?? []` lists, `$modifiers` tests, one-member object types, `throw new Error`, and a value's kind (`number` or its `$type`). Each writes exactly the node its name says, so two emitters writing the same construct write the same text. Helpers that read an emitter's own input (a path's input type, the `uses` record) stay in that emitter.

### `packages/codegen/src/emitters/pinned/code.ts::alike`

Entries grouped by what they hold, so the keys that answer the same share one `case` body. The groups stand in the order of their first keys.

### `packages/codegen/src/emitters/pinned/code.ts::Unfit`

An emitter's refusal of one construct of its input: the function or case holding it is not generated, and the emitter reports it instead of failing the module. `pinnedGapsOf` passes it through unchanged, so a refusal raised inside a builder call keeps its own message rather than becoming a `PinnedGap`.

### `packages/codegen/src/emitters/pinned/code.ts::B`

The pinned typescript builders (`PinnedBuilders`) an emitter writes its module through; the module's syntax types (`Expression`, `Statement`, `TypeNode` and the rest) are read off their parameters and returns, so an emitter's helpers type-check against the pinned build's declarations.

### `packages/codegen/src/emitters/pinned/code.ts::Built`

The node a pinned builder returns.

### `packages/codegen/src/emitters/pinned/code.ts::Expression`

Any expression the pinned builders take: the pinned build's expression supertype, with the built forms of an identifier, a decimal number, `true` and `false`.

### `packages/codegen/src/emitters/pinned/code.ts::Primary`

An expression a member access or a call can stand on: the pinned build's primary expression supertype, or a built identifier.

### `packages/codegen/src/emitters/pinned/code.ts::Argument`

A call's argument: an `Expression` or a spread.

### `packages/codegen/src/emitters/pinned/code.ts::Operand`

An expression a binary expression takes on either side.

### `packages/codegen/src/emitters/pinned/code.ts::Statement`

The statements the emitters write: `return`, `const` declarations, `if`, `switch`, `throw`, blocks and type aliases.

### `packages/codegen/src/emitters/pinned/code.ts::Consequence`

A `Statement` an `if` takes as its consequence: any but a declaration.

### `packages/codegen/src/emitters/pinned/code.ts::TypeNode`

The types the emitters write: a type identifier given as its name, any of the pinned build's types (a keyword type is its kind id), or a rest type.

### `packages/codegen/src/emitters/pinned/code.ts::UnionArm`

A type a union or an intersection takes as one member. The pinned `or_type_expression` holds no union of its own, so `codeKit`'s `union` spreads the members of a union it is handed before it builds, and `intersection` does the same with an intersection.

### `packages/codegen/src/emitters/inputs/portable-project.ts::PortableReadInput`

What the shared read kit needs of a grammar: its query slots per kind, the slots only a native reader reaches (`hoisted`), and the build table's record of which slots hold one value.

### `packages/codegen/src/emitters/inputs/portable-project.ts::PathsEmitInput`

What a grammar's path module (`portable/paths.ts`) is emitted from: the read kit's input, the fixed text per kind, and each kind's readable entries.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionEmitInput`

What the generated reader is emitted from, all of it computed from a grammar's read entries and its build table: the grammar, the modules the emitted code imports its value helpers, native slot readers and path functions from, the query slots and the fixed text per kind, the readable entries per kind, and the path each bare kind id reads as (`idPaths`).

### `packages/codegen/src/emitters/pinned/portable-project.ts::emitPortableProjection`

Writes a grammar's reader module through the pinned builders, on the shared read kit (`portable-read-kit.ts::readKitOf`). It reads the path of a node through the functions of the grammar's path module (`portable/paths.ts`), and a kind with one path is written with that path where it is used. A bare kind id's structure is decided here, since its path is known. The module holds no table: what a read needs by kind, such as the facets of a token that carry meaning, is a `switch` on the kind id.

An arm's reader returns the structure only when the slots it does not read hold nothing that matters (`lostIn`); otherwise it keeps the node whole and reports the slot as unread. A slot that every holder of the node takes out of it is left out of that check: java's member access inside a call holds the call's type arguments, which the call reads as its own. A holder's route takes such a slot from every kind its steps can reach, also where a step names no kind because its slot holds only that one. Nothing takes such a slot when the node is read on its own, so the check runs at the root of a read instead. A kind some holders take the slot from and others don't is refused at generation, since the arm's reader can't tell which one holds the node.

The nodes a route passes on its way to what it reads are checked too (`portable-unread.ts::seatReadsOf`): go's `g(1, y)` reads its callee through a node that also holds the arguments, which `expression.call` has no slot for, so the call is kept raw as `unread` at `arguments`. A check is written only where the grammar lets a slot hold content no route takes, so an arm that can lose nothing carries none. A container opens only where one of its seats is reached through it: a `Bar[T]` among type arguments stays the instantiation it is, and is not opened to `Bar`. A container that carries nothing beside its element is read on its own only at the root of a read; one that also holds slots, or items that state facts, is kept whole with them wherever it stands.

### `packages/codegen/src/emitters/pinned/portable-read-kit.ts::readKitOf`

What the emitters of a grammar's portable read modules share: `codeKit` with constant folding, the import bookkeeping, kind sets of more than three kinds as shared `switch` functions, called in a test (`kindIn`) or named as one (`kindTest`), the slot reads, and query plans compiled into plain expressions over the value helpers. Every builder call records the names its arguments read, so the module is built by reference: a block keeps a `const` only when a statement that is kept reads its name, the module keeps a declaration only when a kept statement reads it (or the input retains it), a parameter nothing in its body reads is written with a `_` prefix, and the value imports are the names the kept statements read. A name another statement reads keeps the declarations it reads in turn, so dropping one declaration can drop the declarations only it read.

A slot only a native reader reaches is read through `storedSlotRead`, which asks the node's storage for the reader, so the module imports no storage module and one module serves both storages.

### `packages/codegen/src/emitters/pinned/portable-read-kit.ts::ReadImports`

The modules an emitted read module imports from: the value helpers, and, where it uses it, the path module.

### `packages/codegen/src/emitters/pinned/portable-read-kit.ts::Reached`

What a compiled test reads from: a node by its name in the emitted code, with its kind when that is known, or a list expression.

### `packages/codegen/src/emitters/pinned/portable-paths.ts::emitPortablePaths`

Writes a grammar's path module: `fixedText`, and one `pathOf<Kind>` per kind whose nodes have to be tested. A function names the path of the first entry that holds and that no held entry refines, and binds a hold only where a pick needs it, so an early pick skips the later tests. The tests of one entry on one slot are one test over the slot's items; where several entries or kinds make the same one, it is one shared `holds<N>` function (rust's visibility tests, which some twenty item kinds make). A step into the node's own list (a `child` plan) is tested before the slots, so a node with nothing in that list walks none of them. The generated reader and the portable guards both classify through these functions.

### `packages/codegen/src/emitters/overlays/portable/id-paths.ts::idPathOf`

The path a bare kind id reads as: the first of its entries that hold on the id's own kind and fixed text and that no held entry refines. An id shows no slot, so an entry whose test reads one is passed over (`classify.ts::decidesKindId`). It is decided at generation, since nothing about a bare id is left to test at run time.

### `packages/codegen/src/emitters/overlays/portable/covered.ts::FamilyCoverage`

A kind that reads as a family path that builds none of the kind, with that path covered: every case its slots allow reads as one of the path's refinements, so no read of the kind returns the family path itself. It names the kind's test-less read entry of the path, the refinement paths among the kind's readable entries, how many cases were read, and each case that two entries neither of which refines the other both take.

### `packages/codegen/src/emitters/overlays/portable/covered.ts::readableOf`

The entries of a kind the classifier may read a node as, each with its path and its test (`portable/facts.ts::readableEntries`). `familyCoverageOf` reads its cases by them, and the exact sets count a slot's kinds from them, so a slot lists no kind that only an unread entry gives.

### `packages/codegen/src/emitters/overlays/portable/covered.ts::familyCoverageOf`

Each kind whose readable entries hold a test-less one whose path builds none of the kind: no arm of the path in the build table builds the kind's id (`kind-discriminant.ts::findKindEntry`), either because the path has no arms or because its arms build other kinds. It builds every case the node map allows over the slots the kind's entries' tests read (numbered as plans number them, `render-module.ts::numberedSlotsOf`): each value of a slot, a fixed-text terminal or each concrete kind a node value names, built the same way; no item when the slot is optional; and lists of up to two items, longer when a `count` test needs it. It reads each case as the classifier reads a node (`facts.ts::entriesHolding`), and a case is covered when the first entry it reads as is not the family path. A test that reads a text, a kind or a delimiter the grammar does not fix, a kind that holds itself through a tested slot, or more than 4096 cases leaves a case undecided, and an undecided case counts as uncovered. On a path with no arms a kind with an uncovered case is refused (`portable-family-uncovered`), naming each case, so a path no build takes is never in a read type a parse can return. On a path with arms the kind is covered only when its entries hold a refinement of the path and every case is covered; otherwise its entry stays, since a read of the kind can return the path. `emitPortable` runs it once with the grammar's kind entries; the typed emitter's read paths leave out the covered entries (`typed.ts::PortableTypedInput`, `covered`), so a read and an input share one slot type and neither offers a path no read of that kind returns, and the node model stamps each kind's coverage (`node-model.ts::emitPortableNodeModel`).

### `packages/codegen/src/emitters/overlays/portable/spelled-facts.ts::Spelled`

A node a spelled fact's item holds, the item included, as the claim's tests state it: its kind, the portable node a build gives (`item`), its slots with what each holds (a text, a node, or `null` for a hole), the slots its tests negate (`absent`), and its own text where the claim compares that.

### `packages/codegen/src/emitters/overlays/portable/spelled-facts.ts::takenBody`

The part of a gate the item renders: the first arm that tests a slot the item states, else the fallback. A slot the item doesn't state is one its claim negates (`refuseUnstated`), so its arm is never taken. An arm that also tests the kind a stated slot holds is refused.

### `packages/codegen/src/emitters/overlays/portable/spelled-facts.ts::refuseUnstated`

Refuses an item, or a node inside it, with a slot on its path that the claim's tests neither state nor negate. A node that fills the slot would pass the tests, read as the fact, and build back without it: `@x.staticmethod` would become `@staticmethod`. Negating the field in the claim's pattern answers it.

### `packages/codegen/src/emitters/overlays/portable/spelled-facts.ts::portableSpellingOf`

One spelling of a fact a container spells, from the read entry whose tests on the container name it: the item those tests reach (its own text, or the slots they test, each a text or a nested item), and a hole for each slot a capture fills. A field the claim negates on the item, or on a node inside it, is left out of what the item states. Every slot of the item's paths that the tests neither state nor negate refuses the spelling (`refuseUnstated`). Every spelling also carries its text, rendered in the same codegen run from the render body each of the item's kinds renders by (`templates.ts::renderBodyOf`, so a kind under a fold spells by the fold's body): each body's text parts and placed slots in order, its seams written as nothing, and split where a hole's slot sits (`['', '.setter']` for `@x.setter`; one part for a spelling with no holes). An item with a path of its own spells the slot its tests enter, not the item: `attribute` for `@staticmethod` spells `staticmethod`, since the reader records the text of that slot (`PortableFact.spelled`). An item its container's list reaches through a kind with no path spells itself. That text is the spelling the reader records at the fact, so a build can tell `@override` from `@typing.override`, and the grammar map types `$at` from it. Word characters are checked for meeting only between parts no hole separates. A slot the item states that its kind's body never places, a body part that spells no one text (a repeat, a space, a token seam), a gate that tests the kind a stated slot holds, or two parts whose word characters would meet once its seams are written as nothing refuses the spelling, naming the kind.

### `packages/codegen/src/emitters/overlays/portable/tested-forms.ts::TestedForm`

Where a read entry's child tests lead: the steps to the deepest slot they reach, and the kinds the test there takes.

### `packages/codegen/src/emitters/overlays/portable/tested-forms.ts::testedFormsOf`

What read entries' child tests say of a node's shape, over one model. The build table and the exact sets both read it, so an arm that is built and a slot that is typed follow the same tests.

- `formOf` gives an entry's form where its child tests alone decide it, with no pins, predicates, tokens, field literals or container, and where every test lies on the way to the deepest one. Any other entry has none.
- `formsReadBefore` gives the forms of the entries a node is read by before a given one: each that refines it, and each other path listed ahead of it that it doesn't refine. A form comes from the tests the two entries don't share, a compared text among them: go's exported struct and its exported definition ask for the same first letter, so the struct type alone tells them apart. An entry that tests a slot's absence gives none.
- `holdsKind` says whether named kinds take in a kind: by a subtype, a fold or a membership.
- `entersOtherKind` says whether a route passes a slot that the entry's tests fill with a kind other than the one the route enters. The entry never reads through such a route.
- `sameStep` and `stepsTo` compare two steps by the kinds that store them, and give the steps a test's subject takes from its owner.

### `packages/codegen/src/emitters/overlays/portable/exact.ts::ExactSets`

What `exactSetsOf` derives: `slots`, the exact set of each path's slots, and `arms`, the same for each arm of a path that several kinds read as.

### `packages/codegen/src/emitters/overlays/portable/exact.ts::ExactArms`

The exact sets of a path's arms, by path, by the kind an arm is read from, and by slot. It holds only the paths that slots read from two or more kinds.

### `packages/codegen/src/emitters/overlays/portable/exact.ts::ExactSet::readers`

For each path the slot holds, the kinds its place holds that read as it. A place may hold fewer kinds than the path has: python's dotted name takes only a dotted name as its `qualifier`, where a member type takes a member type. A folded copy counts as a reader of its own.

### `packages/codegen/src/emitters/overlays/portable/exact.ts::ExactSet::holes`

Whether the slot's list may leave a position empty, which reads as `null`: one of the slot's build routes seats a list that takes holes (`holeTakerOf` over the build's `holes`) and the slot's declared type admits `null` (`VocabularySlot::admitsNull`). Neither is enough alone. TypeScript's grammar also takes `f(a, , b)`, which JavaScript refuses, and the vocabulary admits `null` for every language with elisions.

### `packages/codegen/src/emitters/overlays/portable/exact.ts::ExactSet::structured`

Set where the slot is built, none of its routes seats a text or a leaf made from one, and it takes no bare scalar. What it holds then always reads as a structure, a path made of text included, so the map types that path by `V.Structure`, and the build's item type leaves its bare text out, but for the slot's `textPath`.

### `packages/codegen/src/emitters/overlays/portable/exact.ts::ExactSet::textPath`

The path a bare text stands for at a slot no route of which seats a text: a text can still mean one thing there when every path the slot holds is made of text, and exactly one of them is built from a text as it stands, by a single arm whose kind the slot seats. Python's plain string holds text and escapes, and only `literal.string.text` is built from any text, so `elements: ['a']` is that. A string with interpolations also holds a path that is no text, so it has none.

### `packages/codegen/src/emitters/overlays/portable/exact.ts::exactSetsOf`

The exact set of each declared, non-flag slot of every vocabulary path the grammar reads or claims: the paths, texts, scalars and unmapped kinds the slot holds, and the raw arms with the reasons their kinds don't build back. A claim placed inside a container (`within`) counts where the slot reaches the kind through that container, and nowhere else: a python class's `members` hold `declaration.member.accessor.getter`, which a method reads as only inside its decorated definition, and a function's `statements` do not. A slot's kinds are those its read entries' routes reach at that path, narrowed by each entry's own tests (`guaranteedBy`). A route that enters a kind the entry's own tests rule out on the way counts for nothing (`testedFormsOf`): rust's `expression.call.member` holds only `expression.member` as its `callee`. A base path's slot leaves out what its entry's refinements take there, however many steps down, since the base never reads it, and an entry no node reads as (`covered.ts::readableOf`) counts for nothing where another entry reads as its path: rust's `declaration.type.struct` holds named fields only, since a struct with tuple fields reads as `.struct.tuple`. So typescript's `declaration.variable.name` holds only `identifier`, and `pattern.expression.collection.list` and `pattern.expression.collection.object` are `declaration.variable.pattern`'s. The grammar map types each slot from these sets. A raw arm's reasons follow what the portable reader keeps raw (`emitPortableProjection`). A kind the build table lists under `tokens` reads `opaque`. A kind gets `scalar` when one of its arms reads a number that can fail, and when its path reads a number (`PortableBuildPath::scalar`) but none of its own arms there has a number shape (`portable-value-unshaped`): a language whose `0` is a kind of its own keeps that kind raw. A slot only a flag's route steps into counts as unread, since the reader tests it only when that flag is set: java's `public class A {}` keeps its `class_declaration` raw, as `unread` at `modifiers`, where only `abstract` is claimed. So does content a node the arm's routes pass can hold (`seatReadsOf`): rust's `if` lists its raw arm because its block may have a label, which `statement.if` has no slot for. Where a slot's arms narrow a fold differently, the set's `narrowings` lists the combinations every arm admits; two narrowings of a list slot never combine. A narrower copy of a container narrows only the paths the container itself reads as, if it has any: its items go in without it, so java's type arguments that need a type leave the types they hold as they are. An empty list means no node of the fold fits every arm, so the fold goes in there as a structure only, whose kind its holder's arm picks. A claimed kind no arm of the build table builds is `unmapped`, as the reader keeps its node whole, except where a seat of the slot reads the kind by its content (`PortableSeat::contents`).

For a path that slots read from two or more kinds, `arms` holds the sets once more per kind, from that kind's own read entries and the containers that hold it. The map names them in its read types, and the build's item types take the same names (`GrammarMapOutput::slotArms`), which is what lets a read go back into a build.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionArm`

One build arm the reader reads back: what a node of the arm's kind, inside one container kind, projects to.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionArm::path`

The vocabulary path the arm reads as.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionArm::heldSlots`

The path's slots that a container holds (`PortableBuildPath::heldSlots`), empty for a path that states none. The reader adds a container's held values only to an arm that states them.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionArm::kind`

The kind of the node read.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionArm::arm`

The build table's arm: its slot routes, presets and modifiers.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionArm::readable`

The modifiers the arm can build. A node setting any other modifier is not read as this arm.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionArm::modifiers`

The kind's modifier plans, by modifier.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionArm::facts`

The facts the container spells for the node, in the order the bindings declare them.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionContainer::held`

The container's own slots beside the node it wraps, read into the node's structure.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionContainer`

A kind whose node wraps the element it stands for: the container's kind, the slot that holds the element, the kinds the element may have, and the slots the container holds beside it.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionContainer::kind`

The container's kind id.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionContainer::key`

The slot that holds the wrapped element.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionContainer::kinds`

The kinds the wrapped element may have.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionEmitInput::arms`

The arms to write a read function for.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionArm::tested`

The slots the path's entry tests and the kind's modifier tests read, as accessors: those tested whatever the modifiers (`base`), those a modifier's test adds (`byModifier`), and those only other paths of the kind test (`others`). A slot an arm neither reads nor tests is unread when it holds meaning.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionEmitInput::meaning`

By delimiter token kind id, the facets whose text is the token's meaning; a token with none means its own text.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionEmitInput::admitsOnlyWhitespace`

The build table's `admitsOnlyWhitespace` (`PortableBuildTable::admitsOnlyWhitespace`).

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionEmitInput::folds`

By a fold's kind id, the ids of the kinds it folds. A node of the fold's kind reads through the arm of the member its holder's seat admits.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionEmitInput::tokens`

By kind id, the slots that hold delimiter tokens; a node holding a verbatim or unwritable token is kept before it is read.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionEmitInput::readOnly`

By delimiter token kind id, the facets whose spellings a build cannot write.

### `packages/codegen/src/emitters/inputs/portable-project.ts::ProjectionEmitInput::contentTokens`

By delimiter token kind id, the facet that spells the token's content and the kind that content reads as. The closers of a content arm are the tokens of these kinds a node holds.

### `packages/codegen/src/emitters/inputs/portable-project.ts::PortableReadInput::hoisted`

By kind id, the accessors whose slot is hoisted, so that its stored read is the generated one and not the accessor.

### `packages/codegen/src/emitters/inputs/portable-project.ts::PortableReadInput::slots`

The build table's `slots` (`PortableBuildTable::slots`).

### `packages/codegen/src/emitters/overlays/portable/list-presets.ts::uncoveredListPresets`

The presets whose route crosses a list and that no read test covers, one line each. A read cannot compare such a preset with what a node holds, since a list is never one value, so the node is only refused when the path's claim or fact tests the same kind or token text, or, for a modifier's preset, when the modifier has a read plan. An uncovered preset means the read accepts a node the build would never write, and generation stops. Coverage is by kind or text, not by position.

### `packages/codegen/src/emitters/overlays/portable/list-presets.ts::ListPresetInput`

What the rule reads: the build table, the slots of the node map, and the claims and modifier plans of the read.

### `packages/codegen/src/emitters/overlays/portable/list-presets.ts::ListPresetInput::table`

The build table.

### `packages/codegen/src/emitters/overlays/portable/list-presets.ts::ListPresetInput::kindOf`

The kind a kind id names.

### `packages/codegen/src/emitters/overlays/portable/list-presets.ts::ListPresetInput::slotAt`

A kind's slot under a config key: whether it holds a list, and the kinds its values are.

### `packages/codegen/src/emitters/overlays/portable/list-presets.ts::ListPresetInput::textOfKind`

The text of a kind that has one.

### `packages/codegen/src/emitters/overlays/portable/list-presets.ts::ListPresetInput::claimsAt`

The read tests of a path's claims on a kind.

### `packages/codegen/src/emitters/overlays/portable/list-presets.ts::ListPresetInput::modifierPlanned`

Whether a kind's modifier has a read plan.

### `packages/codegen/src/emitters/overlays/portable/slot-layouts.ts::slotLayoutsOf`

The slots a language's portable build moves carried comments by. Only a language that ends a statement at a line end gets them.

A list a route reaches is written one item per line where its items default to a newline, where its separator can be a line end, where its holder indents it, or where every item holds an indented body. A single value also counts as written one item per line where it starts a line and nothing else stands on it: the route enters such a list, and every holder below holds nothing but the slot. A python docstring is one.

A list is `bracket` where its holder, or a place along the route, stands it between brackets, and `ownBrackets` where every value the route ends at brings its own (the arguments of a call, which are an argument list or a generator, each in parentheses). A slot with both answers is `ownBrackets`. Every form the route can take there must have them, since the builder may write any of them: one bracketed form of a python `with` says nothing about the bare one. A quoted list holds no comment and counts for nothing. A route straight into a place that holds the values outside a list shows they can be written without brackets, so a bracketed slot with one counts as neither.

Where brackets join lines (`bracketsJoinLines`: python), a single value between brackets counts as bracketed too, as a parenthesized condition or a comprehension's body. Typescript refuses a line end between some tokens inside brackets as well (`yield x`, `x++`), and go's newline rule applies inside parentheses, so they take only lists.

A route that counts as none of these is still recorded at its path where its name has an answer elsewhere, as bracketed or as neither, so that one path's answer is never read at another: an if statement's `alternative` is written on its own line, a conditional expression's is not.

`lineKinds` are the kinds a value may start a line with wherever it is placed: kinds only `statement.` and `declaration.` paths build, that a list written one item per line takes. A parameter, an import's `a as b` or an expression can stand in the middle of a line, and is none.

A slot name that means the same on every path is listed once. One that differs is listed by path instead, with each shortened end of a path whose paths all agree, so a structure that shortens its `$path` reads as the full one; a structure that leaves the `$path` out moves such a comment further up, which never changes the code's meaning.
