# `packages/codegen/src/emitters` — Function Glossary

Per-function reference for `packages/codegen/src/emitters/`, mechanically relocated from source
comments by `scripts/relocate-comments-to-glossary.mts` (mechanical pass —
unedited, unverified). A later pass reformats/verifies these entries and decides
what merges into docs/compiler-phase-glossary.md's phase narrative.

See [AGENTS.md § Wave-style decomposition before commits](../../AGENTS.md).

---

### `packages/codegen/src/emitters/emit.ts::emitAll`

```text
/**
 * Single-loop orchestrator: initializes all emitters, iterates
 * `nodeMap.nodes` once dispatching to each, then finalizes all.
 *
 * @param config - Union of what all emitters need.
 * @returns An object with every emitter's final output string.
 */
```

The render rules reach the emitters in three passes, in this order:
`spaceRenderRules` writes the separator and flank choices; the template
emitter's seam-stamping dry run (`stampStaticSpacing`) marks every static
seam on the members; `seamRenderRules` reads those stamps to inject the
token seam choices. The template, render-module and options emitters all
read the third pass's rules.

### `packages/codegen/src/emitters/consts.ts::constsEmitInput`

What `src/consts.ts` depends on: the kinds with an inner side (`INNER_SITES`, sorted: `$trivia.inner` writes only to a node of one of them). Kind names and ids are not repeated: `KIND_NAMES` and `TSKindId` in `types.ts` are their one source.

### `packages/codegen/src/emitters/pinned/consts.ts::emitConsts`

Writes the generated `consts.ts` from the consts input through the pinned builders: the `INNER_SITES` set of kinds whose template renders an inner side. Every string goes through `stringOf`, so a character past ASCII stays a `\u` escape in the written text.

### `packages/codegen/src/emitters/is.ts::isEmitInput`

The facts of a grammar's `is.ts`, as plain data. It decides each guard's key (a nameless supertype is keyed by its id), the kind references a guard narrows to, the supertype member sets and ids, each form guard's seats (the host kind, the seat name, the stored slot key a chain wrapper reads and whether a hoisted value is tested too), and the named guard constants in the order they are first needed: the kind constants first, then the form constants, then the supertype constants. Everything the emitter spells the same for every grammar (the runtime helpers, the `kind` guard, the comments) stays in the emitter.

### `packages/codegen/src/emitters/interned-unions.ts::InternedUnions`

Names for the unions an emitted module repeats, so each distinct one is printed once. The portable build module names its slots' item unions through it (`_I0`, …): many slots take the same expressions, and before each printed that union whole, which was more than half of typescript's module.

### `packages/codegen/src/emitters/interned-unions.ts::InternedUnions::constructor`

Takes what the names start with and how a union is printed. The union is whatever node the emitter writes types with.

### `packages/codegen/src/emitters/interned-unions.ts::InternedUnions::nameOf`

The name of a union: the one its printed text already has, or the prefix and the next number.

### `packages/codegen/src/emitters/interned-unions.ts::InternedUnions::aliases`

Each name with its union, in the order the names were given, for the module to declare once.

### `packages/codegen/src/emitters/inputs/guards.ts::KindRefInput`

A kind reference: `{ member }` is `TSKindId.<member>`, `{ id }` is a nameless entry's bare id, which has no enum member to name.

### `packages/codegen/src/emitters/inputs/guards.ts::DiscriminantInput`

What a guard narrows a value's `$type` to: `number` (the kind has no id), a union of kind references, or the member set of a supertype or enum kind (`KindMembers[<key>]`).

### `packages/codegen/src/emitters/inputs/guards.ts::PredicateInput`

The type predicate of one guard: `kind` narrows to `Extract<T, { $type }> & { $type: <discriminant> }`, `narrow` to `NarrowTo<T, <discriminant>>`, and `seated` to `T & { $type: <the host and, for a chain wrapper, its seated child> }`.

### `packages/codegen/src/emitters/inputs/guards.ts::GuardMemberTypeInput`

A member of an object-form guard in the `IsGuards` interface: a method taking a predicate, an object holding a call signature and its own members, or a nested reference to another supertype's guard (`IsGuards['<key>']`). A member named `constructor` is written quoted.

### `packages/codegen/src/emitters/inputs/guards.ts::GuardEntryInput`

An entry of the `IsGuards` interface: a method for a guard with no variants, or a readonly object holding the guard's call signature and its variant members.

### `packages/codegen/src/emitters/inputs/guards.ts::GuardValueInput`

The value of one guard in the runtime table: a named constant, a kind test (`_g`, or `_mg` for a kind that is only a membership), a membership test (`_sg` over the `_holds_*` function it names, or `_ng` when only a node may pass), the test that holds for no kind, a tree (`_vg` over a base guard with its variant members), or a seat (`_at` over a host constant, the seat name and the child guard).

### `packages/codegen/src/emitters/inputs/guards.ts::GuardValueMemberInput`

A variant member of a guard tree: its name and the guard that tests it.

### `packages/codegen/src/emitters/inputs/guards.ts::GuardConstInput`

A guard constant declared inside `guardsWith`: its name and the guard it holds.

### `packages/codegen/src/emitters/inputs/guards.ts::MemberRowInput`

A row of `KindMembers`, `isMember` and `membersOf`: the key kind, the kind references it holds for, the `_holds_*` function that tests them, and their ids in the order `membersOf` returns them.

### `packages/codegen/src/emitters/inputs/guards.ts::IdSetInput`

The kind ids one `_holds_*` function holds for, and the function's name: one for each supertype, polymorph parent and enum kind.

### `packages/codegen/src/emitters/inputs/guards.ts::GuardTableEntryInput`

A property of the frozen guard table `guardsWith` returns: the guard key and its value.

### `packages/codegen/src/emitters/inputs/guards.ts::IsEmitInput`

The emit input of `src/is.ts`: which optional imports and helpers the module needs (`NarrowTo`, the seat helper `_at`, the variant helper `_vg`), the `KindMembers` rows, the `IsGuards` entries before and after the fixed `kind` guard, the module-level id sets, the guard constants in declaration order, and the guard table before and after the `kind` entry.

### `packages/codegen/src/emitters/kind-discriminant.ts::kindRefOf`

The kind reference of a catalog entry: its enum member, or its bare id when it is nameless. `kindIdRef` is its spelling as an expression.

### `packages/codegen/src/emitters/kind-discriminant.ts::kindDiscriminantEntry`

The catalog entry of a kind, found by catalog key or symbol name. Throws `kind-without-parser-symbol` when the kind has no parser symbol, the one failure `kindDiscriminantExpr` raises.

### `packages/codegen/src/emitters/pinned/guards.ts::emitIs`

Writes the generated `is.ts` from the guards input through the pinned builders: the `KindMembers` and `IsGuards` interfaces (each guard a generic method with a type predicate; an object-form guard a call signature plus its variant members), a `_holds_*` function for each supertype, polymorph parent and enum kind, `isMember` and `membersOf` as a `switch` over the kinds that have members, `_vg` and `_at` only when the input needs them (a guard `_at` builds reads its slot through `slotHolds`, which answers for a part of a draft too), `guardsWith` with its kind, form and supertype constants, and `export const is`.

A `_holds_*` function compares the kind with the runs of adjacent ids it holds for, split in half until at most three runs are left. A range would also take a fraction between two ids, so whoever calls a `_holds_*` function has checked that the kind is a whole number: `holdsKinds` for the guards, `isMember` for its own argument. A supertype's ids lie too far apart for a `switch` to become a jump table: it is compared case by case, which costs more than a set's lookup, where the split comparisons cost less.

### `packages/codegen/src/emitters/inputs/consts-options.ts::ConstsEmitInput`

The emit input of `src/consts.ts`: the token interiors and the inner kinds, both sorted.

### `packages/codegen/src/emitters/pinned/engine-modules.ts::emitRenderEngine`

The grammar's `render-engine.ts`: `createRenderEngine`, generic in the indent unit `I` it is given (`const I extends string`), so a literal `indent` in its options is checked whole against the grammar's `IndentChar` (`IndentOption`). The engine it returns is a `SemmetreeEngine<Root, Options, IndentChar>`, whose `render` checks a per-call unit the same way.

It imports no wrapper: built nodes render themselves, so `factories → utils → boundary` reaches this module, and an import of a node view module here would close a cycle back onto the factories.

### `packages/codegen/src/emitters/pinned/engine-modules.ts::emitBackend`

`backend.ts`: loads the native build the package ships (`native/index.cjs`, resolved relative to the module, so the same path holds in the workspace and in an installed package) once per process and checks its render-module hash and node ABI against the package's generated `RENDER_MODULE_HASH` / `NATIVE_RENDER_NODE_ABI`. The outcome is `native` or `js`; `js` means "native unavailable" — there is no JS engine behind it, and `createRenderEngine` throws on it. `SMTREE_BACKEND` forces a choice; a forced `native` that fails to load throws. A load failure's reason comes from `nativeLoadFailure`, so it names the host platform and what the package ships.

### `packages/codegen/src/emitters/pinned/engine-modules.ts::emitApi`

The grammar's `api.ts`: the implementation a language descriptor loads. It declares the grammar's `LanguageAPI` (the builder namespaces, the guards' and kind ids' types, `kindId`, the grammar's `TSKindId`, the kind-to-node-type map keyed by each kind's ir key, the parsed root, the node union, the render options, and `indentChar`, which names the grammar's `IndentChar` alias from `options.ts`, and `empty`, the grammar's type-map member naming each kind's empty form) and exports `hooks`, which wire the package's render module hash, the builder table and trivia facts (joined by the grammar's comment coercer, `commentCoercer`, when it has a default trivia form, so a loose trivia string builds a comment), a native engine per engine through the shared `nativeLanguageEngine` adapter over `createRenderEngine`, and `wrapNode` for a parsed root and its tree, and `membership` (`isMember`, `membersOf`), the guards' member sets, from which a query's `ofType` takes the kinds it selects. The `hydrate` hook points to the existing `hydrateChild`, so factories resolve bound list stubs through the grammar's single child-hydration implementation. `setters` loads `factories/setters.ts`, and `view` is `viewNode`, which shows an object engine's data as a node. A grammar with bindings (`portable`) also declares the types of its `portable` surface (the portable surface's `PortableKinds` and `PortableIs`; the declaration is type-only), adds them as `portable` to its `kinds` and `is` types, and hands over its build and projection modules, loaded on demand, and the query module's `queryPaths`, `queryModifiers` and `querySlotModifiers`; the others carry none of them.

`hooks` is frozen, and so is the trivia hook it carries (the grammar's facts, joined by the comment coercer when there is one), so every engine of the language shares facts that none can change.

The trivia hook: the `trivia` member of the language hooks: the generated facts, the default comment kind's coercer as `comment`, and the spelled-trivia rows as `spelled`, in the model's match order. The bare facts object when there is neither. The factory imports are those builders, one line per module.

### `packages/codegen/src/emitters/pinned/refused-words.ts::emitRefusedWords`

The grammar's `src/refused-words.ts`: one function per distinct list of words a slot refuses (`refusedWordsOf`), each a `switch` from the word to why the grammar can't take it there, and `undefined` for any other text. The build functions call them before they place a text in the slot. A grammar whose slots refuse no word has no such module.

### `packages/codegen/src/emitters/inputs/types.ts::TypesItem`

One part of a types module's emit input, in output order.

### `packages/codegen/src/emitters/inputs/types.ts::TypesEmitInput`

What `src/types.ts` and `src/types-internal.ts` say: their items in output order. Both modules take the same input shape and the same emitter.

### `packages/codegen/src/emitters/inputs/types.ts::ImportSpecifierInput`

One name an import takes from a module: its `name` there and, when it differs, the `local` name it is bound to.

### `packages/codegen/src/emitters/inputs/types.ts::ImportItem`

A named import of a types module. A type-only import names `typeOnly`; `reexport` also exports the same names from the same source, which no pruning drops.

### `packages/codegen/src/emitters/inputs/types.ts::NamespaceImportItem`

A type-only import of a whole module under one name.

### `packages/codegen/src/emitters/inputs/types.ts::ExportStarItem`

A type-only export of everything a module exports.

### `packages/codegen/src/emitters/inputs/types.ts::ModuleImport`

An item that brings names into a types module or passes them on: a named import, a namespace import or an export star. The module's imports open its item list, in the order the module lists them.

### `packages/codegen/src/emitters/inputs/types.ts::ExportTypesItem`

A type-only export of names the module declares: `export type { Routes }`.

### `packages/codegen/src/emitters/inputs/types.ts::ExportFromItem`

A value export of names another module declares, each optionally under another name: `export { coerceToA as buildA } from './coerce.js'`. It is kept whatever the module references.

### `packages/codegen/src/emitters/inputs/types.ts::ConstantItem`

A constant with its type and its value expression, exported or not, and the comment that leads it: `export const ir: Ir<typeof builders> = builderNamespace(builders)`. The names its type and value reference decide which imports the module keeps.

### `packages/codegen/src/emitters/inputs/types.ts::TextBlockItem`

Source text a module still carries as text, at the position it takes in the module, under the name of the site that produces it. Each site is listed in its module's none-remains test, and the task that converts it removes it. Imports derive from the names its text refers to.

### `packages/codegen/src/emitters/inputs/types.ts::BuilderNamespaceDecl`

One local of the builder namespace function: its name, its type and the value it is bound to.

### `packages/codegen/src/emitters/inputs/types.ts::BuilderNamespaceItem`

The function that builds a grammar's builder namespace over a builder module: it takes the module, reads entries from it through a keyed accessor, binds each local `BuilderNamespaceDecl` in order and returns the namespace value. The function's name, the interface it returns and the accessor are its own; the locals and the returned value come from the wiring.

### `packages/codegen/src/emitters/inputs/value-expression.ts::ValueExpression`

The value a builder module computes, as data: a name, a member of a value, a call, a construction, an array, an arrow function, an assignment, a subscript, a string, a non-negative integer, `null`, a boolean, an object (its `as const` assertion a flag) or, for text a factory emitter still writes, verbatim text. It holds the forms the grammar packages' builder namespaces and the coercer tables use, so the module's imports follow from what it names.

### `packages/codegen/src/emitters/inputs/value-expression.ts::ObjectValueMember`

One member of an object value: a key with its value, or a spread of another value.

### `packages/codegen/src/emitters/value-expression.ts::nameValue`

A value that is a name in scope.

### `packages/codegen/src/emitters/value-expression.ts::memberValue`

The member of a value, read by name.

### `packages/codegen/src/emitters/value-expression.ts::dottedValue`

A member of a name, such as `F.buildX`.

### `packages/codegen/src/emitters/value-expression.ts::callValue`

A call of a value on argument values.

### `packages/codegen/src/emitters/value-expression.ts::newValue`

A construction of a value on argument values: `new Map(entries)`.

### `packages/codegen/src/emitters/inputs/value-expression.ts::ArrowParameter`

One parameter of an arrow function value: its name and, when it is annotated, its predefined type.

### `packages/codegen/src/emitters/inputs/type-expression.ts::FunctionParameter`

One parameter of a function type: its name and its type.

### `packages/codegen/src/emitters/inputs/type-expression.ts::IndexSignature`

The index signature of an object type, its first member: the key's name and type, the value's type, and whether it is readonly: `readonly [kind: string]: number`.

### `packages/codegen/src/emitters/type-expression.ts::indexedObjectType`

An object type that opens with an index signature, followed by any property signatures.

### `packages/codegen/src/emitters/value-expression.ts::arrowValue`

An arrow function whose body is one value: `() => F.buildAnchor()`.

### `packages/codegen/src/emitters/value-expression.ts::kindTestValue`

A function that takes a kind id and answers whether it is one of the given ones, as one `switch`, which costs the same for forty kinds as for one: `(kind: number) => { switch (kind) { case TSKindId.A: case TSKindId.B: return true; default: return false; } }`.

### `packages/codegen/src/emitters/value-expression.ts::memberValuesOf`

The values one member of an object value holds: its spread, or its value, after its computed key when it has one.

### `packages/codegen/src/emitters/value-expression.ts::sequenceValue`

Several values in order, of which the last is the result, in parentheses: `(node.name(), node)`.

### `packages/codegen/src/emitters/value-expression.ts::assignmentValue`

A value assigned to a member, as an expression: `draft.text = 'x'`. It binds looser than a member or an assertion, which put it in parentheses.

### `packages/codegen/src/emitters/value-expression.ts::subscriptValue`

A value read out of another by a computed index: `KindMembers[459]`.

### `packages/codegen/src/emitters/value-expression.ts::nullValue`

The `null` value.

### `packages/codegen/src/emitters/value-expression.ts::booleanValue`

`true` or `false`.

### `packages/codegen/src/emitters/value-expression.ts::arrayValue`

An array of values.

### `packages/codegen/src/emitters/value-expression.ts::stringValue`

A string value. It prints single-quoted when its text is plain printable ASCII without a quote or backslash, and as an escaped ASCII literal otherwise.

### `packages/codegen/src/emitters/value-expression.ts::numberValue`

A number value, a non-negative integer, so a kind id.

### `packages/codegen/src/emitters/value-expression.ts::verbatimValue`

A value held as text, for what a factory emitter writes as text. A test names each place one stays until the factory emitters build values.

### `packages/codegen/src/emitters/value-expression.ts::objectValue`

An object value with its members and whether it carries the `as const` assertion.

### `packages/codegen/src/emitters/value-expression.ts::valueOfKindType`

The value that spells the same kind as a kind discriminant type: the member of the kind enum, the string or the number.

### `packages/codegen/src/emitters/value-expression.ts::printObjectKey`

An object key as source: bare when an identifier or an integer, else quoted.

### `packages/codegen/src/emitters/value-expression.ts::printValueExpression`

A value expression as one line of source, for the places that still compose a module as text.

### `packages/codegen/src/emitters/value-expression.ts::verbatimValueTexts`

The texts held by verbatim values inside a value expression, so a renderer can read each once.

### `packages/codegen/src/emitters/value-expression.ts::referencedValueNames`

The names a value expression refers to: a name, the first name of a member, the callee and arguments of a call, the members of an object and the words of a verbatim value.

### `packages/codegen/src/emitters/pinned/value-expression.ts::VerbatimValues`

What the pinned value renderer reads a verbatim value's text through.

### `packages/codegen/src/emitters/pinned/value-expression.ts::valueNodeOf`

A value expression as pinned builder nodes: a name, a member, a subscript, a call, a construction, an array, an arrow function, a string, a number, `null` or a boolean, an object with spreads and the `as const` assertion, or a verbatim value read from its text.

### `packages/codegen/src/emitters/pinned/types.ts::emitTypes`

Builds a types module through the pinned builders: each item's statements, in order, as one program. Statements go in through the program's `statements` slot, because the variadic form places only its first argument.

### `packages/codegen/src/emitters/pinned/engine.ts::PinnedRead`

Reads source text into the statements of a pinned engine's parse, for an emitter that places text it has not yet modelled. It is the only way a pinned emitter reaches the engine's parser.

### `packages/codegen/src/emitters/pinned/engine.ts::PinnedPrint`

Renders built nodes with the pinned engine: how an emitter gets the text of items
that a macro's braces hold as tokens (`emitNodeRs`).

### `packages/codegen/src/emitters/pinned/engine.ts::PinnedKinds`

The kind ids of a pinned TypeScript engine. An emitter takes a keyword kind from here where no builder reaches it by text: `void` in type position is one.

### `packages/codegen/src/emitters/pinned/engine.ts::PinnedRustKinds`

The kind ids of a pinned Rust engine, which a `.rs` module's emitter is handed.

### `packages/codegen/src/emitters/pinned/code.ts::TypeArgument`

A type a generic type's argument takes: a `TypeNode`.

### `packages/codegen/src/emitters/pinned/code.ts::Annotated`

A type an annotation, a property signature or a type alias takes: a `TypeNode` or the `void` keyword.

### `packages/codegen/src/emitters/engine.ts::grammarTypeMapName`

The name of a grammar's type map, `<Prefix>TypeMap` (`RustTypeMap`), from the same type prefix as `grammars.ts::languageApiName`. `types.ts` declares it and `utils.ts` binds the runtime to it.

### `packages/codegen/src/emitters/factories.ts::emitFluentSetterHelpers`

```text
/**
 * The old `_setField`, `_setFields`, `_branchMethods`, and `_leafMethods`
 * helpers are replaced by `withMethods` — emitted per-grammar in each
 * package's own `utils.ts` as a facade over `withMethods` from
 * `@semmetree/common/utils` (see `.claude/codegen-conventions.md` rule 3).
 * Nothing to emit here.
 *
 * @returns Empty array.
 */
```

### `packages/codegen/src/emitters/factories.ts::buildLeafReConsts`

The whole-text guard of every text-leaf factory. For each pattern-model kind that has a factory and a `textPattern`, it emits one module-scope constant `_leafRe_<factory>` holding the anchored literal `/^(?:<pattern>)$/`, and returns the kind → constant map the leaf guards read. The literal comes from `anchoredLeafRegexLiteral`, so the compile test and the emitted constant cannot drift. Each distinct literal is written once per module: a later constant whose literal is already declared (a shared sub-rule such as a digit run, or two kinds with one pattern) is declared as the first constant (`export const _leafRe_b = _leafRe_a;`). The constants are exported, and the coercer's leaf registry reads them, so the factories hold one literal per leaf pattern; a test ratchets that at no copies. A kind with no derivable pattern (an external scanner token with no interior, an indent or dedent mark) gets no constant and keeps only its non-empty guard. Hidden fixed-text leaves have no factory and no constant.

The guards themselves are `buildLeafGuards`'s, and they always run: the guard is the factory's contract, never conditional on a debug flag. Whether a leaf gets the non-empty guard is its pattern's call alone (an empty doc comment is valid text for a `.*` leaf).

The grammar's word kind also gets the `reserved.global` words (`reservedWordset`), when the grammar declares any, written out twice from the one list: the test `_isReserved_<factory>`, a `switch` over the words (map key `reservedGuardKey(kind)`), and the type `_ReservedWord_<factory>`, their union (map key `reservedTypeKey(kind)`). Neither key can equal a slot guard key, because a slot name never contains `\0`.

With the type present, the word builder is generic, `<const W extends string>(text: W extends _ReservedWord_<factory> ? never : W)`, so a reserved literal fails to compile where it is written and a wide `string` reaches the test at run time. Only python declares a wordset today. `W` rather than `T`, because `T` names the types namespace in the factories module.

#### token interior

```text
Besides one anchored regex per pattern leaf, every text slot of a lexed kind gets its own anchored regex keyed
by kind and slot (interiorSlotGuards); the raw builder tests a slot value against that constant.
```

### `packages/codegen/src/emitters/factories.ts::factoryTypeDiscriminant`

```text
/**
 * Produce the `$type` line for a factory return object literal.
 *
 * When `kindEntries` is present, emits the
 * numeric `TSKindId.X` discriminant. Without it (legacy callers / unit
 * tests), falls back to `'kind' as const` so the emitter is backward-
 * compatible.
 */
```

#### body

```text
// All factory-emitting kinds must have a parser symbol. If kindEntries is
// present and this kind is absent, it's a TSGrammar-only kind that should
// have been filtered before reaching here — throw loudly so the emitter
// bug is surfaced at codegen time rather than producing a string $type.
```

#### body

```text
// `as const` narrows the literal type to the specific TSKindId member
// (e.g. `TSKindId.RangeExpressionBounded`), keeping `$type` discriminable
// for kind-narrowing in consumers — `is.functionItem(node)` etc. all
// match against the const-enum value, not the widened `number` type.
// Factory output remains structurally compatible with `AnyUntypedNode`
// because const-enum members ARE numeric at runtime; the $type read
// path doesn't widen.
```

### `packages/codegen/src/emitters/render-module.ts::seatedListFields`

The repeat slots of a kind that take seats: named, multiple, with a seat
table (`SEATS_<KIND>_<SLOT>`), and with elements that can reach a seat
(`slotElementsReach`). The prepare function seats each of them (`seatedSlots`).

### `packages/codegen/src/emitters/render-module.ts::SeatReach`

Whether a kind can reach a seated element: a predicate over kind names,
computed once per render plan (`seatReachOf`).

### `packages/codegen/src/emitters/render-module.ts::wrapperSlotOf`

The one slot a polymorph wrapper holds its content in, or `undefined` for a
node that is not a polymorph wrapper (supertypes are excluded: they reach a
seat through their subtypes, not a slot). A multiple slot is not a wrapper
either: a wrapper holds one node, and a repeated slot holds a list whose
elements are reached through the list's own seats.

### `packages/codegen/src/emitters/render-module.ts::seatWrappersOf`

Each polymorph wrapper's seat passage, the rows of `SEAT_WRAPPERS`: its kind
id and the field id of its content slot (`wrapperSlotOf`), none for an
unfielded content slot, which seats through `SeatPath::Content`. A coordinate of a wrapper kind seats through the node
it holds there, as a wrapper node seats through its content
(`semmetree_core::prepare::coord_seat`). A fielded content slot with no field id
fails at codegen.

### `packages/codegen/src/emitters/render-module.ts::slotElementsReach`

Whether any element kind a slot admits reaches a seat, classified the way
the node emitter classifies the slot (`classifySlotForEmit`): a
concrete kind is looked up directly, a supertype slot by its supertype kind,
and a mixed slot through every concrete node kind it expands to.

### `packages/codegen/src/emitters/render-module.ts::seatedKindsOf`

The public names of every kind some list seats (`site.seat.kind`): the
kinds whose own base `after` edge a seat table fills.

### `packages/codegen/src/emitters/render-module.ts::seatReachCache`

`seatReachOf`'s memo, keyed weakly by the render plan so a plan's reach set
is computed once and dropped with the plan.

### `packages/codegen/src/emitters/render-module.ts::seatReachOf`

The `SeatReach` for a plan, as a fixpoint over the node map: a kind reaches
a seat when it is seated itself, when it is a supertype one of whose subtypes
reaches, or when it is a polymorph wrapper whose content slot's elements
reach. Only kinds that reach get a `SeatTarget` impl, so the runtime descent
follows data and the emitter needs no visited-set. Cached per plan, since
every struct and enum impl asks it.

### `packages/codegen/src/emitters/render-module.ts::seatTargetOfVariants`

The seat target (`SeatTargetImplInput`) of an enum (a supertype node enum, a per-slot child
enum, `AnyNode`, a fixed literal's own type): one arm per reaching variant
(`seatArm`), and the variants that don't reach by name. So the match the
emitter writes names every variant and has no wildcard: none of its arms is
unreachable, and a variant added later can't fall through unnoticed. The
variant list is the one the enum's emitter recorded in `read.variants` while
declaring the enum (Verbatim, blank and fixed-literal variants included); an
enum with seat arms and no recorded list is a codegen error. An enum with no
reaching variant gets no impl.

### `packages/codegen/src/emitters/render-module.ts::seatArm`

The seat arm of one reaching variant, with the variant it covers: a
payload delegates to its own `seat_target`, and an edged unit answers its
seat itself (`fixedSeatArm`).

### `packages/codegen/src/emitters/render-module.ts::seatTargetOfNode`

The seat target (`SeatTargetImplInput`) of one node struct that reaches a seat, or none. A seated
kind looks itself up in the table by its kind id (`seat_site`) and answers
its own base `edges` with the site; a polymorph wrapper that is not itself
seated descends into its content slot: into a node through its own
`seat_target`, and into a coordinate through `semmetree_core::prepare::coord_seat`,
which answers the wrapper's own `edges` with the site the coordinate's node
seats at, its kind's or that of the node it holds through the wrappers it is
(`SEAT_WRAPPERS`). So a wrapper read with its content past the depth seats as
it does read whole. A wrapper keeps its own edges: the
descent is a separate trait, not an `Edged` delegation, so filling a seat
never overwrites the wrapper's own kind edges. A seated kind with no kind id
fails at codegen. A seated fixed-literal kind answers through its own type's
one arm (`fixedSeatArm`). Whether a wrapper descends, and into which slot,
is `seatThroughSlotOf`'s answer, which the struct's `seat_through` stamp
carries to its record's seat too.

### `packages/codegen/src/emitters/render-module.ts::seatThroughSlotOf`

The content slot a wrapper's seat descends into (`seatTargetOfNode`):
the wrapper's one slot (`wrapperSlotOf`) when the wrapper reaches a seat and
the slot's elements do (`slotElementsReach`); `undefined` for every other
node. The native seat and the record seat both read it, so the two descend
alike.

### `packages/codegen/src/emitters/render-module.ts::seatThroughArg`

The struct's `seat_through = <field>` stamp, naming the slot
`seatThroughSlotOf` answers; empty for a node whose seat descends into
none. The derive's record seat (`PrepareRecord::seat_record`) tries the
record's own kind, then descends into that slot as the native seat does.

### `packages/codegen/src/emitters/render-module.ts::seatTargetImpls`

Every `SeatTarget` impl for one render module, in one pass: struct impls for
the reaching nodes, then match impls for the used supertype enums, the
per-slot child enums and `AnyNode`, each listing only the variants that
reach. A per-slot enum's variants are its node kinds and the literal units
its slot stores (`choiceUnitsOf`), one arm per variant, so a wrapper that
descends into its content slot finds an arm for whichever reaches.

### `packages/codegen/src/emitters/shared.ts::emitsPlainBuiltAlias`

```text
/**
 * Whether the factories emitter declares a plain `<TypeName>Built` return
 * alias for this kind — the field-carrying and separated-list emission
 * paths (branch/group/separatedList with an emitted factory). Leaves and
 * polymorph forms never carry one.
 *
 * @remarks
 * ONE predicate for every consumer of "this kind has a Bound alias": the
 * types emitter passes it as NodeNs' `Built` argument (pinning the
 * `Fluent` projection to the factory's exact return type), and
 * buildFluentKindEntries drives FluentKindMap entries with it. Deriving
 * the set locally at either site would let the generated
 * `F$.<TypeName>Built` references and the actually-emitted aliases drift.
 * (The factories namespace alias is `F$` — kind names are tree-sitter
 * identifiers, so no generated interface name can contain `$`.)
 */
```

```text
/** ONE predicate for "this kind declares a plain `<TypeName>Built` alias" —
 *  a local re-derivation would let the generated references and the
 *  actually-emitted aliases drift. */
```

### `packages/codegen/src/emitters/factories.ts::buildFluentKindEntries`

The entries of `FluentKindMap`: each kind whose raw factory is emitted (`classifyFactoryEmission`), its type name, and whether its builder returns the `Bound` form (`emitsPlainBuiltAlias`).

### `packages/codegen/src/emitters/factories.ts::emitFluentKindMap`

```text
/**
 * Emit `FluentKindMap` type declaration source lines.
 *
 * @param entries - What `buildFluentKindEntries` gives.
 * @returns Array of source lines for the type declaration.
 * @remarks
 *   Only branches / containers / polymorphs get a `<TypeName>.Bound` entry; leaves /
 *   keywords / enums produce raw `UntypedNode` instead and are keyed to their own
 *   interface.
 */
```

#### body

```text
// The kind's own `<TypeName>Built` alias IS the factory return
// type — the map mirrors it instead of re-deriving a fluent
// shape from the Config surface.
```

### `packages/codegen/src/emitters/factories.ts::leaf`

```text
/**
	 * Emit a leaf factory (pattern, keyword, enum).
	 */
```

### `packages/codegen/src/emitters/factories.ts::branch`

```text
/**
	 * Emit a branch factory — either container-shape (rest-param) or
	 * field-carrying (config object, internally routes to single-field
	 * when applicable).
	 */
```

#### body

```text
// NOTE: class getters are NOT enumerable, so we must pass explicitly
// rather than relying on { ...node } to capture prototype-defined
// getters like `rawFactoryName`.
```

### `packages/codegen/src/emitters/factories.ts::separatedList`

```text
/**
	 * Emit a `'list'` factory — dedicated construct surface built
	 * directly from `AssembledList`'s own real fields (`elements`/
	 * `separatorRule`/`leadingMode`/`trailingMode`), bypassing the generic
	 * `.slots` surface entirely (see `AssembledList`'s doc
	 * comment, node-map.ts) rather than routing through `branch(...)`.
	 */
```

### `packages/codegen/src/emitters/factories.ts::buildLeafGuards`

The runtime guard statements of a text-leaf factory, each a complete `if (…) throw` statement, none conditional on a debug flag. It returns the first three below; the word builder's `patternLeaf` appends the fourth to its guarded builder only, and gives the three alone to the builder the loose resolvers make a word with at a site (`unguardedFactoryName`):

1. **Type**, on every leaf: `typeof text !== 'string'` throws `textTypeMismatchThrow`'s message before any other guard reads the argument. A leaf builder takes a string only, and a node writes its text, so a later `length` read or `test` call would otherwise act on a node or on `undefined`; a missing argument gets the builder's own message, not a property-read `TypeError`.
2. **Non-empty**, on every leaf whose pattern does not accept the empty string.
3. **Pattern**, where `buildLeafReConsts` hoisted a `_leafRe_<factory>` constant: a string the constant does not match throws `patternMismatchThrow`'s message.
4. **Reserved word**, on the grammar's word kind only, where `buildLeafReConsts` wrote a `_isReserved_<factory>` test: text in the grammar's declared `reserved.global` wordset throws `<kind>: '<text>' is a reserved word`. The words are the grammar's own declaration read through `reservedWordset`, never a collected keyword list: a contextual keyword the grammar admits as an identifier (python `print`, `match`, `exec`) is not in it, and a grammar that declares no wordset (typescript and rust today) gets no guard. The builder has no slot context, so its message cannot name a keyword arm; a slot's own words are checked where the loose resolver makes the word (`wordSiteOf`).

### `packages/codegen/src/emitters/factories.ts::childElementType`

```text
/** Resolve a container node's children element type to a concrete TS type
 *  expression, reading each value's stamped storage. A value stored as a
 *  kind id contributes its discriminant through `valueKindIdExpr` (the same
 *  resolver the runtime value arms use, so a strict parameter type and the
 *  value seated into it can never disagree); a text-stored value
 *  contributes its literal. */
```

A fold position names the fold member the slot holds, through the same `foldPositionTypes` over the node map's fold narrowings that `fieldElementType` reads. So a one-slot kind's value, a spread element and a loose element take what storage holds, as a config slot does: rust's `dynamic_type` trait takes `T.ScopedTypeIdentifier`, not the whole `T.QualifiedIdentifier`.

#### body

```text
// A kind with no node of its own (an external scanner token,
// say) still gets a stub type under this name from types.ts,
// so the value is typed as that stub — never as the raw kind
// name spelled as a string literal.
```

#### body

```text
// Hidden kinds with `multi` or `punctuation` modelType don't get
// exported interfaces (types.ts excludes them from emission).
// When their typeName was collision-renamed (e.g.,
// `_expression_statement_tuple` → `_ExpressionStatementTuple`),
// the `T._X` reference is dangling. Redirect to the visible
// counterpart (strip leading `_`) which has a standalone
// exported interface. The runtime shapes are structurally
// compatible (same fields/children).
```

#### token interior

```text
A pattern value contributes `string`; a slot holding only pattern values never types as `never`.
```

### `packages/codegen/src/emitters/factories.ts::setterValueSignature`

```text
/**
 * `$with.<name>` setter parameter signature for a single-valued field.
 * Required fields take `(value: T)`; optional fields take `(value?: T)`.
 * Previously the emitter unconditionally used `(value?: T)` — the new shape
 * matches the field's actual required/optional contract so callers can't
 * accidentally clear a required field by calling `$with.foo()` with no arg.
 */
```

### `packages/codegen/src/emitters/factories.ts::setterElemType`

```text
/**
 * Param type for a single-valued setter:
 *   - storage-rewritten fields: derive from the factory's own config slot.
 *   - default: plain `elemType`.
 */
```

```text
// `fnTakesFieldDirectly` distinguishes the two factory calling conventions:
// config-object factories (`fn(config)`) take the kind's `T.<Kind>.Config`,
// so re-deriving the field's type means indexing that config type by
// `propertyName`; single-field factories (`fn(value)`) pass the field's own
// value as that first parameter, so `paramType` IS the field's type and
// indexing by `propertyName` would reach into a non-object type instead. The
// config type is named rather than read back through
// `Parameters<typeof fn>[0]` so the same text is valid in `types.ts`,
// where no builder is in scope.
```

### `packages/codegen/src/emitters/factories.ts::emittedSlots`

The slots a field-carrying builder stores on its node: every slot, or for a spread builder the spread slot and the registered options. The builder and its structure row take them from here, so the row checks only keys the builder writes.

### `packages/codegen/src/emitters/factories.ts::compoundStructureRow`

A field-carrying kind's structure row: what each built node of the kind holds, by storage key. Among the stored slots that are not registered options, a required single slot must hold a value. A non-empty list (`needsNonEmptyHoist`) must hold an item, labelled `<kind>.children` for a spread builder's parameter and `<kind>.<property>` otherwise. A slot with a `bareTextExpectation` holds no bare text, with the builder's label and expectation. A kind with a required choice of arms records each arm (`armRowsOf`). The row also records what the builder is given, which `checkInput` tests: for a kind whose builder takes a config first (`classifyFactoryShape` answers `config`), the config keys the kind declares (`configKeysOf`, the keys the compile-time `RefuseUndeclared` refuses outside), and for every stored list slot `[propertyName, holes, arrival]` (`hasOptionalElements` for the holes; arrival is `key` for a config-first kind, else the index the rest items start at: 1 after a leading options argument, 0 otherwise). For a slot read through a wrapper it records the kinds a setter or a config may give there: what the last slot on the chain holds, each wrapper, and the items of the list an array builds at the slot (`heldListAt`), so a checked setter takes the items its types take. It records each stored slot's fold positions (`foldPlacementsOf`) and, on a fold's own row, the reads each grammar kind under it narrows (`foldNarrowingRows`), which `'runtime'` placement checks. A kind with nothing to give (`nullary`) has a row with an empty `config`, so its builder refuses whatever it is given. `undefined` when there is nothing to check.

### `packages/codegen/src/emitters/factories.ts::structureRowOfKind`

The structure row a kind's own builder and coercer are held to: a separated list's `listStructureRow`, an authored compound's `compoundStructureRow`, and `undefined` for any other kind.

### `packages/codegen/src/emitters/factories.ts::admitStatement`

The generated line that hands a call's input to the current engine handle: `currentHandle()?.admit?.(<the kind's id>, <args>);`, which evaluates no argument when the engine has no `admit`, or nothing when the kind's row has neither `config` nor `lists`. The raw builder emits it first, over `[config]` for a config-first kind and over its rest arguments (`children`, or `args` after a leading options argument) for a spread kind; a separated list's builder over `elements`. The loose coercer of the same kind emits it over `[input]` or its rest `input`, for the keys alone (`keysOnly`): its values are not placed yet, so a node that belongs one level down would be refused, and the strict builder it ends in checks the placed values anyway. A coercer that also reads its kind's own text emits it over `[_cfg]`, after the text became the config or was built from. A `nullary` kind's strict builder takes no argument and emits none. A single-slot kind that unwraps its config (`direct` and `forwarded` shapes) emits it too, guarded by `isWrapperConfig`, so the row's `config` (its slot keys) bounds a config written under a parent's slot before the slot is read; its raw builder takes a value, not a config, and emits none. Each of these functions knows its own kind and exactly what it reads, which a proxy over the builder table does not: a form or variant builder returns the same kind but takes keys of its own, and would be refused against the kind's row. A variant builder builds through the kind's own raw builder, so what it passes on is checked there, against the kind's config. A refine form is the exception: it writes a node of the parent kind with its own narrowed config, so it emits its own call over `[config]`, with `declared` set to the slots it does not narrow, since the parent's row would refuse its valid keys (`emitRefineFormFactory`).

### `packages/codegen/src/emitters/factories.ts::listStructureRow`

A separated list's structure row: a non-empty list's elements, under its content key, must hold an item (`<kind>.elements`). Its elements are also the row's one list, taken from index 0, with holes where the element slot admits them. `options` names the list's own settings (`listOptionKeys`), which its config takes beside the items. A list whose last element takes a kind of its own rows that final seat (`finalRowsOf`), as a compound slot does. Its elements' fold positions (`foldPlacementsOf`) and, for a list fold, its narrowings (`foldNarrowingRows`) are recorded as a compound row's are.

### `packages/codegen/src/emitters/factories.ts::structureRow`

A row from its check lists, empty lists dropped; `undefined` when all are empty.

### `packages/codegen/src/emitters/factories.ts::listContentStorageKey`

Where a separated list stores its elements: its canonical field's storage key, or `_content` for a list with more than one field.

### `packages/codegen/src/emitters/factories.ts::emitFieldCarryingFactory`

A list owner's storage expression passes through `hydrateStored` before the shared view sizes it. The existing seat plan identifies that storage; the initializer, getter and list view then use the same resolved value. A missing live tree binding retains the existing refusal.

```text
/**
 * Emit a branch/group factory — one field-list-driven body shared by all
 * three calling conventions (container/single-field/config), mirroring
 * `emitInterface` in types.ts: one loop over `fields` producing storage +
 * getters, with the calling convention affecting ONLY the signature line
 * and the `$with` block. Each convention resolves its own per-field
 * storage-value expression (`valueSourceFor`) up front — this is where the
 * three genuinely differ (raw `child`/`children` vs a bare param name vs
 * `config.<key>` routed through the boolean/kindEnum coercion
 * helpers), not in how storage/getters/the `withMethods` wrapper get built.
 */
```

#### body

```text
// A field with an optional delimiter flank has no control on this
// factory's surface: only a list kind stores a delimiter. Such a field
// is a blocking `field-optional-delimiter` record, so it reaches this
// emitter only when floored, and then the render keeps the flank as the
// grammar authors it.
```

#### body

```text
// Parallel type members for the `$with` record — same parameter text as
// the lambdas below, so the alias and the runtime never diverge.
```

#### body

```text
// Which fields actually get storage + a getter. Container shape only
// stamps its ONE real slot — `node.slots` can hold other entries
// (e.g. keyword-presence markers) that `classifyBranchSlots`' userSlot
// filtering already excluded from the single-slot classification, and
// the original per-shape emitters never touched those for a container.
// The other two shapes (single-field, config) always use every field.
```

#### body

```text
// The ONE user slot takes the elements positionally. Other fields
// (markers the single-slot classification excluded) stay un-emitted.
```

#### body

```text
// The setter is named after the slot, like every other setter. The
// rest PARAMETER keeps the generic `children` — it is positional, so
// its identifier is invisible to callers.
```

#### body

```text
// $with: setters call the factory directly with a patched config —
// `(value) => factory({ ...config, <key>: value })`. No `_setField` /
// `_setFields` indirection (those were old helpers serving
// the combined getter/setter method; under shape A getters are pure and
// the setter is purely a rebuild). Auto-stamp fields are skipped — no
// setter exposed because the value is fixed.
```

#### body

```text
// Post-unification: the legacy `children` setter is gone — per-slot setters
// above cover every slot through the unified `fields` loop.
```

#### body

```text
// --- Shared body, all three shapes: storage hoist, withMethods literal,
// getters. Storage uses property shorthand so the local const flows in
// by name; getters are method shorthand reading the local const via
// closure. `withMethods<T>` adds the four `$`-prefixed methods at the
// boundary — generic on T preserves the literal's type. ---
```

#### body

```text
// 'forwarded' shape (see forwardedTargetKind, shared.ts): the direct
// convention's single child slot holds exactly ONE concrete kind, so the
// factory forwards that kind's constructor — callers pass either the
// forwarded constructor arguments (the child is built internally) or a
// pre-built node, discriminated by `$type`. The direct implementation
// above becomes the private tail; chains compose transitively because a
// forwarded TARGET factory performs the same dispatch itself.
```

#### body

```text
// A catalog-less target (tree-sitter-inlined kind) gets no factory to
// forward to — the kind keeps the plain direct surface.
```

#### body

```text
// The forwarded overload re-declares the target's own constructor
// surface (its spread form for a list target) rather than
// `Parameters<typeof target>`, which would select the target's LAST
// overload — the options-first form of a separated list.
```

#### body

```text
// Whether the target's own factory accepts a call with no arguments at
// all: a parameterless keyword, a lone optional param, or a rest
// spread over a possibly-empty list. A non-empty list demands its
// first element, and says so on the model — its options-first overload
// spells the rest as a plain array, so the surface string alone would
// read as empty-admitting.
```

#### body

```text
// The DIRECT overload is the node's own canonical shape — the same
// `surface.params` the private implementation and `<TypeName>BuildArgs`
// are spelled from, so all three carry one label and one type.
```

#### body

```text
// The forwarded overload admits zero arguments, but the child this
// node stores is REQUIRED — passing the missing argument straight
// through would store `undefined` in a slot the render node
// demands. The target builds its own empty form instead.
```

#### body

```text
// The wrapper's dispatch has three outcomes. No argument, or a lone
// `undefined`, is the absent child and goes to the direct builder as
// is. A lone object whose `$type` is the target kind is the pre-built
// child. Everything else is the target's own argument list — text or a
// number for a leaf target, a keyword kind, elements for a list — and
// the target's factory builds the child from it. No primitive is ever
// a pre-built child, so the test names the target node and never
// enumerates argument types.
//
// The node's `$with` setters call the private direct builder, not this
// wrapper: a setter takes the slot's own type and stores it, so it must
// not inherit the wrapper's building of the target from text.
```

#### body

```text
// Prepended AFTER the rename: the alias bodies mention `config`, and
// `renameUnusedConfigParam` decides on whether the name is read anywhere
// else in the emitted source.
```

The forwarded wrapper (the overloads plus the `$type`-probing body that
forwards a config or a spread to the target factory) is not emitted when the
target is a hoisted, config-shaped group: that parent keeps the direct
signature only, and the overlay's flatten seat (`flattenShape`) supplies the
config form. Group seating is emitted in one place.

#### token interior

Every text slot of a lexed kind with an anchored slot pattern is guarded before the node is built, by two statements: a value that is not a string is refused with `textTypeMismatchThrow`'s message, then a string the slot's pattern rejects with `patternMismatchThrow`'s. Both name the kind and the slot (`<kind>.<slot>`). A slot that may be left `undefined` (optional, registered, or filled when omitted) skips both while it is; a required slot the caller must fill does not, so a missing value is refused as a non-string. The guards are the interior's slot patterns, so the whole-token regex is never tested against a slot value.

#### body

```text
// A node with a registered slot (e.g. terminator) takes a trailing
// options argument, so its wrapper reads the child from args[0] alone
// and threads args[1] through as options on every branch; the target
// is built from args[0], never from the whole argument list.
```

#### overload order

The public wrapper declares its zero-parameter overloads first. TypeScript
resolves `Parameters<typeof f>` against the last overload, so a
parameterless form declared last would make the wrapper's parameter type
`[]` for every consumer that reads it (python `buildSuiteEmpty` in the
coerce layer).

A kind with an empty form gets the zero-argument overload returning `T.Empty<TypeName>` (`emptyOverloads`). On a forwarding factory it goes on the exported wrapper, ahead of the forwarded overloads, and never on the private `_build…`.

### `packages/codegen/src/emitters/factories.ts::renameUnusedConfigParam`

```text
/**
 * Post-process emitted factory lines: rename the `config` parameter to
 * `_config` when the function body never reads it. Silences
 * `no-unused-vars` (lint rule explicitly exempts `_`-prefixed names)
 * without changing the public type signature — dispatchers and From
 * wrappers that forward `config` to these form factories continue to
 * type-check. Dropping the param entirely cascades into the dispatcher
 * + From emit, which is invasive; rename is the contained fix.
 */
```

#### body

```text
// Locate the signature line rather than assuming lines[0] — callers
// prepend Built-alias (and forwarded-wrapper) lines before the
// implementation's own header.
```

A read of `config` is looked for only after the implementation's signature: the overload declarations before it name `config` without reading it.

### `packages/codegen/src/emitters/factories.ts::resolveConfigType`

```text
/**
 * Resolve the config type reference for a field-carrying factory parameter.
 *
 * @param node - The node descriptor (provides `typeName` and `parentKind`).
 * @param hasRefineForms - Whether the node's kind carries refine() forms.
 * @returns A TS source string like `T.FunctionItem.Config` or `ConfigOf<T.FunctionItem>`.
 * @remarks
 *   Refined base kinds alias their parent `T.<TypeName>.Config` to the
 *   first-declared form's narrowed Config (per emitRefineFormSubNamespaces),
 *   dropping the narrowed-out fields. The base factory still references
 *   every field directly, so it must bypass that narrowed alias and use the
 *   full generic projection instead.
 *
 *   Hygiene rule 5 — prefer concrete per-kind namespace alias over the
 *   `ConfigOf<T>` generic indirection. `T.${typeName}.Config` is emitted
 *   by the types.ts namespace-sugar pass and resolves to the same
 *   `ConfigFor<kind>` shape, so this is a pure typing-surface improvement
 *   with no runtime change.
 */
```

### `packages/codegen/src/emitters/factories.ts::emitSeparatedListFactory`

```text
/**
 * Emit a `'list'` factory function.
 *
 * Signature: `fn(elements: T[] | NonEmptyArray<T>, options?: {...})` —
 * `elements` is always positional (a `'list'`-classified kind's whole rule
 * identity is array multiplicity, so there's never a singular-content case,
 * unlike `emitContainerFactory`). `options` is a SECOND, trailing parameter
 * (`elements` can't itself be a rest/spread param followed by more
 * arguments) and is emitted ONLY when at least one of
 * `separatorKind`/`leading`/`trailing` genuinely varies per-instance —
 * `mandatory`/`none` flank modes and a literal separator are all
 * compile-time-known and need no runtime parameter at all, mirroring
 * exactly which fields the read node and `renderNodeDataStruct`
 * (render-module.ts) conditionally carry.
 *
 * Storage keys match the read node's naming exactly — the same
 * per-instance concepts share one naming scheme across read, render and
 * construct. The
 * elements' own storage key/accessor, however, is NOT a fixed
 * `_content`/`content()` bucket — it is derived via
 * `canonicalSeparatedListField` (shared.ts), the SAME single-field
 * canonical-slot derivation the record views and
 * `renderNodeDataStruct`'s node struct use, so the constructed
 * object's storage key matches the model's real slot name (e.g.
 * `_attributed_argument`, not `_content`) and satisfies both the wire
 * node and the generic `.slots` surface's `T.<TypeName>` interface in
 * types.ts (which declares `_<name>`/`<name>()` from the identical
 * `node.slots` source). Multi-field kinds (`node.slots.length > 1`, e.g.
 * TypeScript's `enum_body_group1`) can't route a flat `elements` array to
 * more than one field without partitioning by kind — they keep the generic
 * `_content`/`content()` bucket, which remains WRONG for those kinds (see
 * `expectTestFailures`) pending a real per-field partition.
 *
 * Bypasses `node.slots`/`.slots` entirely, reading
 * `node.elements`/`.nonEmpty`/`.leadingMode`/`.trailingMode`/`.separatorRule`
 * directly — the generic slot surface can misderive a kind's real shape
 * for a rule that's an alias of a hidden rule (empirically found: python's
 * `lambda_parameters`, whose rule id resolves through hidden
 * `_parameters`, currently gets a WRONG singular `child: T.Parameters`
 * factory under the generic surface instead of the real REPEAT1 array —
 * this function fixes that as a side effect of bypassing it).
 */
```

#### body

```text
// Single-field kinds (the common case) store/expose the elements under
// the model's real slot name (shared with wrap.ts/render-module.ts via
// `canonicalSeparatedListField`), not a generic
// `_content` bucket. Multi-field kinds (`node.slots.length > 1`) can't
// be split from a flat `elements` array without a real per-field
// partition (see doc comment) — they keep the old generic bucket.
```

#### body

```text
// Spread signature with a LEADING optional options bag —
// `fn(...elements)` / `fn(options, ...elements)` — dispatched on the
// first argument: every element value is either a string literal or a
// node carrying `$type`, so a plain object WITHOUT `$type` can only be
// the options bag.
```

#### body

```text
// The canonical call shape is the spread form; the options-leading
// overload exists only so a per-instance options bag can lead, and it is
// the LAST overload precisely because call resolution wants it there.
```

#### body

```text
// Options are recognized by shape: a plain object (not an array, not a
// node — no `$type`) whose keys are all permitted option names.
```

#### body

```text
// Terminated-list validity invariant (see AssembledList.
// terminatedSeparator): a single element must carry the trailing
// delimiter — the undelimited one-element rendering parses as a
// different construct.
```

#### body

```text
// Transparent-wrapper coercion: bare content becomes the wrapper; a
// pre-built wrapper passes through. `.map` erases the rest-tuple
// shape, so a nonEmpty list re-narrows via the runtime assertion
// instead of a cast.
```

#### body

```text
// Rest param type must match `elementsType` exactly (`NonEmptyArray<T>`
// when nonEmpty) — a plain `T[]` rest capture isn't assignable to the
// tuple-shaped `NonEmptyArray<T>` the factory's own `elements` parameter
// requires. Independently computed from `node.nonEmpty` (the
// authoritative source — `rule.type === REPEAT1`) rather than from
// `AssembledNonterminal.isMultiple`/`isNonEmpty`, which derive from
// `slot.values`' own per-value `multiplicity` tags and generally DO
// reflect the content slot's real multiplicity. The narrow edge case
// that rules them out: if
// `deriveValuesForRule` (node-map.ts) ever resolves the list's slot to
// no values for some content-rule shape (e.g. an unresolved
// reference), `isMultiple`/`isNonEmpty` degrade to `false` on zero
// values, silently diverging from the true (still-repeated) rule shape
// — `node.nonEmpty` has no such degenerate case since it reads directly
// off `rule.type`, never off the derived value count.
```

`_separator` is the caller's `options.separator` and nothing else, as
`_delimiter` is the caller's `options.delimiter`: a built node stores only
what the caller chose, and the read stores neither (a source's separator
is its list slot's stored layout). The node's `separator` getter answers
the declared default where nothing is stored (`declaredSeparatorDefault`,
through `listOptionDefaults`), and the render fills it from the options,
whose own default is the same declaration.

A single-field kind's `elements` first refuse a bare value where the slot takes built nodes (`bareElementRejection`). They then pass `checkedSlotInput` on its canonical slot before `aliasContentAdmission`, so the list refuses what a slot of the same type refuses. Those refusals are holes, keyword text, reserved words, and the words a placed fold member reserves. A multi-field kind's flat `elements` are not checked: no one slot's facts govern them all. An element that goes through a wrapper (`toElement`) is checked by the wrapper's own builder.

### `packages/codegen/src/emitters/factories.ts::withLeadingOptions`

A parameter list with the options parameter put first, typed `ListOptions<options>` so a node is never taken as the options. List builders and spread builders with registered slots share it.

### `packages/codegen/src/emitters/factories.ts::leadingOptionsSplit`

The lines that split a leading options object off a rest argument list: the first argument is the options when it is a plain object with no `$type` and only the permitted keys, and the rest are the items. A list builder, a spread builder with registered slots and the `from()` coercer of the latter emit it, each over its own argument list. A coercer whose sole argument is a config of the list reads the option keys the config holds with `configArguments`.

### `packages/codegen/src/emitters/shared.ts::pruneUnusedImports`

The one mechanism for "import only what the body uses" in every generated TypeScript module. An emitter writes its preamble naming every candidate import, then passes its finished lines and the candidate local names here. The body is every line that is not an `import`; a named import specifier (`X`, or `X as Y` tested by its local name `Y`) that the body does not use as a whole identifier, `$` counting as part of one, is removed, and an import line left with no specifiers is dropped whole. A namespace import (`import * as X`, `import type * as X`) is dropped whole when the body neither reads a member of `X` nor takes `typeof X`, so a property key or a string that spells the name keeps nothing. Keying on the imported name, not on the import's path or line text, keeps it correct wherever the import sits: the `Delimiter` import in the raw factories, the coerce module and wrap; `listStorage` in the coerce module; the `@semmetree/types` names in the factories, the coerce module and the types module; wrap's `projectInterior`, keyword-storage coercers and `FR` namespace. An emitter keeps a usage flag only where the flag gates a helper it writes, never to choose imports. A grammar that never uses a name (scm and regex have no separated lists and no keyword-presence slots) gets no import of it, so its generated package lints clean.

### `packages/codegen/src/compiler/model/node-map.ts::isDeclaredSupertype`

Whether a node is a supertype the grammar declares (`AssembledSupertype.declared`, stamped at link from the grammar's `supertypes`). Every public surface that exists for supertypes only (the `ir` namespace groups, the `is` guards, the exported union alias and its namespace) reads this one predicate; an undeclared hidden choice keeps its alias in the internal types module and gets no guard. A grammar that wants a public guard for a hidden choice declares it a supertype.

### `packages/codegen/src/emitters/shared.ts::DELIMITER_IMPORT`

The import line every generated module that names `Delimiter` carries. `Delimiter` is one fact shared by every grammar, declared once in `@semmetree/common/utils`; no grammar declares its own. Each emitter writes this line into its preamble and lets `pruneUnusedImports` drop it when the body never names `Delimiter`.

### `packages/codegen/src/emitters/shared.ts::importLocalName`

The name an import specifier binds in the module: `Y` for `X as Y`, otherwise `X`, without a leading `type`.

### `packages/codegen/src/emitters/types.ts::VOCABULARY_IMPORTS`

The `@semmetree/types` vocabulary a generated types module may import, in the order the import line lists them. The line names all of them and `usedImports` keeps only those the module's declarations refer to, so there is no per-name usage flag to keep in step with the list. The keyword-presence brand is imported as `BaseBooleanKeyword`, with the same `Base` prefix as the other vocabulary imports, because a grammar may have a kind whose type is named `BooleanKeyword` (typescript's `boolean` keyword).

### `packages/codegen/src/emitters/types.ts::surfacedEmptyForms`

The empty forms the types module declares, each with the node it is the empty form of: every one `emptyForms` gives, except those of kinds under another kind's name, whose form is the fold's. The declarations and the grammar map's `empties` both read it, so each names only a type the module declares.

### `packages/codegen/src/emitters/types.ts::leftOutReads`

What an empty node's accessors read, for the slots that can be left out and are no flag: undefined where the accessor's type (`readType`) has it, and an empty list otherwise. Each accessor of `Empty<TypeName>` is the kind's own and this one at once. So an empty node fits every slot that takes the kind empty, one that holds a narrowed copy of it included: rust's `parameters()` is taken by a function type, whose parameters hold no receiver. A call reads the kind's own type, because a setter fills the slot and `$with` gives `this`.

### `packages/codegen/src/emitters/types.ts::emitGrammarTypeMap`

The grammar's `GrammarTypeMap`: `namespaces` is its `NamespaceMap`, `empty` pairs each kind that realizes empty (`emptyForms`) with its `Empty<TypeName>` form (`never` when none does), once per form of the node: the main interface and `.Bound` with `Empty<TypeName>`, and `.Parsed` with `Empty<TypeName>.Parsed`. `engine.isEmptyNode` looks its argument up by exact form, so the node an accessor returns narrows without the checker comparing a parsed surface to a built one; `Empty<TypeName>.Parsed` adds only the inner-trivia `$trivia` to `.Parsed`, because the built empty form extends `.Bound` and intersecting the two surfaces in full exceeds the checker's depth. and `trivia` is the union of its trivia kind types (`buildTriviaNodeType`). The three per-grammar aliases the node types use read the map's `trivia` member, so it is their one source: `NodeMethodsOf`, `TriviaSetterOf<Self>`, and `InnerTrivia<N>`. `NodeMethodsOf` is `NodeMethods<typeof ir> & HoldsTrivia<…> & WithEdits<typeof ir, BoundByKindId>`: the methods of every node type with slots and sides. `types.ts` imports `ir` from `./ir.js`, type-only, for the builders a callback gets.

### `packages/codegen/src/emitters/from.ts::IMPORT_CANDIDATES`

Every import the coercer module may carry; `usedImports` cuts each to the names the module's items and printed tables reference, so whether a name is imported follows from the text that uses it and not from a flag. Factories are reached through one namespace import.

The grammar value imports are fixed (`TSKindId`, `KIND_NAMES`): a
read `_separator` is passed to the factory as the kind id it was read as,
so no kind-to-text table is needed here.

### `packages/codegen/src/emitters/from.ts::leaf`

```text
/**
	 * Emit a leaf from() resolver — string-like (pattern, enum) or keyword.
	 */
```

### `packages/codegen/src/emitters/from.ts::branch`

```text
/**
	 * Emit a branch from() resolver — container shape, text-template,
	 * or regular field-carrying branch.
	 */
```

### `packages/codegen/src/emitters/from.ts::separatedList`

```text
/**
	 * Emit a `'list'` from() resolver — dedicated construct/
	 * reconstruction surface, see `emitSeparatedListFrom`'s doc comment.
	 */
```

### `packages/codegen/src/emitters/from.ts::buildBranchSignatureParts`

```text
/**
 * Builds the input signature parts for a branch from() function.
 * Return type is omitted — TS infers it from the body.
 */
```

### `packages/codegen/src/emitters/shared.ts::emptyDefaultOf`

The expression a required single-value slot defaults to when its value is omitted, or `null` when the slot must be supplied. Both surfaces read it: the strict raw factory (`slotStorageExpr`, `defaultedValueExpr`) and the loose coercer (`emitBranchFrom`). The slot must have exactly one value; a slot that pairs a literal arm with a kind reference (`'.'` beside `optional_chain`) offers a choice and has no default.

- Fixed text (a literal, or a reference to a fixed-text leaf) defaults to its kind id, `TSKindId.X as const`, taken from `fixedTextEntryOf`. The `as const` keeps the member's literal type through an `orDefault` arrow, which would otherwise widen it to `TSKindId`.
- A list defaults to a call of its factory when the list is argument-optional.
- A compound whose loose `from()` forwards to a child factory defaults when that child's sole slot is multiple or optional; any other compound defaults when it is argument-optional.

`factoryNs` prefixes the factory call (`'F.'` in the coercer module); a kind id needs no prefix.

It answers only for a slot `slotFilledWhenOmitted` accepts, so a default is never emitted for a target whose own no-argument build would throw. Two such slots still answer `null`: fixed text with no kind entry to name it, and a reference to a fixed-text leaf with none either. `assertOmittedSlotsFilled` turns either into a generation failure.

### `packages/codegen/src/emitters/shared.ts::assertOmittedSlotsFilled`

Fails generation when a kind's builder may omit a required slot that has no empty default: the model says the slot is filled when omitted (`slotFilledWhenOmitted`), but `emptyDefaultOf` has nothing to fill it with. This keeps two type-level promises true without a runtime check. A strict builder takes `Partial<Config>` only when every required slot is filled this way. The loose `from()` makes its input optional only under the same `argumentOptional`, so a required slot it can leave unfilled is a required `LooseConfig` key, and leaving it out is a type error. It runs in `emitFieldCarryingFactory`, where the kind entries that name fixed text are always present; the types emitter resolves surfaces without them.

### `packages/codegen/src/emitters/from.ts::emitBranchFrom`

Emits a branch's `from()` resolver. A kind whose children take the container calling convention (`fromEmitsChildrenCoercer`) gets `emitChildrenFrom`. Otherwise it emits the coercer, with each config slot written by `slotFromInput`. Its signature is generic over the input and refuses undeclared keys (`I & RefuseUndeclared`). A spelled delimiter gives the `<const I, const O>` form, and sibling leads add their refusal. A kind with no spelled delimiter, no sibling refusal, no numeric refusal and no options parameter is declared by its seat (`seatFunction` over `refusingParam`); any other kind is its own overload set. Either way `emptyOverloads` puts the empty form in front. A kind with a list spread target adds an `(...args)` prelude that hands several arguments to the target's coercer. The body is either a direct factory call on the sole slot (when `fromBareInput` answers `value`), where a node of the kind passes through unchanged unless the kind holds its own kind, and a spelled delimiter is read by the kind's spelling pattern or by `spelledInterior`, or an object literal with each config slot put through its function.

```text
/**
 * Emit a branch from() resolver — dispatches to the container calling
 * convention (positional element args) when `classifyChildFactorySurface`
 * recognizes an unnamed child slot, otherwise falls through to the regular
 * field-carrying Loose-input resolution below. Single entry point so
 * `branch()`'s dispatcher doesn't have to know about the two shapes.
 */
```

#### token interior

```text
A lexed kind's coercer accepts a bare string for its content slot: the string is rebound to a config object
(`_cfg`) after the UntypedNode passthrough, and every slot resolver reads that binding.
```

#### loose trivia

The coercer of every kind with a full form (`fullForm`), `ir.comment`'s default arm among them, passes a bare string through `spelledInterior`: text spelled with the kind's literal delimiters sheds them, and any other text is the content as it stands, checked by the content's leaf guard. The full form is tried first, so `'// TODO'` and `' TODO'` both build rust `// TODO`, and python `comment('# x')` is `# x`, never `## x`. The coercer passes the content slot's guard, the raw module's exported `_slotRe_<factory>_<slot>` (`interiorSlotGuards`), as the fourth argument: when what stripping leaves is text the pattern rejects and the input whole is text it accepts, the input is the interior. So a lone `\` is the escape `\\` in ts `escapeSequence`, rust and python `escapeSequence.simple`, regex `identityEscape` and scm `escapeSequence`, while `'\\'` still sheds its delimiter and builds the same escape. When the kind is a polymorph, its content slot's resolver refuses a text that starts the way another arm can, naming that arm's builder (`LeadFunctionInput`), so the bare text, the text in a config and the text a draft assigns are read alike.

A delimiter that is a spelling choice is read by a pattern of the kind (`SlotFunctions.spelling`) instead, and the alternative typed becomes that slot's option: python `integer.hex('0XFF')` renders `0XFF`, `integer.hex('FF')` the default `0xFF`, and an explicit option wins over the typed text.

The coercer's signature carries the same facts as types. With a spelled delimiter it is generic over the input and options (`<const I, const O>`) and returns `spelledReturnType`, so `integer.hex('0XFF').prefix()` is `'0X'`. With sibling leads its input is `I & SiblingLeadRefusal<…>` (`siblingLeadRefusalType`), so `blockComment('/*! x */')` fails to compile, naming `ir.blockCommentDocInner`. A plain `string` input keeps today's types and is checked at runtime. Delimiters with no slot and no siblings leave the signature as it was.

A kind with an empty form gets a zero-argument form annotated `EmptyForm<…>`, returning the empty type, ahead of its signature (`emptyOverloads`), whichever of the three signatures it takes.

A direct-value coercer whose kind has a `listSpreadTarget` also takes the list's spread: beside its single-value signature it declares `(...input: T.<Target>.LooseArgs)`, and a call with more than one argument hands every argument to the target's own coercer and wraps the result. `parameters(a, b, c)` is `parameters([a, b, c])`, each element resolved as the list resolves it. A spelled or sibling-refusing signature cannot also spread, and the emitter throws if one would.

#### input refusal

A coercer whose public signature is a row call is declared by `Seat`'s signature, or by `ConfigSeat`'s / `OptionalConfigSeat`'s when its only signature is a config, each over `RefusingInput` (`seatFunction`), so its type is the alias's own. The four other shapes (spelled delimiter, numeric refusal, sibling lead and options-taking) still declare it as one overload over its implementation, generic over the whole input and refusing an untyped node or an undeclared key anywhere in it (`RefuseUndeclared`, with the input type as its declared input), beside the sibling-lead and numeric refusals. An optional input is the rest tuple `refusingParam` writes, with the spelling options inside it. The spread form refuses the same way over its `LooseArgs`.

#### interior passthrough

A direct coercer whose sole slot is an interior text slot (it has an `interiorSlotGuards` entry) returns any read node as it is (`isNodeValue`), where every other direct coercer returns only a node of its own kind. A text slot cannot hold a node, so a node reaching it can only be a read leaf of another stored kind: an in-place leaf alias reads as the shared anonymous token, and `from` on that read must not rebuild it and lose its handle. This is the same scope as the text-shaped leaf coercers, which pass any non-string through. A config object `{ content }` and a string still reach the slot, spelled through `spelledInterior` and checked by the slot guard.

### `packages/codegen/src/emitters/from.ts::returnOwnNode`

What a loose builder does with a node it is given in place of its input: it gives the node back, after the engine's `admitOwn` has seen it. That check exists only when the engine verifies structure at run time, and throws for a node of another kind. A kind with no id in the catalog gives the node back without it.

### `packages/codegen/src/emitters/from.ts::spelledOptionSlots`

The registered option slot of each full-form side that is a spelling choice, found through the field the affix names. A spelling slot that is not a registered option throws: the typed alternative has no option to go to.

### `packages/codegen/src/emitters/from.ts::spelledReturnType`

The return type of a coercer with a spelled delimiter: the built node wrapped in `WithSpelling` per spelling slot. The slot's type is the explicit option when `O` carries it, and otherwise `SpelledAffix` over the stamped alternatives with the slot's registered default (`optionDefaultArm`). A spelled closing delimiter throws; no grammar has one.

### `packages/codegen/src/emitters/from.ts::siblingLeadRefusalType`

The `SiblingLeadRefusal` a polymorph coercer's input is intersected with: the full form's delimiters and each sibling's literal lead texts, in the runtime's order, paired with the sibling's builder. The list stops at the first sibling without texts: from there the runtime refuses by pattern, and a later literal lead must never name input that pattern would catch first. Undefined when no sibling ahead of that point has texts, and the signature stays untyped (rust `line_comment`, whose first sibling `extra_slashes` leads with a pattern).

### `packages/codegen/src/emitters/from.ts::kindDiscriminantCheck`

```text
/**
 * Returns the runtime expression used to compare `.$type` in container
 * from() guards.
 *
 * @remarks
 * When `kindEntries` is present (KindID pipeline), emits `TSKindId.X` — a
 * numeric discriminant. When absent (legacy / unit-test path), falls back
 * to `'<kind>'` string literal so callers without real grammar ID tables
 * continue to compile.
 *
 * @param kind - The grammar kind string.
 * @param kindEntries - Collected kind-enum entries, or `undefined` for fallback.
 * @param nodeMap - The assembled node map (used for member-name derivation).
 * @returns An expression string suitable for `input.$type === <expr>`.
 */
```

### `packages/codegen/src/emitters/from.ts::emitRestParamFromResolver`

Emits a rest-parameter `from()` resolver for a container kind: `fn(...input: T.<X>.LooseArgs)`, declared by its row seat (`seatFunction` over `refusingParam`). The body runs the kind's admit statement and, when the kind has leading options (`leadingOptions`), splits them off the rest input (`leadingOptionsSplit`). A sole argument that is a config of the list itself is called again as the options and items it holds (`configArguments`). A config with another kind's tag is an item, though it may hold the same key. One that names the list by its tag and holds an undeclared key is refused (`_isWrapperConfigOrRefuse`), and where the items take no other kind's untagged config (`ownConfigOnly`), so is an untagged one (`_isOwnConfigOrRefuse`). A list with options calls `_refuseUndeclaredKey` after its own reads. As an item such a config would come back to this function without end where the list can hold itself. The rest input is then read through `restItems`: one array in place of the items is the item list. A kind with a numeric discriminant that does not hold its own kind also checks for a single node of the kind and returns that node as it is, never rebuilt from its storage, so it keeps its identity and everything it holds; with leading options it comes back through `withOptions`. Every other input calls `buildCallExpr` on the fresh input. The two callers, `emitRepeatedChildrenFrom` and `emitSeparatedListFrom`, supply `buildCallExpr`.

```text
/**
 * Shared body for a rest-param (`...input`) from() resolver: a sole node of
 * the resolver's own kind comes back as itself, and anything else is resolved
 * element by element and handed to the builder. `emitRepeatedChildrenFrom`
 * (container-shape branches) and `emitSeparatedListFrom` (`'list'` kinds)
 * differ ONLY in how the final call expression is built from the resolved
 * variable name, which `buildCallExpr` parameterizes.
 * For repeat-slot containers, a lone array is unwrapped before the same
 * per-element coercion used by spread arguments and config-slot arrays.
 *
 * The rest parameter is the kind's `LooseArgs` row, by name. The row is where
 * the element is spelled (`listBuiltTypeSurface`, `resolveConfigFactorySurface`):
 * the kind's own loose forms (its config bag, itself, a list's bare elements)
 * plus what a slot holding one element admits. Nothing is spelled here: the body
 * puts every element through the item's function, so the parameter must admit
 * exactly what the slot-level widening admits, tagged bags and bare arms
 * included — a hand-written `Element | Kind | { key: … }` union kept lagging
 * behind that widening.
 *
 * @param fn - The `fromX` function name to emit.
 * @param factory - The `F.<factoryName>` reference string.
 * @param tName - The `T.<TypeName>` reference string.
 * @param elementType - The child element type union string.
 * @param kind - The grammar kind string for the same-kind check.
 * @param kindEntries - Collected kind-enum entries for numeric $type comparison.
 * @param nodeMap - The assembled node map (used for member-name derivation).
 * @param unwrapConfigKey - The slot's config key, when a lone config object carrying it unwraps to its elements.
 * @param buildCallExpr - Builds the final `factory(...)` call expression from
 *   the resolved variable name (the rest input, or the unwrapped elements).
 * @param leadingOptions - The kind's leading options, split off the input first.
 * @returns The emitted function source string.
 */
```

#### options-first list coercer

A separated list's rest parameter is its `LooseArgs` row, which `listBuiltTypeSurface` spells with `listRestParamType` from the list's own cardinality (`AssembledList.nonEmpty`, the same fact the raw builder's non-empty guard reads) and its options. The options object is a spelling only as the first argument, so a later one is a type error. Runtime is unchanged because the list builder already sniffs an options-shaped first argument.

A kind with an empty form gets a zero-argument form annotated `EmptyForm<…>` ahead of the rest-parameter signature (`emptyOverloads`).

With leading options (`leadingOptionsOf` for a spread kind, the list's option keys for a list), the coercer first splits a leading options object off `input` (`leadingOptionsSplit`) and resolves the rest, passing the options to the builder first. Given a node of its own kind, it sets each passed option over the node's own through `$with` (`withOptions`) and reads nothing from storage; options it was not given keep the node's values.

### `packages/codegen/src/emitters/from.ts::assertItemConfigApart`

Fails generation (`list-item-shares-key`) when a list's one item kind with a config has a key that is also the list's: the key its items go under, or one of its options. A config without a tag is told apart by its keys. With the list's own key it is the list, with an item's key it is an item, so a key both have would be decided in silence. The message names the list, the item kind and the key.

A list that holds its own kind is left out. There the two configs always share the key, and the place decides: a config given alone is the list, and one beside other items is an item (csharp's `tuple_pattern`). A list with several item kinds that have a config needs a tag on each, so no key decides anything there.

### `packages/codegen/src/emitters/from.ts::emitRepeatedChildrenFrom`

```text
/**
 * Emits the repeated-children variant of a container from() function, using
 * rest-parameter spread syntax.
 *
 * @remarks
 * Singular-child containers take one positional arg (`child?: T`); repeated-
 * child containers take `...children: T[]`. The from function has to match
 * the factory's signature at the call sites it forwards to.
 *
 * @param fn - The `fromX` function name to emit.
 * @param factory - The `F.<factoryName>` reference string.
 * @param tName - The `T.<TypeName>` reference string.
 * @param elementType - The child element type union string.
 * @param kind - The grammar kind string for the self-UntypedNode check.
 * @param kindEntries - Collected kind-enum entries for numeric $type comparison.
 * @param nodeMap - The assembled node map (used for member-name derivation).
 * @returns The emitted function source string.
 */
```

#### body

```text
// Each rest element runs through the slot's normal field resolver —
// the same leaf/branch coercion a named config field gets (a loose
// identifier string still becomes an Identifier node) — instead of a
// raw cast into the strict factory. A slot with inline literal MEMBERS
// ('async' beside extern_modifier) keeps the passthrough: a bare string
// is a valid element there, and the branch resolver would wrongly wrap
// it into the node kind.
// as unknown as Parameters<>: elementType/children may include separator
// literals (e.g. ",") the factory doesn't accept directly as a spread
// element. Route through unknown.
```

A builder with leading options is called through an untyped view with the options first; `Parameters<typeof build>` names only the last overload, which there is the options-led one.

### `packages/codegen/src/emitters/from.ts::emitSingularChildrenFrom`

Emits the singular-child variant of a container `from()`. A kind with no numeric discriminant gets `optionalConfigCoercer` over `<element> | T.<X>`, passing the input to the factory cast to its first parameter. Otherwise the input type is the element type (loose-widened when the slot resolves a loose input, with `inputWiden` added) plus `T.<X>`. Unless the kind holds its own kind, a node of the kind is unwrapped: the stored child (`data[storageKey]`) goes to the factory. Other input goes through the slot's function (`SlotFunctions.slot`) when the slot resolves a loose input, and is otherwise cast to the factory's first parameter.

```text
/**
 * Emits the singular-child variant of a container from() function.
 *
 * @remarks
 * A node of the container's own kind comes back as itself, unless the kind
 * holds its own kind (`holdsOwnKind`), where that node is the child to wrap.
 *
 * Empty collections (e.g. python `()` / `[]`) have no named children —
 * the reader promotes `(` / `)` / `[` / `]` into fields and produces no
 * `children`. Calling `factory(undefined)` rebuilds the empty form;
 * indexing `children[0]` in that case throws "Cannot read properties of
 * undefined (reading '0')".
 *
 * @param fn - The `fromX` function name to emit.
 * @param factory - The `F.<factoryName>` reference string.
 * @param tName - The `T.<TypeName>` reference string.
 * @param elementType - The child element type union string.
 * @param kind - The grammar kind string for the self-UntypedNode check.
 * @param kindEntries - Collected kind-enum entries for numeric $type comparison.
 * @param nodeMap - The assembled node map (used for member-name derivation).
 * @returns The emitted function source string.
 */
```

### `packages/codegen/src/emitters/from.ts::emitSeparatedListFrom`

```text
/**
 * Emit a `'list'` from() resolver, built from `AssembledList`'s own fields
 * rather than the generic `.slots` surface (see `AssembledList`, node-map.ts,
 * and `emitSeparatedListFactory`, factories.ts).
 *
 * Shares `emitRestParamFromResolver`'s structure with
 * `emitRepeatedChildrenFrom`: a sole node of the list's kind comes back as
 * itself, and other input is resolved element by element. A list with
 * options (`separatedListSurface().optionsType`) splits a leading options
 * object off its input with the same `leadingOptionsSplit` and option keys
 * (`listOptionKeys`) its strict builder uses. Given a node of its own kind,
 * it sets each passed option through the node's `$with` setter
 * (`withOptions`), so a separator or delimiter it was not given keeps the
 * node's own; nothing is read from the node's storage. Otherwise the
 * options go to the builder first and the resolved elements are spread
 * after them, typed as the same rest tuple the builder declares.
 */
```

#### body

```text
// Single elemType derivation with the factory surface — including the
// transparent-wrapper widening (the factory wraps bare content).
```

#### elements resolve through the element slot

The fresh-input path never spreads the caller's elements raw into the strict
factory. Each element goes through the same function a repeated-children
coercer uses (`SlotFunctions.element` over the element slot), so a bare
string is the leaf its pattern names, a bare number or boolean is the numeric
or boolean leaf, and a `$type:` object is that kind's
config; at the strict layer a number is a kind id, which is how a bare `1`
used to vanish from an argument list in silence. The element slot is the
list's content slot, or, when the content is one transparent wrapper
(`separatedListSurface().wrapper`), that wrapper's own content slot, because
the strict factory wraps the elements itself. A list whose elements are
literals is not resolvable and spreads as it is. That function sees only the
elements: the leading options object is split off before.

A tagged config is read by its tag, which names its kind. An untagged config that has the item kind's content key is the item's own, as the config of a slot's only kind is; any other is refused, and the refusal names what the slot takes.

### `packages/codegen/src/emitters/kind-discriminant.ts::collectCatalogKinds`

```text
/**
 * Return the canonical superset of parser-symbol-bearing kinds —
 * iterates `generatedIdTables.kindIds` directly so the catalog includes
 * (a) named kinds in `nodeMap.nodes`, (b) named kinds that appear only
 * as node children (`empty_statement`, `never_type`), and (c)
 * anonymous tokens (`PLUS`, `EQ_EQ`, ...). This is the DRY source for
 * `TSKindId` / `kindIdFromName` / `kind_ids.rs` / `AnyNode`
 * dispatch — they MUST share the same kind universe.
 */
```

### `packages/codegen/src/emitters/kind-discriminant.ts::errorKindEntry`

The catalog's row for the parser's error kind, found by its id (`ERROR_KIND_ID`), never by name. A generated module that must name a parse's error regions takes its member from it. It throws, naming the caller (`where`), when the catalog has no such row.

### `packages/codegen/src/emitters/kind-discriminant.ts::findKindEntryForLiteral`

```text
/**
 * Resolve a LITERAL TOKEN TEXT (a `STRING` rule's value — e.g. `'type'`,
 * `'+'`) to its catalog entry. The anon-scoped symbolName match runs FIRST:
 * the caller holds a literal, so the anonymous token (`anon_sym_*`,
 * tree-sitter `named: false`) is the correct identity even when a NAMED
 * rule shares the same spelling: python's `'type'` keyword literal resolved
 * through {@link findKindEntry}, whose exact-catalog-key step matches the
 * `type` RULE first, would stamp the rule's kind id where the node
 * expects the anon token's, and every `ir.typeAliasStatement` render would
 * fail with "Missing field `_content`".
 *
 * Falls back to {@link findKindEntry} for literals with no anonymous twin —
 * tree-sitter compiles some keyword literals to named terminal symbols
 * (rust's `'crate'`/`'self'`), and those stamps were already correct via
 * the named match.
 *
 * Deliberately a SEPARATE function: the anon-first ordering is only sound
 * when the caller is known to hold literal text. Reordering
 * {@link findKindEntry} itself would reintroduce the `_as_pattern`
 * shadowing bug its step-3 comment records.
 */
```

### `packages/codegen/src/emitters/kind-discriminant.ts::fixedTextKinds`

Every kind with a parser id that a kind id alone renders as text (`compiler/model/node-map.ts::kindIdText`), with that text. `FixedTextKindId` is typed from it and the portable table's `fixedText` is written from it, so the two cannot disagree. A folded kind is left out: it is read as the kind it folds into.

### `packages/codegen/src/emitters/kind-discriminant.ts::kindDiscriminantExpr`

```text
/**
 * Render the runtime discriminant expression for a given kind:
 * `TSKindId.<Member>`, or a nameless entry's bare id (`kindIdRef`). Throws at codegen time when the kind has no
 * parser symbol — kinds without runtime presence (TSGrammar-only,
 * tree-sitter-inlined) must not reach a TSKindId reference. Per the
 * user's direction (2026-04-30): if there is a TSKindId, it should
 * always resolve; the inverse is a loud error, not a silent string
 * fallback.
 *
 * Matches the kind against both the catalog key and the symbol name
 * (via `findKindEntry`) so nodeMap kinds that use the symbol spelling
 * (e.g. `expression_statement_tuple`) resolve to the same entry as
 * the catalog key (`_expression_statement_tuple`).
 *
 * Used by `types.ts` for interface `$type` declarations and by
 * `factories.ts` for factory body `$type` values, so both surfaces
 * resolve to the same expression.
 */
```

### `packages/codegen/src/emitters/kind-discriminant.ts::kindDiscriminantExprForId`

```text
/**
 * {@link kindDiscriminantExpr} for call sites holding a mint-time PARSER ID
 * stamp (`NodeRef.resolvedKindId`). The id is the collision-free identity —
 * a link-minted `resolvedKind` NAME can collide with a rule name (`'type'`
 * the keyword vs `type` the rule), but the stamped id cannot (0
 * intra-catalog id collisions, all grammars). Returns undefined when the id
 * has no catalog row (emitter catalog narrower than the mint's).
 */
```

### `packages/codegen/src/emitters/kind-discriminant.ts::toIdMap`

```text
/**
 * Subset of `toCatalogMap` — drops TSGrammar-only entries (those whose
 * `id` is undefined). Substituting a `-1` sentinel would let them
 * survive the `id === undefined` filter in `collectKindEntries` and
 * emit `_kindIdByKind` / `TSKindId.X` entries that match nothing at
 * runtime (silent never-match). Filter them here so the catalog only
 * contains real parser-symbol ids.
 */
```

### `packages/codegen/src/emitters/kind-id-rust.ts::decidedKindOf`

The kind a node with a grammar id and a display id stamps, as codegen's one fact for it: the display id where the grammar claims the node by it (`displayClaimedIds`), or where the node's grammar id is one the display kind takes (`foldedTokens`: a token the display id folds, `shownFolds`, or a kind under the display kind's fold, a folded copy among them), and the grammar id everywhere else. The display kind's native node admits a folded token by this stamp, so a row holds the kind the read stamps. The `decided_kind` match in each grammar's `kind_ids.rs` prints these arm sets, and the boundary arms are keyed by `of`.

### `packages/codegen/src/emitters/kind-id-rust.ts::DecidedKindCtx`

What `decidedKindOf` reads besides the node map: the grammar's kind entries and the parser's fold table.

### `packages/codegen/src/emitters/kind-id-rust.ts::DecidedKinds`

The arm sets of `decided_kind` and the function they encode: `claimed` display ids, the `folded` grammar ids by display (`foldedTokens`), and `of`.

### `packages/codegen/src/emitters/kind-id-rust.ts::DecidedKinds::of`

The kind a node with `grammar` and `display` ids stamps.

### `packages/codegen/src/emitters/kind-id-rust.ts::KindConstant`

One `kind_ids.rs` constant: its name and the kind id it holds.

### `packages/codegen/src/emitters/kind-id-rust.ts::kindConstants`

The constants of a grammar's kind table, one per kind row, plus one for each alias parse id that has no row of its own: the parser symbol an alias site is read under (`let_chain`, `lhs_expression`), named from its parse name so the reader names every id it matches by constant. An alias whose name another kind already holds is a diagnostic.

### `packages/codegen/src/emitters/shared.ts::WireRoutes`

The fields and the concrete kinds a slot's children arrive under, as `queryRoutesOf` reads them from its values.

### `packages/codegen/src/emitters/render-module.ts::build

Surface`

```text
/**
 * Build a RenderTemplateSurface from the assembled slot model, without
 * invoking the legacy template walker. Named slots drive the surface:
 * a multiple named slot maps to `'field'` view, a singular named slot
 * maps to `'scalar'`. `hasLeading`/`hasTrailing` are forwarded from the
 * slot. `usesChildren`/`usesVariant`/`usesText` are all false here —
 * mergeTemplateSurfaceFromBody fills those in via body-regex fallback.
 */
```

### `packages/codegen/src/emitters/render-module.ts::mergeTemplateSurfaceFromBody`

The slots a body needs, merged over the slot model: every gate test is a
guarded scalar, every slot reference a scalar, a name seen both ways keeps
the stricter presence. `variant` and `text` are the node's own
members, not slots; `children` is a legacy name no walker emits, and a
body that still names it fails in `renderTypedBranchFn`.

### `packages/codegen/src/emitters/render-module.ts::renderTypedDispatch`

The items of the per-kind `render_<kind>` functions, the per-supertype render
helpers, the grammar's word-class table, `render_node_dispatch`, and
`impl Render for AnyNode`. The supertype helpers come after every
per-kind function so each concrete subtype's function is declared before a
match arm names it.

`render_node_dispatch` takes the root's own `SlotValue` carrier, so the
root renders through the same single `SpacingWriter` wrap, and writes it
through `render_root` (`renderEntriesOf`), the one writer a record's render
writes through too; a second writer would be a second
place the root seam policy could drift. `render_root` takes the render
context and builds the writer from it: `.with_table(&options::WHITESPACE)` so
`w.site(...)` resolves against this grammar's whitespace vocabulary,
`.with_indent(&ctx.options.indent)`, and `.with_sources(ctx.sources)` so a
`Coord` slot slices its bytes from the tree the engine still holds. It wraps
the output `String` once, never per level, and calls
`node.render(&mut w)`.

The `AnyNode` impl is one match: every kind variant delegates to the
payload's `Render` (so a struct kind's trivia wrapper fires), a fixed-literal
unit variant calls its kind's render function, and the `Verbatim` variant
writes its text. Each fixed-literal kind's render function
(`renderFixedLiteralFn`) is emitted here, once per kind, for every enum that
admits the kind to call.

`usedSupertypeNames` limits helper emission to the supertypes some slot
actually names; `kindIdByKind` lets a list kind with a nonterminal
separator resolve each candidate arm's numeric id for the
`separator_kind` match (see `buildSeparatorKindMatchLines`).

After the node is written, the entry calls the writer's `finish`,
which flushes only a whitespace-token payload; a plain seam payload still
held at the end of the tree is dropped, so a root node gains no edge
whitespace.

Takes the generated kind entries. The emitted pair table holds the character pairs of the join checks the parse proves (`joins.pairs`), not every literal pair the node projection carries.

### `packages/codegen/src/emitters/render-module.ts::TRIVIA_NODE`

The name of the grammar's trivia choice, `TriviaNode`: the type its node
declaration, its prepare impl, its record render's store and the native
crate's `EngineGrammar::Trivia` all name.

### `packages/codegen/src/emitters/render-module.ts::renderTypedKindFn`

The render function of one kind (`NodeRsItem`), or none for a supertype and a leaf
enum, whose types write what they hold themselves. A branch, envelope, list, lexed
pattern or polymorph with a body gives its views and statements
(`renderTypedBranchFn`); one without a body writes its slots in order
(`renderTypedBranchFallbackFn`). A pattern gives a leaf function
(`renderTypedLeafFn`). A keyword or punctuation kind is refused: its text is fixed, so it is
written as a fixed literal, where a text of whitespace alone is a layout gap.

### `packages/codegen/src/emitters/render-module.ts::renderTypedBranchFallbackFn`

The render function for a compound kind that has no body, generic over the
kind's fields trait like every other body, so a record's view renders through
it too: each slot is written in declaration order through its own `Render`
(`Slot::write_slot`, with no affixes), a list slot item by item
(`SlotItems`). A slot that may be absent writes nothing.

### `packages/codegen/src/emitters/render-module.ts::fixedWrites`

The writes of a fixed literal's render function, as statements
(`RenderStatementInput`). A depth literal (`isDepthText`) moves the writer's
depth and is never a written byte; a whitespace-only literal is a seam;
anything else is written as text. An immediate literal marks a tight seam
first. The dedent carries the break it should merge, so the cancel rule lives
in the writer and the data states only what the break is, as a body's dedent
does with its payload (`renderStatements`).

### `packages/codegen/src/emitters/render-module.ts::renderTypedLeafFn`

The render function of a pattern kind (`LeafFunctionInput`), which reads
the leaf's text through its fields trait. A leaf that joins the token after it
with some of its texts (`JoinFacts.joinsNextTokens`) says so after the text, as
every other render function of such a token does (`joinsNextStatements`). The leaf's own `Render` calls the function, so
the native node and a record's view of it render through one body.

### `packages/codegen/src/emitters/render-module.ts::joinsNextStatements`

The last statement of a render function whose kind joins the token after it with some of its texts (`JoinFacts.joinsNextTokens`), and nothing for any other kind. A place's join arm can't say it: the first write takes the arm, and that can be a name inside what stands at the place.

### `packages/codegen/src/emitters/render-module.ts::isImmediateLeaf`

A leaf declared immediate in the grammar: a fixed literal of such a kind marks
a tight seam before its text (`fixedWrites`).

### `packages/codegen/src/emitters/render-module.ts::leafFunctionKindId`

The kind id a leaf names to the writer before its text, or none. A leaf of free
text and a stamped one (`leafEdgesOf`) name it: the writer reads the stamp from
the whitespace table by that id, so the typed render path and a leaf sliced
from the source read one table.

### `packages/codegen/src/emitters/render-module.ts::renderTypedBranchFn`

The render function of a kind with a body (`RenderFunctionInput`): one view per
slot the body names, then the body's statements (`renderStatements`), which
read the views by name. Its node reads every slot, its layout and its list
facts through the kind's fields trait (`rustNodeFieldsTraitName`), so one
function renders the native node and a record's view of it.

A required slot with a node field is read as it is, since a child is `Render`
on its own. Every other slot is a view (`RenderViewInput`) over the slot's
accessor and the slot's template, `templateOf(struct.flanks.get(name))`:

- an optional slot: a template around the value;
- a presence (the slot's `nodeSlotShapeOf`): the keyword's text with the slot's
  flanks around it and no placeholder, so it is written whole when the flag is
  set. A presence that names its kind holds that kind's variant instead, so the
  keyword renders through its kind's render function (a named kind seats held
  trivia, a line-terminated one ends its line). A kind a list seats is an
  edged variant, built with default edges, since a flag has none to carry;
- text: read as it is when required, a template when optional;
- a list: a list view (`RenderListInput`). Its separator and delimiters come
  from `listDelimitersOf` for the slot whose storage the view reads, for a list
  kind and a compound kind alike. With a declared separator site, the default
  of a separator chosen per node is the site's `defaultText`: preparing has
  already set `separator_kind`, so the default covers only a node that
  skipped it;
- an optional slot the surface reads through a hoisted helper's inner field
  (`backingNodeField`) is absent: a function over the node's fields trait
  cannot reach a child's fields.

A body that names a slot the node has no field for, or a seam it has no spacing
site for, is an error raised here with the slots the node does have, rather
than a Rust compile error in generated code. So is a gap with two seams
(`doubledFlanks`).

There is no captured-text fast path. A compound node carries no text: a node
that arrives with storage renders from its storage, and an untouched node
arrives as a coordinate the slot carrier slices.

### `packages/codegen/src/emitters/render-module.ts::emitRenderModule`

Emits the render module for a grammar: `node.rs` (the node
types, their `Display` impls and the per-kind render functions), the
inputs of the options module, and
the record layouts the node structs stamp. Takes the emitted bodies —
the per-kind bodies are what the render functions and the validators'
sidecar are both read from — the assembled node map, and the parser's
kind-id tables. The tables are required: every node decodes by kind id,
so the parser is generated before the render module is emitted.
`node.rs` imports `semmetree_core::VerbatimNode`, so every verbatim
variant the module names holds the core's type. It
hands `node.rs` on as input (`NodeRsEmitInput`), which the pinned
builders write. Kinds are taken in ordinal order of their names, so the
output is the same from run to run.

### `packages/codegen/src/emitters/render-module.ts::helperSlotReadsOf`

The slots a struct's template names (as a slot or as a gate's test) that
are backed by a hidden helper's field (`backingNodeField`), one
`HelperSlotRead` each. A backed field the template never names renders
nothing either way, so it is not reported.

### `packages/codegen/src/emitters/render-module.ts::nodeDeclaration`

A node declaration's attributes, its derive and its `#[node(...)]` arguments, and its name. Every native node is declared through it, so it records the name in `ReadPrint.nodes`.

### `packages/codegen/src/emitters/render-module.ts::collectUsedSupertypeNames`

The supertypes whose node enums are emitted: each one a slot's
`nodeSlotShapeOf` names, closed over the supertypes those enums hold
as variants.

#### body

```text
// Transitive closure: supertype enums include sub-supertypes as variants.
// If PatternNode has `KeywordIdentifier(Box<KeywordIdentifierNode>)`,
// then KeywordIdentifierNode must also be emitted. Expand to fixed point.
```

### `packages/codegen/src/emitters/render-module.ts::buildKindIdByKind`

```text
/**
 * Build a `Map<string, number>` from `kindEntries` for O(1) lookup by kind.
 * Also indexes `symbolName` when present so literal kinds (e.g. `"+"`)
 * resolve the same way as their parser-symbol names (`PLUS`).
 */
```

### `packages/codegen/src/emitters/render-module.ts::enumMemberAcceptedIds`

```text
/**
 * Accepted wire ids for an `AssembledEnum` node variant — the
 * construction-time literal-chain stamps (`resolvedByText`), NOT the member
 * kind NAMES re-resolved through `buildKindIdByKind`. That map is last-wins
 * across catalog entries whose `kind` text collides (anon-token text ==
 * named-rule name), while the TS side emits the stamped
 * anon ids on the wire (`kindEnumTextEntries`) — dispatch arms must accept
 * the same ids the sender bakes.
 */
```

### `packages/codegen/src/emitters/render-module.ts::anyNodePrepareArms`

`AnyNode`'s `Prepare` arms: a payload arm per node that is not a fixed
literal, a unit arm per fixed-literal kind, and `Verbatim`.

### `packages/codegen/src/emitters/render-module.ts::supertypeRenderFunctions`

The function a supertype's enum renders through (`ChoiceFunctionInput`),
`render_<supertype>`, and, for an enum with a record view (`supertypeViewed`),
the view's `render_<supertype>_record`, both from one function of the subject
(`recordViewImpls`). It matches the enum's variants: a subtype's payload renders
itself, so its own trivia-wrapped impl fires, and a fixed-literal subtype calls
its kind's render function. A boxed payload (`BoxedPayloads`) is reached through
`.as_ref()`. Arm count is bounded by the supertype's subtype count, not the
grammar.

### `packages/codegen/src/emitters/render-module.ts::hasAnyConcreteChildKind`

```text
/**
 * Returns `true` when at least one kind in `kinds` can produce a concrete
 * node type (i.e. `concreteNodeTypeName` returns non-null).
 * When all kinds are supertypes / multi / polymorph, a per-slot enum would be
 * empty and must not be emitted — callers fall back to `Box<AnyNode>`.
 */
```

### `packages/codegen/src/emitters/render-module.ts::collectPerSlotChildEnums`

The per-slot choices: one for each slot, named or unnamed, whose
`nodeSlotShapeOf` is `union`, named `<TypeName><FieldName>NodeSlot`
by `perSlotEnumName`. Nothing else registers a choice, so every choice
emitted is a field's type. A choice's variants are the slot's
`fieldTypeComponents`: its node kinds and its literals.
`shareIdenticalChoices` then emits each distinct choice once.

#### body

```text
// All existing node struct / enum names — used ONLY by the named-slot
// pass below to guard against any naming collision between named-slot enum
// names (`<TypeName><FieldName>NodeSlot`) and existing struct names.
// One observed collision class is polymorph-form-derived names (e.g.
// `AssertsAnnotationAssertsNode` from form `asserts_annotation__form_asserts`
// coincides with parent `asserts_annotation` + named field `asserts`), but
// the set covers ALL node struct names — branch, group, polymorph,
// supertype enum, etc. — so we catch every collision class, not just
// polymorph forms. Pre-populating from every `rustNodeStructName(node)`
// is the single, scope-correct guard.
```

#### body

```text
// Per cleanup-rules §E1: unnamed slots emit per-slot enums symmetric with named.
// Each unnamed slot (e.g. `_attributed_parameter.parameter`) gets its own enum
// named `<TypeName><FieldName>NodeSlot` (e.g. `AttributedParameterParameterNodeSlot`)
// — no special-case "Child" suffix anymore.
```

#### body

```text
// `fieldTypeComponents` is the single source of truth for "is this
// value a real child kind (its own node type) or a literal" —
// already used to build the module-wide literal projection
// (`fieldNodeLiterals`/`collectNodeLiterals`). A node-ref to
// a HIDDEN keyword/token (e.g. an enrich-synthesized field-promotion
// helper like `_member_expression_separator`) collapses to a literal
// there via `resolveHiddenKeywordLeaf`; re-deriving kinds/literals
// from `kindsOf`+`isTerminalValue` here missed that collapse, so a
// hidden-keyword arm got treated as a "real" child needing its own
// boxed struct variant instead of joining the slot's other literal(s)
// — the exact gap `member_expression`'s unified `separator` field hit.
```

#### body

```text
// Symmetric — named and unnamed slots both flow through `consider`.
```

A slot with a blank arm always gets a per-slot enum, to hold its `Blank` variant: `nodeSlotShapeOf` classifies it as a choice.

### `packages/codegen/src/emitters/render-module.ts::ChoiceNames`

The name of the choice each union-shaped slot is typed by, keyed by
`choiceKey(typeName, fieldName)`: the one place field types, option fills
and seat targets look a slot's choice up.

### `packages/codegen/src/emitters/render-module.ts::SharedChoices`

The choices `shareIdenticalChoices` emits, each with its declaration and
support (`Declared`),
and the `ChoiceNames` every slot's field resolves through.

### `packages/codegen/src/emitters/render-module.ts::choiceKey`

The key a slot's choice is filed under: its owner's type name and its field
name.

### `packages/codegen/src/emitters/render-module.ts::shareIdenticalChoices`

Emits each distinct choice once. Every slot's choice is generated under its
own name; two slots whose generated choices are identical once their own
names and their record views' names (`rustRecordViewName`) are set aside —
the same variants, ids, aliases, seams and prepare
fill — share the first one's declaration and name, in node order. A choice
whose arms write its owner's seam sites differs from another owner's and
stays its own.

Choices with the same variants that stay their own differ in one of three
facts:

- **The owner's seam sites** a literal arm writes. The fifteen typescript
  statement `terminator` choices are one such set: each `;` arm writes its
  own owner's sites.
- **The kind ids a variant claims.** Rust `if_expression`'s `condition`
  claims `_LET_CHAIN` and `LET_CHAIN` for its `LetChain` arm, and
  `let_chain`'s `left` claims `_LET_CHAIN` only.
- **The order of the arms**, which is the grammar's: typescript
  `assignment_expression`'s `left` and `for_header`'s `left` list
  `_lhs_expression` and the parenthesized expressions in opposite orders.
  The claims are disjoint, so the order decides nothing, but the generated
  choice follows the grammar rather than a canonical order.

### `packages/codegen/src/emitters/render-module.ts::choiceNameOf`

The choice a union-shaped slot's field is typed by. A slot with no collected
choice is a codegen error, never a Rust type that names nothing.

### `packages/codegen/src/emitters/render-module.ts::literalSeamsOf`

The seam sites of the owner kind that one literal of a choice carries
(`before`, `after`), or `undefined` when it has none. A site belongs to the
literal when its token equals `tokenNameOfText` of the literal's text, the
same derivation the seam pass used to mint it, so an arm that is a kind
reference to punctuation (the `optional_chain` arm of `member_expression`'s
`dot` slot) finds the `?.` sites named for its text rather than for its kind
name.

A literal reached through an enum reference (`enumKind`, stamped by
`textStoragesOf`) looks its sites up under that enum kind instead of the
owner: the arm is one of the enum's tokens and carries the enum's seams.
rust `non_special_token`'s punctuation arms therefore write
`token_tree_punctuation`'s seams (no space before `,`), exactly as they
did when the enum was its own arm.

### `packages/codegen/src/emitters/render-module.ts::ChoiceUnit`

One fixed-literal kind as an arm of a choice: its registry entry (`fixed`),
whether it starts tight at its site when its kind is not immediate
(`siteImmediate`: the literal is marked immediate there, or `tightSlotArmsOf`
finds the slot's position or the literal's member tight),
and the owner's seam sites around it (`seams`).

### `packages/codegen/src/emitters/render-module.ts::choiceUnitsOf`

A choice's unit arms, one per fixed-literal kind and keyed by its variant:
each fixed-text kind in the slot's concrete expansion, then each literal the
slot stores (`fixedLiteralOf`, which also checks the literal's spelling). A
kind reached both ways is one arm; it takes the literal's site immediacy and
seams. Two literals of one kind whose seams differ fail codegen, since one
arm can write only one set.

### `packages/codegen/src/emitters/render-module.ts::choiceUnitArm`

The render arm of a unit: its kind's render function (`fixedRenderArm`), after a
tight seam when the site is immediate, and between the owner's seam sites when
it has any. A unit whose holder writes its seams (`seamed` false) is the call
alone.

### `packages/codegen/src/emitters/render-module.ts::emitPerSlotChildEnum`

```text
/**
 * Emit a `{TypeName}ChildNodeSlot` per-slot children enum for a heterogeneous
 * children slot. The enum has one variant per concrete child kind: a payload
 * variant wrapping the kind's node struct (boxed for non-leaf kinds), or,
 * for a fixed-literal kind, a unit variant named by the kind. When a
 * member is pattern-modeled the enum also admits `Verbatim(VerbatimNode)`,
 * marked `#[node(verbatim)]` — a bare string in that slot is text with no
 * kind of its own — with a prepare arm and a render arm.
 *
 * Mirrors `emitSupertypeNodeEnum` but is derived from the specific child
 * kinds in a slot rather than grammar supertype membership.
 *
 * @param entry - the per-slot enum descriptor (typeName + child kinds)
 * @param kindIdByKind - map from kind to numeric parser symbol id (for the variants' claims)
 * @param nodeMap - for node struct names and modelType lookups
 */
```

#### body

```text
// Expand any supertype child kinds to their concrete node-bearing kinds,
// then dedupe so aliased / overlapping paths emit one variant per concrete kind.
```

#### body

```text
// Claim each accepted kind id once. Unit claims come first, from
// `unitKindIdsOf`, then the blank id, then each payload variant's
// accepted ids; an id already claimed stays with its first claimant.
```

#### body

```text
// value-backed kinds take their accepted ids straight from the mint
// stamps (storageKindId + parseKindId subsume both name-keyed alias
// redirects, per reference site). The name chain remains only for
// kinds with no value in hand (supertype-expanded arms) or id-less
// values.
```

#### body

```text
// Render impl — match on variant and delegate to the payload's own Render
// (not the per-kind render fn directly) so the concrete variant's own
// impl, which renders through its layout, fires. A unit arm calls its kind's
// render function (`choiceUnitArm`).
```

#### body

```text
// A kind that starts tight in this slot (`tightSlotArmsOf`: the slot's
// position, the arm's member, or the kind's leftmost token) renders
// seam-free on its left — mark before delegating. An immediate leaf kind
// carries its mark inside its own render fn, so marking here would
// double-declare; a leaf that is not immediate is marked like any kind.
```

#### body

```text
// An immediate fixed-literal kind writes seam-free inside its own
// render function (see `w.adjacent()`). A unit whose kind is not
// immediate but that starts tight at its site (`ChoiceUnit.siteImmediate`)
// marks `w.adjacent()` before the call.
```

A unit arm whose token has seam sites under the owner kind (a statement's
`;` terminator, `semi_before`) is still a unit variant: `literalSeamsOf`
finds the owner's `before` and `after` site constants in the render plan,
and the arm's `before` and `after` write `w.site_at(SITE)` around the call, so the sink
reads the arm from its resolved options. The
choice's seams sit inside the arm in the render rule, and the template
collapses the choice to one slot, so the enum is where they are written;
the parent never sees them.

Each payload is declared unboxed (`choicePayload`) and boxed afterwards by `boxPayloads`; its render arm reaches a boxed payload through `.as_ref()`.

The unit variants' kind ids are computed once (`unitKindIdsOf`) and become
their `#[kind]` claims. Each claim prints as the variant's `#[kind]` line
(`variantKindAttributes`), which is what the derive's codec decodes from, and from
which the derive implements `FromKindId` for an enum whose arms are all units
or blank: a prepare-filled slot fills from its option's resolved kind id
through it (`UnitSlot`), so a slot whose enum has a payload arm fails to
compile there.
An id no variant claims, such as the wire id of an alias that wraps a
flattened supertype, is refused by the codec.

A slot with a blank arm (`hasBlankArm`) gets a `Blank` variant: it decodes from the blank id, renders nothing, and is no kind.

An enum with a payload variant, or the verbatim arm, names its record view
(`viewArg`) and writes the view's `KindOf` and `Render` from the functions
that write its own (`recordViewImpls`).

### `packages/codegen/src/emitters/render-module.ts::unitKindIdsOf`

A choice's unit arms as kind id → variant pairs, first occurrence per id:
each stored literal's resolved id (`resolveLiteralKindId`), then each
fixed-text kind's ids accepted at this slot (the same `acceptedIdsOf` the
payload arms use, which also checks the ids are routable). Two units sharing
an id are one pair, not a failure.

### `packages/codegen/src/emitters/render-module.ts::renderAnyNode`

`AnyNode`: one payload variant per node that is not a fixed literal, one
unit variant per fixed-literal kind and per fixed-text alias
(`anyNodeUnitsOf`), and `Verbatim`.
Each kind id is claimed once: node claims first, then each unit's claims, and
an id that alias-collapsed kinds share goes to its first claimant. A fixed-text
alias claims its own id, which its storage's variant then leaves out: a unit
variant stores no id and the codec writes its first claim, so one variant
claiming both would give a node read on its own (by its index) the storage's
kind id. Each claim prints as the variant's `#[kind]` line
(`variantKindAttributes`), which is what the derive's codec decodes from.

`Verbatim` carries `#[node(error)]`, not `#[node(verbatim)]`: an
`ERROR` entry, a value of its kind and source text, decodes into it, so one
rendered alone renders verbatim; no bare string does, since `AnyNode`
admits every typed node and a value with no kind id belongs to the enclosing
`SlotValue` carrier as verbatim text.

The ids come from the same `kindEntries` that `kind_ids.rs` is emitted from
(`buildKindIdByKind`), so the claims and the constants agree.

### `packages/codegen/src/emitters/render-module.ts::renderTriviaNodeSupport`

`TriviaNode`: one variant per concrete trivia kind (`triviaKinds`, the
grammar's extras through their supertypes) — a unit variant named by the
kind for a fixed-text kind (every whitespace kind), rendered by the kind's
render function and decoded from its id — plus `Verbatim` for an entry
that arrives as bare text (a detached fixture's comment, or text a user
attached). Typed variants are needed because a factory-constructed comment
carries the same wrapped wire shape as any other node and renders through
its own template.

`TriviaNode` derives `Node` as `#[node(choice, codec_only)]`:
the derive expands its codec and its variant lookup but no typed reader,
since the layout reader reads trivia. Each kind variant claims its kind's id
in a `#[kind]` line. `Verbatim` is marked `#[node(verbatim)]`. `Text` is
marked `#[node(text)]` and names the kinds whose `$text` objects it takes:
the compound trivia kinds and `ERROR`. An `ERROR` entry so keeps its kind
across a crossing to JavaScript and back, and renders as an `ERROR` region
(`RenderSink::verbatim`: no in-line seam on either side, since the runs it
carries are the gaps beside it, and a line break written beside it beats the
run on that side), where `Verbatim` would render it as bare text
between the seams the template and the joins write.

`TriviaNode` implements `TriviaSeam` for the whitespace trivia kinds (`whitespaceTriviaKinds`): such an entry is merged into the gap it sits in and replaces that gap's spacing, instead of rendering as a line of its own. Its seam text is the kind's fixed text: JS names a whitespace entry by its exact spelling, so the kind determines the text.

A line continuation kind with a text of its own (`continuationTriviaKinds`) holds a `semmetree_core::trivia::TriviaText` rather than its kind's struct, so it carries the adjacency an `ERROR` carries (`$before`/`$after`, the source's in-line runs beside it, `TriviaText::verbatim`). It is never a seam member: `seam_gap` returns a layout kind for whitespace trivia only. It renders verbatim with the runs beside it (a read continuation, `ParsedTree::assigned_side`), as an `ERROR` does, so the continuation line's alignment survives as text.

`NodeLayout` is an alias for `semmetree_core::layout::NodeLayout<TriviaNode>`, the layout every struct node carries; its trivia is a `semmetree_core::trivia::NodeTrivia<TriviaNode>`.
The carrier's shape (leading, trailing and inner entries, each with its
same-line facts) and where each entry renders are the core module's, the
same for every grammar.

It also emits a `Text` variant (`semmetree_core::trivia::TriviaText`): a detached read entry that carries its stamped kind and captured text. `TriviaNode` implements `FromTriviaText` as that variant, so a snapshot read builds each extra it places as its text and span. Its `from_layout` takes the member's read text (`TriviaText`) and builds the variant its kind names, one line per whitespace or continuation trivia kind, the same kinds `TriviaSeam` names: a whitespace kind's unit variant, whatever the text, and a continuation kind's variant holding the text with its adjacency. A parsed tree's trivia table reads each stored run of line layout as the member it classifies into. It writes that kind's edges around the text, like a rendered node of the kind. It is decoded from an object with `$text` whose kind is a compound trivia kind; a leaf trivia kind stores `$text` itself and keeps its own native node. A trivia entry needs no line-end handling of its own: each variant's render tells the sink its kind (`NodeLayout::render` for a typed variant, the kind's render function for a unit, `TriviaText`'s own render for `Text`), and the sink holds the line end from the grammar's `KIND_FLAGS` table (`renderOptionsInput`), as it does for any node.

The grammar's depth pair (`depthMembersOf`) takes its own unit variants, `Indent` and `Dedent`, kept out of the per-kind variants: each renders as a change to the writer's excess indentation (`RenderSink::layout_depth`) rather than as the template's depth mark, decodes from its kind id, is built by `from_layout`, and answers `TriviaSeam::depth`; `TriviaSeam::depth_member` builds the variant a change's sign names.

### `packages/codegen/src/emitters/render-module.ts::FixedLiteral`

One fixed-literal kind as the node sees it: a kind stored by its kind
id whose text the kind fixes (`isFixedTextLeaf`), or a node literal
with a kind id and no node of its own. `variant` names its unit variant, the
same in every enum that admits the kind (`AnyNode`, a supertype enum, a
choice, `TriviaNode`, and the kind's own type); `renderFn` is the one
function that writes it; `text` its spelling; `ownId` the kind's id;
`acceptedIds` every id the parser issues for it
(`resolveAcceptedNodeIds`); `owner` whether it is a named kind, which
owns trivia; `immediate` whether the grammar forbids whitespace before it;
`edged` whether a list seats the kind (`seatedUnitKinds`): its variant then
holds the `Edges` a list gap stamps on it.

### `packages/codegen/src/emitters/render-module.ts::fixedVariant`

A fixed literal's variant: a unit, or, edged, one marked `#[node(edged)]` that holds `Edges`, which the derive decodes and reads
from the bare kind id with no edge set and writes back as that id.

### `packages/codegen/src/emitters/render-module.ts::fixedRenderArm`

A fixed literal's render arm: its kind's render function, or, edged, that
function between its kind's two edges (`edgedKindId`,
`semmetree_core::render::render_edged`), the way a node's render writes its own.

### `packages/codegen/src/emitters/render-module.ts::edgedKindIdOf`

The kind id an edged fixed literal's edges are found by, none for a literal that
holds no edges. An edged literal with no kind id fails codegen.

### `packages/codegen/src/emitters/render-module.ts::fixedSeatArm`

An edged unit's seat arm: its seat by its own kind id (`seat_site`) on the
edges it holds. A list that seats a unit with no edges fails codegen.

### `packages/codegen/src/emitters/render-module.ts::FixedLiterals`

The grammar's fixed-literal kinds, keyed by kind (`collectFixedLiterals`).

### `packages/codegen/src/emitters/render-module.ts::collectFixedLiterals`

Every fixed-literal kind of the grammar, collected once: each projection
node `isFixedTextLeaf` marks, then each native node literal with a kind id
whose kind has no node, named by the member of the kind entry that id
belongs to. A kind's accepted ids add the ids its values are stored under
(`NodeProjection.wireIds`). A literal with no kind id gets no variant,
since nothing could decode it into one; a literal whose id no kind entry
has is a codegen error. A literal whose kind has a node that is not fixed
text (regex `lazy`) belongs to that node.

### `packages/codegen/src/emitters/render-module.ts::fixedLiteralOf`

A kind's registry entry. A kind with no entry, or a slot that stores the
kind under another spelling, fails codegen.

### `packages/codegen/src/emitters/render-module.ts::renderFixedLiteralFn`

`render_<kind>(w)`: a fixed literal's kind rendered through the layout's
render protocol with no layout, exactly as a node of
the kind that carries no trivia or edges renders. A named kind (an owner,
`ownsTrivia`) seats pending trailing trivia before and after itself, and a
line-terminated kind ends its line (`end_line_after`). The body marks
a tight seam for an immediate kind and writes the literal (`fixedWrites`).
Every arm that holds the kind calls this function.

For the whitespace table's indent and dedent kinds (`RenderOptionsPlan`'s
`indentId` and `dedentId`), the function first returns nothing when the
token is rendered alone (`RenderSink::standalone_depth`), so its depth move
never reaches a writer that holds no owner to close it. Every path that
renders the token as a node reaches this check: a root's dispatch, a built
record, `render_to_string`. No other node makes it, and a template that
writes a depth move inline (`w.indent()`, `w.dedent(...)`) does not call
this function.

### `packages/codegen/src/emitters/render-module.ts::rustRecordViewName`

The name of a type's record view, `<Type>Record`: the one spelling codegen
stamps (`viewArg`) and writes the view's impls for (`recordViewImpls`).

### `packages/codegen/src/emitters/render-module.ts::recordViewImpls`

The items `implsFor` gives for a type's record view, inside
`::semmetree_core::records_codec!`, so they exist only where the derive emits the
view: in a build with the arena. Each emitter gives its native items and its
view's from one function of the subject (`ImplSubjectInput`), so the two cannot
drift. A view's payloads are their own views, never boxes (`heldRenderArm`).

### `packages/codegen/src/emitters/render-module.ts::viewArg`

The `view = <Type>Record` argument of `#[node(…)]`, which names the type's
record view for the derive. Codegen stamps it on every struct and on every
choice with a payload variant, the types it writes view impls for. A choice
of units is its own view and takes none, as an enum kind does, and
`TriviaNode`, which no record holds, takes none either.

### `packages/codegen/src/emitters/render-module.ts::supertypeViewed`

Whether a supertype's enum has a payload variant, and so a record view:
a member that is not a fixed literal, or the verbatim arm. The enum's
declaration and its render helper both ask it.

### `packages/codegen/src/emitters/render-module.ts::supertypeRenderFnName`

The name of a supertype's render helper: `render_<supertype>` for the native
enum, `render_<supertype>_record` for its view.

### `packages/codegen/src/emitters/render-module.ts::ownsTrivia`

Whether a kind owns trivia: every kind but an anonymous token (its kind
entry's `anon`, the parser's fact). The reader counts an anonymous token
among the tokens between an owner and its same-line trailing entries
(`$tokensBetween`), never as an owner, so its render seats no held entries:
`a + /* x */ b` keeps the comment after `+`. A fixed literal's registry
entry (`collectFixedLiterals`) and a leaf struct's render read the fact
here.

### `packages/codegen/src/emitters/render-module.ts::renderFixedLiteralNode`

The fixed literal's own type, the one a slot typed by the kind holds: the
one-variant enum `<Kind>Node { <Variant> }`. Its `KindOf` answers its
own id, its `Prepare` is inert (an edged one answers its `gap_edges`), it
renders through `fixedRenderArm`, and the derive decodes it from the ids its
`#[kind]` line claims (`fixedLiteralIds`).

### `packages/codegen/src/emitters/render-module.ts::enumMemberId`

An enum member's kind id (`AssembledEnum.resolvedByText`). A member with none
is a codegen error, since the node has no other way to decode it.

### `packages/codegen/src/emitters/render-module.ts::LEAF_TEXT_FIELD`

A text leaf's `text: String` field, keyed `$text` and stamped `#[text]`
(the role the derive knows it by): the leaf's own content,
after its layout field (`LAYOUT_FIELD`). The struct's
`#[node(…, text …)]` (`nodeArgs`) has the derive expand the text
leaf codec: a bare string is its text, a number its fixed text, and an object
its `$text` and its layout.

### `packages/codegen/src/emitters/render-module.ts::NodeSlotShape`

What a node slot's field holds, decided once per slot by
`nodeSlotShapeOf`: a keyword's `presence` (a `bool`, or with `count` a `u32` of how many times it occurs; with its text, and the
keyword's kind when the slot references a fixed-literal kind), bare
`text`, one `kind`'s node, a `supertype`'s enum, the slot's own
`union` (its per-slot choice), or `any` (`AnyNode`).

### `packages/codegen/src/emitters/render-module.ts::nodeSlotShapeOf`

The one classification of a node slot. Every node emitter that
asks what a slot holds reads it: the field's Rust type
(`rustNodeSlotType`), the choices emitted (`collectPerSlotChildEnums`
registers a slot's choice exactly when its shape is `union`, so every
emitted choice is some field's type), the supertype enums emitted
(`collectUsedSupertypeNames`), and the template locals
(`renderTypedBranchFn`).

A slot `classifyPrimitiveField` types as a primitive is `presence` or
`text`; a presence slot that references a fixed-literal kind names it
(`presenceKindOf`), so the keyword renders as that kind. Any other slot is
classified by its node kinds (`kindsOf`), with a slot that holds both kinds
and anonymous literals, or that has a blank arm (`hasBlankArm`), forced to a
choice. A slot no kind or supertype covers is its own choice when it holds a
concrete kind or a literal (`fieldTypeComponents`), so a slot that stores
only token kind ids gets the choice of those tokens; `any` is left for a
slot that holds neither.

### `packages/codegen/src/emitters/render-module.ts::presenceKindOf`

The fixed-literal kind a presence slot references, when its one value is a
reference to a fixed-text kind (`isFixedTextLeaf`); nothing for a keyword
written inline in the rule, which stays the owner's template text.

### `packages/codegen/src/emitters/render-module.ts::rustNodeSlotType`

The Rust type of a node slot's field, printed from the slot's
`nodeSlotShapeOf` and its cardinality (`required`, `multiple`,
`optionalElement`, `adjacent`): presence is `bool`, text `String`
(or `Option<String>`), and every other shape is its type in the `SlotValue`
carrier — the kind's node, the supertype's enum, the slot's choice
as `choiceNameOf` names it, or `AnyNode` — wrapped as
`T` or `Option<T>` for a single value, and for a list as
`NonEmptyVec<T>` (a `repeat1` slot, whose read refuses an empty list) or
`Vec<T>` (any other, an empty list being `[]`), never optional. A singular slot whose
reachable kinds share an SCC with `parentKind` boxes its value.

#### body

```text
// Back-edge detection: a singular (non-Vec) slot creates a size cycle when
// the slot's actual emitted type can hold a value that transitively
// references parentKind. The "reachable kind set" depends on slot
// classification:
//   - concrete: the single kind admitted
//   - supertype: the supertype kind itself (which the SCC graph treats as
//     a relay node — edges flow supertype → subtypes)
//   - heterogeneous: the slot's direct admit set (per-slot enum has no
//     graph node; edges are direct parent → admits)
// Vec slots don't propagate size cycles (Vec is heap-allocated, fixed size)
// so they never need an extra Box.
```

#### body

```text
// heterogeneous — per-slot enum admits slotKinds directly
```

#### body

```text
// Elidable separated-list positions (array elision, `[a, , b]`): a
// hole is a real position holding no element — `None` entries, which
// napi maps from the wire's `undefined` entries natively.
```

#### body

```text
// Box goes INSIDE the carrier: the carrier's own size is bounded by
// its `String` arm, so the indirection still has to sit on the node
// arm to break the size cycle.
```

#### body

```text
// Unknown kind — fall back to AnyNode.
// Vec<AnyNode> is safe (Vec provides indirection). Single-value
// AnyNode fields need Box<> to break recursive size cycles
// (AnyNode is potentially recursive through any singular slot).
```

#### body

```text
// Empty-enum guard: when no kind maps to a concrete node struct
// (all are supertypes/polymorphs/multi), per-slot enum collection skips
// this slot. Fall back to AnyNode.
```

A slot with a blank arm is always typed by its per-slot enum (`nodeSlotShapeOf` classifies it as a choice), even when its one token would otherwise give it that token's node type, because the field must hold the blank.

### `packages/codegen/src/emitters/render-module.ts::concreteNodeTypeName`

The native node type a slot's concrete kind is held as: `rustNodeStructName` of its node, so a per-slot choice names a payload as every other printer does. `null` for a supertype, which a per-slot choice expands to its members, and for a kind with no node.

### `packages/codegen/src/emitters/render-module.ts::perSlotEnumName`

```text
/**
 * Name for a per-slot children enum for a heterogeneous children slot.
/**
 * Per-slot node enum name for a heterogeneous slot.
 *
 * Format: `{TypeName}{SlotName}NodeSlot` — symmetric for named and
 * unnamed slots (e.g. `ModItemBodyNodeSlot` for `mod_item.body`,
 * `AttributedParameterParameterNodeSlot` for `_attributed_parameter.parameter`).
 *
 * @param typeName - The parent node's typeName (PascalCase).
 * @param fieldName - The slot's name (snake_case / lowercase).
 */
```

#### body

```text
// Field names are typically snake_case / lowercase (e.g. `body`, `type_arguments`).
// PascalCase them so the resulting enum name reads correctly.
```

### `packages/codegen/src/emitters/render-module.ts::rustNodeFieldsTraitName`

The name of a kind's fields trait, `<Kind>Fields`: the one spelling codegen
stamps on the struct (`#[node(fields = …)]`, from which the derive emits the
trait and the struct's impl of it) and bounds the kind's render function by.

### `packages/codegen/src/emitters/render-module.ts::rustNodeStructName`

```text
/**
 * Rust type name for the native node representation of a node.
 *
 * For `enum` modelType nodes: the native node type is the Rust enum itself
 * (`XxxEnum`). All other nodes use the standard `XxxNode` struct name.
 */
```

### `packages/codegen/src/emitters/render-module.ts::literalToVariantName`

```text
/**
 * Convert a literal text value to a safe Rust PascalCase enum variant name.
 *
 * Lookup order:
 * 1. Exact match in `LITERAL_TO_VARIANT_NAME` (operator/keyword/symbol table).
 * 2. Alphanumeric identifier: PascalCase the token (e.g. `async_block` → `AsyncBlock`).
 * 3. Fallback: encode each byte as `U{hex}` to guarantee a valid Rust identifier.
 *
 * @param literal - The grammar literal string (e.g. `"+"`, `"mut"`, `"u8"`).
 */
```

#### body

```text
// Alphanumeric / underscore — PascalCase each segment.
```

#### body

```text
// Fallback: encode each code-point as hex with a leading `V` prefix.
```

### `packages/codegen/src/emitters/render-module.ts::enumTypeName`

```text
/**
 * Enum type name for an `AssembledEnum` node. Appends `Enum` to the typeName
 * (PascalCase) to avoid collision with the companion `*Node` struct naming
 * convention. Used by the parent node struct field type.
 *
 * Example: typeName `BinaryExpressionOperator` → `BinaryExpressionOperatorEnum`.
 */
```

### `packages/codegen/src/emitters/render-module.ts::armSeamPairsOf`

The seam pair each literal arm of an enum owns, keyed by the arm's text. A
site records the arm's token as its slot (`armSeamName`), and the arm's text
names the same token through `anonTokenNameOfText`, the one function both
sides use. An arm missing either side is left out.

### `packages/codegen/src/emitters/render-module.ts::renderEnumType`

```text
/**
 * Emit a Rust enum type for an `AssembledEnum` node (synthesized field-enum
 * or pre-existing grammar enum). Replaces the `text: String` leaf-struct path
 * with a closed, statically-known variant set.
 * Emits for multi-member enums:
 * - `#[derive(Debug, Clone, Copy)] pub enum XxxEnum { ... }`
 * - a `#[kind(…)]` line per member: the derive's codec decodes a member's
 *   kind id and nothing else, and encodes a member as its first claimed id;
 *   it also names, `folded(kind)`, each raw symbol the parser shows as the
 *   member's token, which the member admits by grammar id: an enum kind
 *   takes no stamp
 * - `impl Render` — writes the static literal text per variant; a variant
 *   whose arm has a seam pair (`armSeamPairsOf`) writes its before site, the
 *   text, then its after site, each read from the resolved options with
 *   `w.site_at`, so an enum arm needs no per-node carrier for its seams
 *
 * @param node - the AssembledEnum node
 * @param kindEntries - the kind catalog the arms' seam pairs resolve against
 */
```

#### body

```text
// --- Rust enum declaration ---
```

#### body

```text
// An enum member crosses as its kind id: the wrap folds a read enum node
// onto the member id, in a field slot and a list item alike.
```

#### body

```text
// --- impl Display ---
```

### `packages/codegen/src/compiler/model/node-map.ts::canonicalSeparatedListField`

```text
/**
 * An `AssembledList`'s single-field-storage canonical slot — the `node.slots`
 * entry whose storage key wrap.ts/render-module.ts's node-struct
 * emission actually use for the "whole element union" bucket. Prefers the `arity === 'many'` field
 * (the real repeated-content slot) and falls back to the first field for
 * kinds with no such slot.
 *
 * SHARED across wrap.ts, factories.ts, from.ts, and test.ts so all four
 * emitters agree on the same canonical storage key a `'list'`-classified
 * kind's elements are read from / written to on the wire. The list's own
 * `leadingDelimiter`, `trailingDelimiter` and `separator` are this slot's.
 * It lives on the model, which those getters need; emitters/shared.ts
 * re-exports it.
 * The slot is taken whole, so a list's items resolve with the facts stamped
 * on it: the words it refuses, its default arm, its storage and its name.
 * Multi-field kinds (`node.slots.length > 1`) must NOT use this helper for
 * storage — they route each field through `fieldAccessorLines` instead
 * (see callers).
 */
```

### `packages/codegen/src/emitters/shared.ts::fieldTypeComponents`

```text
/**
 * The {@link TypeComponent} list for a field slot, projected from each
 * value's stamped `storage` by `typeComponentOf`. This is a presentation
 * layer for the consumers that still assemble type expressions from
 * components (types.ts, render-module.ts, node-projection.ts); it
 * derives nothing itself. Ordered as the values appear in `field.values`;
 * an enum reference expands to one literal component per member
 * (`textStoragesOf`), so a slot reaching an enum lists the members' ids;
 * callers deduplicate at emission time. Values with no storage (neither a
 * node nor a literal) are dropped.
 */
```

### `packages/codegen/src/emitters/shared.ts::typeComponentOf`

```text
/** Projects one text-or-node storage onto the {@link TypeComponent} shape
 *  the component consumers expect (a member set is expanded by the caller
 *  through `textStoragesOf` first). A `kindId` value becomes a literal
 *  component with its kind as `rawKind` and its wire id — whether the
 *  grammar wrote it as a reference or an inline terminal — so the
 *  node and render walkers key every kind-bearing literal by kind;
 *  a genuinely anonymous literal has no `rawKind` and is keyed by its
 *  text. `immediate` passes through from the stamp. */
```

An expanded enum member keeps the enum it came through as `enumKind` on
the literal component, for `literalSeamsOf`.

### `packages/codegen/src/emitters/shared.ts::childTypeComponents`

```text
/**
 * Compute the shared {@link TypeComponent} list for a children slot.
 *
 * Child slots intentionally project only constructible / hydratable node refs.
 * Inline terminal values in the grammar (separator commas, keywords like
 * `"from"`, etc.) are filtered out by the wrap layer and never appear in the
 * public children accessor surface, so the type projection must ignore them too.
 *
 * Hidden keyword refs are still inlined to string literals because they are
 * node-backed slots the public surface can carry.
 */
```

#### body

```text
// One derivation with the named-field path: a sole slot's value set can
// mix node references with inline terminals (rust `function_modifiers`'
// 'async' | ... beside extern_modifier) — projecting only node kinds
// would make those grammar-valid members unconstructible type-safely.
```

### `packages/codegen/src/emitters/shared.ts::blankFromInput`

The stored value of a caller's input to a slot with a blank arm: `null` is the blank id, `undefined` stays unset (the options fill it at render), and a kind id is stored as given.

### `packages/codegen/src/emitters/shared.ts::classifyPrimitiveField`

```text
/**
 * Classifies a slot whose ENTIRE value set is bare anonymous-literal
 * terminals (no node-ref at all — e.g. rust `self_parameter.self` is a bare
 * `field('self', 'self')` literal, not a reference to a keyword KIND) that
 * the Rust node struct should type as a primitive (`bool` / `u32` / `String`)
 * instead of routing through `rustNodeSlotType`'s node-ref-based
 * per-slot-enum / `AnyNode` classification.
 *
 * `kindsOf()`-based slot classification (used to type the node struct
 * field) intentionally skips `TerminalValue` entries, so a terminal-only
 * field is left with an empty kind set and no distinguishing content —
 * falling back to `AnyNode`, which accepts neither wrap's collapsed
 * `bool` nor its bare verbatim string.
 *
 * A `'boolean'` storage is read first, for a node-ref slot as much as for a
 * terminal one: the reader and the factories store a present keyword as
 * `true` either way (rust `closure_expression.move`, a node-ref to `_move`,
 * like `self_parameter.reference`), and a fixed literal's own type takes
 * only its kind id, so the slot must be a boolean.
 *
 * For every other storage, node-ref fields (to a keyword/token/pattern/
 * branch/supertype KIND) are EXCLUDED: a node-ref to an ordinary
 * branch/supertype kind (e.g. `call_expression.
 * callee` → `_expression`) is a completely normal structural child —
 * `resolveFieldStorageInfo`'s `'verbatim'` result for THAT case means
 * "not a bounded keyword-literal set", not "wrap sends bare text"; treating
 * it as a primitive would be wrong (confirmed: an earlier version of this
 * function gated on `resolveFieldStorageInfo` alone and wrongly collapsed
 * ordinary structural fields to `String`).
 *
 * `resolveFieldStorageInfo` (the SAME slot-storage classification `wrap.ts`
 * already uses) distinguishes what wrap actually puts on the wire:
 *
 * - `'boolean'` — wrap collapses this to a JS `true`/`false` boolean
 *   (rust `self_parameter.reference` → `&`, `closure_expression.async`
 *   → `async`). The Rust field is a `bool` carrying presence (a missing
 *   wire key decodes to `false`), with `text` the fixed literal to write
 *   when present.
 * - `'verbatim'` — the literal has no stamped catalog kind_id at all. Wrap
 *   sends the literal's raw text on the wire; the Rust field should be a
 *   plain `String`/`Option<String>` (mirroring the slot's own
 *   required/optional — NOT collapsed, unlike `'boolean'`) carrying it
 *   through.
 * - `'kindEnum'` — has a stamped catalog kind_id, but that alone does NOT
 *   mean wrap sends the numeric id: confirmed empirically (`tool
 *   probe-kind`), rust `self_parameter.self` and `extern_crate_declaration.
 *   crate` are ALSO `'kindEnum'` (each resolves to its own single keyword
 *   kind, `self`/`crate`) yet wrap sends raw TEXT (`"self"`/`"crate"`) —
 *   while `visibility_modifier_public._pub` and `binary_expression.operator`
 *   are ALSO `'kindEnum'` and wrap sends the numeric kind_id. The
 *   discriminator is whether the resolved kind is VISIBLE in our model
 *   (`hidden === false` — has its own factory, e.g. `self`/`crate`: a user
 *   can construct one directly, so wrap treats it as a genuine leaf node
 *   and forwards its text) vs a pure hidden/anonymous marker (`hidden ===
 *   true`, e.g. `pub`, the `&&`/`+`/... operator tokens: no dedicated
 *   factory, so wrap forwards only the bare kind_id). Only the VISIBLE case
 *   gets `'verbatim'` treatment here; the hidden case is left alone —
 *   `AnyNode`'s existing kind_id branch already resolves it correctly,
 *   and redirecting it to `String` breaks it (converting a raw napi Number
 *   into a Rust `String` fails).
 *
 * Multiple/array-multiplicity slots are also excluded (`undefined`) — no
 * observed case needs a `Vec<String>` carrier yet; safer to fall through to
 * the existing path than introduce untested Vec-of-primitive handling.
 */
```

```text
// hidden kindEnum — existing per-slot/AnyNode path already handles these correctly.
```

#### token interior

```text
A slot whose values are all pattern values is a primitive verbatim slot: its node field is `String`, not a
native node.
```

### `packages/codegen/src/emitters/shared.ts::kindEnumTextIdPairs`

```text
/**
 * Stamped text→member-kindId pairs for a kindEnum slot — the compile-time
 * fact the wrap projection uses to put NUMERIC member ids on the wire when a
 * reference site materializes the enum as its own wrapper node (`{ $type:
 * <wrapper id>, $text: "private" }`). Ids come from the construction-time
 * stamps only (`AssembledEnum.resolvedByText`, `TerminalValue.resolvedKindId`,
 * keyword/token catalog rows) — never a runtime text chase; a member with no
 * stamped id is simply absent (the projection falls back to text for it, and
 * the render-side enum's string branch still accepts that).
 */
```

#### body

```text
// The arms come from enumArmsOf — the same walk classifyFieldStorageInfo reads.
```

### `packages/codegen/src/emitters/shared.ts::fromEmitsChildrenCoercer`

```text
/** Emit the children-taking coercer rather than the field-carrying one? Delegates to the module-private `classifyChildFactorySurface`;
 *  named separately so this consumer's answer can change without
 *  re-shaping the other five. */
```

### `packages/codegen/src/emitters/shared.ts::fromForwardsToChildFactory`

```text
/** May this target's factory be forwarded to? Delegates to the module-private `classifyChildFactorySurface`;
 *  named separately so this consumer's answer can change without
 *  re-shaping the other five. */
```

### `packages/codegen/src/emitters/shared.ts::scalarLeafKinds`

```text
/** The leaf kinds a JavaScript boolean resolves to in this grammar — the
 *  grammar's own true and false leaves — absent when it has none. The one
 *  source for what a loose slot makes of a boolean and for the `LeafScalarMap` the
 *  loose surface widens those leaves through. A number is not resolved by
 *  name: see `numericLeafKinds`. */
```

### `packages/codegen/src/emitters/interior.ts::numberSignature`

`numberShape` named for reading and tests: decimal, hex, octal, binary, float or hex-float (`NumberSignature`).

### `packages/codegen/src/emitters/interior.ts::NumberSignature`

The names `numberSignature` gives the shapes: one for each integer base, `float` for a decimal float and `hex-float` for one written with a base-sixteen significand and a power of two.

### `packages/codegen/src/emitters/interior.ts::numericSlotKeys`

The config keys of a node's numeric text slots.

### `packages/codegen/src/emitters/factories.ts::omitRegistered`

Wraps a configuration type's text so it omits the registered slots' keys; the printed form of `omitRegisteredType`.

### `packages/codegen/src/emitters/factories.ts::omitRegisteredType`

Wraps a configuration type expression so it omits the registered slots' keys, with the omitter named; the type is returned whole when the node has no registered slot.

### `packages/codegen/src/emitters/factories.ts::spellingTypeExpression`

The object type of a node's registered slots as a type expression, each key optional and read-only; each member's type is the construction text of the slot, which the factory emitter writes. The printed form is `spellingTypeOf`.

### `packages/codegen/src/emitters/factories.ts::spellingTypeOf`

The object type of a node's registered slots, each key optional and typed by the slot's literal arms; the type of the trailing options parameter and of the namespace's `Spelling`. Nothing when the node has no registered slot.

A slot with a blank arm also takes `null`, the blank.

### `packages/codegen/src/emitters/interior.ts::optionalGroupPeers`

The other named parts of the optional group a slot sits in, or nothing when the slot is not in a group. A registered spelling in a group is written only when one of these is present.

### `packages/codegen/src/emitters/factories.ts::registeredSlotSource`

The expression a builder binds a registered slot to: the option, else the registered arm, and, for a slot inside an optional group, only when one of the group's other parts is present. A choice-mode slot takes the option alone.

#### body

```text
// A choice-mode slot (terminator, quotes/style — arms with kind ids) is a
// native render option site: when the built node leaves it unset, the
// node's prepare fills it from the option chain (the render call, the
// engine's options, an adopted style, the grammar's default;
// PrepareFunctionInput's units). Baking
// the declared default into the built node would pre-empt that chain, so the
// factory only SETS the slot when the caller passes it. Only a
// spelling-mode slot (no kind ids, no render-time resolution) gets the
// eager default.
```

A choice slot with a blank arm stores its input through `blankFromInput`.

### `packages/codegen/src/emitters/interior.ts::numberTextArgs`

The base and affix arguments of the `numberText` call an emitter writes for a shape: an integer's prefix, a decimal float's whole-number spelling, or, under the base `hex-float`, a hexadecimal float's prefix.

### `packages/codegen/src/emitters/interior.ts::numberInputType`

The JavaScript values a numeric text slot of this shape accepts, as text: see `numberInputTypeOf`. The one source for every emitted numeric input type: leaf text parameters, slot element types, `WidenNumeric` keys, bare loose inputs and `LeafScalarMap`.

### `packages/codegen/src/emitters/interior.ts::numericLiteralSignature`

The public overload of a numeric text builder: `<const N extends string | <numberInputType>>(param: N & NumericLiteral<N, <integer?>>)`, written before the builder's implementation signature, which keeps the widened parameter. The overload refuses a literal the runtime guard refuses (negative; non-integer for an integer shape; past the safe-integer range) and accepts a text, a non-literal number and a bigint. An integer shape (`integer?` true) and a float shape differ only in the integer check.

### `packages/codegen/src/emitters/interior.ts::numericConfigSlots`

The numeric text slots of a node as an object type from config key to whether the slot is an integer (a float's digit slots are integers), or `undefined` when it has none. The one source of the `W` argument of `NumericConfig` and `NumericInput`.

### `packages/codegen/src/emitters/interior.ts::NumericArguments`

The type arguments a numeric refusal takes after its signed flag or input: the bare number's integer flag (`undefined` where the kind takes none), then `numericConfigSlots` where the kind has any.

### `packages/codegen/src/emitters/interior.ts::numericInputRefusal`

The refusal a loose coercer applies to its input `I`: `NumericInput<I, bare, slots>`, where `bare` says whether the bare number the kind accepts is an integer (`undefined` when it accepts none) and `slots` is `numericConfigSlots`. `undefined` when the kind has neither a bare number nor a numeric config slot, so a coercer of any other kind keeps its signature.

### `packages/codegen/src/emitters/interior.ts::numberInputTest`

The runtime test, over the named value, for a JavaScript number or bigint: the guard a coercer uses to send it through `numberText` rather than treat it as a node or config. `numberInputType` gives a float no bigint; the test takes one all the same, so that `numberText` refuses it by name and it never passes for a config.

### `packages/codegen/src/emitters/interior.ts::numericLeaves`

Each leaf a bare JavaScript number can resolve to (`numericLeafKinds`), and whether it takes a bigint too: every shape but a float does. `LeafScalarMap` has an entry for each.

### `packages/codegen/src/emitters/interior.ts::numericLeafKinds`

The leaf kinds a bare JavaScript number can resolve to: the leaves whose guard has a decimal or float shape (a hex, octal or binary leaf is reached by naming its arm). The list is ordered the default arms of hoisted parents first, then declaration order. The runtime resolver tests `String(value)` against each leaf's registered pattern in that order and builds the first that accepts it, so `1` reaches the default integer arm, `1.5` a point arm and `1e21` a scientific arm, in any grammar, with no leaf named in the emitter. The same list types the number-accepting leaves in `LeafScalarMap`.

#### the boolean kinds come from the model, not a name

A boolean resolves to a kind id, never through the leaf registry: the enum
whose two member texts are `true` and `false` in any case (rust's
`boolean_literal`, members `true_keyword` / `false_keyword`), or, where the
grammar has no such enum, the two keyword kinds with those texts (typescript
`true` / `false`, python `True` / `False`). `trueKind` / `falseKind` are the
kinds whose ids a loose slot stores for a boolean where it holds one of them
(`slotStoredIds`), and the
two ids `LeafScalarMap` maps to `true` and `false`, respectively. A slot
stores the member ids, never the enum's own. The types package's distributive
`WidenScalarKindId` admits the literal for each member present in the slot:
`true`, `false`, or their union `boolean`. Numeric entries remain keyed by
their individual leaf ids.

### `packages/codegen/src/emitters/shared.ts::testConstructsWithChildren`

```text
/** May a generated test construct this kind with children? Delegates to the module-private `classifyChildFactorySurface`;
 *  named separately so this consumer's answer can change without
 *  re-shaping the other five. */
```

### `packages/codegen/src/emitters/render-body.ts`

The render body IR: the one representation of a kind's render body between
the template walk and the Rust printer. A body is a flat sequence of
nodes — literal `text`, structural `whitespace`, a `slot` reference, a
static `space` seam, the `adjacent` mark, and an `if` chain of
presence-gated arms with an optional literal fallback. The walk in
templates.ts builds it; `renderStatements` turns it into the statements of a
kind's render function, and
the JSON of the same nodes is the sidecar the validators read.

Both templates a body becomes use the `write!` vocabulary: the kind template
(`write!(f, "fn {name}{parameters}")`) and each view's template
(`View::new(&node.return_type, "->{}")`), with `{{` and `}}` for literal
braces in either.

### `packages/codegen/src/emitters/render-body.ts::isWhitespaceOnly`

Whether a fixed text is nothing but whitespace: the one predicate behind
every site that decides a text is structural whitespace rather than
token text.

### `packages/codegen/src/emitters/render-body.ts::writesText`

True when a body writes a non-whitespace text node on some path, looking into both arms of a conditional and its fallback.

### `packages/codegen/src/emitters/render-body.ts::tokenSeam`

The body node for a whitespace-only literal that is a token the source
holds, not inter-node whitespace the writer invents: a token seam merges
into the seam text around it like any other seam, but survives a render's
end where a plain seam is dropped. `literalBody`'s sole caller.

### `packages/codegen/src/emitters/render-body.ts::writesTokenSeam`

Whether a body writes `text` as a token seam anywhere, including inside
either arm of a conditional.

### `packages/codegen/src/emitters/render-body.ts::literalBody`

The one classification every render-body site with a literal grammar
string in hand shares: the depth arms' stamped identity (`isDepthText`)
becomes `INDENT`/`DEDENT`, a whitespace-only value becomes a `tokenSeam`,
and anything else is plain `text`. `emitRule`'s `STRING` case and
`emitSymbol`'s two literal-returning branches all call this instead of
each re-deriving the same three-way split.

```text
/// A literal value's one body: the depth arms' stamped identity becomes its
/// own depth node, a whitespace-only value becomes a token seam, and
/// anything else is plain text. The single classification every render-body
/// site with a literal grammar string in hand shares.
```

### `packages/codegen/src/emitters/render-body.ts::isExpression`

A body that opens and closes on an expression node (slot or structural
whitespace) — a separate write at render time, which is what decides
whether a glued seam needs the adjacency mark.

### `packages/codegen/src/emitters/render-body.ts::edgeChar`

The boundary character the seam classifier reads for a part: literal text
yields its own edge character, a spaced seam a space, and every expression
or tag node a brace. `classifySeqBoundary` treats a brace edge as "resolve
the edge from the rule" (`renderRuleEdge`); a literal brace in text takes
the same path, and the pinned templates depend on that.

### `packages/codegen/src/emitters/render-body.ts::equalNodes`

Structural equality of two body nodes, an `if` node's arms compared on their test, kinds, further tested slots and bodies. `equalBodies` compares node for node with it.

### `packages/codegen/src/emitters/render-body.ts::refersTo`

Whether a slot reference by that name appears at any depth; gate tests do
not count.

### `packages/codegen/src/emitters/render-body.ts::mentions`

Whether the name appears as a slot reference, a gate test, or a whole word
of literal text at any depth — the slot-preservation gate's notion of "the
body references this slot".

### `packages/codegen/src/emitters/render-body.ts::weight`

The size of a body as the arm dedup orders arms by it: text by length,
every other construct by a fixed overhead (the constants are the spellings
of the template syntax the ordering was pinned under). `emitChoice` keeps
the heavier of two same-key blocks and the first on a tie, so this ordering
must stay what it has always been.

### `packages/codegen/src/emitters/render-body.ts::references`

The gate tests, the slot references and the seam sites of a body, each in
document order and at any depth; the render-module emitter derives a
kind's view fields from them and checks every seam is bound.

### `packages/codegen/src/emitters/render-body.ts::slotMultiplicity`

How many times each slot is referenced on one path through a body:
sequential references add, and the alternatives of one gate chain (its arms
and fallback) contribute the widest of their counts, since only one of them
renders.

### `packages/codegen/src/emitters/render-body.ts::duplicateSlots`

The slots a body references more than once on one path. A body that does
so renders the slot twice, which the writer cannot see (it only receives
two legitimate writes) and the validator only catches when the re-parse
fails; the template emitter refuses it at build time.

### `packages/codegen/src/emitters/render-body.ts::gateOptionalSlotSeams`

Moves the seams a slot owns inside its presence gate. The seam pass mints
`<slot>_before` and `<slot>_after` beside an optional slot's member, and the
template emits them as siblings of the slot's gate, so an absent slot still
wrote its sites and a declared `tight` on an absent `comma` outranked the
neighbour's space. A gate qualifies when it has one arm, no fallback and no
kinds test, and its body is exactly the slot the arm tests; the seam before
it and the seam after it are folded into the arm only when their fields are
that slot's own. Every other seam stays where it is. `TemplateEmitter` applies
it once to each kind's finished body, before the slot-preservation checks.
A slot's own seams are named by the slot and by the token it renders when
its only values are visible punctuation kinds (`seamNamesOf`, supplied by the
caller), so an optional `?.` reference folds `qmark_dot_before` and
`qmark_dot_after` into its presence gate and an absent chain marker leaves no
site behind. A `repeat` over a count slot takes its slot's seams the same
way, so each occurrence of the keyword writes its sites and a count of 0
writes none.

A third argument names the padding seams: a token's face that a kind row declares `space`, which `spacingSitesOf` marks `padding` (a kind's own edge never is). One of those beside the gate is folded in too, so `{`, an optional list and `}` with the list absent leave no pad between the brackets, while the same pad around a present list is unchanged. A gate that took a padding seam is `padded`: the printer keeps it open when the slot's gap holds inner trivia (`has_inner`), and writes the pad, the trivia and the slot in source order inside it, so a comment alone in the braces keeps its pad. A token's tight face is not padding and stays outside the gate, which is what keeps `&mut` glued when the lifetime is absent.

### `packages/codegen/src/emitters/render-body.ts::dropSlotSeams`

Removes from a presence gate the seams that the slot's own arms write.
`seamFieldsOf` names, per slot, the seam fields owned by its arms; a gate arm
that tests that slot loses them from its body, recursively through nested
gates and fallbacks. A gate with a kinds test is left whole.

### `packages/codegen/src/emitters/render-body.ts::WORD_SEAM`

The body holding one `WordSeamNode`; the Rust printer writes it as
`w.seam(" ")`.

### `packages/codegen/src/emitters/render-body.ts::gateKeywordSlotSeams`

A slot preference addresses the slot's punctuation values; keyword values
keep their word seam. For a slot whose values mix keywords and punctuation
(`keywordKindsOf` returns the keyword kinds, supplied by the caller), the
seam named `<slot>_after` right after the slot and the seam named
`<slot>_before` right before it become a kind gate: when the rendered value is
one of the keyword kinds the seam is `WORD_SEAM`, otherwise it is the slot's
own site. A tight preference on an operator slot that holds both `!` and
`typeof` renders `!x` tight while `typeof x` and `typeof (x)` keep their
space. A slot that is not mixed, and a seam not beside its slot, is left as it
is. `TemplateEmitter` applies it after `gateOptionalSlotSeams`, so a seam
already folded into an optional slot's gate is gated inside that arm.

### `packages/codegen/src/emitters/render-body.ts::liftGates`

Moves presence gates out of a body and onto the views. A gate that only
guards its own slot is dropped, since a view renders nothing when it is
missing. A gate whose arm is literal text around its own slot becomes that
slot with the text recorded as the slot's flanks, which `templateOf` spells
as the view's template: on an optional or list view the text is written
only when the slot is present; a required slot is always present, so its
flanks inline as body text. A gate over more than one slot, or a chain
with a fallback, stays a gate. Two different flank sets for one slot is an
error, since one view carries one template.

### `packages/codegen/src/emitters/render-body.ts::renderStatements`

The statements of a body (`RenderStatementInput`), with every name resolved
through the facts (`RenderBodyFacts`): the pinned Rust builders write each one
as it stands and decide nothing. The slots are read by name from the views
bound before the body.

- Runs of `text` and `space` merge into one text write, closed by any other
  node. A join arm (`JoinArm`) stands before the write it belongs to: the first
  text's `previous` and the last one's `next`.
- When an `indent`, `dedent` or `tokenSeam` node is followed by text that
  begins with whitespace, that leading run is the node's own payload rather
  than literal text: the indent's seam, the dedent's break, or the end of the
  token seam. An indent with none takes a bare newline.
- Inner trivia is written at its gap, before the slot `innerGap` names. A slot
  under a presence gate gets it before the gate instead, since a node holding
  inner trivia has no named child, so the gated slot is empty and its arm never
  runs. A padded gate stays present for inner trivia, and writes it between its
  pads. `seatedGaps` carries the gaps already written into nested arms, so a
  gap is written once.
- A seam that is the kind's own edge (`edge`) is an edge write, which takes the
  node's stamp when it carries one, else the kind's edge row. Every other seam
  is a site write, whose arm the sink reads from its resolved options.
- A tight seam or a join arm after an optional slot stands inside that slot's
  presence test, since the gap exists only when the slot does.
- A residual gate chain is an `if` whose arms test presence or kind ids.

An arm's `requires` is not in the statement: only the boundary arms read it, and
they read the body.

### `packages/codegen/src/emitters/render-body.ts::RenderBodyFacts`

What the names in a body stand for in the kind's render function: a slot's Rust field, a seam's site or edge, a kind gate's ids, and which slots are optional, hold a unit or a choice with seams of its own, or carry the inner trivia.

### `packages/codegen/src/emitters/render-body.ts::joinArmInput`

A body's join arm as the core's member name, with the `ends` it applies to.

### `packages/codegen/src/emitters/render-body.ts::RenderBodyFacts::unitSlot`

The wire key (`slotWireKey`) of a slot that can hold a unit, a kind its
slot stores bare and that so carries no layout of its own, or of a flag,
whose keyword holds the flag's sides; `undefined` for a list, a count slot,
or a slot with no node field. Such a slot is written through
`BodyLayout::render_unit`, which frames the value by the sides the node's
layout holds for item 0 of that slot (`NodeLayout::units`); a flag with no
sides there writes its keyword bare. A list's items are framed by its
list view's `units`.

### `packages/codegen/src/emitters/render-body.ts::RenderBodyFacts::innerGap`

Whether a slot name is the node's inner site (`AbstractAssembledCompound.innerSite`), where the body renders the native node's inner entries: before the slot, inside its gate where the gate's body is the bare slot, or before the first of the tokens a slot only counts. `render-module.ts` supplies it from the node the body renders.

### `packages/codegen/src/emitters/render-body.ts::escapeBraces`

Doubles `{` and `}` so literal text can sit in a view template
(`templateOf`), which `View`'s `write_literal` unescapes at render time.
A body's own text is written as it is and needs no escaping.

### `packages/codegen/src/emitters/render-body.ts::templateOf`

A view template from a slot's flanks: the escaped prefix, `{}` for the
slot, the escaped suffix; `"{}"` when the slot has no flanks.

### `packages/codegen/src/emitters/shared.ts::optionKeysOf`

The property names of a node's registered slots: the keys its options argument takes. It is the one derivation of that fact. The structure row's `options` (`compoundStructureRow`), the option keys each coercer reads by name from its own config, the coercer's `_slotKeys` row (the slot keys and these) and the `OmitEach` omission of the config type (`omitRegistered`) all read it. The row and the coercer are two placements of one fact, because a loose coercer runs without an engine handle and cannot read the engine's structure table, and a lexed kind with options has no structure row. A guard test pins every row's `options` inside its coercer's `_slotKeys` entry in all five grammars.

### `packages/codegen/src/emitters/shared.ts::LeadingOptions`

The options argument a spread builder takes before its children: the
emitted options type, the config keys a leading object may carry (the
`_optsFirst` test admits an object only when every key is one of them), and
the storage keys those slots are held under on a built node, in the same
order.

### `packages/codegen/src/emitters/shared.ts::leadingOptionsOf`

The leading options of a `spread` builder whose node has registered slots;
undefined for any other node. The factory surface, the `from()` coercer, the
test emitter and the argument rows all read it here, so whether a builder
takes leading options is one fact.

### `packages/codegen/src/emitters/boxed-payloads.ts::PAYLOAD_CEILING_BYTES`

The payload ceiling: a choice the reader reads holds every payload larger than this boxed (`boxedPayloadsOf`), so a choice is no larger than the ceiling plus its tag. It is the largest of 512, 256 and 128 bytes at which, in both profiles, the typed read needs no more stack than today's read at 200 nested levels and per level (`typed_read_nesting.rs`); it is 256. The typed read's fixed root cost stays above today's at every ceiling, so a shallow source needs more stack than today's; that cost is reported, not gated.

### `packages/codegen/src/emitters/boxed-payloads.ts::boxedPayloadsOf`

The node types a choice holds boxed: each of `payloads` (`choicePayloadsOf`) whose Rust size is over `PAYLOAD_CEILING_BYTES`, or that is unbounded (`unboundedPayloads`). Sizes come from `node.rs`'s own declarations with no payload boxed, so they are the types it declares, never a list kept beside them. Every choice boxes the same types, so a payload passes between choices, a supertype's bridge to `AnyNode` included, as it is.

Each type is sized from the leaves up: a declared struct or enum from its fields or variants by rustc's layout rule (`structLayout`, `enumLayout`), a core type from its fixed layout (`LEAVES`), and `Option` and `SlotValue` as the enums they are. A payload's size depends only on what it holds by value, and a choice it holds already boxes its own payloads by the same rule, so one pass settles every size. The generated assertions (`SizeAssertionInput`) check every answer against rustc both ways, so a layout the rule gets wrong fails the Rust build naming the payload. A type the rule has no layout for is refused, naming it.

### `packages/codegen/src/emitters/boxed-payloads.ts::choicePayloadsOf`

The node types a set of choices holds as payloads, which are the ones a choice may box. A core type a variant holds (`LEAVES`) is not among them.

### `packages/codegen/src/emitters/boxed-payloads.ts::boxPayloads`

A choice's declaration with each payload in `boxed` held in a `Box`. The trivia enum is not given to it, since its payloads are held as they are.

### `packages/codegen/src/emitters/boxed-payloads.ts::LEAVES`

The layouts of the types a `node.rs` names but does not declare: size, alignment, and the largest niche (the offset and width of the field holding the values its type never takes, and how many there are). `Box`, `Vec`, `NonEmptyVec` and `String` hold what they name behind a pointer, so their layout is the same whatever they hold: a pointer's niche is its null value; a buffer's is its capacity's top bit (`CAPACITY`). The `semmetree_core` types (`NodeCoordinate`, `Edges`, `TriviaText`, `VerbatimNode`, `KindId`, `Delimiter`) are rustc's layouts of their definitions. A change to one of those types that moves a payload across the ceiling fails the generated ceiling assertions; the fix is its entry here.

### `packages/codegen/src/emitters/boxed-payloads.ts::placeFields`

Lays out one struct's fields as rustc does, and answers the layout and each field's offset. A struct (no `prefix`) orders its fields: one-byte zero-sized fields first, then by alignment group, largest first, then the field with the most niche values first (`start` bias) or last (`end` bias), then by where the niche sits in the field. A field's alignment group is the trailing zeros of the larger of its alignment and size, capped at the largest field alignment when any field has a niche under `start` bias, and its own alignment for the field with the largest niche under `end` bias. A tagged enum's variant (`prefix`, the tag's size) starts after the tag and orders its fields by ascending group, the largest niche last within one. Fields are placed at their aligned offsets; the size rounds up to the largest alignment. The layout's niche is its fields' largest, the first of equals under `start` bias and the last under `end`.

### `packages/codegen/src/emitters/boxed-payloads.ts::structLayout`

A struct's layout, or an enum variant's where the enum fills a niche: its fields placed with the niche biased to the start (`placeFields`), or to the end when that leaves more room before the niche than the start layout leaves on either side of it. The room around a niche is where an enum's other variants fit (`nicheFilled`).

### `packages/codegen/src/emitters/boxed-payloads.ts::enumLayout`

An enum's layout from its variants' fields: a single variant's struct layout, else the smaller of its niche-filled layout (`nicheFilled`) and its tagged one (`taggedLayout`). On equal sizes, the niche-filled layout wins only when it keeps more niche values; otherwise the tagged one does.

### `packages/codegen/src/emitters/boxed-payloads.ts::nicheFilled`

An enum laid out in its largest variant's niche, or `undefined` where it cannot be: the largest variant (the last of equals) keeps its layout, and the others are told apart by values its niche never takes, as many as the span of their variant indices. Each other variant must fit before the niche or after it within the largest's size. The enum's niche is what is left of the largest's.

### `packages/codegen/src/emitters/boxed-payloads.ts::taggedLayout`

An enum laid out with a tag before every variant: the tag is the smallest integer that counts the variants, widened to the smallest alignment of the variants' first placed fields when that is larger, and each variant's fields follow it (`placeFields` with the tag as prefix). The size is the largest variant's, rounded to the largest alignment; the niche is the tag values no variant takes.

### `packages/codegen/src/emitters/boxed-payloads.ts::unboundedPayloads`

The payloads a choice reaches again through what it holds by value: each payload a choice holds within one strongly connected component of the by-value graph (the types each declaration holds by value, `heldByValue`, with a choice's payloads marked). Held by value, such a payload has no size, so it is over any ceiling and boxed, which breaks every cycle through a choice. An emission whose back edges are boxed at the field that closes them (the grammar's real pipeline) has none; a fixture node map with no strongly connected components can. A cycle through no payload stays unbroken and is refused when its first member is sized.

### `packages/codegen/src/emitters/boxed-payloads.ts::heldByValue`

The declared types a field of `type` holds by value: the type itself when declared, else those its arguments hold, none behind a `Box`, `Vec`, `NonEmptyVec` or `String` (`BY_REFERENCE`).

### `packages/codegen/src/emitters/bundle-hash.ts::computeBundleHash`

A stable SHA-256 hex digest over a set of named files, sorted by name with
line endings normalized; the render-module hash is this digest over the
generated `node.rs` and `options.rs`.

### `packages/codegen/src/emitters/bundle-hash.ts::BundleFile`

One named file in a bundle: the name frames the entry (the same content
under two names hashes differently) and the content is hashed after
CRLF → LF normalization.

### `packages/codegen/src/emitters/templates.ts::EmittedTemplates`

`bodies` is the render body per kind (empty for a kind whose model type
emits nothing); it is written to `packages/<grammar>/.smtree/render-bodies.json`,
the validators' catalog of renderable kinds. `seamCensus` tallies the
static/runtime seam resolutions of the walk.

### `packages/codegen/src/emitters/templates.ts::EmitTemplatesConfig`

`renderRules` are the spaced render rules (`spaceRenderRules`): the walk
reads a kind's body from `renderRules.rules[kind]` and a hidden helper from
the same table, never from `node.renderRule`, so the injected whitespace
choices are in front of the walk. A run without them (a unit fixture, a
diagnostic probe) falls back to the normalized rules, which are the same
rules before injection.

`kindEntries` are the generated kind entries the template emitter reads. The pair decision is `isJoinPair`: a configuration built from the join analysis takes its pairs from `joins.pairs`, and a fixture that stubs the decision supplies `isJoinPair` directly.

### `packages/codegen/src/emitters/templates.ts::separatorTokenOf`

The separator token the walk classifies and stringifies: for a spaced
separator (`spacedSeparatorOf`) the token between the two whitespace
choices, and nothing for the gap choice of an unseparated repeat, so the
seam census and `emitListSlot` see exactly the separator the grammar wrote.

### `packages/codegen/src/emitters/templates.ts::stampStaticSpacing`

A template-emission dry run over the node map before the emitters
dispatch, so every `staticSeamBefore` stamp on the spaced rules is written
before any other emitter reads them; `emitAll` runs it right after it
builds the spaced rules, since the stamps land on those rules. It reads the
same kind entries as the emission it precedes, so the literal merge pairs
its seams are decided from are the catalog's.

### `packages/codegen/src/emitters/templates.ts::stringifyRule`

```text
/**
 * Statically render a rule to its fixed literal text — only meaningful for
 * a rule `isNonterminalRuleType` (dsl/rule-patterns.ts) classifies as
 * terminal: every reachable descendant is compile-time-known text,
 * so there's nothing to capture at read-time. Callers gate on that
 * classification (e.g. `separatorToString` below); this function mirrors
 * that predicate's recursion for the shapes actually reachable in a
 * `RenderRule` (GROUP survives wrapper-deletion; TOKEN is preserved
 * by the mechanism but excluded from `RenderRule`'s type — see
 * `RenderRule`'s doc comment — so it falls to `default` like any other
 * unreachable/nonterminal shape).
 */
```

### `packages/codegen/src/emitters/templates.ts::lookupSlot`

```text
/**
 * The slot a rule writes (`slotWrittenAt`) within the kind being emitted
 * (`ownerKind`). A rule with no id, or an id its owner registers no slot
 * for, has no slot here, and nothing recovers one by name.
 */
```

```text
// ---------------------------------------------------------------------------
// Slot emission helpers
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/templates.ts::separatorToString`

```text
/**
 * Project a rule's separator metadata onto a primitive `string`. The shared
 * `RuleBase.separator` is the nested `{value, trailing?, leading?}` fact;
 * the rendering layer only needs the primitive textual separator. Gates on
 * `isNonterminalRuleType` rather than a bare `StringRule` check —
 * ANY terminal-classified shape (a plain literal, a sequence of literals, a
 * group/variant wrapping one) has fixed, compile-time-known text and can be
 * embedded directly via `stringifyRule`. A genuinely nonterminal shape
 * (choice/repeat/symbol/pattern) has no fixed text — returns `undefined`
 * (NOT `stringifyRule`'s `''`) so the caller falls back to the slot's
 * per-value separator / `DEFAULT_JOIN_SEPARATOR` instead of silently
 * treating "unknown" as "empty" (the previous behavior: a choice-shaped
 * separator like `choice(',', ';')` would render with NO separator
 * character at all, since `''` short-circuits the `??` fallback chain in
 * `emitListSlot` just as effectively as a real value).
 * `isNonterminalRuleType` is typed over `Rule<'evaluate'>` but classifies
 * purely by `.type` + child shape — phase-agnostic in practice, the same
 * cast pattern the wrapper-deletion emitters use.
 */
```

### `packages/codegen/src/emitters/templates.ts::isNonterminalSeparatorRule`

Whether the rule's separator is itself a rule with more than one text (`isNonterminalRuleType`), such as typescript's `choice(',', ';')`. `separatorToString` answers `undefined` both for a rule without a separator and for one whose text is not fixed; this tells the two apart, so `emitListSlot` records no seam verdict for a list whose separator it can't know. The list view writes such a separator from the node's own.

### `packages/codegen/src/emitters/templates.ts::emitScalarSlot`

```text
/**
 * A scalar slot is a slot reference by its RAW (snake_case, singular) name
 * lowercased.
 */
```

### `packages/codegen/src/emitters/templates.ts::emitSlotReference`

```text
/**
 * Emit a slot reference from its registered back-pointer slot — the single
 * shared path for symbol, choice, and field-wrapped slots
 * (feedback_ruleid_backpointer). Identity and multiplicity come FROM THE SLOT
 * (its `storageName` is the render-struct field key), never re-derived per
 * call site from `rule.name` / `rule.fieldName`. The leaf `rule.multiplicity`
 * is honoured as a fallback for the case where wrapper push-down stamped the
 * leaf but slot derivation under-counted (the prior emitSymbol "Bug 5" path).
 */
```

#### body

```text
// See EmitCtx.emittedSlotNames' doc comment: multiple grammar-tree
// positions (possibly straddling a SEQ/CHOICE boundary) can resolve to
// this SAME merged slot — emit the reference only once per kind.
```

```text
A count slot (`resolveFieldStorageInfo` gives `count`) emits a repeat of its token's text over the slot, whether a field names it (linking makes it a reference to its token kind) or not (the STRING case routes its counted literal here).
```

### `packages/codegen/src/emitters/templates.ts::emitSymbol`

```text
/**
 * Derive the body for a symbol ref, driven by the leaf attributes set by
 * the enrich / push-down pass (fieldName, multiplicity, separator). In
 * RenderRule input the wrapper rule types (field / optional / repeat /
 * repeat1) are absent; their slot facts live here instead.
 *
 * Multiplicity mapping:
 *  - 'array' | 'nonEmptyArray' → the list slot reference (the view joins)
 *  - 'optional'               → the slot reference gated on its presence
 *  - undefined (required)     → the bare slot reference
 *
 * A hidden kind with fixed text renders that text; when the text is
 * nothing but whitespace it is a `tokenSeam` node instead, so the sink
 * coalesces it with the seams around it (`w.token_seam` never drops, unlike
 * `w.seam`) rather than writing it as literal text: a newline terminator
 * such as an automatic semicolon is absorbed by the newline gap after its
 * statement and outranked by a blank-line gap, rather than stacking a
 * second break on top of either. The depth arms' own stamped text
 * (`isDepthText`) is neither: it becomes the `indent`/`dedent` node itself,
 * the payload rule's job in `renderStatements`.
 */
```

### `packages/codegen/src/emitters/templates.ts::joinStaticSeam`

The one place a statically resolved seam becomes body nodes. Spaced: a
`space` node — the writer then sees a whitespace flank and has nothing to
decide — unless the boundary carries token seam nodes, which then stand in
for the space (their default arm is `space` there, so the bytes hold).
Glued: a gap that carries seam nodes (a declared site) gets only those, the
site's valid set being the gap's one seam. Glued with none: when the next
segment is an expression (a separate write at render time), a tight join
(`seam(TIGHT)`) right before it, so no seam space and no word-collision space
falls before the text that follows; a glued literal-to-literal seam gets the
same tight join between the two literals, which stay two writes: each
literal is its own fixed token, and a kind's edge write has to spell
exactly one of them. The join rides in the stream, so its position is the write
order regardless of how the printer orders its expression evaluation.

### `packages/codegen/src/emitters/templates.ts::pickConditionalKey`

```text
/**
 * Pick the slot whose presence gates a clause whose body writes slots.
 * RenderRule input holds no field wrappers: field metadata is the leaf's
 * `fieldName`. The rule's own field name comes first, then a sequence's
 * members (one that is always there before an optional one), then a choice's
 * arms, then the symbol's name.
 */
```

#### body

```text
// Field wrappers do not appear in RenderRule: check the leaf-level
// fieldName attribute (pushed down from FieldRule by the enrich /
// push-down pass).
```

#### body

```text
// A fieldName no actual slot carries cannot gate anything — its
// `| isPresent` is never true. This happens when an override fields
// an optional GROUP REF (`field('constraint', optional(_helper))`)
// whose splice stamps the name on the seq node while the slot takes
// its name from the field INSIDE the helper (infer_type: gate said
// `constraint`, slot is `type`). Fall through to the structural
// search so the gate lands on a real slot. An owner that is not a
// compound has no slot names to check, so the field name stands.
```

#### body

```text
// Transparent wrappers — recurse. FIELD/TOKEN/ALIAS are WrapperPhase-only
// (types/rule.ts) and never survive into RenderRule — flattenRules
// has already pushed their facts (fieldName / aliasedTo+aliasedToId) onto
// leaf attributes or unwrapped them to content, so those cases are
// unreachable here and are not switch arms.
```

#### body

```text
// A seq with a member that has a field name — use that field. Prefer a
// UNIT-MANDATORY member (no own optional/array stamp): the unit occurs
// exactly when that slot is present, so it is a sound `| isPresent`
// gate. An optional-within-unit member can be absent while the unit
// still renders (index_signature's `sign` before its mandatory
// `readonly` marker), so gating on it drops the unit's mandatory
// content; it survives only as the fallback when every keyed member is
// optional.
```

#### body

```text
// A choice whose branches carry field names — gate on the first branch
// that yields a key (mirrors the seq-member loop above). Without this,
// a group body of `choice([field('name', …), …])` falls through to the
// caller's `<rule>_optional1` fallback and gates on an unpopulated
// inlined-group slot instead of the populated field.
```

#### body

```text
// A symbol with a slot back-pointer — gate on its kind slot name.
```

A seam choice (`isSeamChoice`) is never a conditional key: it names a
whitespace site, not a slot, so an optional seq holding one gates on its
real slot.

### `packages/codegen/src/emitters/templates.ts::scanArmBody`

```text
/**
 * Scan an emitted arm body for `emitChoice`'s union-routed path — the body is
 * the single authority on what the arm references (name- or id-based
 * partitioning of the render-tree arm is unreliable across choice rebuilds).
 *
 * `key` — the arm's discriminating slot: the first slot reference at
 * gate-nesting depth 0 (an ungated reference is REQUIRED within the arm, so its
 * presence discriminates it — e.g. arrow_function's signature arm gates on
 * `parameters`, never on its leading OPTIONAL `type_parameters` block), else
 * the first gated reference.
 *
 * `needsGate` — whether the body has ANY depth-0 reference or literal
 * content (non-blank text, structural whitespace, the adjacency mark). A body that is entirely self-gated blocks (e.g.
 * range_pattern's `{% if left %}…{% endif %}{% if content %}…{% endif %}`
 * arm) must NOT get an outer gate: nothing in it can leak, and wrapping it
 * on one of its optional refs would suppress the other forms.
 */
```

### `packages/codegen/src/emitters/templates.ts::assertNoDuplicateSlots`

The complement of `assertSlotPreservation`: a kind's body may reference a
slot at most once on any one path. A seam node inside a choice's arms once
defeated the collapse of modifier-ordering arms into one gate per marker
and rendered `readonly` twice; this turns that class of defect into a
build error naming the kind and the slots.

### `packages/codegen/src/emitters/templates.ts::assertSlotPreservation`

```text
/**
 * Verify each declared slot for `node` appears at least once in `body`.
 * Throws on missing slots — the gate that ensures the emitter's structural
 * rewrite didn't drop a slot reference. This is a structural check, not a
 * byte-equivalence one: the emitter is free to lay the body out as it
 * likes, as long as every slot is referenced somewhere in it.
 *
 * A slot counts as referenced when `mentions` finds its `storageName`
 * (snake_case, what the emitter writes into the body) as a slot reference,
 * a gate test, or a whole word of literal text.
 *
 * Set SMTREE_SLOT_PRESERVATION=0 to bypass for survey / iteration mode.
 *
 * Skips terminal-only slots (all values are literal terminals with no
 * node-refs) — these are deterministic-value tokens emitted as literals, not
 * as named slot references (e.g. `opening`/`closing` enum-delimiter slots).
 */
```

A slot whose every value is a declared whitespace token that the body
writes as a token seam also counts as preserved
(`rendersAsDeclaredTokenSeam`): the seam writes the slot's only possible
text, so there is nothing to reference.

### `packages/codegen/src/emitters/templates.ts::rendersAsDeclaredTokenSeam`

Whether a slot value is a kind declared in the grammar's `visibleExternals`
(the catalog `visibleExternal` stamp), is a fixed-text leaf, and the body
writes its text as a token seam (`writesTokenSeam`). python `suite_empty`'s
`_newline` slot is the case: the body writes the newline behind the token
mark instead of referencing the slot.

#### body

```text
// Skip terminal-only slots — values are all literals (no node-refs).
// The template emits their literal text, not a slot-name reference.
```

#### body

```text
// Unnamed slots ARE checked: a REQUIRED positional slot whose
// name and kinds never appear in the body is a dropped choice arm, and
// must fail loudly at emit. The former blanket `isUnnamed` skip cited
// `_semicolon`-style literal slots (terminal-only → still skipped
// above), and hidden-helper choice arms (cross-arm relaxed to optional
// → still skipped below); both documented false-positive classes
// remain covered by the structural skips.
// A slot whose values are all terminals (link-synthesized operator
// literals, such as typescript's `binary_expression.operator`) has
// `kindsOf(slot).length === 0` and is skipped by the check directly
// above: a compiler decision never keys on rule/slot provenance.
// Skip slots where no value is required (all are optional/array). These
// arise from `mergeChoiceArmSlots` cross-arm relaxation: a slot present
// in only some choice arms gets its values' multiplicities relaxed from
// 'single' → 'optional'. Such slots may legitimately not appear in the
// emitted body when the emitter takes the other arm. Checking them would
// produce false positives for mutually exclusive choice alternatives.
// Note: this also skips genuinely-declared optional slots, but those
// are less likely to be completely dropped (the gate prioritizes catching
// missing required slots over missing optional-slot guards).
```

#### body

```text
// Skip slots where every referenced kind already appears in the body
// under its own name. This handles the `isSyntheticFieldWrapper` case:
// when flatten on `field('constraint', optional(seq('extends',
// field('type', _type))))` produces a slot named 'constraint' with a
// single node-ref value of kind 'type', but the body correctly emits
// `{% if type | isPresent %}...{{ type }}...` — the inner 'type' field
// is rendered directly without naming the outer 'constraint' slot.
// This is a legitimate inlining pattern where the outer container slot
// delegates rendering entirely to its inner named slot.
```

#### body

```text
// Skip unnamed slots whose every referenced kind is HIDDEN (leading
// underscore): hidden refs are inline-expanded per the per-ref inline
// convention (inline = hidden && !aliased), so the body contains their
// EXPANSION, never their name — a textual check cannot see them (e.g.
// python dictionary_comprehension's `_comprehension_clauses` slot,
// rendered as `{{ for_in_clause }} {{ content | join(" ") }}`). Named
// slots never take this path — a fielded ref emits by field name even
// when hidden.
```

#### body

```text
// Use storageName (raw snake_case grammar field name) — this is what
// the emitter writes into templates, matching `rule.fieldName.toLowerCase()`.
```

#### body

```text
// Include slot details for debugging
```

### `packages/codegen/src/emitters/templates.ts::runTemplateEmitter`

```text
/**
 * Run TemplateEmitter over an entire NodeMap. Convenience wrapper around
 * the per-modelType dispatch in emit.ts so test fixtures and diagnostic
 * tools don't have to duplicate the loop.
 *
 * Dispatches each node by its modelType, calling the appropriate per-type
 * emitter method (emitLeaf, emitBranch, emitGroup), and
 * applies the skip-emit gate via classifyTemplateEmission.
 *
 * @param config Grammar, NodeMap, and optional grammar SHA
 * @returns EmittedTemplates with bodies keyed by kind
 */
```

#### body

```text
// Skip-emit gate: if this node doesn't need a template, skip entirely
```

#### body

```text
// Dispatch by modelType — mirrors production emit.ts:183-218
```

#### body

```text
// These modelTypes don't emit templates; classifyTemplateEmission
// should have already skipped them, so this is a safety fallback.
```

#### body

```text
// 'list' shares 'branch's template emission —
// see isSlotBearingCompound's doc comment (shared.ts).
```

### `packages/codegen/src/emitters/test.ts::testTypeDiscriminant`

```text
/**
 * Returns the expected-value expression for a `toBe($type)` assertion.
 *
 * @remarks
 * When kindEntries is present (KindID pipeline), emits `TSKindId.X`. When
 * absent (legacy / unit-test path), falls back to `'<kind>'` string literal.
 *
 * @param kind - The grammar kind string.
 * @param kindEntries - Collected kind-enum entries, or `undefined` for fallback.
 * @param nodeMap - The assembled node map.
 * @returns Expression string suitable for `expect(node.$type).toBe(<expr>)`.
 */
```

### `packages/codegen/src/emitters/test.ts::branchBlocks`

The blocks of a kind built from its parts. A kind `testConstructsWithChildren` accepts takes its child as an argument (`childrenBlocks`); every other takes a config object. One entry point, so the dispatch loop in `nodeTestsEmitInput` doesn't know the two shapes.

### `packages/codegen/src/emitters/test.ts::subFactoryBlocks`

One generated test per wired sub-factory, driven by `collectPolymorphWires` — the same derivation the overlay emits from, so tests exist exactly for wires that exist. Call arguments come from the dummy machinery, following the wire shapes (positional seat, residual config, merged config, seated tuple; list children lead with an options object when their surface takes one). `expectTestFailures["<kind>.<name>"]` skips a case and loosens its call target so a pinned, unwired name never type-errors. Alias wires get a form case each — the hoisted call with the child's bare-call arguments, asserting the child's discriminant (the form is its own node kind, not the parent's) — skipped when the dummy machinery cannot produce arguments for the child. A keyword or punctuation child is built as its kind-id value, not a node (as `keywordBlocks` asserts for the kind itself), so its form case asserts the returned value is that kind id.

A case whose seated slot is a list owner's list slot asserts the slot reads back non-empty items, not a node: the accessor of that slot hoists the list away, so there is no child node whose discriminant could be checked.

A kind's tests are addressed through its public spelling (`subFactoryBase`): its flat `ir` key when it is bundled (sub-factories are callable), or its flattened-parent route (`variantRoutePaths`) called through `.coerce`, the loose flavor that accepts the prebuilt nodes the dummy machinery passes. A kind with neither has no public path, and no sub-factory tests are emitted for it.

#### body

```text
// A registered slot other than this arm's own key has no home in the
// sub-factory's call arguments — some composer shapes (e.g. a bare
// rest-args forward to the child) can't structurally accept a trailing
// options argument at all. `.$with.<key>(...)` rebuilds through the
// same options closure regardless of composer shape, so it is the one
// mechanism that works uniformly here.
```

#### body

```text
// The alias constructs `child` (a wrapper kind of its own, e.g.
// class_body_member), not `node` — its required registered slots are
// its own, unrelated to `node`'s.
```

### `packages/codegen/src/emitters/test.ts::subFactoryBase`

The spelling generated sub-factory tests address a kind by, with the call
flavor that spelling needs: the flat `ir` key (callable) for a bundled kind,
the flattened-parent route plus `.coerce` for a variant reached only through
its parent, or `undefined` when the kind has no public path.

### `packages/codegen/src/emitters/test.ts::separatedListBlocks`

A list kind's builder takes its items as rest arguments, so the test spreads an array of `storage.minimum` items, at least one. One item's value comes from `dummyValueForField` and not `dummyValue`, whose keyword-presence shortcut answers for the whole slot with a scalar. The items satisfy a non-empty list, so the render is always asserted non-empty.

### `packages/codegen/src/emitters/test.ts::subFactoryChildrenArgs`

The child arguments a sub-factory test passes when the child is built from
its children: a stub for the sole slot's first kind, one element even when
the slot's repeat may be empty, so the built parent renders non-empty text.
### `packages/codegen/src/emitters/test.ts::pickSampleForPattern`

```text
/**
 * Pick a sample string that satisfies a tree-sitter leaf pattern.
 * Tries a handful of common shapes, returning the first that matches
 * (anchored full-string). When `pattern` is undefined the leaf accepts
 * arbitrary text and `'test'` is fine. Returns `null` when no
 * candidate matches and the test should be skipped.
 */
```

#### body

```text
// Common candidates ordered loosely from "most likely to match
// an identifier-ish leaf" to "specific token shapes".
```

### `packages/codegen/src/emitters/test.ts::resolveConcreteKind`

The chooser also takes `onPath`: the kinds already on the stub being built (the sole slot's owner, and every compound above the current field). A non-leaf candidate off that path wins over one on it. A stub stamped with the owner's own kind is node data of the target kind, which the coercer's identity rule hands back unbuilt, so the placeholder would never render. A self-recursive arm is chosen only when every non-leaf candidate is on the path and no enum leaf exists.

Among the off-path candidates the first whose stub closes (`stubCloses`) wins, so a slot whose first arm leads back into the path (python `case_pattern`'s `case_as_pattern`, which requires a `case_pattern`) takes a later arm that terminates (the `_simple_pattern` envelope). A surface-hidden kind is a candidate only when it still gets a factory (`classifyFactoryEmission`): an envelope over aliased hidden storage is a node in the tree.

```text
/**
 * Resolve a slot's candidate kind names to the first one reachable that has
 * a plain leaf/keyword/enum/token shape (safe as a `$text`-only stub),
 * expanding supertypes recursively. Falls back to the first concrete
 * candidate (leaf or not) when no leaf-shaped descendant exists anywhere in
 * `candidates`.
 *
 * @remarks
 * PR (gen-tests-native-backend): this used to fall back to a
 * grammar-global "safe leaf" (`identifier`) whenever no leaf was found
 * among a *single* starting kind's supertype expansion. That is unsound:
 * `identifier` is frequently not a member of the target field's node
 * slot at all (e.g. a `MatchPatternNode` field, or a
 * `UnaryExpressionOperatorEnum` field), so native's strict node
 * `FromNapiValue` rejects it ("unknown kind id 1 in ..."). The native JS
 * render engine tolerated this because it does not validate structural/enum
 * conformance — only the native node layer does — so the bug was
 * invisible under `SMTREE_BACKEND=js`.
 *
 * The fix: only resolve *within* the field's own candidate kinds (plus
 * their supertype expansions), never substitute an unrelated kind from
 * elsewhere in the grammar. When every candidate is itself a branch
 * requiring nested structure, the caller ({@link buildDummyStub}) descends
 * into it recursively instead of stubbing it as a flat leaf.
 *
 * @param candidates - Kind names offered by the field (a supertype expands
 *   to multiple; a concrete kind is a single-element list).
 * @param nodeMap - Assembled node map for supertype/kind lookup.
 * @param kindEntries - Parser-symbol catalog; when provided, skips kinds
 *   that lack a parser symbol.
 * @returns A concrete kind name — prefers a leaf-shaped one, else the first
 *   concrete candidate found, else the first raw candidate.
 */
```

#### body

```text
// Supertypes: expand to subtypes.
```

#### body

```text
// TSGrammar-only: skip when kindEntries present and this kind has no parser symbol.
```

#### body

```text
// Prefer text-only-compatible kinds — safe as `$text`-only stubs.
```

#### body

```text
// No leaf-shaped candidate anywhere in the field's own kind set: use the
// first concrete (branch-shaped) candidate — the caller will recurse
// into it — or fall back to the raw input when nothing resolved at all
// (e.g. an entirely TSGrammar-only candidate set).
```

### `packages/codegen/src/emitters/test.ts::stubCloses`

Whether a dummy stub of `kind` can be built without re-entering `blocked` (the kinds on the stub's path) within `budget` levels: a supertype when some subtype closes, a leaf always, a compound or list when every required slot needs no stub or has a candidate that closes one level down with `kind` added to the path.

### `packages/codegen/src/emitters/test.ts::stubKindsOf`

The kinds a field's dummy must build a stub from: none when `dummyValueForField` fills it without one (a pattern sample, a text enum, a boolean or a kind enum), otherwise its `slotKindNames`. `dummyValueForField` and `stubCloses` both read it.

### `packages/codegen/src/emitters/test.ts::dummyValueForField`

```text
/**
 * Build a dummy expression for a single dummy value of the given field, for
 * use inside a larger stub literal (config-object value or array element).
 *
 * @remarks
 * Dispatches on the field's actual storage classification
 * ({@link resolveFieldStorageInfo}) before falling back to node-ref
 * resolution:
 *  - `boolean` / `kindEnum` fields are terminal *text* fields at
 *    the factory Config surface (coerced by the slot's function et al.)
 *    — the dummy is the bare literal text, never a `{ $type, $text }` stub.
 *  - Node-ref fields resolve to a concrete kind within the field's own
 *    candidate set ({@link resolveConcreteKind}) and, when that kind is
 *    branch-shaped, recurse via {@link buildDummyStub} to satisfy its own
 *    required fields instead of emitting an under-structured leaf stub.
 */
```

#### body

```text
// `boolean` / `kindEnum` bare-literal shortcuts are only valid
// at depth 0 (the top-level Config object passed to `ir.<kind>(...)`) —
// the FACTORY's `coerceBooleanKeywordStorage` /
// slot-function calls are what turn those literals into the
// numeric/node shape the native wire expects. At depth > 0 we are
// splicing a RAW object literal directly (see {@link buildDummyStub}) —
// there is no factory call to do that coercion, so a bare string/`0`
// reaches native's `AnyNode::from_napi_value` as-is and is rejected
// ("expected u16 kind_id or object with $type"). Emit the pre-coerced
// numeric discriminant instead in that position.
```

### `packages/codegen/src/emitters/node-common.ts::acceptedNodeKinds`

```text
/**
 * @param parseAliases - Optional per-slot `parseKind -> storageKind` pairs
 *   (see `aliasTargetToSourceMapOf`, node-map.ts) for the specific slot
 *   `kind` was drawn from. Covers the VISIBLE-to-visible alias case a
 *   reference site canonicalizes to its storage/source kind (e.g.
 *   `alias($.identifier, $.type_identifier)` used inline at a CHOICE
 *   member — the value's `node` resolves to `identifier`, but its
 *   `parseKind` — the wire `$type` tree-sitter actually stamps — is
 *   `type_identifier`). The fact is carried per value (on
 *   `NodeOrTerminal.parseKind`), so it is recovered from the slot that
 *   actually saw the alias. Any entry whose source equals `kind` adds
 *   its target id too.
 */
```

### `packages/codegen/src/emitters/types.ts::collectNodesByCategory`

```text
/**
 * Partition all nodes in the NodeMap into the five categories used by the
 * type emitter.
 *
 * @remarks
 * Groups that act as standalone inlined hidden rules (e.g. python's
 * `_key_value_pattern`) need an interface emitted so field/child content-type
 * unions referencing their `typeName` resolve. Polymorph form groups are
 * skipped here — their parent polymorph emits the form interface inline.
 *
 * @param nodeMap - The fully assembled node map for this grammar.
 * @returns An object with five categorised collections.
 */
```

A supertype copy (`node-map.ts::isSupertypeCopy`) falls in no category, so no type is declared for it. A fixed-text copy (`node-map.ts::isNamelessCopy`) is no leaf kind either; its text stays in the token texts, keyed by its bare id. An authored supertype's subtypes pass through `shared.ts::subtypesThroughCopies`, so one that lists a copy lists the copy's members in its place.

#### body

```text
// 'list' shares 'branch's type-interface emission — see
// isSlotBearingCompound's doc comment, shared.ts.
```

#### body

```text
// Standalone group — treat like a branch for type emission.
```

#### body

```text
// Excluded from every category here on purpose: token nodes
// are structural-only with no emitted interface, and multi
// is a synthetic alternation — neither carries an integer
// TSKindId or appears in the type emitter's output.
```

### `packages/codegen/src/emitters/types.ts::collectAllKinds`

```text
/**
 * Return the canonical list of kinds that get a TSKindId integer-enum
 * entry — struct kinds (branch / container / polymorph / standalone
 * group) and leaf kinds (leaf / keyword / enum). This is the single
 * source of truth used by:
 *
 *   - this file's own `kindEntries = collectKindEntries(allKinds, ...)`
 *   - the `is.ts` emitter's runtime `_kindIdByKind` map
 *
 * Both consumers MUST receive the same list — drift means a guard or
 * lookup references a TSKindId member that the integer enum never
 * received, breaking the generated package's type-check.
 */
```

### `packages/codegen/src/emitters/types.ts::kindsEmitInput`

The emit input of the grammar's `kinds.ts` (`inputs/kinds.ts::KindsEmitInput`, written by `pinned/kinds.ts::emitKinds`): the runtime kind-id enum `TSKindId` alone, frozen, so a module that needs kind ids at run time (the guards, the descriptor) imports a few kilobytes rather than the types module. The `ERROR` kind's member (`TSKindId.Error`) is followed by a `satisfies typeof ERROR_KIND_ID` check, so a grammar whose `TSKindId` holds another value fails its own type-check; `kind_ids.rs`'s const assert is the Rust side of the same check. `types.ts` imports the enum from it and re-exports it, so `TSKindId` has one declaration, and every generated module that reads kind ids at run time imports this module. A nameless entry (`kind-discriminant.ts::KindEnumEntry`) gets no member. `emitKindIdEnumAndLookups` leaves out only the rows no node carries (`kind-discriminant.ts::isHiddenCopyEntry`): a nameless copy a parse carries keeps its `KIND_NAMES` and `KIND_DISPLAY_NAMES` rows, and `kindIdFromName` returns its bare id, which its return type names beside `TSKindId`.

### `packages/codegen/src/emitters/inputs/kinds.ts::KindMemberInput`

One member of `TSKindId`: its name and its id.

### `packages/codegen/src/emitters/inputs/kinds.ts::KindsEmitInput`

What `src/kinds.ts` says: the members of `TSKindId` in catalog order, and the name of the `ERROR` member that the module checks against `ERROR_KIND_ID`. Nothing else in the module depends on the grammar.

### `packages/codegen/src/emitters/pinned/kinds.ts::emitKinds`

Builds `src/kinds.ts` through the pinned builders: the type import of `ERROR_KIND_ID`, the exported enum, `Object.freeze(TSKindId)` and the `void (TSKindId.<error> satisfies typeof ERROR_KIND_ID)` check. An input with no member builds an empty enum.
### `packages/codegen/src/emitters/types.ts::emitKindIdEnumAndLookups`

```text
/**
 * Emit the kind-id lookup helpers of types.ts.
 *
 * @remarks
 * The generator stays name-first: the lookup helpers are still emitted
 * from kind names, but the runtime discriminant surface is numeric so
 * data/node interfaces can carry `TSKindId.*` instead of string
 * literals; the enum itself is `emitKindsModule`'s.
 */
```

#### body

```text
// Always the canonical catalog key (`entry.kind`), never
// `entry.symbolName`. KIND_NAMES id->name lookups feed the
// generated runtime's canonical-name projections (`wrapNode`'s
// name materialization and wrap-kind filtering, `kindIdFromName`
// round-trips, the engine/boundary kind views — packages/*/src/),
// which are keyed by the catalog's canonical (possibly hidden,
// `_`-prefixed) name — NOT by the raw C-parser display label
// `ts_symbol_names[]` happens to carry. Substituting a symbolName
// here (e.g. `_template_chars`'s `string_fragment`, or `_patterns`'s
// `pattern_group`) breaks those lookups silently: the node falls
// through to the unknown-kind fallback and comes back unwrapped,
// with no error thrown. This holds even for entries whose
// symbolName was preserved across a `joinIdNames` alias-id
// collision — the wire `$type` is the grammar-symbol id, so a
// visible-aliased node arrives under its canonical kind's id (or
// the parseId row below) and resolves through this same map.
//
// Two OTHER consumers prefer the C-parser display label instead
// (`entry.symbolName`) and must NOT read this map — see
// `KIND_DISPLAY_NAMES` below, which serves them:
//  - The validator's read/WASM node bridge
//    (`findWrappedNode` / `wrappedNodesOfKind`,
//    packages/tools/src/validate/common.ts): it matches a native
//    numeric `$type` against a WASM-parsed tree's raw string
//    `.type` field, which tree-sitter itself populates from
//    `ts_symbol_names[]` — the display label, not the catalog key.
//    Using this (canonical-keyed) map there silently breaks that
//    match for every hidden kind whose display label differs from
//    its catalog key (`_newline` vs `"newline"`, etc.), which
//    surfaces as native/WASM node-lookup misses across
//    `from.ts`/`read-render-parse.ts`/`factory-storage.ts` —
//    confirmed empirically: reusing this map there dropped
//    python's `from` validator from 102/120 to 97/120 with zero
//    new *reported* errors, because the failure mode is a silent
//    `continue` (`nativeCoords === null`), not a thrown error.
```

#### body

```text
// parseId row: a kind whose only visible identity is an alias
// occurrence carries the alias's OWN runtime symbol id (e.g.
// `_simple_statements` storage id 110, `alias_sym_simple_statements`
// 295) — runtime `$type` arrives as the PARSE id, so it must resolve
// to the same canonical catalog key for wrapNode dispatch.
```

#### body

```text
// Prefers the parser's own display name (`entry.symbolName`) over
// the raw catalog key for every entry that carries one, anonymous
// tokens included — matching `kind_name_from_id`
// (kind-id-rust.ts) and `buildKindIdByKind` (render-module.ts),
// the other two consumers of this same parser-display fact. A
// per-row anon guard here would make KIND_DISPLAY_NAMES disagree
// with those two on the display name for the same kind id.
```

#### body

```text
// parseId row — same rationale as KIND_NAMES above; the WASM
// bridge matches native numeric `$type` (the parse id at aliased
// positions) against tree-sitter's display label.
```

#### body

```text
// Catalog-key cases (e.g. `"as_pattern"`, `"plus"`).
```

#### body

```text
// Symbol-value cases: resolve display names (e.g. `"+"` → Plus,
// `"is not"` → IsNot) so callers can pass the literal text.
// Only emitted when symbolName doesn't collide with an existing
// catalog key — prevents the python `_as_pattern` symbolName
// `"as_pattern"` shadowing the real `as_pattern` entry.
```

`TSKindId` is frozen right after its declaration.

### `packages/codegen/src/emitters/types.ts::emitLeafTerminalAliases`

```text
/**
 * Emit one type alias per leaf kind, skipping those that are completely
 * unreferenced. A kind whose storage is its id aliases the id itself — a
 * keyword as `export type EmptyStatement = TSKindId.EmptyStatement`, an
 * enum-of-literals as its member-id union (`enumMemberDiscriminant`:
 * `export type BooleanLiteral = TSKindId.True | TSKindId.False`) — so slot
 * types keep naming the kind while the value stored is the id. Hidden or
 * visible makes no difference: every referenced kind has a type. Pattern
 * kinds alias `Terminal<kind, string>`, the one shared leaf-node shape
 * from `@semmetree/types`.
 *
 * A line continuation kind (`continuationTriviaKinds`) aliases
 * `Terminal<kind, string> & TriviaFlanks`: read as a trivia item, it carries
 * the in-line runs beside it as `$before`/`$after`, exactly as an
 * `ErrorNode` does.
 *
 * A terminal is skipped when ALL of the following are true:
 * - It has no factory binding (`rawFactoryName` is absent) — downstream
 *   `factories.ts` would not import the type.
 * - It does not appear in any structural field/child content union.
 * - It is not listed as a supertype member.
 * Truly orphaned terminals (hidden tokens that survived link with no factory
 * and no references) are dropped to avoid dead exports.
 *
 * @param lines - Output line buffer to append to.
 * @param leafKinds - Ordered list of leaf kind strings.
 * @param nodeMap - The assembled node map.
 * @param generatedTypes - Mutable set tracking type names already emitted;
 *   updated in place as new aliases are added.
 */
```

```text
// ---------------------------------------------------------------------------
// Leaf terminal alias emission
// ---------------------------------------------------------------------------
```

#### body

```text
// Drop truly-unreferenced terminal aliases.
```

#### body

```text
// Drop hidden single-literal `_kw_*` helper kinds: field types
// inline their literal via `resolveHiddenKeywordLeaf`, so no
// consumer needs the `KwXxx` / `KwXxxTree` stub any more. Keeping
// them would be dead exports — `fieldTypeComponents` resolves the
// reference to a literal string at emit time, so no generated
// code mentions `KwAsync` / `KwMove` / `KwOperator` anywhere.
```

### `packages/codegen/src/emitters/types.ts::emitSupertypeUnionDeclarations`

```text
/**
 * Emit `export type <TypeName> = | A | B | …` union declarations for every
 * supertype.
 *
 * @remarks
 * Unions must be emitted under the `AssembledNode`'s `typeName` (e.g.
 * `HiddenFExpression` for `_f_expression`), matching what `fieldTypeExpr`
 * references in the structural interfaces above. Using a local
 * `toPascal(kind.replace(/^_/, ''))` would produce `FExpression`, leaving
 * field references dangling.
 *
 * @param lines - Output line buffer to append to.
 * @param supertypes - List of supertype descriptors (kind + subtypes array).
 * @param nodeMap - The assembled node map.
 * @param generatedTypes - Mutable set of emitted type names; updated in place.
 * @throws {Error} If a supertype has zero subtypes or a subtype is absent from the map.
 *
 * A member is written when its type exists: an interface emitted above, or
 * a token, whose kind-id alias `collectAndEmitTokenTypeAliases` writes
 * next (membership in a supertype references it). A supertype of nothing
 * but tokens — python's `_layout`, whose members are all fixed-text
 * externals — is therefore a union of kind ids, the same union `options.ts`
 * types its whitespace sites with.
 */
```

```text
// ---------------------------------------------------------------------------
// Supertype union emission
// ---------------------------------------------------------------------------
```

#### body

```text
// Pre-register every union's own type name: a supertype can be a MEMBER
// of another supertype (python's `expression` includes
// `primary_expression`), and the membership filter below must not
// depend on this loop's emission order — TS type aliases have no
// ordering constraint, but `generatedTypes` is populated as we go, so
// an early union would silently drop a later union's name.
```

#### body

```text
// Canonical-hidden fallback (Option Y): an alias-target subtype's
// node lives under the pre-promotion hidden name (`_<sub>`) when
// no visible node was minted for the target — e.g. rust's
// `alias('$', $.token_tree_punctuation)` arm names the parse kind,
// whose only NodeMap entry is the hidden `_token_tree_punctuation`
// rule. Same fallback buildDummyStub (test.ts) and
// validateTemplateCoverage use.
```

#### body

```text
// No supertype Config/Loose unions: consumers reach supertype Config via `T.Supertype` and map it
// through generic helpers rather than a flat alias.
```

### `packages/codegen/src/emitters/types.ts::EmittedSupertype`

A supertype union `emitSupertypeUnionDeclarations` wrote: its kind and its
type name.

### `packages/codegen/src/emitters/types.ts::supertypeTypeName`

The type name a supertype's union is declared under: the node's own
`typeName`, else the Pascal-cased kind without its leading underscore.

### `packages/codegen/src/emitters/types.ts::emitSupertypeNamespaces`

Besides the `Kind` alias, each declared supertype's namespace carries `Bound` and `Parsed`, the unions over its members, both derived through `SupertypeSurface` from the id-keyed maps. Only a supertype the model declares gets them; a hidden choice the grammar does not declare as a supertype gets no public surface.

`export namespace X { Kind }` for every emitted supertype, so a
supertype has the same kind of home a struct kind has. It merges with the
union alias of the same name.

### `packages/codegen/src/emitters/types.ts::emitOptionsHints`

`OptionsHintMap` and one `export namespace X { export interface Hints {
readonly __optionsHint__?: … } }` per kind root of the trie (`HintRoot`),
keyed by the root's own key: struct kinds, supertypes and enum leaves alike,
each namespace merging with the kind's interface or alias. A kind root that
finds no declared type to carry its hint fails at codegen instead of
dropping out of `Options` while the Rust trie still accepts it. The hint lives in the namespace, not on the node
interface, because a member on the node interfaces is re-examined by every
derived surface (`Built`, `Loose`, the namespace map) and cost about
30k instantiations on the typescript grammar however its type was spelled;
in the namespace it costs nothing until `Options` is read. Kinds that share
a display share a root; the one that owns its display (`ownsItsDisplay`) is
kept, and any other pair fails at codegen.

### `packages/codegen/src/emitters/types.ts::collectAndEmitTokenTypeAliases`

```text
/**
 * Collect all token type names that are actually referenced in field/child
 * content-type lists of structured nodes, then emit their type declarations.
 *
 * @remarks
 * Only tokens that ARE actually referenced in field/child content-type lists
 * of structured nodes get stubs. Pure punctuation delimiters (e.g. `...`,
 * `;`, `->`) never appear as typed union members — they're surfaced only as
 * `named: false` anonymous children and would produce unreferenced dead
 * exports if emitted.
 *
 * A token's storage is its id, so the stub is `export type X = TSKindId.X`.
 *
 * @param lines - Output line buffer to append to.
 * @param nodeMap - The assembled node map.
 * @param generatedTypes - Mutable set of emitted type names; updated in place.
 */
```

```text
// ---------------------------------------------------------------------------
// Token type alias collection and emission
// ---------------------------------------------------------------------------
```

#### body

```text
// Reuse the shared referenced-kind walk, then filter to tokens. Previously
// this emitter had its own inline walker doing the same traversal as
// `referencedKinds` — one walk, one set, then the token-specific filter.
```

#### body

```text
// Same hidden-inline skip as emitLeafTerminalAliases — field
// references resolve directly to the literal string.
```

### `packages/codegen/src/emitters/types.ts::assertNoCamelCaseCollisions`

```text
/**
 * Assert that no two structural kinds in the grammar camelCase to the same
 * identifier.
 *
 * @remarks
 * Two snake_case kinds that collapse to the same camelCase identifier would
 * shadow each other under the `is.*` guards and namespace sugar forms. This
 * function errors at emit time rather than generating broken output.
 *
 * @param nodeKinds - Ordered list of structural kind strings to check.
 * @throws {Error} If two kinds map to the same camelCase identifier.
 */
```

```text
// ---------------------------------------------------------------------------
// camelCase collision guard
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/types.ts::coercerRowArgs`

```text
/** The trailing `NodeNs` arguments a kind's namespace row carries when the
 *  kind has a from() coercer, or `undefined` when it has none
 *  (`classifyFromEmission`). `bare` is the storage name (the `FieldsOf`
 *  key) of the slot `fromBareInput` says the coercer takes bare — a
 *  wrapper's sole slot, a list's element slot — as a string literal, or
 *  `undefined` (emitted as `never`) when the coercer takes only the kind or
 *  a config bag. `kind` is the grammar name, the `kind` tag a multi-kind
 *  slot's config bag carries: the runtime dispatches such a bag through the
 *  from map, keyed by grammar name, so only a kind with a coercer gets a
 *  name on its row. Only literals cross into the row; `@semmetree/types` widens
 *  the bare slot inside its depth-guarded recursion (`BareLoose` /
 *  `BareArm`) — spelling the widened type at the row, or indexing the
 *  kind's `LooseArgs` tuple for it, resolves eagerly and re-enters the row
 *  when the slot's union reaches the kind itself (TS2310 / TS4110). */
```

`held` is the slot a holder reaches through the kind, the row's `HeldBare`: the same as `bare`, or the content slot of a kind whose own coercer takes nothing bare (`heldContentSlot`). It is `undefined`, so `HeldBare` is `never`, for a kind a holder takes only as itself: one whose fold carries a fixed word, and an affixed leaf (`isAffixedLeaf`). A bare string at a slot never resolves to an affixed kind, even as the slot's only candidate, so a slot's type admits a string only through an unaffixed candidate. The kind's own `Loose` still takes its content, through `Bare`.

#### token interior

```text
The bare slot of a coercer row is the direct slot, or the content slot of a lexed kind.
```

### `packages/codegen/src/emitters/types.ts::emitNamespaceInterfaceLine`

The row ends with the kind's `.Parsed` and its empty form (`never` when the kind cannot be empty), which is what lets the namespace-map lookup admit an empty form where a kind is asked for.

A kind with a construction surface narrows `BuildArgs` and `LooseArgs` (typed `readonly unknown[]` on the base) as members of its namespace interface's body. A type argument is resolved together with the base type, and a row whose elements reach back to the kind (a statement block's statements include statement blocks; a wrapper forwards to the block's rows) would need that base while it is still being resolved. A member is resolved only when it is read.

```text
/**
 * Emit one `export interface <TypeName>Ns extends NodeNs<…>` row: an empty
 * body for a kind with no factory, else a body declaring the kind's
 * `BuildArgs` and `LooseArgs` members.
 *
 * @remarks
 * Threads `NamespaceMap` through `NodeNs` so that `Loose` can short-circuit
 * multi-branch union recursions to `NamespaceMap[K]['Loose']` lookups
 * instead of re-projecting per arm. When the kind has a factory, the row
 * also carries the kind's {@link BuiltTypeSurface}: the built type, its
 * parsed form and its empty form as trailing `NodeNs` arguments, and the
 * build-args and loose-args tuples as members: this file is where `<Kind>.Bound` is DEFINED, and
 * `raw.ts` only annotates its builders with that name. The surface text is
 * written against `T.`, which is why `types.ts` imports itself as `T`
 * (type-only): the same text serves both files without a rewrite.
 *
 * @param lines - Output line buffer to append to.
 * @param typeName - The `TypeName` portion of the interface name.
 * @param surface - The construction surface, or `undefined` for a kind with
 *   no factory (the row then has no `Built` / args members beyond the
 *   `NodeNs` base's `readonly unknown[]`).
 * @param coercer - The row's trailing `Bare` / `Kind` arguments from
 *   {@link coercerRowArgs}, or `undefined` when the kind has no from()
 *   coercer (the row then ends at `LooseArgs`). A coercer with no surface is
 *   a contradiction (a coercer implies a factory), so that combination
 *   throws.
 */
```

```text
// ---------------------------------------------------------------------------
// Per-kind namespace interface line emission
// ---------------------------------------------------------------------------
```

#### body

```text
// A kind with an emitted factory pins `Fluent` to the factory's own
// `<TypeName>Built` alias — the exact return type, never a re-derived
// generic. Factory-less kinds keep NodeNs' default Fluent projection.
//
// `BuildArgs` / `LooseArgs` follow the same rule for the ARITY fact. They
// sit AFTER `Built` positionally, and the only kinds declaring one without
// the other are leaves — which have no data interface, so no Ns line at
// all. Fail loudly rather than emit a line whose type arguments have
// silently shifted.
```

### `packages/codegen/src/emitters/types.ts::_fieldTypeParts`

```text
/**
 * Expand a field's content types into the identifier parts that
 * would form its type union. Used by both the dedup pre-pass and
 * the emission pass. Literal-value enums and empty unions return
 * `[]` — they don't get aliased because they don't produce a
 * multi-type union.
 */
```

### `packages/codegen/src/emitters/types.ts::slotTypeParts`

A slot's type parts, one per distinct component in the order `fieldTypeComponents` walks them, before and after fold narrowing (`narrowedParts`). A node kind is written by `nodeTypeText`, a kind with no node by its type name, registered in `missingKindTypes`, and a literal by `literalPart`. The read and the hints write their slot types from this one walk: `fieldTypeExpr` spells a literal as its text, `mixedEnumStorageTypeExpr` as its kind id, and `fieldInputHintTypeExpr` leaves literals and missing kinds out, since its `KindEnum` takes them. So an input hint names the fold member its read gives (rust's `ScopedUseList` path takes `ScopedIdentifier`, not the whole `QualifiedIdentifier` fold).

### `packages/codegen/src/emitters/types.ts::LiteralComponent`

The literal component of a slot's type, as `fieldTypeComponents` gives it: its text and the kind id it resolves to, if any.

### `packages/codegen/src/emitters/types.ts::namespaceSugarOf`

```text
/**
 * Emit the namespace sugar block for one structured kind — the
 * declaration-merged `namespace <TypeName> { Config; Fluent; Loose; Kind; }`
 * block, plus per-form sub-namespaces when refine() registered
 * forms for this kind. Keyword kinds get the same merge under the same
 * convention (bare name = the built type, here the id alias) with the
 * full member set read off their `KeywordNs` row (`Config` / `LooseConfig`
 * are `never`, `Built` is the id, the arg tuples are empty); the row's
 * `NamespaceMap` entry is also what lets `WidenValue` widen a bare id slot
 * member to `id | text`. Constructible
 * pattern / enum leaves get the full member set through a `LeafNs` row
 * (`Config` = the text the factory takes, `Loose` = node | text, `Fluent`
 * = the factory's return type); the row joins `NamespaceMap` only when
 * the kind has a parser id (an enum whose members carry the ids has
 * none), so the namespace reads its members off the row directly rather
 * than through the `*For<K>` projections.
 *
 * For refined kinds:
 *   - Each form gets its own sub-namespace `<TypeName>.<FormPascal>`
 *     exposing `Config` (base Config minus the form's auto-stamped
 *     fields).
 *   - The top-level `<TypeName>.Config` is the bare builder's config:
 *     with a declared default, the slots it sets are given together or
 *     left out together; without one, every slot is given.
 */
```

#### body

```text
// The NamespaceMap key — the kind's id. `Kind` below stays the NAME,
// which is the grammar's own spelling and what a reader recognises.
```

#### loose config

`Loose` and `LooseConfig` read the kind's namespace row and add only what the row can't say: the numbers a text slot takes, and the options of a kind whose option has no field (python's `string` and its `quote`). What a config may leave out is said once, on the interface (`__looseHints__`, `__defaultForm__`), so a config reads the same alone and in a slot. When the namespace made the options optional by itself, a statement in a block had to name its terminator, though the builder writes the default.

### `packages/codegen/src/emitters/types.ts::kindIdOrNeverType`

The type of a kind's id, or `never` when the parser issues none.

### `packages/codegen/src/emitters/types.ts::namespaceInterface`

The `<TypeName>Ns` interface of a kind: it extends one generic row type and carries the given members.

### `packages/codegen/src/emitters/types.ts::leafConstructionType`

The type a text-constructible leaf's factory takes: its text type, widened by the number types a numeric leaf also admits.

### `packages/codegen/src/emitters/types.ts::unionOf`

A union of the given types with any member that is itself a union spread into it, so a union built from parts prints and renders as one flat union.

### `packages/codegen/src/emitters/types.ts::nonEmptyProof`

The compile-time proof, inside a kind's namespace, that each of its non-empty list slots refuses `[]` on every surface that takes it: the strict `Config` key, the `LooseConfig` key and the `$with` setter (`Proven<[KeyRefusesEmpty<…>, KeyRefusesEmpty<…>, SetterRefusesEmpty<…>]>`). The loose and `$with` types are derived at the type level from the interface, so codegen cannot check them itself; a surface that widens a `NonEmptyArray` back to a plain array, or a key under another name, fails the grammar package's type-check. It covers the slots `needsNonEmptyHoist` names, a registered option aside. A kind with none has no proof.

### `packages/codegen/src/emitters/types.ts::aliasContentType`

The content type of an AssembledAlias with one slot and no storage kind (an alias envelope over a storage kind has no content type, so no `__aliasContent__` brand and no `.Types`): the slot's storage type, except that a kind-enum slot names its member ids (`TSKindId.X | …`) rather than `number`. `<Alias>.Types` in the alias's namespace is this type as a builder's input admits it (`Admit`; a kind id passes through), which is what the alias's own builder takes, so built and parsed content are admitted alike and the public name never names a storage interface; it is referenced by the interface's `__aliasContent__` brand and by every construction input that admits the alias's content.

### `packages/codegen/src/emitters/types.ts::formNamespaces`

The sub-namespace of each declared form of a kind: the form's `Config` (the kind's config without the slots the form sets), its `Options` when the kind has any, and its `Bound`: the kind's `Bound` with the reader of each slot the form sets narrowed to what it sets (`pinnedReads`). It extends the kind's, so it fits wherever the kind is expected and keeps the form through a setter, whose `this` it is. A form has no `Parsed`, `BuildArgs` or `LooseArgs`: a read can't tell which builder wrote it, and the form's builder names its own arguments.

### `packages/codegen/src/emitters/shared.ts::aliasEnvelopesOf`

The model's alias envelopes (`AssembledAlias`): the kinds whose read node `wrapNode` keys by its display kind (`_ALIAS_ENVELOPES`).

### `packages/codegen/src/emitters/shared.ts::aliasEnvelopeIds`

The sorted, distinct alias kind ids of `envelopes`: the members of `_ALIAS_ENVELOPES`, and the alias half of `rebuildWrapperKindIds`.

### `packages/codegen/src/emitters/wrap.ts::rebuildWrapperKindIds`

What a rebuild constructs around an existing node, as sorted, distinct kind ids: the kinds enrich mints that seat on their parent (`seated`; rust `_attributed_parameter` among them), and the alias envelopes (`aliasEnvelopeIds`). Such a wrapper, rebuilt, has no source of its own, so where source adjacency is judged the node it holds stands for it (`evidenceOf`). The set is derived only from those two existing stamps, with no filter by model class, and emitted once per grammar as `TriviaFacts.rebuildWrappers` (`emitTriviaFacts`). Its breadth is safe on two independent checks: `evidenceOf` looks through an instance only when it holds exactly one present node, so a list or a leaf never is, and the reader takes `previous` from the outermost node spanning exactly the child's bytes, so a rebuilt wrapper that adds tokens around a read child never reads as adjacent.

### `packages/codegen/src/emitters/wrap.ts::listKindIds`

The grammar's list kinds as sorted kind ids: every `AssembledList` the model holds with a kind id. A list node's items reach the parent's delimiters, so its own sides are the whitespace between those delimiters and its edge items. A construct that holds an array between delimiters of its own, such as a string around its fragments, is a different model class and is not in the set. Emitted once per grammar as the native `SURFACE_KINDS.lists` (`emitKindIdRust`), where the trivia table gives a comment at a list node's edge to the item ending or starting there, since the surface exposes the items in the list's place.

### `packages/codegen/src/emitters/wrap.ts::isNamedByParser`

Whether the parser shows a kind as a named node: not an anonymous token, and not hidden.

### `packages/codegen/src/emitters/wrap.ts::layoutMemberKindIds`

The grammar's extras that are layout members (`continuationTriviaKinds`, python's line continuation) as sorted kind ids. Emitted as the native `SURFACE_KINDS.layout`: the trivia table places such an extra as layout, like a run of whitespace, and a side holds it as its whitespace member with its text.

### `packages/codegen/src/emitters/wrap.ts::layoutTriviaKindIds`

The grammar's layout trivia members (`layoutTriviaKinds`) as sorted kind ids,
emitted as `TriviaFacts.layout` (`emitTriviaFacts`).

### `packages/codegen/src/emitters/wrap.ts::kindIdsOf`

The kind ids of `kinds` that have one, sorted; a kind with none (a phantom)
is left out.

### `packages/codegen/src/emitters/wrap.ts::rootKindIds`

The grammar's root kinds (`grammarRoot`) as sorted kind ids, emitted as the native `ROOT_KINDS`. A render whose root is one of them renders a document, whose end writes no held line break.

### `packages/codegen/src/emitters/wrap.ts::unitKindIds`

The grammar's unit kinds as sorted kind ids: every node whose model type is a keyword or punctuation, which the surface exposes as its kind id rather than as a node, so it has no `$trivia`. Emitted as the native `SURFACE_KINDS.units` (`emitKindIdRust`): the trivia table never passes a list node's comment down to such an item, so the side stays where the surface can read it.

### `packages/codegen/src/emitters/client-utils.ts::EmitClientUtilsConfig::triviaKinds`

```text
/** Trivia kind names (e.g. `['line_comment', 'block_comment']`). */
```

### `packages/codegen/src/emitters/emit.ts::EmitAllConfig::expectTestFailures`

```text
/** Kind → reason for known-failing generated tests (`expectTestFailures:`
	 *  in grammar.smtree.ts) — threaded to `emitTests` for `describe.skip` emission. */
```

### `packages/codegen/src/emitters/emitter.ts::CodegenEmitter`

```text
/** Constructor-based emitter with no init() lifecycle phase. */
```

### `packages/codegen/src/emitters/factories.ts::strict`

```text
/** Emit runtime leaf pattern validation. Default `false`. */
```

### `packages/codegen/src/emitters/factories.ts::EmitFactoriesConfig::generatedIdTables`

```text
/**
	 * Parser-symbol ID tables (from `loadGeneratedIdTables`). When present,
	 * factories stamp numeric `$type: TSKindId.X` discriminants. When absent
	 * (legacy callers / unit tests), falls back to string `$type: 'kind' as const`.
	 */
```

### `packages/codegen/src/emitters/factories.ts::EmitFactoriesConfig::inlineKinds`

```text
/**
	 * Kind names listed in the grammar's `inline:` array. When a kind has no
	 * parser symbol AND appears here, it's a deliberately inlined rule — warn
	 * and skip. When it's absent from this list, it's a codegen bug — throw.
	 */
```

### `packages/codegen/src/emitters/factories.ts::EmitFactoriesConfig::synthesizedKinds`

```text
/**
	 * Kind names evaluate synthesized on the semmetree side only (provenance
	 * `evaluate-synthesized`). These have no parser symbol; warn and skip,
	 * same treatment as inline-list kinds.
	 */
```

### `packages/codegen/src/emitters/factories.ts::FluentKindEntry`

One entry of `FluentKindMap`: the kind, its type name, and whether its builder returns the `Bound` form.

### `packages/codegen/src/emitters/from.ts::EmitFromConfig::generatedIdTables`

```text
/**
	 * Parser-symbol ID tables for numeric $type comparison emission.
	 * When present, from.ts emits `input.$type === TSKindId.X` checks.
	 * When absent (legacy callers), falls back to string literal checks.
	 */
```

### `packages/codegen/src/emitters/is.ts::EmitIsConfig::generatedIdTables`

```text
/**
	 * Parser-symbol ID tables (from `loadGeneratedIdTables`). When present,
	 * guards compare BOTH numeric `TSKindId.X` and string kind-name during
	 * Phase A coexistence. Kinds with no parser symbol (TSGrammar-only) are
	 * skipped — they can never appear at runtime. When absent (legacy /
	 * unit-test callers), guards compare string kind-names only.
	 */
```

### `packages/codegen/src/emitters/kind-discriminant.ts::kindDiscriminantExprForId`

```text
/**
 * {@link kindDiscriminantExpr} for call sites holding a LITERAL TOKEN TEXT
 * (a `STRING` rule's value) rather than a kind/rule name — resolves via
 * {@link findKindEntryForLiteral} so the anonymous token wins over a
 * same-spelled named rule. The grammar's own rule-type
 * discrimination (STRING vs SYMBOL) decides which of the two functions a
 * call site uses; this must never be called with a rule name.
 */
```

### `packages/codegen/src/emitters/kind-discriminant.ts::CatalogRow::parseId`

```text
/** See `GeneratedIdEntry.parseId` — the alias occurrence's own runtime id, when distinct from `id`. */
```

### `packages/codegen/src/emitters/kind-id-rust.ts::EmitKindIdRustConfig::grammar`

```text
/** Grammar name, e.g. `'rust'` | `'typescript'` | `'python'`. */
```

### `packages/codegen/src/emitters/render-module.ts::RustRenderModuleEmit`

`helperSlotReads` lists the slots the templates name that only a hidden helper's field holds (`helperSlotReadsOf`); it is not a file, and the CLI refuses on it before writing.

```text
/**
 * Output of a single emit pass. Each field names a file path
 * (relative to the repo root) and its exact contents. The CLI writes
 * them; this module does not touch disk. Key invariant: re-running
 * the emitter over the same inputs produces byte-identical output.
 * `nodeRs` carries the per-kind view structs and render bodies
 * as well as the nodes; there is no separate template file.
 */
```

### `packages/codegen/src/emitters/render-module.ts::nodeRs`

```text
/** `rust/crates/semmetree-{lang}/src/render/node.rs` — AnyNode + FromNapiValue + typed dispatch */
```

### `packages/codegen/src/emitters/render-module.ts::EffectiveSupertypeNodeShape::parseNames`

```text
/** Storage→parse pairs merged from every walked supertype (the owner AND
	 * flattened reserved sub-supertypes) — see `SupertypeRule.subtypeParseNames`.
	 * Keyed by `subtypes[].subKind`; first-stamped pair wins on collision. */
```

### `packages/codegen/src/emitters/render-module.ts::EmittedField::hasNodeField`

```text
/** True when this slot has a corresponding field in the node struct.
	 *  Slots without node fields (virtual presentation slots from the
	 *  template walker) must be defaulted to "" in the typed dispatch path. */
```

### `packages/codegen/src/emitters/render-module.ts::EmittedField::storageName`

```text
/** Rust struct storage identifier for this slot — used to build `node.<storageName>`
	 *  access expressions. Defaults to `name` when no assembled slot exists. */
```

### `packages/codegen/src/emitters/render-module.ts::EmittedField::isUnnamed`

```text
/** True when this slot was inferred (not declared via `field(...)`) — i.e. it
	 *  came from `slotModel.unnamed`. Consumers use this to
	 *  route lookups through `node.children` instead of `node.fields[name]`. */
```

### `packages/codegen/src/emitters/render-module.ts::EmittedField::backingNodeField`

```text
/**
	 * When this surface slot was produced by inlining a group-lift helper
	 * (e.g. template inlined `_const_item_optional1` and exposed its inner
	 * field `value`), this field names the HELPER's node struct field
	 * (e.g. `const_item_optional1`) that must be matched at render time.
	 *
	 * When set, the kind's render body binds the slot absent: a body generic
	 * over the node's fields trait reads its own fields and cannot reach the
	 * helper's inner field (`renderTypedBranchFn`).
	 */
```

A slot the template names with this set is reported as a `HelperSlotRead` (`helperSlotReadsOf`), and generation refuses it as `slot-through-hidden-helper`.

### `packages/codegen/src/emitters/render-module.ts::EmittedField::backingInnerRequired`

```text
/**
	 * True when the inner field (`h.<name>` inside the group-lift helper)
	 * is a required (non-Option) node, so the lookup maps to it;
	 * false when it is itself Option<T>, so the lookup flattens through it.
	 * Only meaningful when `backingNodeField` is set.
	 */
```

### `packages/codegen/src/emitters/render-module.ts::EmittedField::backingDirectField`

```text
/**
	 * When set, the node struct ALSO has a direct field (`_<backingDirectField>`)
	 * that the native CST reader can populate directly (since tree-sitter exposes
	 * the inner CST field at the parent level, not wrapped inside a helper object).
	 * The render fn tries this direct field first (for CST read path), then falls
	 * back to `backingNodeField` (for factory path).
	 * Only meaningful when `backingNodeField` is set.
	 */
```

### `packages/codegen/src/emitters/render-module.ts::EmittedStruct::nodeHasChildren`

```text
/** True when the node struct has an unnamed (kind-named) child slot. */
```

### `packages/codegen/src/emitters/render-module.ts::PerSlotChildEnum`

```text
/**
 * Per-slot children enum entry: identifies a heterogeneous slot (named or
 * unnamed) on a parent node, plus the set of concrete kinds it accepts.
 *
 * Per cleanup-rules.md §E1 (no special treatment for unnamed vs named slots):
 * BOTH kinds of heterogeneous slots get per-slot typed enums. Per-slot enums
 * give us Box-elision (non-recursive variants stay inline in the parent
 * struct) that `Box<AnyNode>` cannot.
 */
```

### `packages/codegen/src/emitters/render-module.ts::PerSlotChildEnum::typeName`

```text
/** PascalCase typeName of the parent node. */
```

### `packages/codegen/src/emitters/render-module.ts::ownerKind`

```text
/** Raw grammar kind of the parent node — owner key for SCC lookup. */
```

### `packages/codegen/src/emitters/render-module.ts::PerSlotChildEnum::fieldName`

```text
/** Slot name — symmetric for named and unnamed slots (cleanup-rules §E1). */
```

### `packages/codegen/src/emitters/render-module.ts::PerSlotChildEnum::kinds`

```text
/** Concrete kinds in this slot. */
```

### `packages/codegen/src/emitters/render-module.ts::PerSlotChildEnum::literals`

```text
/** Terminal literal children that may appear in runtime `$children`. */
```

### `packages/codegen/src/emitters/render-module.ts::parseAliases`

```text
/**
	 * `parseKind -> storageKind` pairs for this slot's values whose wire
	 * `$type` (`parseKind`, e.g. `type_identifier`) diverges from the
	 * canonical storage kind semmetree models it under (`node`, e.g.
	 * `identifier` — see `aliasTargetToSourceMapOf`'s doc comment,
	 * node-map.ts). A visible-to-visible `alias($.identifier,
	 * $.type_identifier)` reference site canonicalizes to the SOURCE kind
	 * here — so the runtime kind id for the ALIAS TARGET
	 * (`type_identifier`) is otherwise missing from the generated
	 * `FromNapiValue` match arms. Threaded into `acceptedNodeKinds` so
	 * the id arm for the storage kind (`identifier`) also accepts the
	 * alias-target id, per slot (the alias-target set is per-reference-site,
	 * not global to the kind).
	 *
	 * retained ONLY for the name-based fallback — kinds present in
	 * `acceptedIdsByKind` never consult it.
	 */
```

### `packages/codegen/src/emitters/render-module.ts::acceptedIdsByKind`

```text
/**
	 * Per-storage-kind accepted wire ids from the mint stamps
	 * (`acceptedIdPairsByKindOf`, node-map.ts). Kinds absent here (id-less
	 * values, supertype-expanded arms with no value in hand) fall back to
	 * the name chain (`acceptedNodeKinds` + `kindIdByKind`).
	 */
```

### `packages/codegen/src/emitters/render-module.ts::enumTypeName`

```text
/**
 * True when an `AssembledEnum` has exactly one member value.
 *
 * Single-member enums are presence markers — the field either holds
 * the one known literal or is absent. The Rust node layer maps
 * these to plain `bool` rather than a single-variant enum type, and
 * JS sends `true`/`false` (or omits the field) instead of an object
 * with `$text`. This eliminates the enum struct entirely and lets
 * `#[napi(object)]` handle the bool field automatically.
 */
```

### `packages/codegen/src/emitters/shared.ts::TypeComponent`

```text
/**
 * One component of a field or child type expression. Callers assemble a
 * final TS type expression by formatting these (adding / omitting a `T.`
 * prefix, wrapping literals in `JSON.stringify`, routing `missing` to a
 * fallback stub, etc.).
 *
 * Three shapes:
 *
 * - **`nodeKind`** — a resolved node kind in the NodeMap. `value` is the
 *   kind's computed `typeName` (already PascalCase, always a valid TS
 *   identifier when emitted unquoted; callers that need a quoted form
 *   when `typeName` is not ident-shaped should branch on
 *   {@link isValidIdent}). `rawKind` is the original kind string — used
 *   as the indexed-access key when falling back to `"kind-string"` under
 *   unquoted-alias conditions.
 * - **`literal`** — an inline string literal from a terminal value.
 *   `value` is the raw string; callers typically `JSON.stringify` it.
 * - **`missing`** — a kind referenced in the slot's values that isn't in
 *   the NodeMap. `value` is a PascalCase fallback identifier; `rawKind`
 *   is the raw kind. types.ts registers this for stub emission;
 *   factories.ts prefixes with `T.`.
 *
 * `fieldTypeComponents` pre-inlines hidden single-literal keywords (the
 * `_kw_*` pattern) as `literal` components so consumer emitters don't
 * surface helper wrapper types.
 */
```

```text
// ---------------------------------------------------------------------------
// Field / child type-expression projection (shared by types.ts + factories.ts)
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/shared.ts::PrimitiveFieldStorage`

```text
/** Rust struct-field storage for a `classifyPrimitiveField` verdict. */
```

### `packages/codegen/src/emitters/templates.ts::EmitCtx::isWordChar`

The grammar's word-class test for a single char (`wordCharPredicate`), used for compile-time static seam spaces; dynamic seams belong to the runtime SpacingWriter with the same class.

### `packages/codegen/src/emitters/templates.ts::EmitCtx::rules`

```text
/**
	 * `normalizedRules` — the wrapper-deleted `RenderRule` view, read directly
	 * by `emitSymbol`'s hidden-helper fallback (the only consumer). There is
	 * no separate wrapper-bearing view to bridge through: `normalizedRules`
	 * is the one post-normalize rule map this emitter ever reads.
	 */
```

### `packages/codegen/src/emitters/templates.ts::EmitCtx::visitingHelpers`

```text
/**
	 * Cycle guard for hidden-helper recursion in `emitSymbol`. A flat mutable
	 * Set tracks visited helper names, keyed by `@${name}`, passed down via
	 * this field. Each call to `emitOne()` resets it.
	 */
```

### `packages/codegen/src/emitters/templates.ts::EmitCtx::currentKind`

```text
/**
	 * The kind currently being emitted, threaded by `emitOne` so the seam
	 * census and the emitter's diagnostics can attribute a boundary or a lookup
	 * to its owning kind.
	 */
```

### `packages/codegen/src/emitters/test.ts::EmitTestsConfig::generatedIdTables`

```text
/**
	 * Parser-symbol ID tables for numeric $type assertion emission.
	 * When present, generated tests emit `TSKindId.X` in `toBe()` calls.
	 * When absent (legacy callers), falls back to string literal checks.
	 */
```

### `packages/codegen/src/emitters/test.ts::EmitTestsConfig::renderBodies`

The compiled render bodies by kind. `rendersText` reads them to decide whether a sampled kind writes text; without them every kind is taken to write text.

### `packages/codegen/src/emitters/test.ts::EmitTestsConfig::expectTestFailures`

```text
/**
	 * Kind → reason for known-failing tests (`expectTestFailures:` in the
	 * grammar's grammar.smtree.ts). Listed kinds emit `describe.skip` with the
	 * reason inline so the suite stays green on tracked defects without
	 * masking regressions in other kinds.
	 */
```

A key of the form `<kind>.<arm path>` skips one sub-factory test instead of
the kind: the arm path is the arm's spelled ir path under the kind
(`visibility_modifier.public.scope`), the same spelling
the test calls.

### `packages/codegen/src/emitters/test.ts::childBareCallArgs`

The arguments a generated sub-factory test passes to an arm's child: the
child's own factory call arguments. With `withOptions`, a child whose
required slots are registered options also gets its options argument, so an
arm that forwards the child's whole argument list (no residual parent slots)
builds the child the same way the child's own generated test does. Arms that
seat the child into a config or tuple take the value arguments only.

### `packages/codegen/src/emitters/wrap.ts::EmitWrapConfig::generatedIdTables`

The parser-symbol id tables (from `loadGeneratedIdTables`), from which the emitter takes its kind catalog. A kind the catalog does not have gets no view: nodes are shown by their kind id, so nothing could reach one.

### `packages/codegen/src/emitters/wrap.ts::EmitWrapConfig::settersOf`

The setter names of a kind, from the emitter that writes them (`FactoryEmitter::settersOf`), so a record's view lists the setters an object's view does.

### `packages/codegen/src/emitters/wrap.ts::EmitWrapConfig::inlineKinds`

```text
/**
	 * Kind names listed in the grammar's `inline:` array. When a kind has no
	 * parser symbol AND appears here, it's a deliberately inlined rule — warn
	 * and skip. When absent from this list, it's a codegen bug — throw.
	 */
```

### `packages/codegen/src/emitters/wrap.ts::EmitWrapConfig::synthesizedKinds`

```text
/**
	 * Kind names evaluate synthesized on the semmetree side only (provenance
	 * `evaluate-synthesized`). No parser symbol; warn and skip.
	 */
```

### `packages/codegen/src/emitters/is.ts::RESERVED_GUARD_NAMES`

```text
/** Methods on the `is` namespace beyond per-kind entries. */
```

### `packages/codegen/src/emitters/render-module.ts::RESERVED_NODE_STRUCT_NAMES`

```text
/**
 * Semmetree-infra node type names `rustNodeStructName` must never
 * collide with — `renderNodeSupport` emits exactly one of each,
 * unconditionally, as global dispatch/support machinery (the `AnyNode`
 * kind_id-dispatch enum, `VerbatimNode`/`ProtectedNode`'s bare-text
 * carriers, `LiteralNode`). A grammar-authored kind whose PascalCase
 * `typeName` happens to match one of these (confirmed concretely: TypeScript's
 * `any` keyword type-names to `Any`, so its per-kind struct would otherwise
 * also be named `AnyNode`) produces two Rust items with the identical
 * name in the same module — a hard `E0428`/`E0119` compile error, not a
 * cosmetic naming quirk. The analogous supertype-enum case skips and falls
 * back (`RESERVED_SUPERTYPE_ENUM_NAMES`); skipping isn't available here,
 * since a kind's own per-kind struct can't be omitted without losing its
 * data.
 */
```

### `packages/codegen/src/emitters/render-module.ts::LAYOUT_FIELD`

The one field every struct node carries besides its content:
`$_layout` → `layout: Option<NodeLayout>`, the node's layout
(`semmetree_core::layout::NodeLayout`): the trivia it owns, its base
edges, and the source evidence a rebuilt node keeps, its gap toward the list
item before it and, for a list, its flanks. It is stamped `#[layout]`, the
role the derive knows it by. A compound declares no text field: its content is
its slots, and a node that arrives with storage renders from that storage. It is an `Option` because the derive's codec reads a
non-`Option` field as required, and a node with no layout sends no
`$_layout`. The generated
code reads it through `semmetree_core::layout::Layout`, so an absent layout
reads as an empty one.

The edges never arrive on the wire. An unset side means "not yet prepared":
`prepare_edges` fills it from the kind's edge row, a seat or a list gap's
source class sets it first, and a body passes `node.layout.edges().<side>`
to `w.edge`, which falls back to the row itself. Each side is an `EdgeArm`
(arm plus an optional strength): the render side stamps both, so a seated
gap writes at its seat's strength, and a stamp without a strength writes at
the strength the kind's edge site gives that arm. A node carries no
coordinate fields: a coordinate is the `Coord` arm of the slot's `SlotValue`
carrier, never a field on the node.

### `packages/codegen/src/emitters/render-module.ts::slotWireKey`

The wire key of a slot field, `_<storage name>`: the one spelling the
node field's `#[wire(key)]` and the render body's unit framing
(`RenderBodyFacts.unitSlot`, a list view's `units`) both use, which is the
slot a node's `$_layout.units` entry names.

### `packages/codegen/src/emitters/render-module.ts::wireField`

A public node field under its wire key, `#[wire(key = "…")]`: the property the
derive's codec reads the field from and writes it under. Every keyed field is
made by it.

### `packages/codegen/src/emitters/render-module.ts::LITERAL_TO_VARIANT_NAME`

```text
/**
 * Mapping from operator/punctuation literal text to a safe Rust PascalCase
 * identifier. Covers the symbols that appear across the three grammars
 * (rust, typescript, python). Identifiers that need disambiguation from
 * Rust keywords get a `Kw` suffix.
 */
```

```text
// ----------------------------------------------------------------------
// Enum node type emission
// ----------------------------------------------------------------------
```

#### body

```text
// Arithmetic
```

#### body

```text
// Bitwise / logical
```

#### body

```text
// Comparison
```

#### body

```text
// Shift
```

#### body

```text
// Compound assignment
```

#### body

```text
// Double-char operators
```

#### body

```text
// Range operators
```

#### body

```text
// Optional chaining
```

#### body

```text
// Arrow / fat arrow / thin arrow
```

#### body

```text
// Assignment
```

#### body

```text
// Misc punctuation
```

#### body

```text
// Brackets (less common as enum members but cover all cases)
```

#### body

```text
// Boolean literals
```

#### body

```text
// Keywords that appear as enum members (with Kw suffix to avoid collisions)
```

#### body

```text
// Rust-specific primitives
```

#### body

```text
// Fragment specifiers
```

### `packages/codegen/src/emitters/test.ts::MAX_DUMMY_DEPTH`

```text
/** Maximum branch-recursion depth for synthesized dummy stubs. Bounds
 * self-referential grammars (e.g. `expression` containing `expression`);
 * beyond this depth `buildDummyStub` falls back to the flat base literal
 * (`$type`/`$text`/`$named`, omitting nested required fields —
 * see its docstring) rather than looping forever. */
```

### `packages/codegen/src/emitters/node-projection.ts::NodeLiteral::resolvedKindId`

The mint-time literal-chain id (`NodeRef.resolvedKindId`) carried through from
the terminal value. Absent for kind-derived literals (keyword/token model
nodes) and hidden-keyword inlines — those fall back to emit-time chain
resolution.

### `buildNodeModel` — folding in factory-map (`packages/codegen/src/emitters/node-model.ts`)

ALL of factory-map's sections are folded in through the SINGLE shared builder,
so there is one derivation and validators only READ. `factoryShapes` /
`factoryFields` attach per-node; `polymorphVariants` / `factorySlots` /
`fieldAliasMap` go top-level.

The per-field data carries the raw facts (`required` / `multiple` /
`nonEmpty` plus `values[].parseKind`), but the alias-source pairing and the
factory-emitting-kind FILTER live only in `buildFactoryMap`. Serializing that
builder's finished output is what keeps the filtering logic single-sourced and
the validator maps byte-identical to the factory-map output.

### `packages/codegen/src/emitters/shared.ts::expandToConcreteParseKinds`

Expands each name to the parser's actual emittable leaf kinds: a plain
(non-supertype) name passes through as-is; a supertype name expands to its
stamped `transitiveParseKinds` closure
(`compiler/supertype-closure.ts::stampSupertypeClosures` — computed once
during assemble; this reads the stamp rather than
re-walking the closure per call site, as the deleted `factory-map.ts::
expandRuntimeDiscriminatorKinds`/`pushAliasMintedArmParseNames` did on every
call). Dedupes by name across the whole input list. A name is never rewritten,
so a hidden-named enum kind (rust's `_token_keywords`) reaches its own members,
and two kinds that differ only by a leading underscore stay two kinds.

```text
// Reads the stamp `compiler/supertype-closure.ts::stampSupertypeClosures`
// computes once, during assemble — see glossary.
```

### `isEmitInput` — numeric `$type` guard bodies (`packages/codegen/src/emitters/is.ts`)

All producers emit a numeric `$type`, so the emitted guards compare numeric
`TSKindId` values only. The one exception is the legacy path taken when
`generatedIdTables` is absent — unit-test callers that bypass the full codegen
pipeline — which falls back to string equality, and whose `guardsWith` takes no test and returns that one table.

The guard table is built by `guardsWith(test)`, and every guard holds through the one kind test it is given: it asks `test(value, holds)`, where `holds` says whether a kind id is one the guard holds for: the `_holds_*` function of a kind with members, or a comparison with the one id of any other kind. The module's `is` is `guardsWith(holdsKinds)`, membership alone; the descriptor passes the language's test (`kindTestOf`: the language check, then membership), and an engine's `ofType` runs that same test over elements after an opaque step, so a node of another language passes neither. The member rows hold each declared supertype's member ids (a polymorph parent's arms included) and each enum kind's member ids, both from one derivation (`membershipKindsOf`), so a supertype that holds an enum kind holds the enum's members, the keyword ids its nodes read as, and an enum kind's guard is `_sg` over its `_holds_*` function like any other. A supertype, a polymorph parent or an enum kind is never a value's own kind, so no row lists its own kind. A read stores an enum's member id, never the enum's (`memberKindsOf`), and a query walk yields a node its read stores as a unit as that bare id, as a slot read stores it, never as a coordinate. A coordinate's `$type` is the one shared stamp (the grammar id, or the display id at an alias envelope), so no element a guard or `ofType` meets has the enum's own kind. `isMember(kind, type)` and `membersOf(kind)` are written from the same rows; `membersOf` returns a list because the native walk takes the ids as its argument. Those rows are what a walk selects and a `where` compiles against; the language's hooks export both as `membership`. `KindMembers` is the same rows as types, each row's kind id mapped to its member ids, emitted from the same row list. A supertype with no kind id (a phantom) keeps a guard over its `_holds_*` function and its member union inline, since no query can name it.

A supertype or enum guard is generic over its input and narrows through the shared `NarrowTo<T, KindMembers[K]>`, as a query view's `ofType` does for a supertype or enum kind: storage data stays storage, and a `.Bound` or `.Parsed` node stays `.Bound` or `.Parsed`, so a guard never claims node methods its input lacks. A numeric input narrows to its member ids, and a node broadly typed `{ $type: number }` narrows to the intersection with them, so the declared narrowing matches the runtime guard, which accepts raw kind ids. The check reads one property, where relating a `.Parsed` union to a storage member walks both interfaces past the checker's relation depth.

#### body

```text
// Collect KindEnumEntry table for numeric $type coexistence when
// generatedIdTables is present (Phase A KindID migration). Undefined
// for legacy callers / unit tests — those fall back to string-only guards.
//
// `is.kind()` guards are about user-facing rule names — restrict to
// `collectAllKinds(nodeMap)` (rule roots) so we don't expose anon-sym
// tokens or children-only kinds as guard targets. The runtime-dispatch
// surfaces (TSKindId / kindIdFromName / AnyNode / kind_ids.rs) source
// from the catalog superset instead via `collectCatalogKinds`.
```

#### body

```text
// Collect structural kinds with data interfaces (those that emitTypes
// emits NodeNs entries for). These are the kinds that get per-kind
// is.<camel> guards.
//
// When kindEntries is present, kinds that have NO parser symbol
// (TSGrammar-only — inlined by tree-sitter, never present at runtime)
// are skipped entirely. They can't appear on a parsed or factory-produced
// node so a guard for them would always return false and mislead callers.
```

#### body

```text
// 'list' shares 'branch's per-kind guard emission — see
// isSlotBearingCompound's doc comment, shared.ts.
```

#### body

```text
// TSGrammar-only skip: when kindEntries is available and this kind
// has no parser symbol, do not emit a guard for it — it has no
// runtime presence and the guard would always return false.
```

#### body

```text
// Structural kinds (branch / polymorph / alias / list) get their
// per-kind guard in this pass. Supertypes get their own guards in a
// separate pass, and the visible leaf kinds (pattern leaves, keyword
// and punctuation units, enums) in a third, so every node kind has an
// `is.<kind>`. Tokens, groups and multi have no guard surface.
```

#### body

```text
// Resolve subtypes to concrete kinds (skip if missing — supertype
// might reference hidden rules that didn't produce a data
// interface; those aren't narrowable). Also collect numeric IDs
// for Phase A coexistence guards.
```

#### body

```text
// Supertype name collision with per-kind guard is possible (e.g.
// a kind named exactly `expression`). Skip the supertype entry if
// it would shadow — the per-kind takes precedence.
```

#### body

```text
// Type imports — only supertype typeNames are referenced at the type
// level (in `v is <SupertypeUnion>` return annotations). Per-kind
// guards narrow via string-literal type discriminants (e.g.
// `v is T & { readonly type: 'function_item' }`) and don't need
// the concrete interface imported.
```

#### body

```text
// When kindEntries is present, emit a value-import for TSKindId so guard
// bodies can compare numeric discriminants (Phase D numeric-only path).
```

#### body

```text
// IsGuards mapped type — per-kind entries narrow the `type` discriminant
// to the kind literal; supertype entries narrow to the supertype union.
```

#### body

```text
// Supertype guards accept `string | number` $type because the supertype union
// may include Terminal<K> leaf types (e.g. Identifier, True, False) whose
// $type is a string literal. The parameter must be wide enough to satisfy
// TS2677 ("type predicate's type must be assignable to its parameter's type").
// The runtime guard body (_sg) only matches numeric IDs in Phase D, so
// passing a string-$type value safely returns false.
```

#### body

```text
// Legacy / unit-test callers without generatedIdTables: string-only
// fallback. This path is only reached in tests that bypass the full
// codegen pipeline and do not supply generatedIdTables.
```

#### body

```text
// Per-supertype Sets, one per supertype. Declared before `is` so the
// object-literal construction can reference them.
// Phase D: when kindEntries is present, only the numeric id set is needed.
// The string-name set is kept for the legacy no-kindEntries path only.
```

#### body

```text
// `NamespaceMap` is keyed by the kind id, so `k` IS the discriminant —
// the comparison is direct and no name table stands between them.
```

#### body

```text
// Legacy / unit-test callers without generatedIdTables: string equality.
```

#### body

```text
// All member kinds are TSGrammar-only; emit with empty id set.
```

#### body

```text
// Factory/wrap nodes use `_<name>` storage keys (de-hoisted surface). Any top-level `_*` key indicates a branch node with named fields.
// Leaf nodes have `$text` instead.
```

### `packages/codegen/src/emitters/render-module.ts::resolveLiteralKindId`

```text
/**
 * Single derivation of "which numeric kind_id backs this literal" — a
 * literal's `.kind` is either the rendered TEXT itself (a bare terminal, no
 * underlying kind) or the name of the real hidden kind it collapsed from
 * (`_newline`, `_not_escape_sequence`, ...). In the latter case `.kind`
 * uniquely identifies one catalog row; TEXT does not — two unrelated
 * hidden kinds can render identical text (e.g. two single-backslash
 * tokens), and matching by text first would silently pick whichever one
 * the catalog happens to list first, leaving the other's id unroutable.
 * Prefer the unambiguous kind-name lookup whenever one exists.
 */
```

---

#### body

```text
// A kind-derived literal (collapsed from a real hidden keyword/token/
// pattern, not a bare grammar-inline string) has a catalog row by
// construction — if that row exists but resolution still failed, the
// derivation itself is broken, not a benign unrouted variant. Fail at
// codegen time rather than emit a match arm that silently can't be
// reached, deferring the same gap to an opaque native "unknown kind id"
// error at runtime.
```

A bare-text literal takes its kind id from the stamp alone
(`resolvedKindId`): value derivation already looked its text up and left it
kindless on purpose, as a lexeme fragment inside a token (rust integer
suffixes, typescript exponent signs), so a second text lookup here would
route those literals by kind ids the parser never issues there.

### `packages/codegen/src/emitters/shared.ts::shadowedMemberTexts`

The member texts of the enum arms of a slot that also admits an arm of another storage, leaving out the texts a keyword arm of the same slot spells (`as` at rust's non-special-token slot, where the keyword route builds the member) and the texts a keyword branch the slot itself admits builds (`this`, which has its own leaf and so stays buildable as text), the same branch kinds its coercer resolves a bare keyword through. A bare string equal to one of them builds the other arm, an identifier for example, which renders the same text and parses back as the member. The types emitter writes them as the node's `__shadowedTexts__` table, and the coercer's declared input, the options overloads and a list coercer's items carry them; a slot holding only an enum has none, because its text resolves to the member. At run time such a text reaches the arm that builds it; only a text no arm builds fails, and the coercer then names the slot and the member's kind id (`shadowedTextIdPairs`).

### `packages/codegen/src/emitters/shared.ts::shadowedTextIdPairs`

Each shadowed member text of a slot with that member's kind id. `slot-functions.ts::SlotFunctions::slot` gives each its own case in the slot's function: refused in either mode where no leaf of the slot takes the text, and only by an engine that verifies structure at run time where one does. The refusal names the slot and the member's kind id.

### `packages/codegen/src/emitters/shared.ts::shadowedSlotTexts`

The texts a holder's slot refuses by name: its shadowed member texts, and the reserved words that build nothing there (`reservedTextsOf`). They are read where the slot's value is held: a slot whose input is hoisted through a wrapper chain takes the texts of the chain's last slot, because that slot's enum arms are what a bare text builds; any other slot takes its own, plus the texts its bare routes (`AssembledNonterminal::bareRoutes`) send into a wrapper kind whose own bare slot shadows them, so a list that admits two item kinds, one of which wraps a bare value, refuses what the wrapper would build as the wrong arm. A slot whose only admitted kind is one built from bare text (`fromFunctionName`) takes, as well, the texts that kind's own slot shadows, since the coercer hands the bare text to that kind and the slot refuses it there; the `typeArguments` slot of a java method reference refuses `byte` as the type arguments' elements do. A text the slot's own keyword route builds is never added, since that route claims it before the resolver runs. The `__shadowedTexts__` table and every coercer carrier read it by the holder's slot key, so the loose config's hoisted field and the wrapper's own field refuse the same texts.

### `packages/codegen/src/emitters/shared.ts::reservedTextEnds`

What becomes of each reserved word given as text at a slot: `built`, `reserved` where it reaches a word leaf whose slot reserves it, or `untaken` where no kind takes it. A word is followed through the kinds it is sent on to (`textRoutesAt`), and a slot's own keyword claims its text first. A word whose way ends in a kind with no content slot to follow counts as built, so an unknown end refuses nothing.

### `packages/codegen/src/emitters/shared.ts::reservedTextsOf`

The reserved words a slot refuses as text. A slot has some only where a name given as text would reach a word leaf; its untaken words are then refused with the reserved ones, because the builder refuses both with run-time checks on or off. A reserved word that builds, such as typescript's `this` as a type, is not among them.

### `packages/codegen/src/emitters/shared.ts::shadowedWordsAt`

The declared-type fragment a coercer, a variant wire or a seat names for a slot that shadows member texts: `ShadowedTextsAt<T.<Kind>, '<key>'>`, preceded by `RefusedWordsAt` where the slot's reserved words ride beside it. `undefined` when the slot shadows none.

### `packages/codegen/src/emitters/shared.ts::coercerShadow`

The one place that decides what a kind's coercer refuses of its input, and so what every surface derived from the coercer carries: the texts that can't stand behind its opening (`refusedStartsOf`), and the shadowed texts of the slot it guards: a list kind's single item slot, the bare value slot, the sole child slot, or, for a kind that forwards its list, the list's own item slot. The coercer's declarations, the options overloads, a variant wire that forwards to the child (`ArgsOf` erases the child's declared input, so the wire names the child's guard itself) and the seated loose declarations all read it.

### `packages/codegen/src/emitters/shared.ts::refusedStartsOf`

The texts a kind refuses by how they start, because its opening counts only before other text (`FullFormAffix.followedBy`): `content`, as its config holds them, and `input`, as its builder takes them, where a text spelled with the delimiters sheds them first. So rust's outer block doc comment refuses `''`, `'*…'` and `'/…'` in `doc`, and takes `'* x'` as its input, which is the text ` x`. Nothing for a kind without such an opening, or where the characters can't be listed (`notFollowing`); the builder then refuses the text at run time only.

### `packages/codegen/src/emitters/shared.ts::startingWith`

The type of the texts in `texts` and of every text that starts with one of `starts`.

### `packages/codegen/src/emitters/shared.ts::shadowedInputOf`

The shadowed texts of the slot a kind's coercer guards: a list kind's single item slot, the bare value slot, the sole child slot, or the item slot of the list it forwards.

### `packages/codegen/src/emitters/factories.ts::chainParamOptional`

```text
/**
 * Whether any hop of a node's forwarding chain, taken through what each slot
 * holds (`forwardedKindsOf`), crosses an OPTIONAL slot —
 * the hop target's surface alone loses that fact, so a form constructor
 * consuming the chain's final surface must re-apply it (and guard the
 * forward call: the target's own overloads need not accept undefined for
 * that param type).
 */
```

```text
// A hop target's surface alone loses an earlier optional slot's
// optionality — see glossary.
```

### `packages/codegen/src/emitters/config.ts::EmitConfigConfig`

```text
/**
 * Emits a `vitest.config.ts` for the generated package.
 */
```

### `packages/codegen/src/emitters/config.ts::configEmitInput`

What `vitest.config.ts` depends on: whether the grammar is stable.

### `packages/codegen/src/emitters/is.ts::kindPredicate`

The signature of a guard that narrows to one kind: it takes a node or a bare kind id, and narrows the node arms to the kind. Per-kind guards and node variant guards share it.

### `packages/codegen/src/emitters/is.ts::supertypePredicate`

The signature of a guard that narrows to a set of kinds by id, bare ids included. Supertype guards and leaf variant guards share it.

### `packages/codegen/src/emitters/is.ts::module`

```text
/**
 * Emits is.ts — per-grammar type guards.
 *
 * One surface per grammar:
 *   - `is`     — per-kind guards keyed by each kind's stamped type key, a generic
 *                inverse `is.kind(v, k)`, and supertype guards
 *                (narrow the `type` discriminant). A slot or supertype
 *                union may contain keyword members stored as bare kind
 *                ids, so every guard accepts `{ $type } | number`: a
 *                structural per-kind guard is false for a bare id (a keyword
 *                kind is never a node) and narrows the object arms only; a
 *                unit kind's guard and `_sg` test the id directly.
 *
 * Whether a value is a node is the common guard's question (`isNode` in
 * `@semmetree/common/utils`), not a per-grammar one.
 */
```

The module exports `guardsWith(test)`, which builds the table with a kind test, and `is`, the table built with `holdsKinds`: frozen, and a check on the kind id alone, with no language check, since the package-level table has no engine. The descriptor's `is`, and so every engine's, is `guardsWith` called with the language's kind test.

A supertype whose arms are all variants (the parents `flattenedVariantParents` lists, the same ones that give `ir.<parent>.<variant>`) has a guard per variant on its own guard: `is.suite(v)` tests every form, `is.suite.block(v)` one. A variant guard narrows like a per-kind guard; a leaf variant is tested by id like a supertype guard, and a variant that is itself a variant parent is that parent's guard. Variant ids resolve through the whole catalog, as the build surface's do, so a leaf alias with no node of its own still has its id.

A supertype guard tests every kind the supertype reaches, through nested supertypes too (`expandToConcreteParseKinds`, the parse kinds of the stamped closure), so `is.integer` accepts a plain decimal although the decimal forms sit under a nested `integer_decimal`. Each parse kind resolves to its entry the way a kind discriminant does (`findKindEntry`), so an arm that aliases a hidden rule to a visible name keeps the hidden rule's id.

Each guard sits at one key, the node's stamped type key, which is the key `ir` uses; `claimGuardKey` throws when two guards, or a guard and an `is` method, would share one. A read-side kind (not hidden, not a supertype, with a kind id of its own) has exactly one self-test, a guard that tests it as itself: at its builder path when the route there builds the kind, else flat at its type key. A kind with no builder path, a one-step path, or a path through a seat (`seatedFormKinds`) is guarded flat, and a kind whose nested path builds its own node (a flattened parent's variant) is guarded only there. A flat self-test is a plain kind test with no form members, since `ir` has no flat route for them.

A kind with forms (`formRoutesOf`, read only for a kind with a builder path) carries a guard per form on its own guard, one per `ir.<kind>.<form>` route. A form guard narrows to its route's return type and is true exactly on what the route builds. A route that builds the form's own node (an alias wire) gives the form kind's guard. A route that seats the form in one of the host's arms builds the host, so its guard (`_at`) tests the host kind, then the form's guard on what the host's seat accessor returns, read through the arm's property name (`FormRoute.seat`). A chain lifts the same way at each step: `is.visibilityModifier.public.scope.path` is true on a `visibility_modifier` whose seat holds a `pub` form whose seat holds a scope in the `in` form, and false on the sibling forms. What a seated route reaches inside its child is the route's own nested forms (`FormRoute.forms`, from the host's entries that `ir` emits), so a recursive form nests once, as on `ir`, and an alias wire, which builds its child and not the host, is never lifted under a seat (`is.term.group` exists; `is.pattern.term` is a plain `term` test). Such a guard takes a node, since a bare id fails the host test, and it is typed as a node-only narrowing to the host kind, the kind of what the route builds. An arm that stores an anonymous token is an enum value of its host and has no guard (`armIsForm`).

Each kind test and each host's form guard is built once, as a const (`_kind_<Type>_guard`, `_form_<Type>_guard`), and every route that reaches the kind references it. A seated route's nested tree is written inline in its host's guard, since it is the route's own. `_vg` attaches the form members to a fresh kind test, so the plain test stays usable as a host in `_at`. The consts are emitted kind tests first, then form guards, then supertype guards, then the table; `_vg` and `_at` are emitted only when a guard uses them.

### `packages/codegen/src/emitters/is.ts::leafShapeOf`

The leaf shape of a kind's guard. A pattern leaf is `'text'` and is tested like a node, by its kind (`_g`). An enum is `'enum'` and a fixed-text leaf is `'unit'`; both are tested by id (an enum by its members through `_sg`, a fixed text by its one id through `_mg`), since either can sit in a slot as a bare kind id. Anything else is no leaf (`undefined`). The leaf guards and the guard of a form route's child both read it.

### `packages/codegen/src/emitters/shared.ts::module`

```text
/**
 * Shared helpers used across emitters. Kept small — the goal is to dedupe
 * patterns that copy-paste across 3+ emitters, not to become a grab-bag.
 */
```

```text
// Re-export derived helpers so emitters can import from one place.
```

```text
// ---------------------------------------------------------------------------
// Branch slot classification — single source of truth
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/shared.ts::resolveHiddenKeywordLeaf`

```text
/** The fixed-text leaf a HIDDEN (`_`-prefixed) kind name resolves to — the
 *  kind's storage target (`storageTargetOf`, through a single-subtype
 *  supertype chain) when that target is a keyword or token
 *  (`isFixedTextLeaf`; an enum has no one text) — else `undefined`.
 *  The `_` gate is grammar hiddenness (a hidden rule issues no parser node,
 *  so its fixed text is inlined at the reference), not a storage fact; the
 *  storage half is the stamp. Readers that want the storage fact alone use
 *  `isKindIdStored(storageTargetOf(...))` directly. */
```

### `packages/codegen/src/emitters/shared.ts::TypeComponent::resolvedKindId`

```text
// A `literal` component is a fixed-text arm. `rawKind` is the kind it
// stores as (present for every kind-bearing arm, whether the grammar
// wrote it as a reference or an inline terminal; absent only for a
// genuinely anonymous literal) and `resolvedKindId` its wire id, so id
// resolution joins on the KIND even when the literal's TEXT collides with
// an unrelated kind's text elsewhere in the same catalog (two different
// kinds can render identical text). `immediate` is the inline terminal's
// `token.immediate` fact.
```

### `packages/codegen/src/emitters/shared.ts::enumMemberDiscriminant`

```text
/**
 * Build the `$type` discriminant expression for an enum kind by resolving
 * each member value to its `TSKindId.X` entry and joining as a union.
 *
 * @remarks
 * The one expression of an enum-of-literals' value set: each member value
 * resolves to its anonymous token's catalog entry (through
 * `resolvedByText`, else by name) and the discriminant is the union of
 * their `TSKindId.X` references — `number` when none resolves or
 * `kindEntries` is absent. Whether the enum has a parser symbol of its own
 * (rust `boolean_literal`) or not (`_primitive_type`) makes no difference:
 * the slot stores a member id either way, so the type alias and the form
 * constructor's `value:` parameter both read this.
 * @param node - The `AssembledEnum` node whose member discriminant to build.
 * @param kindEntries - Catalog entries for TSKindId lookup; `undefined` for
 *   legacy callers without parser.c metadata.
 * @returns The discriminant expression string (e.g.
 *   `TSKindId.DotDot` or `TSKindId.U8 | TSKindId.I8 | ...`).
 */
```

```text
// ---------------------------------------------------------------------------
// Enum member discriminant resolution
// ---------------------------------------------------------------------------
```

#### body

```text
// member texts resolve through the node's construction-time
// literal-chain record (anon-scoped first: an anonymous token shadows a
// same-spelled named rule) — the emitter
// catalog is consulted only to map the resolved catalog KIND to its
// TSKindId member name (exact-key hit). The direct name-chain
// fallback covers nodes constructed without a catalog (fixtures).
```

### `packages/codegen/src/emitters/shared.ts::kindEnumAltIdPairs`

```text
/**
 * For each fixed-text arm (`isFixedTextLeaf`; an enum arm has no single
 * stored id to fold onto) of an id-storing slot, the OTHER identities a
 * parse may surface it under, paired with the stored id (the grammar type
 * id from `keywordRefWireIdentity`): the reference's own storage symbol,
 * its link-stamped parse symbol, and the underlying token's resolved
 * symbol, whichever differ from the stored one. The wrap projection folds
 * any of them onto the stored id so the node only ever sees the one
 * identity the slot's enum carries. Evidence this is needed: python's
 * `_newline` arm aliased to `suite_empty` — the grammar type is
 * `suite_empty`, but in the invalid-python empty-block corpus case the
 * parser recovers with the raw `newline` token, which would otherwise
 * reach the node as an unknown kind id.
 */
```

### `packages/codegen/src/emitters/shared.ts::emitsBuildArgsAlias`

```text
/** ONE predicate for "this kind declares `<TypeName>BuildArgs` /
 *  `<TypeName>LooseArgs`" — every kind whose factory is actually emitted,
 *  leaves included. Mirrors `FactoryEmitter.dispatchNode`'s own switch so
 *  the `NodeNs` references and the emitted aliases cannot drift. */
```

#### body

```text
// Bound before the switch: switching on `node.modelType` narrows `node`
// itself, leaving nothing to name in the exhaustiveness check.
```

#### body

```text
// Shapes with no aliases to declare: a token and a supertype are
// dispatched to rather than built, and a multi has no single shape to
// give arguments to.
```

### `packages/codegen/src/emitters/shared.ts::emitsFieldResolvers`

```text
/** ONE predicate for "this kind's from-emitter declares per-field
 *  `resolve<TypeName>_<field>` helpers". The `$with` setters in wrap.ts call
 *  those resolvers, so a local re-derivation would let a setter reference a
 *  resolver that was never emitted. Mirrors `emitBranchFrom`'s own
 *  delegation check: a kind carrying a child factory surface is handed to
 *  `emitChildrenFrom`, which declares no per-field resolvers. */
```

#### body

```text
// The spread surface takes its children positionally and has no per-field
// config to resolve; every other branch goes through the field-carrying
// coercer, which is what emits these. `emitBranchFrom` routes on this same
// answer, so the two cannot disagree about which kinds have resolvers —
// and wrap's `$with` setters read it to know which ones they may call.
```

### `packages/codegen/src/emitters/shared.ts::needsNonEmptyHoist`

```text
/** A non-empty repeated field: its loose resolver returns its resolved
 *  items as the storage's `NonEmptyArray`, which the loose input type
 *  proves, and its kind's structure row and non-empty proof list it.
 *  Keyword-presence fields (boolean / count) are a scalar rather than an
 *  array on the Config surface, so they are not one even when the
 *  underlying values are repeat1. */
```

### `packages/codegen/src/emitters/shared.ts::isWrapChildrenKind`

```text
/** Whether a kind can be built from a bare list of its children — the
 *  membership rule behind the list a slot's function builds from an array
 *  (`ListCall`). A singular slot holding such a kind
 *  therefore accepts an ARRAY of that kind's elements at runtime, which is
 *  why the type surface has to consult the same rule rather than restate it.
 *  Read by `SlotFunctions` and by the loose-hint emitter. */
```

#### body

```text
// A separated list is a list by construction; any other branch qualifies
// only when its factory takes the children directly.
```

A hoisted compound is admitted like any other; the children-wrap route
still requires a child factory surface (`classifyChildFactorySurface`), which
a hoisted kind does not have today, so whether an array builds it is decided
there, not by the hoisted flag here.

### `packages/codegen/src/emitters/shared.ts::soleWrappedKindOf`

What a one-kind slot's value is built from: the slot that holds the kind whose builder takes the input (`constructorHolderOf` follows the wrappers above it), that kind's slots, and its only slot where that repeats (`list`). A kind with a repeated slot beside others has no `list`, because its builder takes a config, not items. `undefined` where the slot repeats, holds several kinds, or holds one whose builder takes no children.

### `packages/codegen/src/emitters/shared.ts::bareNodeKindsAt`

The node kinds the slot takes besides its own (`from.ts::bareNodeKindsOf`), for the slot the input really goes to: the last slot of the wrapper chain, and there the repeated slot of its one kind. The kind that holds that repeated slot is among them, and so are the kinds the last slot of the wrapper chain holds, since the slot takes their nodes through the wrappers above: rust's `extern` takes a string literal, and the items are the string's parts, and python's `withClauseBare` takes one of its items alone. A list whose item sits in a wrapper also takes the wrapper's content as an item, as C#'s arguments take an expression, so the wrapper's content slot answers for it, and the kinds that slot holds are among the ids: C#'s property pattern takes a pattern alone.

### `packages/codegen/src/emitters/shared.ts::bareNodesType`

The kinds of `bareNodeKindsAt` as a type: a union of their ids, `never` when there are none, `undefined` when the slot has no filter. A kind's interface carries it as the slot's `__bareNodes__` mark, and its coercer reads the mark there (`BareNodesAt`). A copy folded into the kind it shows as has no interface of its own, so its coercer gets the ids written out.

### `packages/codegen/src/emitters/shared.ts::kindIdsType`

A union of kind ids as a type, `never` for none.

### `packages/codegen/src/emitters/shared.ts::storedIdsOf`

The ids a node of one of these kinds can carry: each kind's own id, the ids of the kinds a supertype stands for, and the member ids of an enum. The placement functions switch on them.

### `packages/codegen/src/emitters/place.ts::placerTexts`

The placement functions of a grammar package by name, each as its source text: one function per distinct slot, and `placeEach`, which runs one over the items of an array. Such a function takes a value and gives back the value the slot stores: a `switch` on the value's kind id has a case for each kind the slot doesn't hold but one of its kinds takes, and builds that kind around it. The slot's own kinds are given back as they are, and so is every value the `switch` doesn't name: the function refuses nothing, and an engine that verifies structure at run time throws for such a value where the node is built. The own kinds are the first case where they are fewer than the kinds it places, so that a value that needs nothing leaves the function first; where they are more, `default` answers for them, which keeps the `switch` short. A case for kinds with a second place behind leading trivia (`NodePlacement.takerWithLeading`) asks `hasLeading` first; no other case looks at trivia. The functions of slots whose setters put items into a list beside other kinds (`listPlacersOf`) take the list's kind id as a second argument (`itemsOf`): a node that would be that list's only item is then given back as it is, for a setter that puts it into the list the slot holds (`listSlotWith`). Two slots that hold the same kinds, with the same default and the same forms, share one function.

The functions stand in `factories/raw.ts`, after the builders they call, so a placement builds with the builders of the engine in scope as every other builder of that module does. `factories/setters.ts` imports them by name with its child builders, and the coercers reach them as `F.<name>`.

A node's setters and the coercers all call these functions, so a node is put into the same kind wherever it is given. A slot that takes nothing besides its own kinds has no function and its setters call none.

### `packages/codegen/src/emitters/place.ts::placerAt`

The name of the slot's placement function, or `undefined` for a slot that takes only the kinds it holds. A slot of one supertype gives the function its name (`placeStatement`); others are numbered.

### `packages/codegen/src/emitters/place.ts::placedAt`

The expression that places a setter's value at the owner's slot: `placedItems` for a repeated slot, `placedIn` for another. A hoisted slot's value is left as it is, because the setter of the wrapper it goes into places it.

### `packages/codegen/src/emitters/place.ts::placedIn`

The expression that places one value at a slot, or the value itself where the slot has no placement function.

### `packages/codegen/src/emitters/place.ts::placedItems`

The expression that places each item of an array at a slot, or the array itself where the slot has no placement function.

### `packages/codegen/src/emitters/place.ts::renamerText`

The generated function that turns a node of the default qualified name into another kind of name (`NodePlacement.renames`), such as java's `nameScopedIdentifierAsScopedTypeIdentifier`. It builds the other kind from the node's own parts, read as a node's methods or, where the name is a part of a draft, as its properties, and keeps the comments beside the name (`withSidesOf`). The left end goes through the placement function of its slot, so a name of several parts changes at each level. Every placement function of the grammar with such a case calls the same one.

### `packages/codegen/src/emitters/place.ts::placedInText`

The builder call in one `case`: the kind that takes the node (`taker`) around the value. Where the taker's own slot doesn't hold the node either, that slot's placement function runs first.

Where a slot holds the taker in several forms, a node goes into the one that takes it (`formsPlacing`). A node that several take, each in its own way, halts codegen (`slot-forms-of-one-kind`): it could go into one of them, and nothing says which.

### `packages/codegen/src/emitters/place.ts::placedIdsAt`

The kind ids a slot's setter takes besides the slot's own input, given alone (`alone`) and in an array (`items`). They are written into the types, for the setter in `PlacedHint` and for the builder in `__placedIds__`, because TypeScript folds a kind id into `number` where the slot takes numbers too and neither can find it again. `undefined` where the slot places nothing.

### `packages/codegen/src/emitters/place.ts::PlacedIds`

The two lists of `placedIdsAt`.

### `packages/codegen/src/emitters/factories.ts::lonePlacerOf`

The placement function a list slot's setter calls on a single argument: that of the slot holding the list, where that slot holds other kinds as well.

### `packages/codegen/src/emitters/factories.ts::listPlacersOf`

The placement functions that list slots' setters call on a single argument (`loneSpecOf`), by name. Only these are written with the argument that leaves a list's items to the caller (`placerTexts`).

### `packages/codegen/src/emitters/factories.ts::loneSpecOf`

The part of a list slot's setter facts that places a lone node: the placement function of the slot that holds the list, where that slot holds other kinds as well. `listSlotValue` runs it on a single argument.

### `packages/codegen/src/emitters/factories.ts::aloneSpecOf`

The part of a list slot's setter facts that names the kinds whose node, alone in an array, stands for the list (`aloneInArray`). A hoisted slot has none here; `hoistedWith` gets them as an argument.

### `packages/codegen/src/emitters/factories.ts::innerListSpecOf`

The part of a list slot's setter facts that names the only kind the list's content slot holds (`inner`). A node of that kind is what the list holds and not one of the items, so it is placed.

### `packages/codegen/src/emitters/factories.ts::listMakeText`

The builder a list slot's setter calls with the items. The items are placed first, at the list's own repeated slot, or put into the wrappers that slot holds them in (`hoistedArgsWrap`). A kind that forwards to a list of its own kind's items, as C#'s `finally` clause does to its block, is built from that list by name: given one block as an item, the clause's own builder would take it as the whole block.

### `packages/codegen/src/emitters/factories.ts::absentGroupValue`

What a flattened key's setter gives the builder of a group the node doesn't hold yet: the setter's arguments run through the group's own setter for that slot, over a stand-in node of the group's kind that holds nothing. Go's `const a` has no group with a value, so `$with.value(node)` builds one, and the builder of the group takes a list, not one item of it. `undefined` for a required group, which is always there, and for a slot whose builder takes the argument as it is.

### `packages/codegen/src/emitters/node-members.ts::appliedSetter`

The call in one case of a kind's setter function: the setter's body over its arguments, for a hoisted slot through `hoistedWith`. `settled` says what is done with the node the body builds; by default it takes over the comments and the place of the node the setter was called on (`rebuilt`).

### `packages/codegen/src/emitters/node-members.ts::hoistedArgsWrap`

A function that puts the items of a hoisted slot into the wrappers between them and the slot, each placed first at the innermost wrapper's slot. Where the wrappers hold the items together, it returns one wrapper around all of them, and otherwise one wrapper for each.

### `packages/codegen/src/emitters/types.ts::storedInputHintType`

The type of the input of a slot that stores something else than nodes: a boolean, a count, a set of flags, or words by their kind ids, with the kinds it also holds as nodes. `undefined` for a slot of nodes alone. The items of a kind built from items take it too (`wrapChildrenListHint`), so java's `modifiers: [TSKindId.PublicKeyword]` type-checks.

### `packages/codegen/src/emitters/shared.ts::emptyArrayIsAbsent`

Whether an empty array at the slot is the slot left out. It is where the slot is optional, holds one thing, and the kind the array would build has no empty form (`standsEmpty`): rust's `whereClause: []` writes no `where`, java's `dimensions: []` no `[]` after the name.

Where the kind has one, the array builds it, which says something else than no value at all. Java's `body: []` is `{ }` and a method without the key ends in `;`. C#'s `delegate () { }` converts only to a delegate without parameters, and `delegate { }` to any. A setter that takes an array reads an empty one the same way.

At a slot of several kinds the array builds the kind `from.ts::arrayKindAt` names. A slot of one kind takes an array for that kind if the kind holds a list. Any other sole kind has no use for one, so an empty array there is no value.

### `packages/codegen/src/emitters/shared.ts::standsEmpty`

Whether a node of the kind can stand with nothing in it: the kind has an empty form (`emptyForms`), it needs nothing and opens and closes with text of its own (`from.ts::opensAndCloses`), as a string does with its quotes, or each slot it needs holds one kind that can, as typescript's `finally` needs a block. A kind can lack an empty form and still be buildable from nothing: rust's `where` and `extern` keep only their word then, which is not an empty list to a reader. With a `holder`, the kind is asked about as that slot holds it (`heldSlotOf`): java's `type_arguments` can be empty after `new B`, and not before a method's name. `within` holds the kinds being asked about, so a kind that holds its own kind ends the walk.

### `packages/codegen/src/emitters/shared.ts::classifyTemplateEmission`

#### body

```text
// These modelTypes never get a template file — emitBodyForNode returned null
// for all of them unconditionally (regardless of userFacing). Match that
// behaviour so classifyTemplateEmission is a strict superset of the legacy gate.
```

### `packages/codegen/src/emitters/shared.ts::escForSource`

```text
/**
 * Escapes a string for embedding inside a single-quoted JS/TS string literal
 * in emitted source. Grammar values can contain literal control characters
 * (e.g. the newline that stands for TypeScript's automatic-semicolon token) —
 * escaping only backslash and `'` leaves those raw, producing an unterminated
 * string literal in the generated file.
 */
```

### `packages/codegen/src/emitters/refine-emit.ts::omittableWithDefaultType`

The type expression for a refine form that has a default: the full config, or the full config with the pinned properties omitted and refused. The printed form is `omittableWithDefault`.

### `packages/codegen/src/emitters/refine-emit.ts::omittableWithDefault`

The type text for a refine form that has a default: the full config, or the full config with the pinned properties omitted. The union lets the builder accept either shape.

### `packages/codegen/src/emitters/types.ts::module`

```text
/**
 * Emits types.ts — all type aliases derived from the grammar.
 * Consumes NodeMap directly. No imports from node-model.ts or naming.ts.
 *
 * Sections:
 *   1. const enum TSKindId + lookup helpers
 *   2. Scoped const enums per supertype
 *   3. Concrete node interfaces
 *   4. Per-form Config aliases (polymorph forms only)
 *   5. Supertype unions
 *   6. Discriminated grammar union + KindMap + VariantMap
 *   7. NamespaceMap + per-kind Ns interfaces + namespace sugar
 */
```

```text
// One-way: factories never imports this module, so naming its
// constructor-target resolution here adds no cycle.
```

### `packages/codegen/src/emitters/kind-discriminant.ts::hasKindId`

```text
/** Whether the parser issues an id for this kind. `NamespaceMap` is keyed by
 *  that id, so a kind without one takes no entry: nothing builds it, no parse
 *  produces it, and the per-kind family (`Config` / `Loose` / `BuildArgs`) has
 *  no meaning for it. Its data interface still stands, so it can be read out
 *  of a tree and named in a union. */
```

### `packages/codegen/src/emitters/types.ts::StructuralNode`

```text
// 'list' participates in this scan uniformly alongside
// 'branch'/'envelope'/'polymorph' — see isSlotBearingCompound's doc
// comment (shared.ts).
```

### `packages/codegen/src/emitters/types.ts::TypesModules`

The inputs of the modules `emitTypesModules` produces: `types`, the public type surface the package index re-exports, `internal`, the module wrap, the coercers and the raw factories import as `T`, and `kinds`.

### `packages/codegen/src/emitters/inputs/type-expression.ts::PredefinedTypeName`

The names of the built-in types a type expression can be: `string`, `number`, `bigint`, `boolean`, `never`, `undefined` and `unknown`.

### `packages/codegen/src/emitters/inputs/type-expression.ts::TypeExpression`

A TypeScript type as plain data, named by the words of the TypeScript syntax tree: a predefined type, a type identifier, a qualified identifier, a generic type with its type arguments, a literal type, a union, an intersection, an object type, a function type, a lookup type, an array, a tuple, a rest element or a readonly array or tuple. It is what a types module's declarations carry in place of type text; `printTypeExpression` and the pinned renderer each read it and agree on what it says.

### `packages/codegen/src/emitters/inputs/type-expression.ts::ComputedKey`

The key of a computed property name: a qualified identifier such as `TSKindId.Program`, or a string or number literal.

### `packages/codegen/src/emitters/inputs/type-expression.ts::PropertyName`

A property's name in an object type: a plain name, or a computed property name over a `ComputedKey`.

### `packages/codegen/src/emitters/inputs/type-expression.ts::PropertySignature`

One member of an object type: its name, its type, and whether it is `readonly` or optional. A member with `write` takes another type than it gives. It is written as a getter of `type` and a setter of `write`, and is neither readonly nor optional.

### `packages/codegen/src/emitters/inputs/types.ts::TypeAliasItem`

An `export type` (or, unexported, `type`) declaration of a types module: its name, its type expression, the line comments that open it, an optional doc comment, and its type parameters.

### `packages/codegen/src/emitters/inputs/types.ts::TypeParameter`

A type parameter of an alias, an interface or a function signature: its name, the type it extends when it has one, whether it is `const`, and its default.

### `packages/codegen/src/emitters/inputs/types.ts::SignatureParameter`

One parameter of a function signature: its name, its type, and whether it is optional or a rest parameter.

### `packages/codegen/src/emitters/inputs/types.ts::SignatureInput`

A function signature: type parameters, parameters and return type.

### `packages/codegen/src/emitters/inputs/types.ts::FunctionItem`

An exported function: its overload signatures, its implementation signature and its body lines, still text. `writer` names the helper that wrote the signatures, so the type texts a signature still carries can be counted per helper.

### `packages/codegen/src/emitters/inputs/types.ts::EnumMemberItem`

One member of an enum item: its name and its string value.

### `packages/codegen/src/emitters/inputs/types.ts::EnumItem`

An exported enum of string members in a types module, with the line comments that open it.

### `packages/codegen/src/emitters/inputs/types.ts::NamespaceItem`

A namespace of a types module, exported or not: its members are type aliases, interfaces and nested namespaces, with the line comments that open it and an optional doc comment.

### `packages/codegen/src/emitters/type-expression.ts::stringPropertyName`

The property name of a key that is always written in quotes.

### `packages/codegen/src/emitters/inputs/types.ts::NamespaceMember`

A declaration that can stand inside a namespace: a type alias, an interface or a nested namespace.

### `packages/codegen/src/emitters/type-expression.ts::predefinedType`

The type expression of a built-in type name.

### `packages/codegen/src/emitters/type-expression.ts::typeIdentifier`

The type expression of a name. A built-in type's name gives the predefined type, so a name has one spelling in the model.

### `packages/codegen/src/emitters/type-expression.ts::qualifiedIdentifier`

The type expression of a dotted name, such as `TSKindId.Program`.

### `packages/codegen/src/emitters/type-expression.ts::genericType`

The type expression of a generic type applied to at least one type argument.

### `packages/codegen/src/emitters/type-expression.ts::parenthesizedType`

A type kept in parentheses. The kind-name producers write them around a union of kinds, and the string producers that read their text expect them.

### `packages/codegen/src/emitters/type-expression.ts::uniqueTypes`

The types with each printed form kept once, in first-seen order: two expressions that print alike say the same thing.

### `packages/codegen/src/emitters/type-expression.ts::lookupType`

The type expression of one member of a type, read by an index type, as in `T.Node['name']`.

### `packages/codegen/src/emitters/type-expression.ts::functionType`

The type expression of a function that takes no parameters and returns the given type, which is the shape of a node accessor. As a union member, an intersection operand or an array element it is parenthesized, since its return type would otherwise take what follows.

### `packages/codegen/src/emitters/type-expression.ts::arrayType`

The type expression of an array of an element type.

### `packages/codegen/src/emitters/type-expression.ts::tupleType`

The type expression of a tuple of element types, in order.

### `packages/codegen/src/emitters/type-expression.ts::restType`

The type expression of a rest element inside a tuple.

### `packages/codegen/src/emitters/type-expression.ts::keyofType`

The type expression of the keys of a type, `keyof T`. It takes parentheses as an array element or the object of a lookup.

### `packages/codegen/src/emitters/type-expression.ts::typeofType`

The type of a value named by a path, `typeof` that path: `typeof F.buildX`. The name is dotted; the first segment is the one the module imports.

### `packages/codegen/src/emitters/type-expression.ts::readonlyType`

The readonly form of an array or a tuple. Anything else is refused, since TypeScript has no readonly form of it. Printed over an array it keeps the parentheses around the element, which is the text the list producers have always written.

### `packages/codegen/src/emitters/type-expression.ts::needsOperandParentheses`

Whether a type takes parentheses as the element of an array or the object of a lookup: a union, an intersection, a function type, a readonly type (which would otherwise apply to the whole array), or verbatim text with a union at its top level. The printer and the pinned renderer both read it, so they agree on where parentheses go.

### `packages/codegen/src/emitters/type-expression.ts::verbatimType`

A type written as source text, which the pinned reader turns into nodes where the types module is emitted. It carries a type that a text producer still writes, so each producer can become a type expression one at a time. No emitter input other than the types module's carries one: a string producer that wraps another's text in one prints it at once.

### `packages/codegen/src/emitters/type-expression.ts::propertyName`

The name of a property signature for a key: the key itself when it is an identifier, a string name when it is not.

### `packages/codegen/src/emitters/type-expression.ts::verbatimTypeTexts`

The source text of every verbatim type inside a type expression, in the order the pinned builder consumes them.

### `packages/codegen/src/emitters/type-expression.ts::replaceTypeIdentifiers`

The type expression with each type identifier `replace` answers for swapped for what it returns, through every position. Text held by a verbatim type is not read; the caller handles it.

### `packages/codegen/src/emitters/type-expression.ts::childTypes`

The type expressions directly inside one: the arguments, elements and operands, and of an object type's members what each gives, what it takes where that differs (`write`) and its computed key. Every walk over a type expression takes its children here, so a new kind is added to one switch.

### `packages/codegen/src/emitters/type-expression.ts::wordsOf`

The identifier-shaped words of a type text, those not following a `.`. It reads the type text still held by a verbatim type, the one place a name can be seen only in text.

### `packages/codegen/src/emitters/type-expression.ts::referencedTypeNames`

The names a type expression refers to: a type identifier or a generic type's own name, the first segment of a qualified identifier, and the words of a verbatim type, over the whole expression.

### `packages/codegen/src/emitters/type-expression.ts::qualifiersOf`

The words of a type text that a `.` follows, those not themselves following one: the namespaces the text reaches into.

### `packages/codegen/src/emitters/type-expression.ts::referencedQualifiers`

The namespaces a type expression reaches into: the first segment of each qualified identifier or dotted type name, the name a `typeof` reads, and the qualifiers of a verbatim type, over the whole expression. A plain type name is not one, so a type that shares its name with a namespace asks for no namespace import.

### `packages/codegen/src/emitters/type-expression.ts::printPropertyName`

The text of a property name: an identifier as written, a string name in quotes, a computed name in brackets.

### `packages/codegen/src/emitters/type-expression.ts::printSignatures`

The signatures one member of an object type is written as: one, or a getter and a setter for a member that takes another type than it gives. The object types inside a type expression and an interface's own members both print through it.

### `packages/codegen/src/emitters/inputs/types.ts::InterfaceItem`

An interface declaration of a types module, exported or not: its name, its type parameters, the types it extends, its member signatures, the line comments that open it and an optional doc comment. `verbatimMembers` are member lines the factory emitter's construction surface writes as text; the pinned renderer reads them as an interface body and places the member nodes after the typed members. They are a named exception that goes when the surface's members become signatures.

### `packages/codegen/src/emitters/pinned/type-expression.ts::VerbatimTypes`

What the renderer needs to place a verbatim type: `read` takes its source text and returns the node the pinned reader made for it, and `groups` says whether that node, by the kind the reader parsed it as, needs parentheses at an operand position. The kind decides, not the text, so a verbatim function in a union or an intersection in an array keeps its meaning.

### `packages/codegen/src/emitters/pinned/type-expression.ts::OperandPosition`

Where a type stands as an operand: the element of an array or the object of a lookup (`element`), a member of a union, or a member of an intersection. Each takes parentheses around a different set of kinds.

### `packages/codegen/src/emitters/pinned/type-expression.ts::signaturesOf`

Builds one member of an object type or interface through the pinned builders: a property signature, or a getter and a setter for a member that takes another type than it gives.

### `packages/codegen/src/emitters/type-expression.ts::literalType`

The type expression of a string, number, boolean or `null` literal. A number is a non-negative integer, since that is all the pinned builders write as a literal type; any other number is refused here.

### `packages/codegen/src/emitters/type-expression.ts::unionType`

The union of the given type expressions in order. No member gives `never` and one member gives itself, so a union never has fewer than two members.

### `packages/codegen/src/emitters/type-expression.ts::intersectionType`

The intersection of two or more type expressions in order.

### `packages/codegen/src/emitters/type-expression.ts::objectType`

The type expression of an object type over the given property signatures.

### `packages/codegen/src/emitters/type-expression.ts::stringUnionType`

The union of string literals for the given values, or `never` for none.

### `packages/codegen/src/emitters/type-expression.ts::computedPropertyName`

A property name computed from a qualified identifier or a string or number literal. Any other type expression, or a boolean literal, is refused.

### `packages/codegen/src/emitters/type-expression.ts::printTypeExpression`

The source text of a type expression. The generator reads it where a type is still spelled as text, and the pinned renderer builds the same type through the pinned builders.

### `packages/codegen/src/emitters/type-items.ts::DeclaredItem`

A types item that is a declaration, as opposed to a verbatim run of statements.

### `packages/codegen/src/emitters/type-items.ts::printItem`

The source text of one types item.

### `packages/codegen/src/emitters/type-items.ts::TypesLines`

What a types module's generator writes into, in output order: declarations. A heading waits for the next declaration written and becomes the line comments that open it.

### `packages/codegen/src/emitters/type-items.ts::TypesLines::heading`

Holds a section heading for the next declaration written.

### `packages/codegen/src/emitters/type-items.ts::TypesLines::item`

Writes a declaration, its line comments being any heading waiting and then its own.

### `packages/codegen/src/emitters/type-items.ts::TypesLines::items`

The declarations written so far, in output order.

### `packages/codegen/src/emitters/type-references.ts::References`

What a types module's declarations refer to: `names`, every type name they use, and `qualifiers`, the names they reach into with a `.`. The two are kept apart because a named import serves either use and a namespace import only the second.

### `packages/codegen/src/emitters/type-references.ts::readsLooseParam`

Whether a declaration of a builder namespace names the surface parameter (`LOOSE_PARAM`). The text printer and the pinned renderer declare the parameter, and the `ir` entry modules pass it, exactly when it is true, so no flag is stored beside the declarations to disagree with them.

### `packages/codegen/src/emitters/type-references.ts::referencesOf`

The references of a types module's declarations: every member, heritage clause, constraint and alias, the member text still held as text, each function's signatures and body, each builder declaration's and constant's value, and `TSKindId` for the reader of kind names. A value's names and the words of code held as text count as qualifiers too, since code that names a namespace uses it. The module's imports are derived from these, so a name is imported exactly when a declaration uses it.

### `packages/codegen/src/emitters/type-references.ts::signatureTypes`

Every type a signature holds: each type parameter's constraint and default, each parameter's type and the return type. The pinned renderer reads the verbatim texts among them, and `referencesOf` what they refer to.

### `packages/codegen/src/emitters/type-references.ts::usedImports`

The candidate imports of a types module cut to what it refers to: a named import keeps the specifiers whose local name is used and goes when none is, a namespace import goes unless its name qualifies a reference, and a re-export or an export star stays.

### `packages/codegen/src/emitters/pinned/type-expression.ts::predefinedTypeOf`

The type a predefined type name stands for, as the pinned builders take it: the keyword's kind id for a word the grammar's `predefined_type` lists, the literal type `undefined` for `undefined`, and the name itself for `bigint`, which the grammar reads as a type identifier. The builders refuse a keyword given as text.

### `packages/codegen/src/emitters/pinned/type-expression.ts::typeNodeOf`

Builds a type expression through the pinned builders.

### `packages/codegen/src/emitters/kind-discriminant.ts::kindIdType`

The type expression of a kind id: its number for a nameless kind, otherwise its `TSKindId` member.

### `packages/codegen/src/emitters/kind-discriminant.ts::kindDiscriminantType`

The type expression of a kind's discriminant, with the refusal `kindDiscriminantExpr` gives a kind that has no parser symbol.

### `packages/codegen/src/emitters/interior.ts::numberInputTypeOf`

The type expression of what a number leaf accepts: a number for a float (a bigint has no float spelling), a number or a bigint otherwise. The number is `NUMBER_BESIDE_KINDS`, so the types refuse a kind id there.

### `packages/codegen/src/emitters/interior.ts::NUMBER_BESIDE_KINDS`

The type of a number wherever a generated signature takes one: any number, with the language's kind ids named beside it.

### `packages/codegen/src/emitters/interior.ts::numericLiteralArgument`

The parameter type of a builder that takes bare digits: the argument's own type `N`, with the literals and kind ids it refuses.

### `packages/codegen/src/emitters/shared.ts::enumMemberDiscriminantType`

The type expression of an enum leaf's kind ids, or `number` when none resolves.

### `packages/codegen/src/emitters/inputs/types.ts::LookupTableItem`

An exported `ReadonlyMap<number, string>` constant of a types module: its name, its entries in order, and the one-line doc comment that opens it. The pinned emitter writes the map from the entries, so no entry is spelled by the generator.

### `packages/codegen/src/emitters/inputs/types.ts::KindNameCaseItem`

One case of the kind-name reader: the kind name it matches and the kind id it returns.

### `packages/codegen/src/emitters/inputs/types.ts::KindNameReaderItem`

The exported function of a types module that returns the kind id of a kind name: its name, the ids of the nameless kinds its return type adds to `TSKindId`, and its cases in order. A name no case matches throws a `TypeError`.

### `packages/codegen/src/emitters/kind-discriminant.ts::kindRefType`

The type expression of a kind reference: its number for a nameless kind, otherwise its `TSKindId` member.

### `packages/codegen/src/emitters/types.ts::printTypesInput`

The source text of a types module's input: its items' text, in order. The generator reads it where it scans the module's text for the names it uses, and tests read it for what the module says.

### `packages/codegen/src/emitters/types.ts::emitTypesModules`

Emits the types module and its internal sibling in one pass. A declared supertype's union alias and namespace go to `types`; an undeclared one goes to `internal`, and `types` imports it back for the interfaces and hints that name it (a type-only import cycle). Which module a supertype lands in is `isDeclaredSupertype`, with no second predicate. `types` declares an empty `PortableReads`, which a bound grammar's portable module fills by declaration merging (`emitPortableSurface`), so the types emitter needs no fact about bindings. It interns each distinct union of refused words once, as `_W<n>` declared after the interfaces, and each interface's words table names those.

Given `entryRows`, the internal module also declares `SubBuilderRowKind`: each `ir` sub-builder path with the kind whose `LooseArgs` row declares that entry. It is not public; the per-grammar type test reads it to compare every sub-builder with its row.

### `packages/codegen/src/emitters/types.ts::internalModule`

The internal types module: everything `types` exports (`export type *`) plus the undeclared supertypes' aliases and namespaces, importing only the public names its aliases use. Consumers that resolve `T.<Name>` for any supertype alias import this module; the package index never re-exports it, so the public type surface has no alias for an undeclared hidden choice.

### `packages/codegen/src/emitters/types.ts::emitTypes`

The text of the types module's input, for callers that need only the public surface.

`FixedTextKindId` is the union of the kind ids `kindIdText` gives a text, so it holds exactly the kinds whose leaf native node renders a bare kind id. `engine.render` accepts it beside the language's nodes.

`TypeKeyOf` is emitted from exactly the kinds `NamespaceMap` is emitted from that have a kind id, mapping each id to the kind's stamped `typeKey`, so the engine's kind-to-type map keys every kind with an id, whether or not `ir` exports a builder for it, never by re-casing a kind-id name.

#### body

```text
// `LeafScalarMap` / `LeafStringMap` use each leaf's `$type` discriminant
// (`kindDiscriminantOrLiteral`). Boolean scalar rows map each member id to
// its literal input, so distributive widening admits only the slot's values.
// Boolean ids come from `scalarLeafKinds`, the runtime resolver's source.
```

#### body

```text
// TSKindId / kindIdFromName / kindNameFromId source from the parser
// symbol catalog superset (children-only kinds + anon tokens), not
// just nodeMap rule roots — see collectCatalogKinds doc. This matches
// the AnyNode::FromNapiValue dispatch so wire $type values from
// any source resolve to the same KindId. Coverage gap fix (Phase B).
```

#### body

```text
// Placeholder for the @semmetree/types import — patched in below once the
// body is emitted so we only import names actually referenced (avoids
// `no-unused-vars` on grammars that don't use ConfigOf).
```

#### body

```text
// LeafScalarMap
```

#### body

```text
// LeafStringMap
```

#### body

```text
// 1. TSKindId runtime discriminants + lookup helpers
```

#### body

```text
// 2. Scoped enums per supertype
```

#### body

```text
// Base the name on the node's own resolved typeName (same source
// emitSupertypeUnionDeclarations uses below) rather than
// re-deriving from `st.kind` — a hidden/visible pair sharing one
// cleaned name (e.g. `_property_identifier` / `property_identifier`)
// already got disambiguated typeNames upstream; stripping the `_`
// again here would collide the two into one duplicate enum.
```

#### body

```text
// 3. Concrete interfaces
```

#### body

```text
// Fallback types for kinds referenced in fields but absent from NodeMap
```

#### body

```text
// 4. Per-form Config aliases (polymorph forms only)
// Polymorph forms have no flat `${typeName}Config` alias — consumers
// (factories + dispatchers) reference `ConfigOf<T.${typeName}>` directly,
// which picks up the polymorph-variant hoist via the generic in
```

#### body

```text
// 5. Supertype unions
```

#### body

```text
// 5b. Token stubs (only referenced tokens)
```

#### body

```text
// Leftover-reference stubs intentionally omitted: if a typeName is
// referenced but never defined, that is a bug in the pipeline (Link
// should have rewritten the reference, or the filter in fieldTypeExpr
// should have dropped it). We do not paper over dangling references.
```

#### body

```text
// 6. Discriminated union + maps
```

#### body

```text
// No ConfigMap / LooseMap — consumers use
// `NamespaceMap[K]['Config']` / `['Loose']` or the generic accessors
// `ConfigFor<K>` / `LooseFor<K>`, emitted below.
```

#### body

```text
// ---------------------------------------------------------------------
// NamespaceMap — single source of truth for the per-kind type family.
//
// For every structural kind with a data interface, emit:
//   1. interface <TypeName>Ns extends NodeNs<<TypeName>, LeafScalarMap, LeafStringMap, NamespaceMap, …>,
//      with a body declaring `BuildArgs` / `LooseArgs` when the kind has a builder
//   2. an entry in NamespaceMap keyed by the kind string
//   3. namespace sugar: `export namespace <TypeName> { Config; Fluent; Loose; Kind; }`
//      — declaration-merges with the data interface so consumers can
//      write `<TypeName>.Config` alongside using `<TypeName>` as a type.
//
// Generic accessors `ConfigFor<K>` / `BoundFor<K>` / `LooseFor<K>`
// resolve via NamespaceMap for code parametric over kinds.
// All three access paths (`<TypeName>.Config`, `ConfigFor<'kind'>`,
// `NamespaceMap['kind']['Config']`) resolve to the same type.
// ---------------------------------------------------------------------
```

#### body

```text
// 1. Per-kind namespace interfaces
```

#### body

```text
// 2. NamespaceMap
// Keyed by the kind id, which is what a node's `$type` actually carries —
// so `LooseProjection` can reach a kind's cached `Loose` straight off the
// node type instead of re-deriving one per nesting level.
```

#### body

```text
// 3. Generic accessors over NamespaceMap
```

#### body

```text
// 4. Namespace sugar — declaration-merges with the data interface
```

#### body

```text
// Header layout: comment, blank, grammar import, semmetree import, blank.
// Insert the consts import after the semmetree import.
```

#### body

```text
// Patch the @semmetree/types import: include only names referenced in the
// emitted body. Always-used: NodeNs/Terminal/NonEmptyArray/BooleanKeyword.
// Optional: ConfigOf
// (used by polymorph dispatcher signatures), KindEnum. Empty grammars don't pull any of these, so emitting
// them unconditionally trips `no-unused-vars` on the generated package.
```

#### body

```text
// The per-kind Ns lines reference `F$.<TypeName>Built` factory return
// aliases; import the factories module (type-only — erased at runtime,
// so the factories→types value import stays acyclic) only when at
// least one such reference was emitted. The `$` in the alias keeps it
// collision-proof: kind names are tree-sitter identifiers, so no
// generated interface name can ever contain `$`.
```

After the namespaces, one `Empty<TypeName>` interface per empty form. It extends the kind's `Built`, and its `$trivia` adds `InnerTrivia<this>`. It uses `this` because the base declares `TriviaSetterOf<this>`.

### `packages/codegen/src/emitters/types.ts::NodeCategories`

```text
// ---------------------------------------------------------------------------
// Node category collection
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/types.ts::storedElementType`

The type of what a slot stores: of one element for a slot stored as a list, of the whole value otherwise. The interface emitter writes it, and the loose builders compare it (`SlotFunctions.states`).

### `packages/codegen/src/emitters/types.ts::emitInterface`

A storage key is optional exactly when its slot is a single optional value: a list's key never is, a possibly-empty list storing `readonly (X)[]` (`[]` when empty) and a `repeat1` list `NonEmptyArray<X>`. A builder input still omits a possibly-empty list: `ConfigOf` and `LooseConfigOf` take input optionality from `RequiredKeys`, which leaves such a list out, and the factory stores `[]`.

A separated list's interface also declares its option storage (`listOptionStorageSignatures`), optional, so a `$with` option setter can write it into the list's data and every surface over the interface inherits it.

`__slotNames__` maps each storage key to its slot's model name (`propertyName`). It is the only place the type level learns a slot's name: `SlotKey` reads it, and through it `ConfigOf`, `LooseConfigOf` and the accessor keys of `WrappedNode`, so the type level never camel-cases, pluralizes or escapes a storage key itself.

Every member of a node interface is `readonly`, its slot getters included: a getter is declared `readonly <name>: () => T` rather than with method syntax, which TypeScript lets a caller reassign, so nothing on a node surface can be swapped without a cast.

#### body

```text
// Canonical-hidden architecture (Option Y): hidden alias-source kinds
// (`_foo`) keep the leading underscore in the declared `$type`.
// Factories stamp `_foo`; `wrapNode` canonicalizes parser-output
// `foo` back to `_foo` before dispatch. The interface's declared
// `$type` is the single source of truth for both producer paths.
```

#### body

```text
// Emit `_<name>: T` storage + `<name>(): T` accessor function
// types at the top level instead of the old `$fields: { name: T }` nested
// wrapper. FieldsOf<T> in @semmetree/types now extracts _-prefixed keys and
// strips the underscore prefix for the ConfigOf derivation.
```

#### body

```text
// Storage keys: `readonly _name?: T` (enumerable, serializable)
```

#### body

```text
// Elidable separated-list positions store holes as `undefined`
// entries (array elision, `[a, , b]`).
```

#### body

```text
// Accessor function types: `name(): T` (non-enumerable at runtime —
// declared here for type-safety so consumers can call node.name()).
```

#### body

```text
// Multiple accessor returns the array type (same as storage type).
```

A kind with setters, or that owns a list, stamps `__slotHints__` (`slotHintMembers`) after its input hints, and after it `__draftSlots__`, the grammar's accessor pairs at the kind's own type (`emitDraftSlots`); the accessors are unchanged.

### `packages/codegen/src/emitters/types.ts::slotHintMembers`

Returns the type-only `__slotHints__` member of a kind interface: one `SlotHint` per setter of the kind's built surface (an optional slot whose read is a never-empty list takes that read in place of its input's arrays, `NonEmptyArray<E> | undefined`, so what it reads passes back; an empty array is the list slot's to take), whose config is the union of the configs of the groups the slot seats (`elementConfigsOf`) and, for the items of a list read through their wrapper, of what an item reads as (`hoistedItemRead`), so a setter takes a read item back, keyed by the setter name that its accessor and `$with` share, `$listView` when `listViewHint` is defined, `$flat` (the union of one `FlatHint` per entry of `groupSeatHints`) when the node seats a group, and `$listSlots` with one `ListSlotHint` per slot `listSlotHints` names, carrying the element config only for a list whose element group has one. `$counted` gives each slot that counts a repeated keyword the keyword's kind id, which its view yields. The node surface types read these hints and never re-derive a slot's input, or whether a kind or a slot holds a list, from storage keys.

### `packages/codegen/src/emitters/types.ts::emitDraftSlots`

The grammar's `DraftSlots<N>`: for each accessor name of the grammar, an object type with that one property, which gives `DraftRead<N, name>` and takes `DraftWrite<N, name>`, under `$trivia` the grammar's comment nodes, and under `$kinds` its namespace map, where `DraftWrite` finds the config of a kind. A kind's interface points at it with its own type (`__draftSlots__`), and `Draft` intersects the entries of the accessors the kind has.

TypeScript lets a property give one type and take another only in a getter and setter pair written out by name; a mapped type has one type for both. Writing the pairs once per grammar and name, not once per kind, keeps the declarations small. The names are those of the slots, of the setters and of the members of a seated group, in alphabetical order, so the text does not depend on the order of the kinds.

### `packages/codegen/src/emitters/types.ts::wrapChildrenListHint`

```text
// Loose-only: strict factories store config values directly, so widened
// literals must never reach Config. See glossary.
```

```text
/** A singular slot whose one kind can be built from a bare list of children
 *  accepts that list directly — the slot's function hands the elements to
 *  the kind's loose builder. The element type is the CONSTRUCTOR TARGET's, not the
 *  wrapper's: a direct-surface wrapper forwards into an inner container, so
 *  its own first parameter is that container rather than an element.
 *
 *  Spelled as the target's element slot type and left for `WidenSlotValue`
 *  to widen, NOT as that kind's `LooseArgs`. The tuple would have been the
 *  tighter derivation, but it names `NamespaceMap`, and a hint sitting on an
 *  interface that the map's own `Loose` projections reach makes the two
 *  mutually recursive — TS answers "excessive stack depth" across the whole
 *  generated surface. */
```

#### body

A kind with a repeated slot takes an array of what that slot holds. A kind with one child takes the arrays its child's slot takes (`shared.ts::defaultArrayKind`), and none where that slot has no default list.

#### body

```text
// Names the same supertype ALIAS the interface's own slot uses. The
// expanded union is the same type, but a 37-arm union multiplies every
// assignability check that reaches it; a named alias compares once.
```

### `packages/codegen/src/emitters/templates.ts::module`

Turns each kind's render rule into its render body (`Body`, `@semmetree/model/render-body`): slot references, presence gates, literal text and seams. `runTemplateEmitter` walks the node map, dispatches each node by its `modelType` to `TemplateEmitter`, and returns the bodies by kind with the seam census and the dropped tokens. `stampStaticSpacing` is the same walk run once before, for the seam stamps the other emitters read.

`render-module.ts` prints the bodies as the grammar's Rust render functions, and `runCodegen` writes them to `.smtree/render-bodies.json`, which the validators read.

### `packages/codegen/src/emitters/templates.ts::SeamBoundaryRecord`

```text
/**
 * One template boundary the SEQ join classified. `left`/`right` are the
 * seam's adjacent characters in template text — a `'}'` left or `'{'`
 * right is template syntax (a slot/tag boundary). A boundary whose
 * outcome is statically constant — fixed×fixed chars, or a tag boundary
 * whose both edge CLASSES are known — is baked into template text
 * (`static-spaced` / `static-glued`). `runtime-varying` is a tag boundary
 * at least one of whose edges varies per instance (or a literal-merge pair
 * is possible for the class combo, which only concrete characters can
 * decide) — the writer's true residue. `runtime-derivable` survives only
 * for list interiors (`staticListInterior`), where baking is still
 * blocked on trailing-trivia edges.
 *
 * `origin` is a census-only fact, orthogonal to `resolution`: it names
 * where the boundary's governing seam arm(s) came from, not how the
 * boundary bakes. `preference` means a kind- or supertype-scoped
 * `options:` declaration reached the seam; `literal-default` means only a
 * grammar-wide `_`-scope declaration did; `fallback` means neither did —
 * the boundary has no `whitespaceChoice` neighbor at all (not
 * token-adjacent, so no declaration could ever reach it), or its
 * neighbor's default arm carries no stamped origin (a separator gap's
 * `whitespaceChoice`, built from `DefaultResolver.resolveSeparator`,
 * which does not track origin — separator gaps are outside this
 * mechanism). When a boundary sits between two independently-resolved
 * seam faces (a token's `after` face and the next token's `before`
 * face), the record reports the more specific of the two
 * (`preference` > `literal-default` > `fallback`) — the same specificity
 * order `resolveLabels` already uses to pick a winning declaration.
 * Never re-derived from address text here or anywhere the record is
 * read; it is read off the `origin` annotation
 * `render-rules.ts::whitespaceChoice` stamps on the seam's resolved
 * default-arm member, via `render-rules.ts::originOfSeamChoice`.
 */
```

### `packages/codegen/src/emitters/templates.ts::SeamCensusSummary`

```text
/** Per-grammar census of template-boundary seam resolutions — the
 *  static-seam-resolution spec's residue report. `preferenceOrigin`,
 *  `literalDefaultOrigin` and `fallbackOrigin` count `boundaries` by
 *  `SeamBoundaryRecord.origin` — the literal-defaults design's measure of
 *  how many boundaries a `_`-scope declaration would still need to
 *  reach. */
```

`cascadeOrigin` counts the boundaries whose seam took its arm from the edge
token's grammar-wide face (origin `cascade`), beside the preference,
literal-default and fallback counts.

### `packages/codegen/src/emitters/templates.ts::EmitCtx::emittedSlotNames`

```text
// Slot storage names already emitted during this kind's tree walk. Two
// DIFFERENT grammar-tree positions can resolve to the SAME merged slot —
// arrays via `lookupSlot` (e.g. python's `if_statement` has
// `repeat(field('alternative', elif_clause))` and
// `optional(field('alternative', else_clause))` feeding one `alternative`
// slot; rust's `tuple_expression` has three separate `elements`
// positions, one inside a CHOICE arm), and singular slots via
// structural-choice distribution (permutation arms sharing one marker
// field, e.g. `readonly` at three positions of
// `public_field_definition`'s modifier choice). Without this ctx-level
// (rather than SEQ-local) guard the emitters would re-emit the merged
// slot at each position, duplicating output; first occurrence wins (the
// occurrences are mutually exclusive at parse time, so one reference is
// the whole slot). Keyed by storage name — `emitSlotReference` resolves
// to storage-key spellings, and storage keys are unique per kind (content-collision
// preflight). Cleared per node in `TemplateEmitter#emitNode` (mirrors
// `visitingHelpers`).
```

### `packages/codegen/src/emitters/templates.ts::EmitCtx::seamBoundaries`

```text
// Seam-census sink (optional so hand-built test ctx literals stay valid):
// the SEQ join appends one record per boundary it classifies.
```

### `packages/codegen/src/emitters/templates.ts::TemplateEmitter.slotSeamNames`

The seam names a slot owns on a node: the slot's own name, plus the token of
each value that is a punctuation leaf, visible or a hidden keyword with punctuation
text, through `slotPunctuationTokenOfNode`. It is the `seamNamesOf` argument the emitter passes
to `gateOptionalSlotSeams`.

### `packages/codegen/src/emitters/templates.ts::TemplateEmitter.armWrittenSeams`

The seam fields a registered choice slot's arms write themselves: `<token>_before`
and `<token>_after` for each token among the slot's seam names, none for a slot
that is not a registered choice. Its enum holds the token as a unit arm that
writes those sites around the token and holds a blank arm that writes nothing,
and prepare fills an unset slot with its default arm, so a seam left in the slot's
presence gate would be written beside an absent token. The emitter hands the set
to `dropSlotSeams` after the gates are built.

### `packages/codegen/src/emitters/templates.ts::TemplateEmitter.mixedSlotKeywordKinds`

The keyword kinds among a slot's literal values, through
`keywordKindOfLiteral`, when the slot also has a value that is not a keyword;
undefined for a slot whose values are all keywords or all punctuation. It is
the `keywordKindsOf` argument the emitter passes to `gateKeywordSlotSeams`.

### `packages/codegen/src/emitters/templates.ts::TemplateEmitter::constructor`

#### body

```text
// Pinned in `RawGrammar.wordMatcher`, carried on `nodeMap.wordMatcher` — NOT recompiled
// here. See `LinkedGrammar.wordMatcher`'s doc comment (compiler/types.ts)
// for why a post-link recompile from `nodeMap.normalizedRules`, the
// wrapper-deleted view, is unsound in general. `?? /\w/` preserves the
// pre-existing no-word-rule fallback.
```

#### body

```text
// EmitCtx for the modelType-dispatching emitter: `rules` (for
// hidden-helper inlining — the normalized/wrapper-deleted view),
// `wordMatcher` (currently unused by emitRule but kept for parity),
// `externals` (token-shape detection), and `nodeMap` (slot back-pointer
// lookup via `slotByRuleId`).
```

### `packages/codegen/src/emitters/templates.ts::TemplateEmitter::finalize`

#### body

```text
// Skip-emit gate: classifyTemplateEmission skips non-user-facing
// nodes, polymorph-form groups, and all leaf modelTypes
// (pattern/keyword/token/supertype/enum/multi), none of which get a
// template file.
```

#### body

```text
// Slot-preservation gate: assert every declared slot appears at least
// once in the emitted body. Set SMTREE_SLOT_PRESERVATION=0 to bypass.
```

### `packages/codegen/src/emitters/templates.ts::renderRuleEdge`

```text
/**
 * Edge class of a RenderRule member's EMITTED form — the tag-boundary side
 * of the seam census. Mirrors `edgeClassesOfKind`'s lattice with one extra
 * value: `'empty'` marks members whose canonical emission is nothing (an
 * `optional` separator literal — see the STRING case in `emitRule`), so a
 * SEQ's edge falls through to its next member. Conditional emissions
 * (optional/array slots) are `varies`: presence itself is per-instance.
 * An injected flank triple reads as the array it wraps.
 */
```

#### body

```text
// Fork the cycle guard per explored member: `visiting` is an
// ancestor-path set and each member is its own path — a shared
// set would make a symbol resolved in one sibling look
// recursive in the next (order-dependent false varies).
```

#### body

```text
// Per-arm cycle-guard fork — see the SEQ case above.
```

A seam choice among a seq's members is skipped: the edge of the seq is
the edge of what the seam sits beside.

### `packages/codegen/src/emitters/templates.ts::ownerSlotNames`

```text
/** The names of `ownerKind`'s slots, derived from the node, for a presence
 *  gate's key. `undefined` when the owner is not a compound. */
```

### `packages/codegen/src/emitters/templates.ts::emitOne`

#### body

```text
// currentKind always populated — the seam census attributes every
// boundary to its owning kind.
```

#### body

```text
// classifyTemplateEmission always skips a hidden, non-user-facing node
// (a hidden tree-sitter-inlined repeat helper is one such node) before
// emitOne is reached — this arm is an unreachable safety fallback.
```

#### body

```text
// 'list' shares 'branch's template emission — see
// isSlotBearingCompound's doc comment, shared.ts.
```

#### body

```text
// emitOne returns undefined for modelTypes that don't get templates
// (supertype / pattern / keyword / token / enum); emit an empty body
// to preserve file presence.
```
### `packages/codegen/src/emitters/templates.ts::emitBranchTemplate`

```text
// ---------------------------------------------------------------------------
// Per-modelType emit functions
//
// Every compositional modelType (`branch`, `envelope`, `polymorph`, `list`)
// has a single spaced render rule, read from the rule table by kind, whose
// body shape is fully captured by `emitRule`.
//
// Exported so the modelType-emit test suite can exercise each function in
// isolation against minimal in-memory fixtures (no NodeMap construction
// required).
// ---------------------------------------------------------------------------
```

```text
// 'list' participates in this scan uniformly alongside 'branch' — see
// isSlotBearingCompound's doc comment (shared.ts).
```

#### body

```text
// Consume renderRule (RenderRule, wrapper-free), not rule (RawRule,
// wrapper-bearing). Wrapper attributes (fieldName, multiplicity,
// separator) are on the leaf rules themselves.
//
// Set the owner, so every slot lookup below resolves within this kind.
```

#### token interior

```text
For a lexed kind the top rule is recorded on the context (`lexedTop`) so `emitRule` glues its members.
```

### `packages/codegen/src/emitters/templates.ts::emitRule`

```text
// ---------------------------------------------------------------------------
// emitRule — RenderRule.type dispatcher
//
// Walks a RenderRule subtree producing the render body (render-body.ts)
// in a single pass.
//
// - Reads the enriched attributes (`fieldName`, `multiplicity`, `nonterminal`,
//   `separator`) directly from the rule.
// - Looks up slot facts (propertyName / storageName / paramName) via
//   `lookupSlot`, by rule id within the owner, rather than re-deriving from
//   names.
// - Reads through an injected flank triple (`flanksOf`) to the array it
//   wraps: the flank choices render through the list view, not the body.
// - Returns body nodes (a slot reference, a presence gate, literal text)
//   — no `$NAME` placeholders, no translation pass downstream; the
//   printers read the body as is.
// ---------------------------------------------------------------------------
```

#### body

```text
// A string literal is a slot reference only when it is a slot:
// `nonterminal: true` (a repeated literal, or an arm of a choice —
// `attributeBuilder`'s table). A field name alone never makes a
// literal a slot; a fielded single literal is `false` and renders as
// its text.
```

#### body

```text
// An optional anonymous separator literal (e.g. the trailing
// `optional(',')` in a comma-list, stamped `multiplicity:'optional'`
// by flatten) has no slot to gate on. Canonical render omits
// it — emitting it unconditionally produces a spurious trailing
// token (`f(a,b,)` instead of `f(a,b)`).
```

#### body

```text
// Patterns are NONTERMINAL slots (classifyByType), so they emit a slot
// REFERENCE, not inline text. A pattern's position must resolve to a
// slot of its kind by rule id. One that doesn't is an error naming the
// kind, so a missing id fails at compile time.
```

#### body

```text
// ENUM handled as CHOICE below via isEnumChoiceRule guard.
```

#### body

```text
// Seq members are joined pairwise: a boundary whose outcome is known here
// is baked into the body, and one that depends on what renders beside it is
// left to the render-time SpacingWriter, which puts a space exactly where
// two word characters, or two characters that would lex as one token, meet.
```

#### body

```text
// Two DIFFERENT grammar-tree positions — possibly straddling a SEQ/
// CHOICE boundary — can carry the SAME fieldName and merge into ONE
// array slot at collect-slots time (see EmitCtx.emittedSlotNames'
// doc comment). `emitSlotReference` is the shared chokepoint that
// dedupes by slot identity, so a member whose subtree resolves to an
// already-emitted array slot simply emits '' here.
```

#### body

```text
// Static seams: `concat` merges adjacent texts into one, which is printed
// as one write, so the render-time writer never sees a seam between two
// static tokens — neither two words ('abstract' + 'class' glued to
// 'abstractclass') nor a punctuation merge-hazard pair ('..' +
// '=>' glued to '..=>', which re-lexes as '..=' plus a dangling
// '>'). The emitter decides such a seam itself: two known characters get a
// space unless a declared seam arm says otherwise, and an arm that would
// glue two word characters is refused (`seam-word-hazard`). A marker edge
// (`MARKER_EDGE`) is always glued.
```

#### body

```text
// A boundary beside a slot: when both sides' edge CLASSES are
// statically known the writer's outcome is a constant — derivable,
// and baked. word×word always spaces; a no-word-seam combo is
// glued only if no literal-merge pair exists for the class combo
// (concrete characters alone decide a possible pair — varying).
```

#### body

```text
// §D-2a seq-unit multiplicity (normalize inline hoist): a `seq` that
// carries its OWN `multiplicity` is an inlined group body whose
// optionality belongs to the sequence as a UNIT — its literals (`=`,
// `->`, `extends`, …) must ride with, and be gated on, the seq's single
// internal slot rather than being individually leaf-stamped (the BLOCKED
// v2 regression). Gate the whole body on the seq's gating slot, reusing
// the EXISTING optional-group machinery (`pickConditionalKey`).
```

#### body

```text
// DRY: the gating-slot resolver is the single source of slot-count
// truth (the inline hoist does NOT pre-count). A seq-unit multiplicity
// group with >1 internal slot cannot be gated on one slot — it should
// have stayed a VISIBLE group; warn (§2d).
```

#### body

```text
// Transparent wrappers — recurse into content. Variant / group have no
// template-level surface of their own; the inner rule's emission is
// what the renderer sees.
// TOKEN and ALIAS have no case: both collapse to `never` under RenderRule
// (types/rule.ts) because `flattenRules` genuinely eliminates both — a
// `token()`/`token.immediate()` wrapper is consumed into `tokenized`/
// `immediate` on its content the same way `alias()` is consumed into
// `aliasedTo`/`aliasedToId`, so neither wrapper survives as its own node.
// Post-normalize aliasing and tokenization are both fully represented via
// leaf attributes (`fieldName`/`aliasedTo`/`tokenized`/`immediate`) other
// cases here already read (see `pickConditionalKey`'s `contentFieldName`
// check).
```

#### body

```text
// Wrapper rule types (field / optional / repeat / repeat1) must not appear in RenderRule
// input — they have been pushed down to leaf attributes.
// FieldRule/OptionalRule/RepeatRule/Repeat1Rule collapse to `never`
// under RenderRule (types/rule.ts), so the former defensive `case
// FIELD: case OPTIONAL:...: throw` arms are unreachable at the type
// level and have been deleted — the exhaustiveness check in the
// `default` branch below still catches any future non-conforming Rule
// variant.
```

#### body

```text
// INDENT and DEDENT are the scanner's depth tokens, which tree-sitter
// gives no bytes to. They print as their own `indent`/`dedent` body
// nodes — `w.indent()`/`w.dedent()` sink calls, never text — because the
// scanner emits the indent token in place of the line break that
// precedes a deeper line, and the dedent token follows the closing
// line's own newline token, so a newline of its own would duplicate it.
// The writer pays the depth after the newline when the next text
// arrives, so a `DEDENT` between that newline and the next statement
// puts the statement at the outer depth.
```

#### body

```text
// Supertype rules are dispatched at the modelType boundary
// (supertype short-circuit in `emitOne`), not inside nested rule
// walks. Reaching here means we're emitting an inline supertype
// reference; defer to per-modelType emit by returning empty.
```

#### body

```text
// The boundary immediately before a SEQ member is a fact of the grammar
// shape, invariant across every occurrence of this rule subtree — once
// decided statically it is stamped onto that member so a repeat visit
// (shared helper rules inlined at multiple call sites) and any other
// consumer of the assembled tree read the fact instead of re-deriving it.
```

A seq member that is a seam choice becomes a `seam` node. The seq join
holds seam parts pending until the next real segment, so the boundary's
own decision (the stamp, or the classification) is made between the real
neighbours and the seams are placed by `joinStaticSeam`; seams before the
first real segment lead the body, seams after the last trail it. The left
rule of a boundary is the last real member, never a seam. A nested group's
body may begin or end with seam nodes (its edge seams); the join peels
those off into the boundary's seam list before reading the edges, so a
statically spaced boundary is written by the seam and never by both the
seam and a literal space.

#### body

```text
// NEWLINE renders as `text('\n')` directly rather than through
// `literalBody`: `isWhitespaceOnly('\n')` is true, so routing it through
// `literalBody` would emit a token seam (`w.token_seam`) instead of plain
// text — a token seam survives a render's end where a plain seam is
// dropped, which would change what a trailing NEWLINE rule does at the
// end of a render. NEWLINE content is exactly this rule's text, not an
// inter-node seam, so `text` is the correct call.
```

#### token interior

```text
The top seq of a lexed kind is joined with adjacency marks instead of seam decisions: every slot and seam after
the first member is preceded by an adjacent mark, and inside a gate the mark sits at the head of each arm so an
absent optional slot leaves no mark behind. The boundary is recorded as static-glued.
```

### `packages/codegen/src/emitters/templates.ts::staticListInterior`

The census verdict for a list's interior boundaries, `runtime-derivable` or `runtime-varying`. It does not change emission: it only returns the verdict.

With a separator, the verdict is derivable when neither the separator's first nor its last character is a word character and neither can join its neighbour: the first character is absent from the join pair table's right-character set, and the last is absent from its left-character set. Without a separator, each element contributes its edge characters: terminal text gives its first and last character, and any other value gives the edge character sets of its kind. An empty terminal or an edge set that is not known makes the verdict varying. Otherwise every (left, right) pair of edge characters is tested for a seam, where a seam is two word characters or a join pair. If no pair is a seam or every pair is, the verdict is derivable; a mix is varying.

### `packages/codegen/src/emitters/templates.ts::warnedMultiSlotGroups`

```text
// §D-2a/§2d — one-time warning when a seq-unit multiplicity group (the inlined
// form produced by `inlineHiddenSeqRefs`) carries MORE THAN ONE distinct
// internal slot. Such a group cannot be soundly gated on a single
// `| isPresent` slot — it should have stayed a VISIBLE group. The emit-time
// gating-slot resolver is the SINGLE source of slot-count truth (DRY); the
// inline hoist deliberately does not pre-count. Diagnostic only — never throws.
```

### `packages/codegen/src/emitters/templates.ts::warnMultiSlotMultiplicityGroup`

#### body

```text
// A unit-mandatory keyed member IS a sound single gate (the unit occurs
// exactly when it is present — pickConditionalKey selects it), so
// multi-slot is only unsound when every keyed member is optional.
```

#### body

```text
// Message label: the distinct internal slot names identify the offending
// group precisely enough for a diagnostic (the hidden source-kind name
// this seq was spliced from is not available here without a metadata
// read — see `RuleBase.splicedBody`; the slot list is sufficient to find
// the site, and dedup below is still keyed uniquely per kind + slot set).
```

### `packages/codegen/src/emitters/templates.ts::restoreEmittedSlotNames`

```text
// Optional and repeat wrappers do not appear in RenderRule; their slot
// facts are leaf attributes on the inner rule, consumed by emitSymbol
// directly.
```

```text
// Reset `ctx.emittedSlotNames` to exactly the given snapshot. Used by
// emitChoice's speculative per-arm probes (see its doc comments): a probe
// whose body is discarded, or later superseded by a longer same-key body,
// must not leave its `emitSlotReference` side effect behind — otherwise a
// LATER reference to the same array slot (the trailing union reference, or
// another arm) would wrongly see it as already-emitted and produce ''.
```

### `packages/codegen/src/emitters/templates.ts::armSlotKinds`

The kinds a choice arm admits into the slot it carries: the names of its
symbol members, a supertype standing for its members. A fixed token beside
them (`isFixedToken`) is the arm's text and admits none, while an arm with
nothing but that token, whatever seams are around it, admits the token's kind
(typescript's `empty_statement` as a `for` condition). `undefined` when the
arm carries no symbol or more than one, since a literal cannot be gated on
two slots at once.

### `packages/codegen/src/emitters/templates.ts::withFieldOnCarriers`

A choice's field name pushed down onto the members that carry a slot, so
each arm emits as the parser tags it: the symbol takes the field, a literal
beside it stays the arm's own text. Tree-sitter tags that literal with the
field too, and the wrap layer drops it as punctuation, which is why the
template must print it.

### `packages/codegen/src/emitters/templates.ts::emitKindGatedLiterals`

The arms of a choice that share one slot and differ only by the literal they
put beside it, folded into the slot once with each literal gated on the kinds
its arm admits (`IfArm.kinds`). `for (init; cond; inc)`: the initializer's
expression arm ends in `;` and its declaration arms do not, so the `;` is
written when the initializer is an expression; the condition's `empty_statement`
arm carries its own `;`, so the gate names the expression kinds only. Arms
with the same residual merge their kinds. Nothing else about the choice
qualifies: an arm without a slot (the literal-fallback shape), an arm with
two, or a residual that is not literal-only leave the choice to the other
resolutions. Arms whose text before the slot differs, and a lone fixed-text
leaf arm beside arms that put text before the slot, have that text gated the
same way, on the kinds its arm admits (`leadGatedLiterals`): Go's `var_spec`
writes `=` only when its slot holds an `expression_list`, not the lifted
`var_spec_arm`. That needs every arm's kinds to expand (supertypes through
`concreteKindsOf`) to at least one kind, and no kind admitted by two arms that
write different text; otherwise the choice is left to the other resolutions,
as Java's `string_literal` is, whose `"` and `"""` arms admit the same
fragments. An arm that is a
literal kind alone (`empty_statement`, whose whole rendering is `;`) has no
slot in its body; it counts as the slot with nothing beside it, since the
slot renders that value as itself; so is an arm whose one admitted kind is a
fixed-text leaf and whose body is only the slot and its seams, which is how a
field-wrapped `empty_statement` emits (the leaf's own seams are not written
around the slot). Arms compare their text before the slot without the slot's
join marks, which say what can stand beside the slot in that arm and so differ
between arms that write the same; the slot is written once for all of them, so
it gets the marks of every arm (`withSlotArms`); a choice in which no arm keeps text before the slot (every arm a lone fixed-text leaf) is left to the other resolutions. Tried first in `emitChoice`, before the
slot lookup, on both the fielded choice (`field(x, choice(...))`) and the
plain one, so the weight-based arm merge never gets to keep one arm's
literal for every value. `SMTREE_TRACE_GATED=<kind>` prints why a choice of
that kind was left alone.

### `packages/codegen/src/emitters/templates.ts::emitChoice`

A choice whose arms share no slot lowers to one block per arm, each gated on its own slot. When arms share a slot, assemble has stamped the choice's partition (`choicePartitionsOf`) and `emitPartitioned` renders it: `flatSlotBody` for a flat one, the stamped tree of tests for a chain, and the stamped `shared-slot-choice` failure for a refused one.

#### body

```text
// Every choice that surfaces as data is a registered slot — there is no
// "positional choice" anymore (kind-named slots). Look the slot up by the
// choice's rule id (the flatten-stamped `fieldName` case resolves via
// lookupSlot's fieldName→storageName fallback) and emit it FROM THE SLOT
// through the shared `emitSlotReference` (feedback_ruleid_backpointer) — no
// first-arm-pick (which dropped the other arms + the separator), no
// per-site name re-derivation.
```

#### body

```text
// Union-slot routing (2026-07-21 design §2): a fieldless structural
// choice that routed its unnamed-nonterminal arms into ONE union slot
// resolves here BY THE CHOICE's rule id. The MODEL made the routing
// decision at slot-derivation time — do NOT re-run the gates on this
// rule object: the render tree's choice can be a DIFFERENT rebuild
// sharing the same id (fanOutSeqChoices/factorChoiceBranches), whose
// arms partition differently (observed: python dict_pattern_group1's
// render variant carries a fieldless seq arm). The union-backed
// condition is structural: the slot was built FROM this choice
// (unnamed + sourceRuleIds carries the choice id).
//
// Mixed row (named arms + union arms): the union slot is only PART of
// the choice's surface. Emit every non-union arm as a presence-gated
// block (gated on the arm's own discriminating slot, so its ambient
// literals cannot leak when the parse took another arm), then the
// union reference (self-gated by emitSlotReference when optional).
// Arms are deduped BY GATE KEY — rebuild variants of one arm project
// onto the same slots and must reference them once (the phi2 lesson:
// never emit one block per arm for arms sharing slots); the longest
// body wins (it carries the fullest literal shape, e.g. the seq[3]
// `key ":" value` variant over the seq[2] rebuild).
```

#### body

```text
// Array-slot marks produced by the WINNING body per key (see
// restoreEmittedSlotNames' doc comment) — only committed to
// `ctx.emittedSlotNames` for real once we know which bodies
// actually survive into the returned text.
```

#### body

```text
// The arm's EMITTED BODY is the authority on what it references —
// structural partitioning is unreliable here because the render
// tree's choice can be a different rebuild than the derive
// tree's (arms appear as bare hidden symbols whose slots only
// materialize through inline-splicing, e.g. python
// dict_pattern_group1's `_key_value_pattern` kv arm). The
// body's FIRST slot reference is the arm's discriminating
// presence key, validated against the owning node's slots
// (never gate on a name absent from the node struct — the
// generated Rust body would reference a field that does not exist):
//  - no reference → nothing gateable (pure-literal arm) → skip;
//  - reference IS the union slot → the arm is union-covered
//    (e.g. ts rest_pattern's member_expression arm) — emitting
//    a block would double-render it → skip.
// Arms are deduped BY KEY — rebuild variants of one arm project
// onto the same slots and must reference them once (the phi2
// lesson: never one block per arm for arms sharing slots); the
// longest body wins (fullest literal shape).
```

#### body

```text
// No back-pointer slot but a flatten-stamped fieldName (a `field()`
// around a choice whose members carry no fieldName): emit by the field
// name directly.
```

#### body

```text
// No slot, no fieldName. In order:
//
// - a choice whose arms share slots has a partition (`emitPartitioned`);
// - where every arm that writes a slot can be gated on one of the owner's
//   slots, each arm is a block gated on its own, and one fires at runtime;
//   a single literal arm beside them is their fallback;
// - otherwise the first arm that writes anything is written: a choice of
//   literals alone (punctuation alternates), or one with no registered slot.
```

#### body

```text
// Unregistered choice whose EVERY non-empty arm carries its own
// discriminating slot (validated against the owner's node struct):
// arms are mutually exclusive at runtime, so emit ALL of them as
// presence-gated blocks — same mechanism as the union-backed mixed-row
// path above, just with no union reference appended. First-arm semantics
// here silently dropped every later arm (e.g. rust `_attribute_group1` =
// choice(seq('=', value), arguments): the `arguments` arm vanished and
// the seq arm's bare `=` leaked into argument-form renders).
```

#### body

```text
// A PURE-LITERAL arm (no `{{ }}`/`{% %}` markers at all — e.g. ts
// member_expression's plain `.` arm alongside its `optional_chain`
// arm) has no slot to gate on, but it's a legitimate "default"
// branch for an otherwise-gateable choice, not something to drop.
// Track it separately from genuinely-ungateable arms (which DO
// reference something but have no valid gate key — those still
// bail below, since emitting only the gated arms would lose real
// content with no fallback to catch it).
```

#### body

```text
// A non-empty, ref-bearing arm with nothing valid to gate on —
// emitting only the gated arms would drop it. Fall back to
// first-arm below.
```

#### body

```text
// Raw (unwrapped) body per key, kept alongside each arm's gated
// block so a literal
// fallback arm (below) can be spliced into a single if/elif/else
// chain instead of a concatenation of independent blocks.
// An arm already gated on its own key alone (an optional slot,
// `if body → body`) keeps what that gate holds (`selfGatedBody`), so
// `choice(field('body', block), ';')` renders `if body … else ;`.
// `undefined` for any other arm that needs no gate (see the `every`
// check below before using this). A literal fallback arm is text,
// spaces, adjacency marks and the token's own seams
// (`isLiteralOnly`): Java's `;` carries its `semi_before` seam.
```

#### body

```text
// See the union-backed branch above for why array-slot marks must stay
// speculative (snapshot/restore per arm) until we know a body survives
// into the returned text.
```

#### body

```text
// ungateableArm, or fewer than 2 distinct keys with no usable literal
// fallback: falls through to the first-arm-wins loop below. Every
// per-arm probe above was already rolled back, so
// `ctx.emittedSlotNames` is unchanged by this block.
```

#### body

```text
// Pure-literal or unregistered choice — emit the first non-empty arm's text.
```

### `packages/codegen/src/emitters/templates.ts::selfGatedSlotUnits`

Splits an arm body into self-gated slot units: each is a slot (`unitSlotOf`) together with the seams named for it. A `<slot>_after` seam right after the slot joins that slot's unit, and a `<slot>_before` seam right before the next slot joins the next unit. Real gen emits templates in a spaced pass and a seamed pass, and only the seamed pass's bodies carry seams. Keeping a slot's seams in its unit lets both passes take the flat path for the same choice. A tight join joins the unit of the slot it leads into, inside that slot's test, so it is written only with the slot. Returns null when anything else appears: literal text, a seam named for no neighbouring slot, a tight join that leads into no slot, nested gates, or a gate over more than its own slot. Each unit comes in two forms (`SlotUnit`).

### `packages/codegen/src/emitters/templates.ts::SlotUnit`

One slot of an arm body with what is written beside it: `tested` writes the slot under its presence test, and `untested` without one. `untested` is `undefined` when the arm itself tests the slot. Two arms agree on a slot when their `tested` forms are equal, whether or not each arm tests it.

### `packages/codegen/src/emitters/client-utils.ts::resolveTriviaTypeNames`

The type names a side's entries may be: each trivia kind's own node type (`triviaKinds`), sorted and deduplicated, a kind that a trivia supertype covers spelled through that supertype (rust's `Comment | Layout`; scm's concrete `Comment`). A supertype is the union of its members, so naming it admits nothing they don't; the admitted set is the concrete members, among them `tight` and the depth members, and the grouping keeps the names a reader knows.

### `packages/codegen/src/emitters/client-utils.ts::buildTriviaNodeType`

The union of the grammar's trivia kind types, `AnyUntypedNode` when it has none: what a stored trivia entry is, and so what the `$trivia` getters return. It is the `trivia` member of the grammar's type map (`emitGrammarTypeMap`).

### `packages/codegen/src/emitters/client-utils.ts::module`

Builds the input of the grammar's `utils.ts`: its trivia facts (`triviaFacts`) and the runtime bound to its type map (`bindRuntime`), destructured as `isNode`. Every other runtime helper is grammar-free and generated code imports it from `@semmetree/common/utils`. The binding stays in its own module rather than `api.ts`: the factories index calls `hoist` while it loads, and `api.ts` reads `ir` while it loads, so a factory importing the runtime from `api.ts` would reach `ir` before it is initialised.

### `packages/codegen/src/emitters/inputs/utils.ts::TriviaFactsInput`

The facts behind `triviaFacts`, the grammar's `TriviaFacts<TSKindId>` (checked with `satisfies`, so its `kindName`, which the emitter spells from `KIND_NAMES`, takes only the grammar's kind ids), which the language hooks carry to the engine and a node's `$trivia` reads through its engine:
- `kinds`, the trivia kind names (`triviaKinds`); the runtime refuses a node or kind id of any other kind, saying it is not an extra;
- `whitespace` (`whitespaceTrivia`; the run's source and flags, and each text's kind id), when the grammar has lexical extras: loose text the extras run accepts becomes the kind id of the whitespace kind spelled exactly so, and any other such text is refused;
- `rebuildWrappers` (`rebuildWrapperKindIds`), engine plumbing: the kind ids of what a rebuild constructs around an existing node;
- `layout` (`layoutTriviaKindIds`): the kind ids of the trivia members that spell layout rather than content, which a consumer that prints content without format leaves out (`seatTableSides`);
- `innerRegions` (`innerRegions`), engine plumbing, as pairs of kind id and regions: for each kind with an inner side, the storage keys inside its inner gap, over which a built node's emptiness is judged;
- `namedUnits` (`namedUnitKindIds`), engine plumbing: the kind ids stored for a node the parser names, the only stored units that own sides inside that gap.

The render engine passes both sets to `createNativeEngine` (`emitRenderEngine`), so the engine's trivia view and a tool's view built from the engine's facts answer from one emitted set.

The facts carry no `comment` builder and no render or edit: a node renders and edits through the engine it belongs to. A grammar with a default trivia form passes its comment builder in the language hooks' `trivia` (`emitApi`), where `api.ts` imports the coercer.

The emitter adds `innerKinds` (`INNER_SITES`), the kinds with an inner side, and freezes `triviaFacts` with its whitespace run table.

### `packages/codegen/src/emitters/client-utils.ts::queryRoutesOf`

How the parser delivers a slot's children, read from its values: a value with a field label (`parseName`) arrives under that field, and a value with none arrives untagged, as one of its concrete kinds (`expandToConcreteParseKinds`). A named slot's values carry its field, so it reads by that field alone; a slot that holds a fielded occurrence and a bare one reads both ways. The node's `#[slot]` attributes are derived from it, so the native read routes children by it, and a query reads a slot through that read.

### `packages/codegen/src/emitters/client-utils.ts::querySlotRows`

Each kind's slots, by stamped kind id: the accessor a node reads the slot through (`propertyName`), the slot's number among the kind's native node slots (`render-module.ts::nodeSlotNumbers`), the keyword when the slot holds that keyword's presence (`keywordPresenceValue`), and the key the node stores the slot under (`storageKeyOf`). The storage key pairs an accessor with what the node data and its records are keyed by: node JSON writes a unit child's comments, which its parent's unit sides hold by storage key, under the accessor that reads the unit. The keyword is the one fact that tells a boolean slot from a text slot: the recorder gives such a slot a member with only `eq(boolean)`, and a portable read reads its `true` as the keyword's text, the source text the native walk reads. A query condition compiles on the client to these numbers, so the native evaluator knows no slot names and routes the slot by the read's own router. A slot that counts a repeated keyword needs the keyword's kind id, which its view yields once per keyword, so the emitter refuses one whose keyword has none (`counted-keyword-without-kind`). A slot with no field in its kind's native node cannot be numbered, and the emitter throws, as it does for a slot read as `is` (`RECORDER_FLAG_KEY`), the recorder's flag test. A kind with no slots has no row. Two nodes stamped with one kind id must agree on the row, and the emitter throws when they do not.

### `packages/codegen/src/emitters/client-utils.ts::throughOf`

A slot's `through`, from `chainStepsOf`: each node's kind id and slot number, and the level that holds the list. Nothing for a slot whose accessor returns what it holds. A step without a kind id or a number stops the build, since a query would otherwise test the wrong node.

### `packages/codegen/src/emitters/client-utils.ts::heldTypesOf`

The ids of the kinds a slot's accessor can give: those the last slot it reads through holds, a supertype or an enum as its members. Every kind an item of the slot can be has an id, since a condition on the items would otherwise never be about it, so one without stops the build.

### `packages/codegen/src/emitters/client-utils.ts::namedUnitsAt`

The words a slot shows as named, by the kind number a node holds them as. A query returns such a word, and leaves out any other word the slot holds. It is an answer of the slot, not of the word: rust's `+` is one as the content of a macro's tokens and none as the operator of `a + b`. Two sources make it, the same two the native walk reads (`CellShape::shows_named`): a word whose own kind, or whose enum of words, the parser names, and a token the slot shows under a named kind (`listedTokens`). An enum is kept whole until its name is asked, as its members alone have none. `namedUnitKindIds` is the list over the whole grammar, which answers a different question and disagrees with it in four languages. `querySlotRows` puts it on each slot as `named`, and the utils module writes it into `visitStored`, the generated function that hands a query what a node holds in object storage.

### `packages/codegen/src/emitters/client-utils.ts::holdingBoth`

One slot of a row for a kind id two nodes share, holding what it holds in either. A reader has only the id, so it cannot tell the two apart.

### `packages/codegen/src/emitters/client-utils.ts::RECORDER_FLAG_KEY`

The member a `where` recorder tests a flag by (`common/src/query.ts::flagRef`), which no slot may be read as.

### `packages/codegen/src/emitters/inputs/utils.ts::QuerySlotInput`

One slot of a kind, as the generated functions about slots are written from it (`slotsModule`, `emitUtils`): the accessor a node reads it through, its number, the keyword when the slot holds that keyword's presence, the key the node stores it under, the keyword's kind id, `blank` when the slot's blank arm reads as `null`, the spellings of a slot whose grammar spells a member more than one way, `through`, what its accessor reads through, which `querySlotPaths` answers, and `held`, the ids of the kinds its accessor gives, which `querySlotKinds` answers.

### `packages/codegen/src/emitters/pinned/utils.ts::emitUtils`

Writes the grammar's `utils.ts` through the pinned builders: `triviaFacts` frozen and checked with `satisfies`, `structure` as a frozen object keyed by kind id, `querySlotPaths` and `querySlotKinds` as a `switch` on the kind and the slot over one constant per distinct answer, and the runtime bound to the type map and destructured as `isNode`. The language hooks carry the structure table to the engine, where `verifyStructure: 'runtime'` checks each built node against its kind's row.

### `packages/codegen/src/emitters/inputs/utils.ts::QueryPlaceInput`

Where a record of the kind holds the slot in arena storage (`recordPlacesOf`): the word of its cell, with whether that names a list, or the word of its keyword, with its bit or as a count. The utils module writes it into `visitPlaces` as constants.

### `packages/codegen/src/emitters/inputs/utils.ts::WhitespaceFactsInput`

The whitespace facts of a grammar with lexical extras: the run's source and flags, and the kind id of the whitespace kind spelled by each text.

### `packages/codegen/src/emitters/inputs/utils.ts::UtilsEmitInput`

What `src/utils.ts` says: the name of the grammar's type map, the trivia facts, each kind's query slots and its structure row, all as data a child process can receive (pairs, not maps).

### `packages/codegen/src/emitters/client-utils.ts::utilsEmitInput`

The input of `utils.ts`, from the node map: the type map's name, the trivia facts as the node map states them with the trivia kind names sorted, the query slot rows and the factories emitter's structure table by kind id.

### `packages/codegen/src/emitters/client-utils.ts::EmitClientUtilsConfig`

What `utilsEmitInput` reads: the grammar, its node map and inner-side context, the trivia kind names and the structure table.

### `packages/codegen/src/emitters/emit.ts::module`

```text
/**
 * emit.ts — single-loop orchestrator for all codegen emitters.
 *
 * Replaces the independent `emitXxx()` calls in `generate.ts` with ONE
 * entry point (`emitAll`) that iterates `nodeMap.nodes` once and
 * dispatches to every emitter per node.
 *
 * Emitters that already have `collect()` namespace APIs
 * (factory, from, wrap, templates) get true per-node dispatch in the loop.
 * Emitters that use category collection or complex multi-pass patterns
 * (types, ir, is, consts, test, clientUtils,
 * typeTests) run their existing `emitXxx()` function during finalize —
 * they keep their own internal loops for now, but the architecture is
 * set up for future migration to per-node dispatch.
 */
```

### `packages/codegen/src/emitters/emit.ts::EmitAllResult::rootTreeTypeName`

```text
/** Name of the `wrap.ts` alias for the root kind's wrapped surface — the
	 *  return type `engine.ts` gives `parse()`. */
```

### `packages/codegen/src/emitters/emit.ts::dispatchNodeMapByTaxonomy`

`envelope`, `branch` and `polymorph` share one case: their bodies were
byte-identical. The from() emitter runs for all of them regardless of the
hoisted split — a hoisted form still needs its coercer, and `_fromMap` is
keyed off the same `classifyFromEmission` the dispatch reads, so withholding
the emission here would leave the map referencing a function nobody wrote.
Only the factory, wrap, template and render-module emitters take the
`emitGroup` path when the node is hoisted.

#### body

```text
/* template/render-module still share 'branch's full slot-based
			   emission for 'list' kinds (deliberately — template rendering is
			   generically slot-based by design) — see isSlotBearingCompound's doc
			   comment (shared.ts). wrap.ts, factories.ts, and from.ts instead have
			   their own dedicated emission reading `AssembledList`'s real fields
			   directly — see `handleListParts` (wrap.ts),
			   `emitSeparatedListFactory`'s doc comment (factories.ts), and
			   `emitSeparatedListFrom`'s doc comment (from.ts). */
```

### `packages/codegen/src/emitters/emit.ts::classifyRenderModuleEmission`

Whether `emitAll` emits the render module: only when asked to and for a grammar semmetree knows. The parser's id tables are always present, because `emitAll` requires them.

### `packages/codegen/src/emitters/engine.ts::EmitEngineConfig`

```text
/**
 * Emits the per-grammar engine surface, split across two files so that
 * rendering never depends on parsing.
 *
 * `render-engine.ts` holds the render / edit half and imports
 * no wrapper. `engine.ts` adds `parse()`, which does need `wrap.ts`. The
 * split is load-bearing, not cosmetic: constructed nodes carry `$render()`,
 * so `factories -> utils -> boundary` reaches the render half; if that half
 * also carried `parse()`, it would pull `wrap.ts` and close a cycle back
 * onto `factories.ts`.
 */
```

### `packages/codegen/src/emitters/engine.ts::spelledTriviaBuilders`

The rows of the model's spelled-trivia table as the generated api writes them: one per opening and closing text of each kind, with the builder that takes text spelled so. An own-text leaf (`ownTextLeaf`) is built by its raw builder with the `affix` toggle off, since that is its spelled form; any other kind, a polymorph parent among them, by its coercer, which reads the spelled form itself. Empty when the grammar has no table.

### `packages/codegen/src/emitters/engine.ts::EmitEngineConfig::rootTypeName`

```text
/** The grammar's root kind interface name (e.g. `SourceFile`) — types
	 *  `createEngine`'s diagnostics so `parseAndRead(...).root` needs no cast. */
```

### `packages/codegen/src/emitters/engine.ts::EmitEngineConfig::rootTreeTypeName`

```text
/** The `wrap.ts` alias for the root kind's wrapped surface (e.g.
	 *  `SourceFileTree`) — `parse()`'s return type. Emitted by the wrap
	 *  emitter from the same table that types `wrapNode`. */
```

### `packages/codegen/src/emitters/engine.ts::EmitApiConfig`

The configuration an api emitter takes: `EmitEngineConfig`, plus `rootKinds`, the kind ids a parse's root can have.

### `packages/codegen/src/emitters/node-model.ts::module`

Emits `node-model.json5`: a structural dump of the assembled `NodeMap` (each kind's model type, slots with per-value multiplicities, supertype subtypes, polymorph forms), so tools read a grammar's shape without re-running codegen. It writes each fact once: no field a reader derives from another (`node-model-read.ts`) and no field nothing reads. Nodes are sorted by kind so diffs are stable.

### `packages/codegen/src/emitters/node-model.ts::buildNodeModel`

Collects the polymorph wires once (`collectPolymorphWires`, silent) and hands each parent's wire set to `seatOf`, so the seats the model stamps are the routes the overlay emits from the same id tables. `emitNodeModel` passes the generator's `generatedIdTables` through for that reason.

Each kind's factory-map slots go to `serializeNode`, and a kind with factory slots but no factory shape throws: readers rebuild factory slots only for kinds with a `factoryShape` (`factorySlotMetaOf`).

`textLeavesThrough` publishes `transparentEnvelopeTextLeaves` per envelope, so the loose source emitter predicts which bare strings the coercer routes through an envelope.

`root` is the grammar's root kind (`NodeMap.root`, the first rule), so tools reparse a rendered root without naming it per grammar.

Each kind that takes a bare input on the loose surface also carries `bareAccepts`: the kind names its bare input admits, transitively, read from the same `bareAcceptClosure` the from emitter turns into `_BARE_ACCEPTS`. A tool that has to predict what the coercer wraps (the loose rebuild printer) reads the stamp rather than re-walking wrappers and lists. The kind entries come from the same `collectKindEntries` call the from emitter makes, so the two closures cannot differ.

`displayUnions` is `NodeMap.displayUnions` as a record sorted by display name: each display name with the storage rules tree-sitter shows under it. Validators read it to tell apart the storage kinds behind a shared display (`packages/tools/src/validate/display-families.ts`).

### `packages/codegen/src/emitters/kind-discriminant.ts::module`

```text
/**
 * Shared helpers for emitting `$type` discriminants per the KindID
 * runtime migration design (2026-04-30): runtime objects carry numeric
 * `TSKindId.X` discriminants where `X` is the parser.c-derived ID.
 *
 * Kinds without a parser symbol (TSGrammar-only inlined rules) fall
 * back to string-literal discriminants — they never carry a runtime
 * `$type` on a parsed tree, but emitter sites that reference them
 * still need *some* expression.
 *
 * Used by both `types.ts` (interface declarations) and `factories.ts`
 * (factory body literals) so both surfaces agree on the same
 * discriminant expression for each kind.
 */
```

### `packages/codegen/src/emitters/index-file.ts::indexEmitInput`

Nothing: every grammar writes the same `index.ts`.

### `packages/codegen/src/emitters/index-file.ts::descriptorEmitInput`

What `descriptor.ts` depends on: the grammar's name, its language API type's name, the model's file types, and, for a bound grammar, the specifiers of its portable surface and of its map, with the map's name.

### `packages/codegen/src/emitters/node-projection.ts::NodeLiteral::immediate`

```text
/** Grammar-immediacy stamp of an INLINE terminal value (`token.immediate`
	 *  threading) — kind-named literals resolve immediacy via their kind
	 *  instead (`isImmediateLeafKind`); inline terminals have no kind to
	 *  look up, so the stamp must ride the literal itself. */
```

### `packages/codegen/src/emitters/node-projection.ts::terminalNodeLiteralForKind`

```text
/** The node literal a kind name contributes: its storage target's
 *  fixed text and resolved symbol when that target is a fixed-text leaf
 *  (`isFixedTextLeaf`: a keyword or token, reached through a
 *  single-subtype supertype chain), else `undefined` — an enum target has
 *  a member set, not one literal. */
```

### `packages/codegen/src/emitters/node-projection.ts::isConcreteNodeNode`

#### body

```text
/* 'list' shares 'branch's node-concreteness — see
		   isSlotBearingCompound's doc comment (shared.ts). */
```

### `packages/codegen/src/emitters/node-projection.ts::NodeProjection::wireIds`

Every id a kind's values are stored under, by kind, gathered from every
literal component before the literal list dedupes by kind and text. A
hidden fixed-text kind (rust's `_range_expression_unbounded`) is spliced out of
the parse tree, so its values arrive under the token that spells it (`..`);
the fixed literal's own decoder accepts these ids beside its own
(`collectFixedLiterals`).

### `packages/codegen/src/emitters/node-projection.ts::collectNodeLiterals`

Also records `wireIds`: each literal's resolved id under its kind, for every
site, including the kind-derived literals the list then drops.

#### body

```text
/* The node-kind guard only applies to KIND-DERIVED literals (their `kind`
		   names a real native node, whose struct already covers the value — a
		   Literal unit variant would duplicate it). Bare literal TEXTS must not
		   be name-matched against node kinds: a keyword text that happens to
		   spell a rule name (e.g. python's `'type'`) is a DIFFERENT parser
		   identity (anon token) and dropping it here left the anon token's kind
		   id with no AnyNode arm at all. Genuine id collisions are deduped
		   at arm emission (emittedNodeIds). */
```

### `packages/codegen/src/emitters/consts.ts::module`

Emits `consts.ts`: the runtime tables generated code reads from the grammar
package itself. Consumes the NodeMap directly.

### `packages/codegen/src/emitters/kind-id-rust.ts::module`

```text
/**
 * Per-grammar Rust `KindId` constants emitter (Phase B prep, 2026-04-30).
 *
 * Outputs a single `kind_ids.rs` source that exports one `pub const`
 * per kind in `kindEntries`, matching the TS-side `TSKindId` enum values.
 *
 * Keys use SCREAMING_SNAKE_CASE derived from the PascalCase `typeName`
 * that `kindIdMemberName` returns. Leading underscores are preserved for
 * hidden-kind sources (e.g. `_FieldIdentifier` → `_FIELD_IDENTIFIER`).
 *
 * This emitter is intentionally **not wired into `generate.ts`** yet —
 * Phase A is still landing. Export-only; the CLI will wire it after Phase A
 * merges to avoid concurrent-edit conflicts on `generate.ts`.
 *
 * Reuses `collectKindEntries` + `kindIdMemberName` from `kind-discriminant.ts`.
 * No logic is duplicated — those two helpers are the single source of truth
 * for the kind-to-member mapping.
 */
```

### `packages/codegen/src/emitters/factories.ts::module`

```text
/**
 * Emits factories.ts — consumes NodeMap directly.
 *
 * Owns ALL factory string generation. Rule.ts exposes the IR
 * (AssembledNode class hierarchy, derivation functions) but does
 * not know how to spell a factory. This file dispatches on
 * `node.modelType` and calls model-specific helpers locally.
 */
```

```text
/**
 * Taxonomy-keyed factory dispatch namespace.
 *
 * Callers provide the output buffer per run so collection state stays
 * instance-local instead of living in module globals.
 */
```

### `packages/codegen/src/emitters/shared.ts::isOneOf`

The source of a comparison of `name` with each of the given expressions, `false` for none. Generated code states such a test in place of a list it would search.

### `packages/codegen/src/emitters/shared.ts::keyTest`

The source of a function that tells whether a property name is one of a config's keys (`oneOfTest`), as the shared helpers take it in `keys`.

### `packages/codegen/src/emitters/shared.ts::oneOfTest`

An arrow function that says whether its argument is one of `texts`, as comparisons. It stands wherever a generated call used to pass a list to search.

### `packages/codegen/src/emitters/shared.ts::kindEnumTextEntries`

The text → discriminant rows of a slot that stores kind ids. A row's id is the one stamped on the enum's own record, or the anonymous token's, never the one a rule of the same name has: python's keyword `type` is not the rule `type`. Each row is flagged `keyword` when its text is a keyword: a fixed-text leaf whose model type is `keyword`, an enum member whose kind (or literal's catalog kind) is a keyword kind, or a terminal whose literal's catalog kind is one. Fixed-text values resolve through `fixedTextEntryOf`, the same derivation `emptyDefaultOf` uses for a default. A row whose kind is a layout kind (`layoutTokenKindsOf`) is flagged `layout`: the member list keeps it, because the slot still stores that kind's id.

### `packages/codegen/src/emitters/shared.ts::storedLeafTextEntries`

The text → discriminant rows of one leaf kind stored as a kind id: its one text when it is fixed, or an enum's member texts, by the rows `kindEnumTextEntries` gives a slot that holds the enum. A leaf a slot reaches through a supertype is no arm of its own, so its texts are not among that slot's rows.

### `packages/codegen/src/emitters/shared.ts::kindEnumSpelledEntries`

`kindEnumTextEntries` without the layout rows: the rows that carry a text a caller may spell. The loose text table and the keyword table read it, so no layout text survives in a slot's own enum; a refine form's pinned literal reads the complete rows, because it selects a stored kind rather than a caller's spelling; the slot's empty default still names the layout kind's id.

### `packages/codegen/src/emitters/shared.ts::fixedTextEntryOf`

Exported so an alias over a keyword resolves its content the same way. The text → discriminant row for one fixed-text value — a reference to a fixed-text leaf, or a literal terminal — or `undefined` for any other value or one with no catalog kind. The result carries the catalog row (`row`) its text was made from. A leaf reference resolves its wire identity through `keywordRefWireIdentity`; a literal resolves through its stamped `resolvedKindId`, falling back to the catalog row for its text.

### `packages/codegen/src/emitters/shared.ts::catalogRowOfId`

The row of the kind catalog with the given id; none for no id or an id the catalog does not list.

### `packages/codegen/src/emitters/shared.ts::isKeywordKindIn`

True when a kind name is a keyword kind in the node map; the test behind every text row's `keyword` flag.

### `packages/codegen/src/emitters/factories.ts::takenKeywordEntries`

The keyword texts a slot takes as their own kind where they are given as text: the `keywordArmTextEntries` of a slot stored as a mixed enum, and none otherwise. The loose resolver's keyword table and the portable build table both read it, so the two builds take the same texts.

### `packages/codegen/src/emitters/factories.ts::keywordArmTextEntries`

The slot's keyword-arm rows: `kindEnumTextEntries` filtered to `keyword`. The single source for both the loose keyword extraction table and the strict keyword-text check.

### `packages/codegen/src/emitters/factories.ts::seatedKeywordTexts`

The keyword-arm texts a slot refuses as a word's text: the texts of `keywordArmTextEntries` when the slot's text leaves include the grammar's word kind, else none. A slot whose word leaf cannot be seated has nothing to confuse with its keyword arms. `wordSiteOf` adds them to the slot's site.

On a fold's slot it keeps only the keywords that every kind under the fold refuses, read from the slots stamped under it (`foldedSlots`). The builder does not know which grammar kind it builds, so it can't refuse a text that is a word in one of them: in python's `rest_pattern`, `_` is the wildcard in a case pattern and a plain name in a parameter. A kind whose slot seats no word takes no text there, so it is not counted. The rest go to `foldKeywordEntries`.

### `packages/codegen/src/emitters/factories.ts::foldKeywordEntries`

The keyword rows of a fold's slot that `seatedKeywordTexts` leaves out: the keywords only some kinds under the fold refuse. The node type carries them with their kind ids (`__foldKeywords__`), so a node narrowed to one of those kinds refuses its own.

### `packages/codegen/src/emitters/factories.ts::slotStorageFromValueExpr`

#### body

```text
// The storage type the node interface declares for this slot
// (types.ts: a kind-enum member id, or an array of them).
```

### `packages/codegen/src/emitters/factories.ts::slotStorageExpr`

A slot that can default to its empty form stores `orDefault(<config value>, () => <empty factory>())` and never `<config value> ?? <empty factory>()`: the `??` expression reduces the union of the two operands, which exceeds the checker's depth when one holds a node's `.Bound` beside its storage type.

#### body

```text
// types.ts declares every multiple field's accessor as always returning
// an array, never `| undefined` — storage draws no distinction between
// "empty array" and "absent" for array-shaped slots; "must have at least
// one" is enforced elsewhere (the Config type's required key, or
// a `'runtime'` engine's structure verifier), not by leaving storage
// `undefined`. Default here unconditionally for any multiple field so a
// bypassed/omitted value still stores `[]` rather than `undefined`.
```

#### body

```text
// A required field alongside an optional sibling (e.g. async_block's
// body next to move) is what makes `config` itself defaultable to
// `{}` (argumentOptional, above) — reading it bare would then silently
// store `undefined` instead of the empty construction that field's own
// omission means. `emptyDefaultOf` is the same fact `emitBranchFrom`
// (from.ts) already applies on the loose surface.
```

### `packages/codegen/src/emitters/factories.ts::defaultedValueExpr`

A slot's value expression with its omission filled: `(<value> ?? [])` for a list slot (`isListStorage`) (a slot the model marks non-empty is not defaulted: its type requires the value, and an omitted one fails where it is used instead of building an empty required list), `orDefault(<value>, () => <default>)` when `emptyDefaultOf` gives the slot a default, and the bare value otherwise. Where the slot's wrapper is a fold, whose builders return the fold's own surface, the call names the type it fills, `orDefault<T.<Wrapper>.Bound>(…)`, since the two sides would otherwise infer different types. `slotStorageExpr` applies it to a config key; the direct-value surface applies it to `value` when that slot holds fixed text.

### `packages/codegen/src/emitters/factories.ts::fieldElementType`

The element type of a slot's value. A slot holding only literals types as the
union of their text, except a slot registered as a choice: it stores kind ids,
so a literal-only registered slot types by kind id like any other registered
choice, which is also the form the emitted factory source prints. A fold
position names the narrowing of the grammar kind it holds (`foldPositionTypes`
over the node map's `FoldNarrowing`, with `T.` names, a folded copy's written
inline), as the storage types do, so the setters,
slot hints, config types and resolvers built from it take what storage holds
and refuse what it does not.

#### body

```text
// Missing kind — factories can't register for stub emission
// (types.ts owns that side). Fall back to the `T.` prefix so
// the reference at least links against whatever stub types.ts
// emits for its own missing kind.
```

### `packages/codegen/src/emitters/factories.ts::declaredSeparatorDefault`

The kind-id expression a separated-list node's `separator` getter answers
when the caller stored none (`listOptionDefaults`): the grammar's declared
`preference('separator', <kind>)` for that list's `<slot>_separator` site,
resolved through the kind catalog, or `undefined` when the list declares
none. The factory never stores it. With no default the
separator is a required construction input: the list factory's
`separator` option loses its `?`, the overload without options is not
emitted, and the factory throws when a caller omits it.
The grammar reports the omission as a blocking
`separator-default-undeclared` record, so this path is reached only when
the record is floored.

### `packages/codegen/src/emitters/factories.ts::delimiterUnionFor`

```text
/** The `delimiter` option's type for a list with these flank modes. */
```

### `packages/codegen/src/emitters/factories.ts::FactoryParam`

A parameter that holds a node (`admitsNodes`) is typed through `Admit`, so it takes any node of the slot's kinds (built, parsed or a draft) by kind and never the storage shape; a leaf parameter is raw text and is not widened. `generic` is the parameter's public form when it refuses something at compile time: an untyped node (`refusingWhole`, `refusingSlots`) or a numeric text value's literal check. It is declared as an overload over the implementation's plain signature.

```text
/**
 * One factory parameter, resolved once. The label, the rest marker and the
 * optionality have a SINGLE author here; only the type column differs
 * between the strict signature and the loose one.
 *
 * Single-sourcing is the only thing that can catch a drift between the two:
 * a tuple element's label is erased by structural comparison, so
 * `[child: X]` and `[value: X]` are the same type. No type-level pin can
 * see a label diverge — but a reader of the generated surface can.
 */
```

### `packages/codegen/src/emitters/factories.ts::FactoryParam::strictType`

```text
/** The type the builder itself declares. */
```

### `packages/codegen/src/emitters/factories.ts::FactoryParam::looseType`

```text
/** The type a coercing caller may pass for the same position. */
```

### `packages/codegen/src/emitters/factories.ts::FactoryParam::openItems`

Set on the rest parameter of a kind that spreads its repeated slot: the slot's items where the list may be empty (`openItemsOver`). A builder that forwards to the kind declares them too when its own slot may be left out.

### `packages/codegen/src/emitters/factories.ts::FactoryParam::rowLooseOptional`

Whether the loose row's parameter may be left out, where that differs from the strict one. A wrapper around a kind that can be built from nothing takes no argument on the coercing side (`argumentOptional`), while its strict row names the built child.

### `packages/codegen/src/emitters/factories.ts::FactoryParam::defaultValue`

```text
/** Set where the emitted signature defaults the parameter; an
	 *  initializer already implies optionality, and TypeScript rejects
	 *  spelling both. */
```

### `packages/codegen/src/emitters/factories.ts::FactorySurface`

```text
/**
 * A field-carrying factory's calling convention, resolved once: the
 * parameter list the factory declares and how the body reads each slot.
 * `emitFieldCarryingFactory` spells its signature from this, and a
 * namespaced form constructor (`parent.form(...)`) re-declares the SAME
 * parameters for its child — one derivation, two consumers.
 */
```

### `packages/codegen/src/emitters/factories.ts::FactorySurface.param`

```text
/** The parameter the three lists below are built from. */
```

### `packages/codegen/src/emitters/factories.ts::FactorySurface.params`

The factory's strict parameter list (`Parameter`), without the parentheses. `rowParams` and `rowLooseParams` are the lists its `BuildArgs` and `LooseArgs` tuples are projected from.

### `packages/codegen/src/emitters/factories.ts::renderSurfaceParams`

The strict, strict-row and loose-row lists of one parameter, the one place they are composed.

It also answers the parameter's arity: 1, or none (unbounded) for a rest parameter. `resolveFactorySurface` adds 1 when it appends the spelling `options?`, so the count and the lists change together. It passes the parameter's refusing form through as `generic`.

### `packages/codegen/src/emitters/factories.ts::paramsToTuple`

A parameter list as a tuple type: labels, optional markers and the rest element all survive, and a default becomes `?` (`declaredParameters`). The tuple is a projection of the list the signature is printed from, so the two cannot spell the calling convention differently.

### `packages/codegen/src/emitters/factories.ts::looseValueOf`

```text
/** The type a COERCING caller may pass for a node-valued parameter. The
 *  widening itself lives on the model (`LooseValue` reuses the same
 *  projection `Loose` applies to a children slot); the emitter only names
 *  the application, because open-coding leaf-vs-branch or brand handling
 *  here would re-derive predicates the type layer already owns. */
```

### `packages/codegen/src/emitters/factories.ts::resolveFactorySurface`

The direct-value parameter is optional when its slot is optional or holds fixed text (`holdsFixedText`). A fixed-text slot then stores `defaultedValueExpr(value)`, so `buildLazy()` fills `?` itself.

A node with registered slots takes an options argument. It trails a direct value or a config (`options?: T.<Kind>.Options`). On a spread surface it leads instead (`leadingOptions`): the builder is emitted as two overloads, `(...children)` and `(options, ...children)`, over an implementation that splits the arguments with `leadingOptionsSplit`, and its setters pass the options on.

#### body

```text
// The spread surface: a sole MANY-arity slot, taking `...children`
// positionally. A sole SINGULAR slot takes the direct-value path below
// instead, named or not — the model names every slot, so the surface is
// chosen by arity alone. Never applies to 'group': polymorph FORM
// factories are always field-carrying.
```

#### body

```text
// Gap 5: Single-field-no-children factories take the value directly
// instead of a config object. `resolveDirectFactorySlot` is the single
// derivation of this calling convention, shared with
// `classifyFactoryShape` so the emitted signature and the shape
// metadata can never disagree.
```

#### body

```text
// The slot's own element type, spelled the same way the spread surface
// spells it. Indexing `Config` instead re-projects the slot through the
// config surface and loses the union of kinds it actually admits.
```

#### body

```text
// A POSITIONAL parameter, so its identifier is invisible to callers and
// carries no contract — the same reason the container surface above
// spells its own `child` / `...children`. `value` matches what the
// `$with` setter already calls its parameter, and it keeps a slot named
// for a reserved word (`arguments`, `function`) from ever reaching a
// binding, which is the one position where such a name is illegal.
//
// `paramName` stays on the model for a positional-parameter surface,
// where several parameters must be spelled apart from each other.
```

#### body

```text
// The field's own value, widened. Indexing `Loose` instead
// (`T.X.Loose['key']`) would reach through its UntypedNode passthrough
// arm and re-admit the interface's accessor signature as a config
// value — the leak the `Loose` projection already suffers.
```

#### body

```text
// When opt is '?' (all fields optional), a local `_config` default lets
// property access use `config.x` (no optional chaining) — only when the
// body actually reads from config.
```

#### body

```text
// A config parameter's loose counterpart is the kind's own `Loose` — the
// only projection that reads the from-only (`__looseHints__`)
// widenings, which a per-value widener applied to `Config` cannot reach.
```

#### body

```text
// A local default lets the body read `config.x` without optional
// chaining, and only pays off where the body reads config at all.
```

### `packages/codegen/src/emitters/factories.ts::forwardedConstruction`

The overload list of a forwarding strict builder, as a value: the kind's own parameters, then each parameter list the target's constructor declares (`constructorSurface`; a target with no constructor surface forwards the target builder's own arguments), with an empty list first. It carries the list twice, in the two spellings the two readers need: `overloads` for the builder's declarations in `raw.ts`, and `rows` as tuples for `types.ts`, where a target with no constructor surface is named by its row (`heldArgumentsType`) because the types module does not see the factories. Where the slot holds copies that narrow the target (`kindsHeldAs`), the parameter lists are each copy's in turn, and the builder that runs is still the target's. `emitFieldCarryingFactory` writes the declarations from it and `fieldCarryingBuiltTypeSurface` writes `BuildArgs` as the union of its rows, so a strict row cannot omit an overload the builder declares. Where the held list may be left out (`listMayBeLeftOut`), the builder also takes the items as an open array or spread, and an empty one builds the form without the list. `null` when the kind forwards nothing. Each of `overloads` carries its type parameters, so a forwarding builder refuses an untyped node as its target does; `rows` stay the plain lists. A builder with options of its own takes no spread of a list's items, whose second item would stand where the options do; where the list may be left out it takes the items as one array, with the options after it.

A node with registered slots does not offer a spread target's own forms (`restForwardTarget`): its options argument trails its value, so it cannot also take the target's items, and its loose builder takes no spread either (`listSpreadTarget`). It still forwards, so it still builds from no argument when its target can be empty.

### `packages/codegen/src/emitters/factories.ts::seatedElementOf`

The element type a kind's argument row takes where its elements seat a group (`emittedElementsSeats`): the element's own type, or the first argument of the group's builder, which the overlay builds the element from. A slot takes the groups its own kinds name. `undefined` for a kind that seats none. A list's rows and those of a compound that spreads its one repeated slot read it alike, so rust's `argumentsElements({ expression })` and `abstractTypeElements({ trait, parameters })` are both typed; a spreading compound's one-array form keeps built elements, since its overlay builds only elements given one by one.

### `packages/codegen/src/emitters/factories.ts::RowParam`

The single parameter of a one-argument kind's row, in parts: its label, the strict and the loose type, whether each side may leave it out, and the trailing `options?:` text when the kind has a registered spelling. `rowTuple` turns it back into the tuple text for one side, given the parameter type, which is the kind's own or a seated one built on it.

### `packages/codegen/src/emitters/factories.ts::rowParamOf`

Reads a `RowParam` off a kind's factory surface: the row types as `paramsToTuple` prints them (the strict one through `Admit` where the parameter holds a node), the loose optionality from `rowLooseOptional`, and the options text from the same `spellingTypeOf` fact the raw factory's trailing parameter comes from.

### `packages/codegen/src/emitters/factories.ts::fieldCarryingBuiltTypeSurface`

The construction surface of a field-carrying kind, from its factory surface: the `$with` setters, and the `BuildArgs` / `LooseArgs` tuples from the surface's row parameters. The `BuildArgs` of a kind whose strict builder forwards to its child's constructor is the union of that builder's overloads (`forwardedConstruction`): the child itself, the child's config, the child's content, or the child's elements, each typed by the child's strict types. An own-text leaf (`ownTextLeaf`) has one row for both, `ownTextArgs`, and takes at most two arguments. A kind with a `listSpreadTarget` unions its tuples with the target's own as its slot holds it (`heldArgumentsType`): `… | T.<Target>.BuildArgs` by name, or the rows of the copies that narrow the target; its `maxArgs` is then unbounded.

A repeat-slot spread kind also accepts a single readonly array on its loose surface. This row uses the same loose element types and cardinality as its spread parameters. Leading options apply to both the spread and array forms.

### `packages/codegen/src/emitters/factories.ts::listMayBeLeftOut`

Whether a kind's one slot holds, through its wrapper chain, a list that some node of the kind has none of. It is the chain's own fact (`chainReadsAsList`, `alwaysHeld`), so the builder takes an empty array exactly where the accessor reads one.

### `packages/codegen/src/emitters/factories.ts::openItemsOf`

The open items (`OpenItems`) such a builder's argument row admits: one for each list kind its construction ends at, and one for each kind that spreads a non-empty repeated slot.

### `packages/codegen/src/emitters/factories.ts::constructorSurface`

```text
/** The parameters a form constructor declares for `target` and how it
 *  forwards them — the target factory's own surface. `from` is the kind the
 *  chain to `target` starts at, which says whether a hop is optional. An enum-of-literals
 *  target takes `value: <member-id union>` (`enumMemberDiscriminant`):
 *  there is no enum factory to forward text to. */
```

#### body

```text
// With per-instance options the list factory dispatches on its
// first argument (`fn(...elements)` / `fn(options, ...elements)`);
// the hoisted form keeps that one surface.
```

#### body

```text
// The chain's final surface may declare a required param even
// though an earlier hop's slot is optional (e.g. a `pub` arm
// whose parenthesized group is optional): re-apply the lost
// optionality to the first parameter.
```

#### body

```text
// Fixed-text leaf: its factory takes no arguments (`buildCrate()`).
```

#### body

```text
// Free-text leaf: its factory takes the raw text.
```

#### body

```text
// Literal-union leaf: same shape, narrowed to the declared values.
```

A list target's surface is the overload pair the list factory itself carries,
`(options, ...elements: NonEmptyArray<E>)` then `(...elements: NonEmptyArray<E>)`,
never one permissive `...args: (Options | E)[]` that admits a lone options bag
and so zero elements for a `repeat1` list. Overload order is load-bearing: the
coercers reach these builders through `Parameters<typeof F.build<Kind>>`, which
resolves to the last declared overload, so the elements-only form is declared
last. The arity is a type-level contract only: the builder runs no non-empty check,
a `'runtime'` engine's verifier refuses an empty list, and a `repeat1` list takes no spread of a possibly-empty array
(`T[]` is not `NonEmptyArray<T>`).

A compound target whose builder takes leading options declares both forms as `paramsOverloads`, the options-led one first, so a forwarding builder offers the same pair.

`declarations` are the same overloads in their public form, each with the type parameters through which it refuses an untyped node, and `paramsOverloads` stay the plain lists the rows are written from. A chain whose final value an earlier hop leaves optional declares the optional form (`optionalRefusing`).

### `packages/codegen/src/emitters/factories.ts::BuiltTypeSurface`

```text
/**
 * A kind's construction surface as type text, owned by the types emitter
 * and merely referenced by the factory. `extendsList` + `members` are the
 * body of `namespace <Kind> { export interface Built … }` — the concrete
 * interface plus construction metadata, the `$with` setter record and the
 * shared `NodeMethodsOf` tail — and `buildArgs` / `looseArgs` are the
 * calling convention as tuples, emitted as `<Kind>.BuildArgs` /
 * `<Kind>.LooseArgs` aliases. The text is written against the `T.` alias,
 * so it is valid both in `raw.ts` (which imports `T`) and in `types.ts`
 * (which imports itself as `T` for exactly this).
 *
 * Three cycle rules decide the shapes. `Built` is an INTERFACE, not an
 * alias, because its setters return itself and an interface's members
 * resolve lazily. The `<Kind>Ns` row passes `<Kind>.Bound` /
 * `<Kind>.BuildArgs` / `<Kind>.LooseArgs` by NAME: a base-type argument is
 * resolved eagerly, and an inline tuple whose `LooseValue<…>` walks
 * `NamespaceMap[arm]` for a union containing the kind itself reaches the
 * row being declared (TS2310). The strict tuple spells the config as
 * `ConfigOf<T.<Kind>>` rather than `<Kind>.Config` (`rowStrictType` on the
 * factory param), because that namespace member is a projection OF the row.
 * The loose tuple names `T.<Kind>.Loose` (`rowLooseType`): `Loose` is
 * computed from the kind's interface and its bare slot, never from the
 * tuples, so the reference does not come back to the row. The setter record's `T.<Kind>.Bound` is also what keeps declaration
 * emit finite: an inferred recursive `$with` closure blows the serializer
 * (TS7056) and the package cannot publish types. And a separated list's
 * tuples spell a never-empty element list as `[...elements: NonEmptyArgs<E>]`
 * (`listRestParamType`), never as `[...elements: NonEmptyArray<E>]`: a variadic
 * spread of that single tuple alias makes the whole tuple alias resolve
 * eagerly, and the loose element's widening walks each element kind's bare
 * slot straight back into the list's own row while that row's base types are
 * still resolving (TS2310).
 *
 * `buildArgs` names the argument lists the kind is built through, as a
 * tuple or a union of tuples. For most kinds that is one signature. A
 * separated list's is every form its call takes: the elements alone or the
 * options bag first. A kind that forwards to a list (`listSpreadTarget`)
 * unions the list's tuples into its own, so neither needs a second spelling
 * of the other's arguments. One strict overload is still outside the
 * tuples: a wrapper that forwards to a kind that is not a list also accepts
 * that target's constructor arguments in its strict builder, and its strict
 * row names the direct form only. Its loose row is the wrapper's own `Loose`,
 * which holds the target's config, so the loose row is every form the
 * coercing call takes. The tuples are derived from the
 * factory shape, never from the function: `Parameters<typeof build<Kind>>`
 * resolves to the last overload only.
 * `looseArgs` is the same arity and the same labels with every parameter
 * widened to what a coercing caller may pass.
 */
```

`row` is the one-parameter row in parts (`RowParam`: label, the strict and loose types, each side's optionality, the trailing options), for a kind whose call takes a single config or value. The overlay reads it to print a seated kind's rows (`seatedRowsOf`), so the seated form is built on the same parameter the plain row prints.

`setters` is the surface's slot setters as parts (`SlotSetter`): the one derivation of what each `$with` setter takes. The interface's `$with` record prints them, and the types emitter stamps the same parts as `__slotHints__`, so the two cannot disagree. A leaf has none.

`maxArgs` is the most arguments the calling convention accepts, beside the tuples it counts: the factory surface's `arity`, 1 for a leaf, 1 or 2 for a refine form (its config, plus its options when it has registered slots), and none for a list or for a kind that forwards a wrapped-list spread, whose tuples end in a rest element. `bundleEntries` reads it to stamp the hoisted builder.

### `packages/codegen/src/emitters/factories.ts::listBuiltTypeSurface`

The construction surface of a separated list. Its `BuildArgs` / `LooseArgs` are every argument list the list's public call takes, spelled once here by `listRestParamType`; the coercer takes the `LooseArgs` row by name. The forms are the elements alone, and the options bag first when the list has options. An element is the list's own element type, on the loose row also the config of the wrapper its items are held in, or, when the list seats a hoisted group (`emittedElementsSeats`), that group's config (`T.<Group>.BuildArgs[0]` / `.LooseArgs[0]`), by name. The loose row ends with the list itself or its config, given alone (`looseListOf`): among other items neither one is an item. A kind that forwards to the list unions these rows into its own (`fieldCarryingBuiltTypeSurface`), so an owner's row takes whatever its list's row takes without a second spelling.

### `packages/codegen/src/emitters/factories.ts::builtTypeSurfaceOf`

```text
/** The one derivation of a kind's {@link BuiltTypeSurface}, by factory
 *  shape: a separated list, a slot-bearing compound (config, direct or
 *  spread convention), or a text-constructible leaf. Keyword kinds have no
 *  surface here — their `Built` is the id (`KeywordNs`). The types emitter
 *  calls it for every namespace row; the factory emitter no longer emits
 *  the aliases it used to, it annotates each builder with `T.<Kind>.Bound`
 *  and lets the types emitter define it. */
```

### `packages/codegen/src/emitters/factories.ts::slotSetter`

What one slot's `$with` setter takes, as parts. Every multi-valued slot takes rest arguments (`restSetterType`); any other slot takes one value, typed through `setterElemType`. The factory `$with`, the form `$with` and the wrap `$with` all ask this one derivation whether a setter is rest, so a list setter has the same call shape in every grammar and on parsed and built nodes alike. A slot every arm that holds it needs (`armRequired`, from `armRequiredSlot`) takes a setter that is not optional: one value is `NonNullable`, as for a slot required on its own, and a rest setter takes a non-empty list (`restSetterType`).

### `packages/codegen/src/emitters/factories.ts::holedType`

The type expression behind `withHoles`: the element type, in a union with `null` when the slot's positions may be individually blank. The types module takes the expression; `withHoles` prints it for the setters.

### `packages/codegen/src/emitters/factories.ts::withHoles`

A list slot's setter element type, widened with `undefined` when the slot's positions may be individually blank (array elision, `[a, , b]`). The reader returns a hole as `undefined`, so a setter that takes the read items back must admit it; a slot that cannot be blank keeps its element type. Both setter derivations of a multi-valued slot (the config-typed rest setter and the spread-list setter) go through it, so the two spell a hole alike.

### `packages/codegen/src/emitters/factories.ts::restSetterType`

The rest-parameter type of a list slot's setter (`isListStorage`), or nothing for a slot that holds one value. The element is the slot's construction element type when its storage is verbatim, and the element of the config field's array otherwise (a list that mixes nodes with terminal tokens, such as statements with `;`, stores a projected form, so its element type is read off the config). A slot whose positions may be blank (array elision) widens the element through `withHoles`. A non-empty slot takes `NonEmptyArray`, and so does a slot every arm that holds it needs (`armRequired`, passed on to `shared.ts::slotListTypeOf`). The emitted setter passes its arguments through `restItems`, which refuses one array given in place of the items: without that, a rest setter called with an array would store a nested array and fail later, in the native native node, with a message that names no slot.

### `packages/codegen/src/emitters/factories.ts::SlotSetter`

A slot's setter as parts: the accessor `name`, the `input` type text, whether the slot is `optional`, and whether the setter takes the input as `rest` arguments.

### `packages/codegen/src/emitters/factories.ts::valueKindEntry`

The catalog row of the kind a value is stored as, or `undefined` when it is not stored as a kind id. `valueKindIdExpr` writes that row's id and says when there is none.

### `packages/codegen/src/emitters/factories.ts::valueKindIdExpr`

```text
/** The kind-discriminant expression for a value's stamped storage, or
 *  `undefined` when the value is not stored as a kind id. Three facts gate
 *  it, each resolved once elsewhere and only read here: the value's
 *  `storage.via` must be `kindId`, a kind catalog must be in scope, and the
 *  owning slot must store ids at all (`slotStoresKindIds`) — a verbatim
 *  slot seats raw text with no coercion call, so an id there would land a
 *  number where render expects a string. Identity only: the stamped
 *  `kindId`, else the stamped `kind`, is looked up directly and, if the
 *  catalog lacks it, the answer is `undefined` rather than a text match —
 *  a text match cannot tell two kinds apart when they share a literal, and
 *  several do (`;` is the whole body of a unit struct's arm, an empty
 *  impl's, and a bodyless module's). This is the single site that turns a
 *  storage stamp into an emitted discriminant; every emitter that needs
 *  one calls it. */
```

### `packages/codegen/src/emitters/factories.ts::valueStorageExpr`

```text
/** The strict value expression a value arm seats: `valueKindIdExpr` when
 *  the storage resolves to a kind id, else the text quoted for source.
 *  Used wherever an arm's value is emitted as a runtime argument (the
 *  polymorph overlays and the generated node tests); type positions use
 *  `valueKindIdExpr` directly with their own `JSON.stringify` fallback so
 *  the two quoting conventions never diverge in what kind they name. */
```

### `packages/codegen/src/emitters/factories.ts::slotStoresKindIds`

```text
/** Whether a slot's storage encoding holds kind ids at all — true for
 *  `kindEnum` and `mixedEnum`, and when no slot verdict is in scope. This
 *  is the slot-level half of the storage decision: the per-value stamp says
 *  whether a value IS an identity-only arm, this says whether the slot has
 *  anywhere to put an id. They are orthogonal and both are needed; neither
 *  alone can decide what a mixed slot's token arm seats. */
```

### `packages/codegen/src/emitters/type-expression.ts::parenthesizeUnion`

Wraps an element type in parentheses only when it has a union at its top level. A union inside generic arguments (`Admit<A | B>`) is atomic and stays bare before an array suffix.

```text
/** `fieldElementType` doesn't parenthesize multi-member unions (unlike
 *  `childElementType`) — guard the bare-array case, or `A | B[]` binds
 *  `[]` to `B` alone. */
```

### `packages/codegen/src/emitters/factories.ts::separatedListSurface`

```text
/**
 * A separated list factory's calling surface: the elements rest type and,
 * when the list has per-instance options (a nonterminal separator or an
 * optional flank), the leading options bag — `fn(...elements)` /
 * `fn(options, ...elements)`. Shared by the list factory's own signature
 * and by form constructors that hoist it.
 */
```

A list whose element slot has a final seat (`finalSeatOf`) types its elements as the repeated kinds, then the last (`slotListTypeOf`): `[...Admit<T.Pair>[], Admit<T.Pair | T.Rest>]` refuses a rest before a pair and a second rest at compile time. The strict, raw and storage forms all take that shape; every other list keeps `arrayTypeOf`. Where the last position also takes every repeated kind (`shared.ts::lastTakesRest`), a non-empty array of the repeated kinds is a second arm of the type: such an array fits the slot, but TypeScript relates `[E, ...E[]]` to `[...E[], E | X]` in neither direction.

#### body

```text
/** Present when the sole element kind is a transparent wrapper (see
	 *  transparentWrapperContentSlot): the loose element union admits the
	 *  wrapper's content directly, and the factory wraps bare content. */
```

#### body

```text
/** The UN-widened elements tuple — what storage actually holds after
	 *  the factory's wrap pass; Built assignability depends on it. */
```

#### body

```text
// Outer gate matches render-module.ts's `renderNodeDataStruct` exactly: `node.separatorRule !== undefined`,
// NOT "at least one candidate resolves in the catalog" — the catalog
// filter is applied only to the candidate LIST inside, same as there.
// Currently inert (no real grammar kind has a nonterminal separator), but
// keeps the three tasks' gating logic consistent rather than diverging on
// an edge case none of them can reach today.
```

#### body

```text
// `never` when the separator is nonterminal but zero candidates resolve
// in the catalog (mirrors `childElementType`/`fieldElementType`'s own
// zero-parts fallback) — an uninhabited type communicates "no valid
// choice exists" rather than emitting an invalid empty union.
```

The `separator` option is typed by the kind ids of the choice's literal
tokens (`TSKindId.Comma | TSKindId.Semi`), the same tier as every other
preference; the literal texts are not part of the surface.

`storageElemType` is the element type the list stores and its `elements()` accessor returns, before the factory's wrapper alternative is added to `elemType`, so a read loses no content. The option keys come from `listOptionParts`. When the element is a transparent wrapper, `wrapper` also names the wrapper's content accessor (`contentProperty`) and the accessors of every other slot it has (`decorationAccessors`): an element is undecorated exactly when none of those accessors returns a value (an empty list is none), which is when a list owner's accessor reads it as its content. Naming accessors rather than storage keys lets a record view, which has no storage keys, answer the same way.

### `packages/codegen/src/emitters/factories.ts::listOptionParts`

A separated list's option facts: whether it takes a `separator` and `delimiter` option, the separator kinds it allows, whether the separator is required, and the options type the factory's `options` argument takes (`undefined` when the list has none). One derivation shared by the list surface, the list factory and `listOwnerHint`.

### `packages/codegen/src/emitters/factories.ts::listOptionsType`

The options type a list's factory takes as its leading argument, or `undefined` when it has none. Takes the kind entries because the separator's allowed kinds are catalog kinds.

### `packages/codegen/src/emitters/factories.ts::listViewHint`

Whether a kind reads as a list, as the facts its node surface needs: the item type its reads give, the options its list factory takes (`{}` when it takes none), the list's raw factory, and the accessor and option names the view shares the node with. A kind reads as a list when it is a separated list itself, or when it is a list owner, whose sole content is a separated list (`forwardedTargetKind` names an `AssembledList`, the fact that gives the owner's strict factory its `(options?, ...items)` overloads). Both read as a `ReadonlyArray` of the same items. A list whose items hold nothing but their content reads every item through its wrapper, and its item type is what the list's accessor gives (`hoistedItemRead`). A wrapper that can also carry decorations reads as its content when it carries none, so there the item type is what the list's factory accepts, which holds both forms.

Throws when one of the node's accessors or options has the name of a `ReadonlyArray` member (`LIST_VIEW_MEMBERS`): the two would be one property, and neither reading is safe to drop. The fix is to rename the slot in the grammar.

### `packages/codegen/src/emitters/factories.ts::TextFactoryNode`

```text
// ---------------------------------------------------------------------------
// Text factory (leaves, keywords, enums)
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/factories.ts::emitKindIdFactory`

```text
/** The build entry of a kind stored as its id and given a builder
 *  (`isBuilderTextLeaf`): a constant equal to the kind id — there is no node
 *  to build, the identity is the value, so `build.passStatement` is
 *  `kinds.PassStatement` and is not callable. The name stays `build<Kind>`,
 *  so the irs, the factory map and the bundles that name it as a value read
 *  the constant. The type is written out as the member itself: an inferred
 *  type of an enum member widens to the whole enum, which would drop the id
 *  out of every slot union it belongs to. */
```

### `packages/codegen/src/emitters/factories.ts::kindDiscriminantType`

```text
/** A kind's `$type` discriminant spelled as a TYPE: the `TSKindId` member
 *  when the parser issued an id, else the kind's string literal. The same
 *  text is a valid expression, which is what lets a kind-id factory annotate
 *  and return one spelling. */
```

### `packages/codegen/src/emitters/factories.ts::emitTextFactory`

`typeParams` is written between the builder's name and its parameter list; the word builder passes `<const W extends string>` for its reserved-word check (`buildLeafReConsts`). The records module writes the kind's view of a record's leaf cell beside the builder (`BuiltViewTable.leaf`). In object storage one function shows every leaf (`leafView`).

#### body

```text
// Emit numeric TSKindId discriminant for leaf / keyword /
// enum nodes, matching the AnyUntypedNode.$type: number contract. Falls back to
// string literal for kinds not yet in kindEntries (TSGrammar-only or no
// parser.c available).
```

#### body

```text
// Leaf/keyword/enum factories — inline literal +
// `withMethods<T>` wrap. No `_<name>` storage (text nodes carry only
// `$text`); no `$with` (no updatable slots).
// A leaf's whole calling convention is its text parameter, so `BuildArgs`
// and `LooseArgs` genuinely coincide — the parameter is already the raw
// text (or, for a keyword, absent), with nothing left to widen.
```

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter`

```text
// ---------------------------------------------------------------------------
// Emitter protocol — init / dispatchNode / finalize
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::structure`

The structure table the emitter recorded while emitting builders: each emitted compound's or list's row, by kind id. A kind without a builder or a kind id has no row. The language utils print it as `structure`.

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::constructor`

#### body

```text
// resolveConfigType() emits `ConfigOf<T.X>` (rather than `T.X.Config`)
// for every refine-form kind's config parameter — import it whenever
// at least one such kind exists.
```

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::settersOf`

The names of a kind's setters, which the wrap emitter puts into its record views (`EmitWrapConfig::settersOf`). They are known once the kind's builder is written.

### `packages/codegen/src/emitters/test.ts::module`

```text
/**
 * Test scaffold emitter — consumes NodeMap directly.
 * Generates per-kind tests: factory produces correct type, render returns non-empty.
 */
```

### `packages/codegen/src/emitters/test.ts::rendersText`

True when a kind's render writes non-whitespace text for the arguments the dummy machinery samples. A layout member (`layoutSymbolsOf`) writes none: its text is whitespace, and at a node's edge the engine writes it as a gap. A kind is read through its layout node, its slots and its body (`templates.ts::renderBodyOf`) alike, so a kind under a fold answers as the fold. Any other kind with no body is a leaf and writes its text; a body that `writesText` writes it directly; a supertype writes text when every subtype does; any other kind writes text when some slot of `minimalSlots` referenced in its body holds only values that write text. A kind met again within itself reads as `true`: a node is finite, so a kind that writes nothing does so by a slot that ends without that kind, and that slot answers for it.

### `packages/codegen/src/emitters/test.ts::factoryCallArgs`

```text
/**
 * The arguments a kind's factory call takes in the emitted tests: the
 * minimal form (`minimalSlots`) for the type check and the render form.
 * Shared by the kind's own test and by the namespaced-constructor tests
 * that build a child through its parent.
 */
```

#### body

```text
// Build two configs. The type-check test uses the minimal config — the
// non-auto-stamp slots of `minimalSlots`. Auto-stamp slots are excluded
// (the factory stamps them directly; supplying would be a type error).
//
// The render test needs NON-EMPTY output, which the minimal config can
// fail to produce for kinds whose children are all optional (repeat(...)
// with every alt optional — calling ir.k({}) produces an empty repeat
// that renders to ""). So the render test unconditionally injects a dummy
// children element when the kind has a children slot at all, escaping
// the type via `as any`.
```

#### body

```text
// Gap 5: single-field-no-children factories take the value directly.
// Detect and emit a direct-value call instead of a config-object.
// `resolveDirectFactorySlot` is the same derivation the factories and
// from emitters use for the calling convention — a marker-carrying kind
// (e.g. class_static_block's automatic_semicolon) is config-shaped, and
// a direct-value call against its config coercion would hit the
// UntypedNode passthrough and return the child unchanged.
//
// Excludes a sole field backed by a KindEnum (e.g. debugger_statement's
// `semicolon`, coerced by its function in the emitted
// coerceToXxx — kindEnumTextIdPairs is non-empty for it): `ir.<key>`
// resolves to that coerce function, whose declared parameter type is
// `Xxx | {config}` (no bare-value variant), even though `Xxx`'s own
// builder does take the value directly — only `ir.<key>.strict(...)`
// (untested here) matches Gap 5's premise for that shape. The
// object-config form below is always type-correct regardless of field
// shape, since coerceToXxx checks `input.<fieldName>` first.
```

#### body

```text
// Optional field: type test passes no arg; render test passes dummy.
```

#### body

```text
// A required registered slot (e.g. terminator) has no config-object home
// any more and no viable render-time default — a minimal-config render
// call would throw without it, so the caller building the actual `ir.key(
// ...)` call threads a dummy through the trailing options argument the
// factory now takes. Returned separately rather than folded into
// renderConfigArg: some callers (childBareCallArgs) reuse renderConfigArg
// as a value nested inside a larger literal, where a second top-level
// call argument couldn't be spliced in anyway. The options type only
// ever accepts the kind-id form, so this dummy is always built strict.
```

### `packages/codegen/src/emitters/test.ts::soleSlotDummyKind`

The owner's own kind is the path handed to `resolveConcreteKind`, so a slot that admits its owner (python's `parenthesized_list_splat` admits itself and `list_splat`) stubs the other arm.

```text
/** The kind a sole slot's dummy stub is built as: the value's STORAGE kind
 *  first, its parse alias only when there is no node behind it. A stub
 *  stands in for what a caller constructs and what the slot stores; the
 *  parse alias (`parenthesized_expression` for python's inner
 *  `parenthesized_list_splat`) is what tree-sitter labels the node on read.
 *  Stubbed by alias, the value is a foreign kind to the coercer — it used to
 *  pass through unresolved, and once the resolver routed foreign kinds to
 *  the arm that admits them it was rightly rejected as fitting several. */
```

### `packages/codegen/src/emitters/test.ts::childrenCallArgs`

```text
/** The positional argument a container-shape factory call takes in the
 *  emitted tests — a recursively-built dummy when the slot demands one. */
```

#### body

```text
// Candidate kind names for the slot, preferring each value's `parseKind`
// (the tree-sitter-facing, constructable name) over `slotKindNames`'
// storage kind: for an alias-promoted slot (e.g. a hidden rule later
// exposed as its own visible kind), the storage kind is the
// pre-promotion hidden name, which the factory surface no longer
// accepts. Routed through `resolveConcreteKind` exactly like
// `dummyValueForField` — a bare supertype name (e.g. `type`) isn't
// itself constructable; it needs expanding to one of its subtypes.
```

#### body

```text
// A recursively-built dummy (populating the child's own required fields,
// not just its type discriminant) rather than a bare `{ type: X }` —
// the factory's real signature expects full UntypedNode for this slot, not
// a type tag.
```

#### body

```text
// A registered slot with no viable default (e.g. terminator) still has
// to come from somewhere at render time even when the node's own sole
// value is omittable — the value-only placeholder above leaves it unset,
// so a minimal-config render call would throw. Thread a dummy through
// the trailing options argument the direct-shaped factory now takes.
```

Required registered slots get an options object, placed where the builder takes it: before the children on a builder with leading options, after the value otherwise.

### `packages/codegen/src/emitters/test.ts::renderCase`

The render case shared by the config-built and child-built blocks. An argument that carries content (a config with required slots, or a child) asserts a non-empty render, but only for a kind whose render writes text (`rendersText`). A kind whose only content is layout can render empty at a root, as can no argument or `{}` for a kind whose slots are all optional; those cases assert only that render does not throw.

### `packages/codegen/src/emitters/test.ts::childrenBlocks`

The blocks of a kind built from a child argument. They carry the shared render case (`renderCase`) after the type case.

The argument seats the optional single-valued slots of the top-level stub as well as the required ones, and collects the text of every leaf it seats (`DummyOptions.texts`). The render case then asserts the render contains each of them, so a slot that stops reaching the output fails the generated test and not only the aggregate validate counts.

### `packages/codegen/src/emitters/test.ts::keywordBlocks`

A keyword kind's build entry is its kind id: there is no node, so the only fact to assert is that the entry is the id.

### `packages/codegen/src/emitters/test.ts::leafBlocks`

The block of a pattern leaf. The builder checks its pattern at run time, so the sample must match it (`pickSampleForPattern`); a leaf with no working sample gets no block.

### `packages/codegen/src/emitters/test.ts::dummyValue`

```text
/**
 * A Config-surface dummy for one field. `strict` targets the factory's own
 * Config (a namespaced constructor calls `F.buildX` directly), where a
 * kind-enum slot takes its member's discriminant; the `ir.<kind>` coerce
 * path also accepts the member text.
 */
```

#### body

```text
// Keyword-presence fields (boolean / count) take a number / scalar at
// the Config surface, not an UntypedNode / array. Pre-empt the generic
// structural fallback below.
```

#### body

```text
// Multiple fields need a non-empty dummy array so templates with
// `$FIELD`/`joinBy` produce non-empty output; otherwise the generated
// `render produces non-empty string` test fails for kinds where
// every required field is multiple.
```

### `packages/codegen/src/emitters/ir.ts::module`

```text
/**
 * Emits ir.ts — developer-facing namespace re-exporting factories with short names.
 *
 * Consumes NodeMap directly. Derives from factory exports — thin namespace wrapper.
 *
 *   - Namespace imports (`import * as F` / `import * as FR`) replace the
 *     per-entry import walls. Single short line per source module.
 *   - Supertype-grouped sub-namespaces (`ir.expression`, `ir.pattern`, …)
 *     emitted alongside the flat `ir.*` namespace. Members keyed by
 *     supertype-stripped short names; JS reserved words get a `_` suffix.
 */
```

The flat namespace holds each builder once, under its own `irKey`; a supertype-stripped name exists only as a member of its group namespace (`ir.expression.binary`, never a flat `ir.binary`).

A supertype gets an ir namespace if and only if the grammar declares it (`AssembledSupertype.declared`). An undeclared hidden choice gets no ir namespace however it would be emitted, neither a supertype group here nor flattened-parent routes (`flattenedVariantParents`); each of its arms keeps its own flat builder. Declare it in `grammar.smtree.ts` (`supertypes`) to give it one. The kind's type union is unaffected.

### `packages/codegen/src/emitters/factories.ts::ownTextArgs`

The argument row of an own-text leaf, as both its `BuildArgs` and its `LooseArgs`: `[content: T, affix?: true] | [text: <spelled type>, affix: false]`. `T` is `ownTextContentType`, the content slot's storage type widened by what its storage coercion accepts (a numeric content also takes `number | bigint`). With `affix` true or absent the first argument is the content, and the builder adds the affixes; with `affix: false` it is the token spelled in full, typed by the kind's affixes, and the builder refuses a non-string with its slot's type refusal (`textTypeMismatchThrow`, labelled `<kind>.<slot>` as the slot guard is), then removes the affixes (`unaffixed`), refusing text that lacks either. A non-string so gets the one refusal in both modes. Text that carries the affixes passed without `affix: false` is content like any other: it is refused when the content pattern excludes it, and renders with the affixes doubled when the pattern admits it.

### `packages/codegen/src/emitters/from.ts::module`

```text
/**
 * Emits from.ts — consumes NodeMap directly.
 *
 * Owns ALL `from()` resolver string generation. Rule.ts exposes the
 * IR; this file dispatches on `node.modelType` and emits the per-kind
 * resolver bodies; what a slot does with a value comes from
 * `SlotFunctions`, one function per different answer.
 */
```

```text
/**
 * Taxonomy-keyed from() dispatch namespace.
 *
 * Callers provide the output buffer per run so collection state stays
 * instance-local instead of living in module globals.
 */
```

### `packages/codegen/src/emitters/from.ts::FormChildForFrom`

```text
/** What the branch from-emitter can render: a branch, or the hidden
 *  polymorph-form `group` a loose form mirror coerces through. A group is
 *  never dispatched as a kind of its own — only reached as some parent
 *  form's child. */
```

### `packages/codegen/src/emitters/from.ts::ARGS_HELPER`

```text
/** The `@semmetree/types` names the generated from-module may reference.
 *  `AnyUntypedNode` is unconditional (every leaf-registry entry names it); the
 *  rest depend on per-kind emission decisions made long after the preamble
 *  is written, so the preamble names them all and `pruneUnusedImports`
 *  drops whichever the body never mentions. */
```

```text
/** `Parameters<F>` resolves to `never` for a signature whose rest element is
 *  `readonly T[]` — `infer P` in rest position matches only a mutable array —
 *  and the rest-param coercers declare exactly that. The loose form mirrors
 *  forward their child coercer's parameters, so they reflect through this
 *  instead. Pushed as ONE line entry so `finalize` can drop it whole when no
 *  mirror was emitted. */
```

### `packages/codegen/src/emitters/from.ts::BranchLikeNode`

```text
// ---------------------------------------------------------------------------
// Branch from() — loose input, field-level resolution
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/from.ts::BranchLikeNode.modelType`

```text
// 'list' participates in this scan uniformly alongside
// 'branch'/'envelope'/'polymorph' — see isSlotBearingCompound's doc
// comment (shared.ts).
```

### `packages/codegen/src/emitters/from.ts::emitBranchUntypedNodePassthrough`

#### body

```text
// Phrased as a negated type predicate rather than `if (isNode(input))`
// so the checker narrows the REMAINDER of the body to the config arm.
// A plain `isNode` early-return does not: negative narrowing drops a
// union constituent only when it is a strict subtype of the guard type,
// and `AnyUntypedNode`'s optional members defeat that for every generated
// kind interface — leaving the interface's accessor signatures in the
// type of every `input.<field>` read below.
```

#### token interior

```text
The config type the passthrough narrows to gains `string` when the kind accepts a bare content value.
```

### `packages/codegen/src/emitters/from.ts::ChildrenFromNode`

```text
// ---------------------------------------------------------------------------
// Container from() — accepts element args OR a self UntypedNode
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/from.ts::ChildrenFromNode::childSlotFacts`

```text
// The container's classified sole user slot (soleSlotFacts) —
// its `storageName` drives the `_<name>` data key we read here. Computed
// by the caller from the full node; not derivable from `slots` alone.
```

### `packages/codegen/src/emitters/shared.ts::looseElementType`

```text
/**
 * The accepted per-element input union for a container's `from()` rest
 * parameter: the strict element type, widened by `string` when every kind
 * the slot accepts is leaf-shaped — the resolver coerces loose text into
 * the leaf node exactly as a named config field would.
 */
```

### `packages/codegen/src/emitters/factories.ts::coercedChildElementType`

The element a spread kind's coercer resolves for its sole slot: the slot's element type with literal texts where the strict builder takes kind ids, and `string` as well when every kind the slot accepts is a leaf (`looseElementType`). The row reads it so the coercer's accepted elements are in the row; the coercer reads the row.

### `packages/codegen/src/emitters/shared.ts::resolvesLooseInput`

Whether a slot's `from()` coercer resolves loose input rather than passing it to the raw factory as it stands: always
when the slot is a list, whose words each become a kind id (`modifiers: ['static']`), or has no literal values, and also when it mixes literals with leaf or branch kinds, so a bare string
still reaches the slot's node kinds (`object_pattern` properties beside the keyword arms a shorthand property
admits). A single slot of literals only passes its input through; the raw factory's literal coercion handles it.

### `packages/codegen/src/emitters/from.ts::emitChildrenFrom`

#### body

```text
// The interface declares `_<storageName>` per slot (no `$other`), so the
// element type is the slot's element type and the data read is
// `data._<storageName>` — keyed off the classified sole user slot.
```

#### body

```text
// A sole separated-list slot forwards single elements too: the list's
// (wrapper-widened) element union joins the INPUT signature only — the
// resolver's type argument and the factory call keep the narrow element
// type (the runtime resolver builds the list node before the factory
// sees it).
```

#### body

```text
// No classified sole slot — the legacy `$other` passthrough has no
// slot whose resolver could coerce; keep the direct call.
```

### `packages/codegen/src/emitters/from.ts::LeafFromNode`

```text
// ---------------------------------------------------------------------------
// Leaf / enum from() — `string | UntypedNode` passthrough
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/from.ts::emitStringLikeFrom`

Emits the `from()` coercer of a text-constructible leaf: `fn(input: T.<X>.Loose)`, the node or its text, the same surface every other kind's coercer takes. It is declared by its config seat (`seatFunction` over `refusingParam` with `loose`). The body returns an input unchanged unless it is a string or, for a leaf with a numeric shape, a number the shape's test accepts. Those go to the leaf's raw factory, cast to the factory's first parameter.

### `packages/codegen/src/emitters/from.ts::emitKeywordFrom`

```text
// ---------------------------------------------------------------------------
// Keyword from() — a keyword has exactly one value, its id: whatever
// `<Kind>.Loose` form arrives (the id or the fixed text), the answer is the
// build constant, the id. The parameter exists only to type the surface.
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/from.ts::leafFromForm`

Which coercer a leaf kind gets: `string` for a pattern leaf (its text), `keyword` for a builder text leaf (a zero-argument factory), none otherwise. `from.leaf` dispatches on it and `keywordLeafArity` reads it.

### `packages/codegen/src/emitters/from.ts::keywordLeafArity`

The arity of a keyword leaf's pair: its coercer takes one optional `<Kind>.Loose` input. Its strict entry is its kind id, a constant, so the pair's hoisted call is always the coercer. Undefined for any other leaf, whose arity its built-type surface states.

### `packages/codegen/src/emitters/from.ts::FromEmitter`

```text
// ---------------------------------------------------------------------------
// Emitter protocol — init / dispatchNode / finalize
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/from.ts::hoistedListAt`

The list a slot of a kind holds through a wrapper (`hoistedListKind`), `undefined` where the slot has no wrapper chain.

### `packages/codegen/src/emitters/from.ts::namePartsType`

The `NamesInParts` a coercer's declared input carries for a kind that takes a whole name as one text (`nameTextOf`), so that a text written at the call is refused by the types where it has no mark or a third name where two fit. Nothing where one name alone is the kind and a longer one fits as well.

### `packages/codegen/src/emitters/from.ts::nameTextReads`

The lines at the top of a coercer that turn a text into the config it stands for: split at the last mark, what follows as the name, what comes before as the qualifier, handed to the coercer of the kind whose mark it still holds (`namesHeldLeft`). Each part is then what its slot makes of a text, so rust's `crate` is the kind and `A<B>` is refused there by name. A text without the mark is refused, or goes on as one name where that is the kind.

### `packages/codegen/src/emitters/from.ts::givenWhereOnlyTheListStands`

The code for a slot's value where the slot holds the wrapper in a copy that takes nothing but the list. A list's config given there needs no tag, since the slot's type names one kind. The wrapper's own coercer still has several to choose from, so the config gets the list's kind (`taggedContent`) before it is handed on: java's `record R(…)` takes `parameters: { item: […] }`, though a parameter list elsewhere may also start with a receiver.

### `packages/codegen/src/emitters/from.ts::slotFromInput`

The code that turns an input expression into what one config slot stores: the slot's function, the hoisted list an array stands for, the text of a number, and the slot's empty form where nothing is given. A builder calls it with a config's property. Any other code in the module that takes a slot's value gets the builder's meaning by calling it with an expression of its own. The expression is written more than once, so it has to be a name or a plain property access. `place` says whose slot it is, how an error names it, and whether the code states the slot's stored type: a builder's config needs that, and the slot resolver, which returns `unknown`, does not.

### `packages/codegen/src/emitters/from.ts::childFromInput`

The code that makes the one slot of a kind built from its bare content, or `undefined` where the content is taken as it is.

### `packages/codegen/src/emitters/from.ts::itemsFromInput`

The code that makes a list's stored items from an array, or `undefined` where the items are taken as they are. The list's builder and a draft's list share it.

### `packages/codegen/src/emitters/from.ts::slotsFromInput`

The slots of one kind with the code that makes each one's stored value from an input: a config's slots through `slotFromInput`, the items of a list through `itemsFromInput`, and the one slot of a kind built from its bare content through `childFromInput`. A slot whose values are taken as they are has no entry.

### `packages/codegen/src/emitters/from.ts::slotResolver`

The module's `resolveSlot(kind, slot, value)`: a `switch` on the kind and in it on the slot, whose cases are the code the kind's builder has for that slot (`slotsFromInput`). A draft calls it with a value its slot can't hold as it is, so what a draft takes and what a config takes is one piece of code. That code states no stored types here, so slots that are built alike share a case. A slot without a case, such as an option of a list, gives the value back.

### `packages/codegen/src/emitters/from.ts::importsOf`

The import item of a module that names what it takes from `source`; the loose builders and the option functions both write their imports with it.

### `packages/codegen/src/emitters/option-slots.ts::OPTION_SLOTS_FILE`

Where a language's option functions stand. A module of its own, because the object and the arena builders both call them.

### `packages/codegen/src/emitters/option-slots.ts::optionSlotFunction`

The function an option's value goes through: a kind id stays itself, a text becomes its kind id, and anything else is refused by name. `SlotFunctions` works it out, as for a loose slot, and options that take the same share one. They are all worked out on the first call, in the order of the kinds, so a name doesn't depend on which builder is written first. An option that stores no kind id by text has none, and asking for it is an error.

### `packages/codegen/src/emitters/option-slots.ts::optionSlotNames`

The names of the language's option functions, none where it has no such option. A builder module imports them and keeps those it calls.

### `packages/codegen/src/emitters/option-slots.ts::optionSlotsEmitInput`

The emit input of the module, or `undefined` where the language has no such option. The module builds nothing, so a function that would call a builder is an error here.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions`

The functions a loose-builder module puts each slot's value through. One call of `slot` decides everything about a slot once, from the model: which kinds it holds, which ids it stores, what a text, a number, a boolean or a tagged config becomes. The answer is a `SlotFunctionInput`, which the pinned emitter writes as code. Nothing is looked up at run time, so a module holds no table of kinds.

Slots with the same answer share one function. The sharing key is the input itself, so two slots share exactly when their code would be equal.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::constructor`

Reads the facts all slots share: the text checks in the order the lexer prefers them, what each kind is built from when it is given as text, the numeric and boolean leaves, and the lists an array may build. A text kind without a lexical rank is an error here, because the order of the checks would then be a guess.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::nodeMap`

The node map the functions were worked out from.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::words`

The lists of refused words the functions name by position, in the order they were first used. `TextResult` and `TaggedResult` hold the index of one.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::functions`

Every function asked for so far, in the order the module declares them. A tagged function whose cases include all cases of a smaller one keeps only the others and hands over to the smaller one (`rest`), so a kind's case is written once.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::withoutCoercer`

The kinds a slot takes as a tagged config although they have no public loose builder, each with the name of the internal one the module has to declare.

### `packages/codegen/src/emitters/from.ts::emitNamesFrom`

The function `namesFunctionOf` names. The signature for one name stands last, because `ReturnType` and `ArgsOf` read the last one, and its type is the raw builder's. For one text the function adds one check, of the number of arguments. The names after the first are a rest parameter and not read from `arguments`: V8 leaves the rest array out of a call that has none, and made an `arguments` object of about 50 bytes on every call of the portable builder.

### `packages/codegen/src/emitters/from.ts::nameOfPartsCall`

The call of `nameOfParts` in the builder of names, with the coercer of the qualified name as the one that joins two parts.

### `packages/codegen/src/emitters/types.ts::nameArgsOf`

The argument list of a grammar's plain name in its `LooseArgs` row (`NameArgs`), with the words its builder refuses, and nothing for any other leaf, whose row is its text.

### `packages/codegen/src/emitters/overlays/portable/build.ts::namePartsOf`

The `PortableNameParts` of a language: how the root builder of `identifier.qualified` takes the names. `undefined` where the path has no builder of its own. The facts are `name-text.ts::defaultNameParts`, with kind ids for kinds.

### `packages/codegen/src/emitters/from.ts::namesFunctionOf`

The name of the default builder of a grammar's plain name, `coerceNamesToIdentifier`, which `loose.ts` exports as `buildIdentifier`. It takes one text, as the raw builder does and with the same type, or several names (`name-text.ts::namePartsAt`). The kind's coercer stays a function of its own: a slot hands it a node as well, which the public builder refuses.

### `packages/codegen/src/emitters/factories.ts::reservedWordTypeOf`

The name of the type that lists the words a grammar's plain name refuses, for a kind whose raw builder refuses them, and `undefined` for any other kind. `raw.ts` exports the type, so the builder of names refuses the same words.

### `packages/codegen/src/emitters/factories.ts::nameWordTypesOf`

The types of the words that refuse the first and a later one of several names (`NameWordsAt`). The builder of names and its `LooseArgs` row write the same two, each with its own name for the node types.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::leafRefOf`

The builder a namespace seats for a leaf: the raw one, which the strict and the default surface share, except for the grammar's plain name, whose default builder takes several names too (`from.ts::namesFunctionOf`).

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::slot`

The function for one slot. `ids` are the ids a parse stores there (`slotStoredIds`) and those of the leaves that go inside a kind it holds; any other number is a number. A text goes to the first rule that takes it: a member's text, a leaf's text in lexical order, a keyword branch, then the branch that takes any text, and last the branches that take the text's leaf alone, by default or as a list's item. Where the only such branch takes a whole name as one text and one name alone is such a name (`nameTextOf`), every text goes to it, so python's `import` takes `os.path` as it takes `sys`. Where no rule takes a value, the function refuses it and names what the slot takes; a hidden copy of a kind goes by the name of the kind it was split from. `wrapsLone` asks for `lone`, the wrapping of one node given where a list goes.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::listTest`

The name of the function that says whether a slot takes a list of one kind whole, held or placed; `undefined` where it takes none. Only a list of a draft is asked for it. Such a list is an array and, while its callback's builder runs, a node as well, which no ordinary value is: an ordinary list's node is no array. A slot function that builds a list from an array takes a list of a draft that doesn't fit the slot as its items (`ListCall.takes`), and `_each` takes one that fits as one item. A node that is no array and an array that is no node never reach the function.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::element`

The function for one item of a list's array. Where the list wraps each item in a kind, a node of that kind stays as it is, a config of it goes to the kind's loose builder, and any other value goes through the slot's function. Without such a kind it is the slot's function itself, or `undefined` where the items are taken as they are.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::withOptions`

The call that builds a kind from its holder's value and the options given beside it.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::helpers`

The shared helpers the functions use, and the names they import. `named` are the names the rest of the module's code uses, since that code calls some of the helpers too.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::lexed`

The function that builds a kind from its text by reading the slots out of the text's interior, asked for once per kind.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::spelling`

A pattern that splits a text into its opening delimiter, its content and its closing delimiter.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::states`

Whether the type a shared function's signature states is the one a slot stores. Slots that take the same input share a function, but one may take fewer kinds at a position, or leave an element empty, so their stored types can differ. Where they do, the call asserts the slot's own type.

### `packages/codegen/src/emitters/slot-functions.ts::SlotFunctions::storedText`

A slot's stored type as text, for comparing two slots, or a slot with the kind a builder returns.

### `packages/codegen/src/emitters/slot-functions.ts::storedSlotOf`

The `StoredSlot` of a slot in its owner.

### `packages/codegen/src/emitters/slot-functions.ts::Words`

One list of refused words: each word with the reason it is refused.

### `packages/codegen/src/emitters/pinned/coerce.ts::emitCoerce`

Writes a loose-builder module through the pinned TypeScript builders. Each `CoerceItem` becomes a declaration. A slot's function is one `switch` over `typeof v`; types with the same statements share a case, and a type nothing takes falls through to the refusal at the end.

A function whose result fills a slot is declared twice: a signature that states what the slot stores (`StoredSlot`, written `Admit<NonNullable<T.<Kind>['_<slot>']>>`), which callers see, over a body that returns `any`. A strict builder refuses an `any` inside its config, and an `any` in one branch of an expression hides the other branch from the check. The signature adds nothing at run time. It claims more than the code guarantees: it says the value is present, and with the run-time structure check off a required slot's missing value still comes back as `undefined`. The check refuses it. The functions only these call (a tagged config, a lexed text, a number) return `any` as their bodies do.

### `packages/codegen/src/emitters/inputs/coerce.ts::CoerceEmitInput`

Everything a loose-builder module holds: its declarations in order, and the names of the word lists it imports.

### `packages/codegen/src/emitters/inputs/coerce.ts::CoerceItem`

One declaration the pinned emitter writes for the slots: a function, a pattern, a helper or the import of the word lists.

### `packages/codegen/src/emitters/inputs/coerce.ts::SlotFunctionInput`

What one slot does with each type of value.

- `absent`: what a missing value gives. `emptyIsAbsent`: an empty array counts as missing.
- `nodes`: it takes nodes. A slot that stores only kind ids takes none, so it has no test for one and refuses it last.
- `place`: the placement function a node goes through.
- `lone`: where the slot holds a wrapper around a list, the wrapper's kind and its loose builder. A node that `place` leaves as it was, and that is neither the wrapper nor a list, goes to that builder as one item. A node that is no item either then stands inside the wrapper, and the render names its kind.
- `ids`: the kind ids it takes. `idsPlaced`: some of them go inside a kind the slot holds, so ids go through `place` too.
- `number`, `bigint`, `boolean`: what those values become; `booleans` are the ids for `true` and `false`.
- `leads`: the function a text goes through first, which refuses one that starts like another arm of the slot's polymorph.
- `fixed`: texts with an answer of their own. `patterns`: checks in the order they are asked. `text`: any other text.
- `tagged`: the function for a config that names its kind. `config`: the kind a config without a tag builds. `list`: the list an array builds.
- `takes`: what the refusal says the slot takes.

### `packages/codegen/src/emitters/inputs/coerce.ts::CoercerCall`

A call of a loose builder. With `key`, the value goes in as that slot of a config.

### `packages/codegen/src/emitters/inputs/coerce.ts::ListCall`

The loose builder an array goes to, whole. With `unwraps`, an array of one node hands over that node. `takes` names the function that says which lists of a draft the slot takes whole (`SlotFunctions::listTest`).

### `packages/codegen/src/emitters/inputs/coerce.ts::ListTestInput`

A function of a kind id that is true for the kinds in `lists`.

### `packages/codegen/src/emitters/inputs/coerce.ts::RefusedText`

A text the slot refuses. `member` is set for a text two members share: the refusal names the constant to give instead.

### `packages/codegen/src/emitters/inputs/coerce.ts::TextResult`

What a text becomes: a stored id, a node from a strict builder, what a loose builder makes of it, the text as given, or a refusal.

### `packages/codegen/src/emitters/inputs/coerce.ts::FixedText`

One text and what it becomes. `refusedVerifying` is the member a text spells where the types refuse it and a leaf of the slot takes it all the same: the function calls `_memberVerified`, which throws under an engine that verifies structure at run time. Without `becomes`, the text then goes on to the patterns, as any other text does.

### `packages/codegen/src/emitters/inputs/coerce.ts::PatternText`

A check on a text and what the text becomes when it passes. With `lexed` alone, the function that reads the text is itself the check: it gives a node or `undefined`.

### `packages/codegen/src/emitters/inputs/coerce.ts::ScalarResult`

What a number, a bigint or a boolean becomes: the literal's node, one of the slot's ids, the value as given, a refusal, or a loose builder's result.

### `packages/codegen/src/emitters/inputs/coerce.ts::TaggedResult`

What a config with a kind's tag becomes. `textOrConfig` is for a kind that is built from its text or from its slots.

### `packages/codegen/src/emitters/inputs/coerce.ts::TaggedCall`

A call of a tagged function. `namesSlot` says that it takes the slot's name, for its refusals.

### `packages/codegen/src/emitters/inputs/coerce.ts::TaggedFunctionInput`

The function that sends a config to the builder of the kind its `$type` names, one case per kind. `rest` is a smaller function that has the remaining cases.

### `packages/codegen/src/emitters/inputs/coerce.ts::LexedSlot`

A slot read out of a text: the pattern's group, the slot's property, and whether it only says that the group is there.

### `packages/codegen/src/emitters/inputs/coerce.ts::PatternConstant`

A regular expression the module declares under a name.

### `packages/codegen/src/emitters/inputs/coerce.ts::LexedFunctionInput`

The function that builds a kind from its text. `slots` go to the builder's config, `options` are the kind's registered slots, and `direct` says that the builder takes its one slot as the argument.

### `packages/codegen/src/emitters/inputs/coerce.ts::NumberFunctionInput`

The function that builds a numeric leaf from a number or a bigint. The literals are tried in order; `zero` is the kind that stands for 0 where the grammar has one.

### `packages/codegen/src/emitters/inputs/coerce.ts::NUMBER_FUNCTION`

The name of that function in the module.

### `packages/codegen/src/emitters/inputs/coerce.ts::SpellingPattern`

A pattern constant for a kind whose delimiters the caller may write in the text.

### `packages/codegen/src/emitters/inputs/coerce.ts::LeadFunctionInput`

The function that refuses a text that starts like a sibling kind, with each sibling's lead and builder. The content slot of a polymorph with a full form has one, and its resolver calls it on every text, whichever way the text arrives: bare, in a config or from a draft.

### `packages/codegen/src/emitters/inputs/coerce.ts::ItemFunctionInput`

The function for a list's item: `wrapper` is the kind the list wraps each item in, `coercer` its loose builder, `key` the slot that tells an untagged config as that kind's, and `slot` the function any other value goes through.

### `packages/codegen/src/emitters/inputs/coerce.ts::StoredSlot`

The slot a function's signature states the type of: the owner's type name, the slot's storage key, and whether the function answers one element of a list. A function several slots share states the first one's.

### `packages/codegen/src/emitters/inputs/coerce.ts::CoerceHelper`

The helpers a module may declare. Each is written only where something calls it.

`_refuseUndeclaredKey` refuses a config by the key its owner doesn't declare. It tags the config with the owner's kind and hands it to `configFieldOr`, which refuses exactly that, so the text of the refusal has one source. `_isWrapperConfigOrRefuse` and `_isOwnConfigOrRefuse` answer as `isWrapperConfig` does and refuse what can only be the list's own config: the first one tagged with the list's kind, the second also an untagged one, for a list whose items take no other kind's untagged config. C#'s nested designations are such lists, and the item an untagged config would build is the list itself. Both ask `_isConfig` first, so a text, an array or a node leaves after the tests `isWrapperConfig` alone would make.

### `packages/codegen/src/emitters/inputs/coerce.ts::CoerceHelperItem`

The declaration of one helper.

### `packages/codegen/src/emitters/inputs/coerce.ts::RefusedWordsImport`

The place of the word lists' import among the declarations.

### `packages/codegen/src/emitters/from.ts::CoerceEmitDraft`

What `FromEmitter` hands over before the word lists have names: the module's declarations and the lists themselves. The names come from `nameRefusedWords`, because the portable table shares equal lists.

### `packages/codegen/src/emitters/from.ts::CoerceEmitDraft::comments`

A second module, `factories/comments.ts`, holding the coercers a comment string is built by: `ir.comment`'s, each spelled form that has no strict builder of its own, and every coercer those name. Every engine needs them at its start, to take a comment given as text, and none of the other loose builders: the engine's hooks import them from here, and `factories/coerce.ts` re-exports them and imports the ones its own code names, so each is declared once. A draft's slots of a comment kind are resolved there too, by `resolveCommentSlot`, which `resolveSlot` hands every kind it has no case for, so no module builds a slot function its own builders don't call. A slot function or helper both modules need is written in both, private to each. Absent where the grammar has no comment coercer.

### `packages/codegen/src/emitters/shared.ts::slotStoredIds`

The kind ids a slot can store: its members' in the slot's order, those of the kinds it holds that are stored by id, and those of its fixed tokens. The types and the loose builders both read it, so a kind constant the types take is one the builder takes.

### `packages/codegen/src/emitters/from.ts::FromEmitter::finalize`

Where the grammar has comment coercers, two modules are assembled, each from a new emitter asked only for the emissions of the coercers it keeps, so that it holds what they call and nothing else: a coercer filtered out of an assembled module would leave behind what it had already asked `SlotFunctions` for. Each emission is therefore recorded as it is asked for. The comment module takes the coercers a comment string is built by and every coercer they name, found by walking the items for words, since a slot function names a coercer in its own structured fields, which `referencesOf` does not read. Each module resolves the slots of its own kinds.

#### body

```text
// Prune preamble imports the emitted body never references — the
// per-kind emission decisions that consume them (delimiter guards,
// NonEmptyArray spreads) run after the preamble is written.
```

#### body

```text
// The helper's own declaration names `_Args`, so it is excluded from
// the scan that decides whether anything actually uses it.
```

### `packages/codegen/src/emitters/wrap.ts::module`

Emits what shows a tree as nodes: `records/views.ts`, a view for each kind a parse stores as records and `viewNode`, which picks the view of a record; `records/read.ts`, the module an arena engine loads; and `objects/read.ts`, the module an object engine loads. A kind has one set of setters and one object view, both written with its builders, so nothing here rebuilds a node or shows data. Nothing is reshaped on the way in: the Rust reader already stores every slot in its model shape (lists inline, unit variants as kind ids, enum members as member ids, a coordinate for each child past the read's depth), so a view only names what the data holds.

Consumes the `NodeMap` directly; `wrap` is the taxonomy-keyed dispatch namespace, and callers provide the output buffer per run so collection state stays on the emitter instance instead of in module globals.

### `packages/codegen/src/emitters/wrap.ts::typeStampLines`

The `$type: TSKindId.<member> as const` line a view's node literal starts with, so the node's `$type` is typed as its own kind's literal id. Empty for a kind the catalog does not have.

Emits a kind's record view, when it has one (`recordStorageOf`), through the same emitter as its wrap. Returns whether it did, so the dispatch table names only kinds with a view.

### `packages/codegen/src/emitters/wrap.ts::SlotAccessorConfig`

What `slotReadExpr` needs to know about a slot beyond its model: the element type its accessor returns, whether the slot is required (an optional singular slot's accessor admits `undefined`), and its storage info (`resolveFieldStorageInfo`), which says whether the stored value is a node or a scalar.

### `packages/codegen/src/emitters/wrap.ts::SlotModel`

```text
// Local view-layer slot descriptor: the minimal `{ name, storageKey, arity }`
// surface wrap.ts consumes. `AssembledNonterminal` structurally satisfies it
// (it exposes `name`, `storageKey`, and `arity` getters — the single source of
// truth for those derivations), so the accessor plan passes `f` directly.
// The shape is retained only for the synthetic unnamed-children slot, which is
// not a class instance (see resolveUnnamedSlotConfig; reworked in task B).
```

### `packages/codegen/src/emitters/wrap.ts::SlotModel::propertyName`

```text
/** The accessor/setter name. One contributing slot lends its own; several
	 *  share the `$other` bucket and have no single name to lend, so they take
	 *  the generic the model uses for a slot the grammar left unnamed. */
```

### `packages/codegen/src/emitters/wrap.ts::EmitWrapConfig::rootKind`

```text
/** The grammar's `root` role kind. Names that kind's wrapped surface as an
	 *  exported alias so `engine.ts` can type `parse()`'s return without
	 *  re-deriving the wrap table's row for it. */
```

### `packages/codegen/src/emitters/wrap.ts::declaredParsedType`

The declared return type of a kind's wrap: `T.<Kind>.Parsed` when the kind has a catalog entry (a kind id and a namespace), nothing when it has none. The parsed-by-kind-id map holds the same declared types, and it is the one map the wrapped root (`<Root>Tree`), `wrapNode`'s return and every accessor's child type read, so no wrap's type is inferred from its body and no second mapping exists.

### `packages/codegen/src/emitters/wrap.ts::castToParsed`

The one cast a wrap makes at each return: the object literal it builds carries the storage keys, the accessors and `$with`, and is not related to `T.<Kind>.Parsed` structurally. Relating them walks every accessor of both interfaces and exceeds the checker's relation depth on deep grammars, so the literal is cast through `unknown` once, at the return, and the declared `Parsed` is what callers see.

### `packages/codegen/src/emitters/wrap.ts::returnAnnotation`

The `: T.<Kind>.Parsed` annotation on a wrap's signature, or an empty string when the kind has no catalog entry. A transparent supertype wrap is annotated with the supertype's own `.Parsed` union, since it returns whichever member it dispatches to.

### `packages/codegen/src/emitters/wrap.ts::WrapEmitter`

```text
// ---------------------------------------------------------------------------
// Emitter protocol — init / dispatchNode / finalize
// ---------------------------------------------------------------------------
```

### `packages/codegen/src/emitters/wrap.ts::WrapEmitter::rootTreeTypeName`

```text
/** The exported alias naming the wrapped root surface, once `finalize()`
	 *  has run. `undefined` when no root kind was configured. The alias is the
	 *  root kind's wrap-table row intersected with `ParsedRoot`: a
	 *  whole-source parse's root carries the parse's error regions
	 *  (`$errors`), and `wrapNode`'s typed overload keeps whichever of those
	 *  members its input declares — the wrap spreads the data it is given — so
	 *  `engine.parse()` reaches this alias without a cast. A root kind that has an
	 *  inner site is typed as its empty form's `Parsed` (`Empty<Root>.Parsed`) instead
	 *  of the plain row, so `$trivia.inner` is offered on it: a file with no item holds
	 *  its trivia on the root's inner side, and reading the side always works; a write
	 *  is refused when the file has items, as `inner()` refuses it on any node. */
```

### `packages/codegen/src/emitters/wrap.ts::WrapEmitter::finalize`

`records/views.ts`, the views of arena storage's records: the imports `pruneUnusedImports` leaves, `ParsedOfData` (a node's `$type` mapped to its viewed surface through `T.ParsedByKindId`, the data type itself for a kind that map does not have), every kind's record view with its native slot readers, `viewSlot` and `viewSlots` (`childSlot` and `childItems` over a cell), `viewRecord` and `viewNode`. It imports nothing from `records/read.ts`.

`hydrate` binds `@semmetree/common`'s `hydrateWith` to `viewNode`: a stored coordinate is read through `readNode` on the holder's tree and viewed, a native node is viewed, anything else (a kind id) is returned as it is. It is exported, so a tool that hydrates read data takes the same path as the accessors.

`viewNode` runs inside `inTreeEngine`, so a node is made under the engine that read its tree however long after the parse it is first reached. A record goes to its kind's view through `viewRecord`, a `switch` over the kind ids of `viewedKinds`. A record of a kind with no view (`recordStorageOf`) is read as its row's data (`rowData`). Data is shown by the view of the engine in scope (`viewInScope`). `viewNode` has a narrowing overload: a `$type`-narrowed input (an `is.*` guard) resolves to that kind's viewed surface, read through an indexed `D['$type']` so a guard-narrowed intersection reduces instead of unioning every constituent's discriminant.

### `packages/codegen/src/emitters/wrap.ts::WrapEmitter::finalizeRead`

`records/read.ts`, the module an arena engine loads: the record builders (`records/build.ts`), `viewRead` (`viewNode` of `records/views.ts`), `view` and `nativeSlot`. `view` shows data, which in arena storage is a leaf's: every kind with no record view is a leaf, so it is a `switch` over the leaf kinds alone, and an `ERROR`'s view.

### `packages/codegen/src/emitters/wrap.ts::WrapEmitter::finalizeObjectRead`

`objects/read.ts`, the module an object engine loads: `view` (`viewNode` of `objects/views.ts`), `viewRead`, which shows what a read of an object engine's tree gives (plain data, never a record) by the view of the engine in scope, and `nativeSlot`, whose readers take the stored wrapper (`storedSlotRead`) with the storage key written in.

### `packages/codegen/src/emitters/wrap.ts::HoistedKind`

A viewed kind that has slots whose accessors go on through a wrapper, with those slots and every kind id its view is reached by: both `nativeSlot` switches are written from these.

### `packages/codegen/src/emitters/wrap.ts::viewPrefix`

The name a kind's record view functions start with.

### `packages/codegen/src/emitters/wrap.ts::objectPrefix`

The name a kind's object storage functions start with.

### `packages/codegen/src/emitters/wrap.ts::nativeReaderName`

The name of the function that reads a slot as the tree stores it.

### `packages/codegen/src/emitters/wrap.ts::nativeSlotLines`

A storage's `nativeSlot(kind, accessor)`: a `switch` on the kind id and then the accessor that returns the reader, `undefined` for a slot whose accessor returns what is stored. It is code rather than a table, so it is looked through only when a slot is asked for.

### `packages/codegen/src/emitters/wrap.ts::cellArgs`

Formats a cell's place as the literal arguments a slot reader takes: its word, and for a list whether its cell names a run. Slot accessors, list lengths and owner views share this formatting and never consult layout descriptors at runtime. A presence bit or count is no cell and is refused here; their readers take the word and bit themselves.

### `packages/codegen/src/emitters/wrap.ts::namedUnitKindIds`

The unit kinds (`unitKindIds`) the parser names in its tree, read from the kind catalog's `anon` and `hidden` stamps (named and visible, as node-types lists them): an empty statement's `;`, `true`, `self`, not a `$` or `{`, and not a hidden unit such as a layout member (`_space`) or rust's `_range_expression_unbounded`. The members of a named enum kind count too, since such a node is stored as its member's kind id: rust's `boolean_literal` is stored as the id of the token `true`. Emitted as `TriviaFacts.namedUnits`: inside an inner gap such a stored unit owns sides and an anonymous token does not, as the parsed rule counts only named children.

### `packages/codegen/src/emitters/wrap.ts::unitKindIdsWhere`

The sorted kind ids of the unit kinds (keyword or punctuation model type, with a kind id) that `keep` accepts: the one walk behind `unitKindIds` and `namedUnitKindIds`.

### `packages/codegen/src/emitters/wrap.ts::elementWrapperKindIds`

The sorted, distinct kind ids of the wrappers a list seats around each of its elements: every seated compound that is a value of a list kind's multiple slot (rust's `_attributed_field_declaration`, `_argument` and their siblings). The list's iterator hands out the element, and a rebuild constructs the wrapper afresh around it, so the surface exposes the element in the wrapper's place. Emitted as `SurfaceKinds::wrappers` in each grammar's `kind_ids.rs` (`emitKindIdRust`). Parse and the placement then pass the wrapper's edge sides to its edge members, as they pass a list's to its edge items (`SurfaceKinds::exposes_in_place`), so a member keeps its comments and its blank-line fact through a rebuild.

A display form also seats on its parent (`StructItemNamed` is the struct itself), but it is no list's element, so it is not among these. These are a subset of `rebuildWrapperKindIds`.

### `packages/codegen/src/emitters/wrap.ts::HandleListParts`

The list surface of a record view (`emitRecordHandle`): the functions it hoists, the literal's fields and symbol members, the statements after the literal, and what the literal's `$cache` starts as. Only a list owner's view (`ownerListParts`) starts its cache from its position, which its builder fills with the list it stored (`Arena::view`); every other view, and a self list's, starts with none (`EMPTY_CACHE`).

### `packages/codegen/src/emitters/wrap.ts::ownerListParts`

The list surface of a list owner's record view: when it is created it reads its list slot (`ownerView` over `childSlot`), takes its length and list options from that list, and holds the list's items as its own elements. Its cache starts as its position's. A builder that made or was given the list fills that cache with it (`Arena::view`), so the owner holds that list's own items, as an object owner does, and makes no second view of the list. A view of a record a read left, or one `Arena.node` makes of a built record, starts with no cache and reads its list once.

### `packages/codegen/src/emitters/wrap.ts::EMPTY_CACHE`

What a record view's `$cache` starts as when no builder hands it one: none, typed as the cache a slot's first read makes (`cacheOf`).

### `packages/codegen/src/emitters/render-module.ts::module`

```text
/**
 * Rust render-module emitter. Owns codegen output for
 * `rust/crates/semmetree-{lang}/src/render/*.rs` and the companion
 * `packages/{lang}/src/hash.ts` that the TS backend shim imports.
 *
 * It emits `hash.rs` + `hash.ts`, the kind and field id tables, the
 * resolved options (`options.rs`), and the typed nodes with their
 * direct render dispatch (`node.rs`).
 *
 * The emitter is pure — given a grammar's template bundle + node map,
 * it returns the string contents of each file it would write. The CLI
 * owns filesystem I/O and the template-directory copy.
 */
```

### `packages/codegen/src/emitters/render-module.ts::RenderModuleEmitter::emitLeaf`

```text
// No per-node accumulation needed — emitRenderModule reads the full nodeMap.
```

### `packages/codegen/src/emitters/render-module.ts::RenderModuleEmitter::emitBranch`

```text
// 'list' participates in this scan uniformly alongside 'branch' (no-op
// body, same as 'branch') — see isSlotBearingCompound's doc comment
// (shared.ts).
```

### `packages/codegen/src/emitters/render-module.ts::EmittedField`

```text
// ----------------------------------------------------------------------
// Per-kind struct emission
// ----------------------------------------------------------------------
```

### `packages/codegen/src/emitters/render-module.ts::EmittedField::name`

```text
// raw grammar field name
```

### `packages/codegen/src/emitters/render-module.ts::EmittedField::multiple`

```text
// true when the node-side field is Vec<Box<AnyNode>>
```

### `packages/codegen/src/emitters/render-module.ts::renderSlotAuditKey`

#### body

```text
// Symmetric per-slot storage key (cleanup-rules §E1). Both named and unnamed
// slots use the `_<storageName>` form — the storage key the JS factory writes.
```

### `packages/codegen/src/emitters/render-module.ts::emitStruct`

#### body

```text
// Slot-stamped emission metadata (multiplicity, requiredness, storage,
// unnamed aliases) — see collectSlotEmissionMetadata for why each stamp
// must win over the surface defaults below.
```

#### body

```text
// Override required from assembly if available; fall back to surface.
```

#### body

```text
// Mark whether this slot has a corresponding field in the node struct.
// Virtual presentation slots (from the template walker) are not in the
// node struct and must be defaulted to "" in the typed dispatch path.
```

#### body

```text
// Resolve group-lift backing node fields for surface slots that have
// no direct node field but are produced by inlining a hidden group-lift
// helper (e.g. `_const_item_optional1`). The template emitter inlined the
// helper and surfaced its inner field (e.g. `value`) directly — but the
// node struct still carries the helper as a struct field under
// `const_item_optional1`. Detect this by looking for unnamed assembled slots
// whose helper node (`_<slotName>`) has a slot matching the surface slot name.
```

#### body

```text
// Look for a helper backing this optional surface slot.
```

#### body

```text
// Helper nodes are hidden (leading `_`); the slot name has the `_` stripped.
```

#### body

```text
// Check if the helper node exposes the surface slot name.
```

#### body

```text
// Record whether the inner field is required (non-Option) or itself
// optional (Option<T>): the render-time lookup maps to a required inner
// field and flattens through an optional one.
```

#### body

```text
// The CST reader (native side) exposes the inner field directly
// at the parent level (e.g. `_value` on const_item, not wrapped
// inside `_const_item_optional1`). Record the inner storageName
// so the struct emitter can add a direct fallback field AND the
// render fn can try it first (before the helper path).
```

### `packages/codegen/src/emitters/render-module.ts::renderNodeSupport`

#### body

```text
// Build kind entries for numeric dispatch from the catalog superset
// (children-only kinds + anon tokens) so the AnyNode dispatch matches
// the TS-side TSKindId / kindIdFromName universe.
```

#### body

```text
// Collect all supertypes used as field/children types across all nodes.
// Emit per-supertype node enums BEFORE per-kind structs so struct
// fields that reference the enum types can resolve them at compile time.
```

#### body

```text
// Cross-supertype self-alias ids: a mint arm (`alias($._hidden_supertype,
// $.visible)`) records its storage→parse pair on the REFERENCING
// supertype's `subtypeParseNames`, and the STORAGE supertype's own enum
// withholds the id from its members too (`claimSupertypeIds`). Collect
// globally (the pair never lives on the storage supertype itself).
```

#### body

```text
// Skip supertypes whose enum name is reserved
// (e.g. `_literal` → `LiteralNode` is in RESERVED_SUPERTYPE_ENUM_NAMES).
```

#### body

```text
// Collect per-slot children enums (heterogeneous children slots where no
// grammar supertype covers all kinds). Emit before node structs since
// structs reference the enum type in their children field.
```

The fixed-literal kinds are collected once (`collectFixedLiterals`), before
any enum: every emitter that admits one reads its variant, render function
and ids from that registry. A fixed-literal node's own type is a unit enum
(`renderFixedLiteralNode`), not a struct, and the `AnyNode`
emitters and `renderTypedDispatch` take the other nodes (`payloadNodes`),
filtered once here.

#### body

```text
// Per-supertype node enums must precede per-kind node structs
// so struct field type references resolve correctly.
```

#### body

```text
// Per-slot child enums also precede per-kind node structs.
```

#### body

```text
// Typed dispatch: render_node_dispatch + the per-kind render_<kind> fns,
// emitted before the `nodeParts` item, so render_node_parts can call
// render_node_dispatch.
```

### `packages/codegen/src/emitters/render-module.ts::choicePayload`

The type a choice variant holds a node as, unboxed: `boxPayloads` boxes it once every size is known.

### `packages/codegen/src/emitters/render-module.ts::emitSupertypeNodeEnum`

A supertype whose concrete expansion (`supertypeAdmitsVerbatim`) holds a
pattern-modeled kind admits `Verbatim(VerbatimNode)`, marked
`#[node(verbatim)]`, beside its members: a prepare arm, and a render arm in the
supertype's render helper.

An enum with a payload variant (`supertypeViewed`) names its record view
(`viewArg`) and writes the view's `KindOf` and `Render` from the functions
that write its own.

Each payload is declared unboxed (`choicePayload`) and boxed afterwards by `boxPayloads`.

Each member's claims (`claimSupertypeIds`) print as its `#[kind]` line
(`variantKindAttributes`), which is what the derive's codec decodes from. A
fixed-literal member is a unit variant named by its kind, whose `KindOf` arm
answers the kind's own id.

#### body

```text
// Render for the supertype enum — delegates to the per-supertype
// render helper (declared later by supertypeRenderFunctions; forward fn
// references are fine at Rust module scope).
```

### `packages/codegen/src/emitters/render-module.ts::claimSupertypeIds`

The kind ids each member of a supertype's enum claims, by variant. The
supertype's own id, its suppressed kinds' ids and its self-alias ids are
withheld before any member claims, so no variant claims them and the
derive's codec refuses them. A self-alias id is a parse alias that makes the
hidden supertype visible (`alias($._expression_except_range,
$.expression_group1)`): its nodes arrive under the alias occurrence's own id
with their child under a kind-keyed slot, which no member decodes.

Members then claim in stored-kind-id-first order (`kindIdStoredFirst`):
every member's own ids, then every member's accepted ids. An aliased arm's
accepted ids include its parse name's id (`parseNames.get(subKind)`), the
id tree-sitter emits at that arm's position. An id goes to its first
claimant. Owner-kind and supertype-membership ids stay name-resolved; enum
member ids are stamped facts.

### `packages/codegen/src/emitters/render-module.ts::supertypeAdmitsVerbatim`

Whether a supertype's concrete expansion (`expandConcreteNodeKinds`)
holds a pattern-modeled kind — the one predicate behind the supertype
enum's `Verbatim` arm and its render helper's, so the two cannot disagree.

### `packages/codegen/src/emitters/render-module.ts::collectConcreteNodeKindIds`

```text
/**
 * Id-carrying counterpart of `collectConcreteNodeKinds`: recurses via
 * `AssembledSupertype.subtypes` (each entry's own stamped `storageKindId`,
 * assemble.ts's discovery-time stamp) instead of `.subtypeNames`, so an
 * alias-occurrence subtype's accepted id comes from its own mint stamp
 * rather than a later separate name->id lookup that can diverge from it.
 * A subtype with no stamped id (nested supertype, or genuinely id-less)
 * recurses/yields nothing — purely additive alongside the name-keyed path.
 */
```

### `packages/codegen/src/emitters/render-module.ts::AcceptedNodeIdsInput::stampedIds`

```text
/** Per-reference-site mint stamp (slot values only) — authoritative when present. */
```

### `packages/codegen/src/emitters/render-module.ts::AcceptedNodeIdsInput::parseAliases`

```text
/** Name-derived alias map for this slot/field (`aliasTargetToSourceMapOf`), used to
	 *  expand `kind`'s alias-site names when no mint stamp is available. */
```

### `packages/codegen/src/emitters/render-module.ts::AcceptedNodeIdsInput::parseName`

```text
/** This kind's own alias-occurrence parse name (e.g. supertype `subtypeParseNames`),
	 *  when it's reached only via `alias($.kind, $.parseName)` at this position. */
```

### `packages/codegen/src/emitters/render-module.ts::resolveAcceptedNodeIds`

```text
/**
 * Single derivation of "which numeric kind_ids should route to this concrete
 * kind at this reference site" — shared by `emitPerSlotChildEnum` and
 * `emitSupertypeNodeEnum`, so the mint-stamp fast path, the fixed-literal
 * fallback and parse-alias resolution hold in both, and a routable kind
 * resolves the same ids in either.
 *
 * An enum-of-literals member id routes through every supertype above it:
 * the enum members' ids are gathered for `kind` itself and for every enum
 * among its concrete node kinds, so a bare `TSKindId.Comma` seated in
 * a `_delim_tokens` slot reaches `TokenTreePunctuationEnum` through
 * `_NonSpecialTokenNode`, and a reserved identifier's member id
 * reaches its leaf decoder through `ExpressionNode` and
 * `PrimaryExpressionNode`.
 *
 * The same holds for a terminal alias: an anonymous token the parser
 * shows as a kind in the member's closure arrives under the token's own
 * id (python's `print` shown as `identifier`, nested under
 * `primary_expression`), so the terminal-alias wire ids of every concrete
 * kind in the closure are accepted, not only the member's own.
 */
```

#### body

```text
// A `parseName` accepts both spellings: the parse entry's own id (the
// alias display name a caller matches against) AND `kind`'s own storage
// entry id. Native stamps the storage id on an aliased hidden kind that
// has no `kindIdByKind` entry of its own — without this union that
// occurrence's runtime kind_id would never satisfy the accepted set.
```

#### body

```text
// Supertype-expanded subtypes each carry their OWN stamped
// storageKindId (assemble.ts's discovery-time stamp) — an alias
// occurrence's id can genuinely differ from what the name-keyed
// `kindIdByKind` lookup above resolves for that same subtype name.
// Union both sources; the stamped ids are the ones this defect class
// depends on, the name-keyed ids cover everything the stamp doesn't.
```

#### body

```text
// A pattern whose sole realization is a fixed literal (e.g. `_semicolon` =
// `choice($._automatic_semicolon, ';')` → `';'`) has no catalog row under
// its own hidden name, so neither the mint stamp nor the name-derived
// chain above resolves an id for it. Resolve through the same
// literal-first chain already used for `entry.literals`.
```

#### body

```text
// Anon-token occurrences aliased to this kind (`alias('match',
// $.identifier)` — soft keywords as names): the wire delivers the
// TOKEN's own grammar-symbol id there, and supertype expansion swallows
// the occurrence (only the kind survives as a subtype), so the token
// ids reach decode arms only through this kind-level stamp.
```

#### supertype dispatch order

A supertype's decoder claims every member's own storage ids before any id a member accepts only through its display
(`parseName`). A keyword shown as `identifier` accepts identifier's id through its display; claiming own ids first
keeps that id on the `Identifier` member, where a read identifier belongs.

### `packages/codegen/src/emitters/render-module.ts::kindIdStoredFirst`

```text
/** The arm order both node enum builders (supertype and per-slot)
 *  emit: variants of id-stored kinds (keywords, tokens, enums) first, so
 *  a bare member id decodes to its own variant even when a pattern
 *  subtype also wears that id on the wire — rust aliases the primitive
 *  tokens onto `identifier` in expression position, so the alias wire-id
 *  map lists `u8`'s id under `identifier` grammar-wide, and in `_type` the
 *  first arm wins. Stable, so everything else keeps declaration order. */
```

### `packages/codegen/src/emitters/render-module.ts::assertRoutableNodeIds`

```text
/**
 * A concrete member kind that resolves zero ids would still get a variant in
 * the enum but no match arm ever routes to it — any node of this kind
 * arriving at this position falls through to the generated catch-all
 * `Err("unknown kind id")`, silently, with no compile error and no coverage
 * failure unless the corpus happens to exercise this exact shape. Kinds with
 * no catalog entry at all (left out by tree-sitter, inlined or synthesized;
 * see `reportSkippedParserSymbol`) never had a parser symbol to route by in
 * the first place; the phantom-kind ratchet counts them, so they are not
 * this check's concern.
 */
```

### `packages/codegen/src/emitters/render-module.ts::collectSlotEmissionMetadata`

```text
/**
 * Per-slot emission metadata for `emitStruct`'s typed dispatch, collected
 * from the assembled node's slots so generated code stays consistent with
 * what the node struct emits (NonEmptyVec<...> vs Vec<...>, Box<...>
 * vs Option<Box<...>>). Named and unnamed slots are symmetric (cleanup
 * rules §E1) — both contribute node fields.
 *
 * A list slot's separator and delimiters are not collected here:
 * `listDelimitersOf` reads them from the slot where the list view is built.
 */
```

#### body

```text
// Template walker emits one template var per kind referenced by an
// unnamed slot (e.g. a slot with kinds [escape_sequence, string_content]
// surfaces both names in the template). Register every kind as an
// alias that points back to the slot's single storage so the template
// variables all bind to the same node field. Skip aliases that
// collide with another slot's own name — declared fields take
// precedence. Only register aliases for unnamed MULTIPLE slots:
// single-value slots store one node-shaped value that cannot
// be re-routed through a kind-named template variable, and the
// template-walker's "kind as variable" pattern only applies to the
// list-style `{{ kind | join(...) }}` emission.
```

#### body

```text
// Only mark as unnamed-alias when the alias resolves to this
// unnamed slot — see the storageByName guard above.
```

### `packages/codegen/src/emitters/render-module.ts::slotVerbatimIsImmediate`

```text
/**
 * True when every SCALAR-capable source of this slot is grammar-immediate —
 * the `ADJACENT` const on the slot's `SlotValue` carrier. Verbatim text on
 * the wire erases kind identity (a text-collapsed leaf, an inline terminal
 * and an unhydrated read stub all arrive as text), so the carrier can only
 * suppress the seam space when ALL sources that can produce one forbid
 * preceding whitespace: inline `TerminalValue`s via their own `immediate`
 * stamp, leaf kind refs via the referenced node's stamp. Non-leaf refs
 * can't scalarize and are ignored. Requires at least one scalar-capable
 * source — a vacuous pass would mark positions whose text comes from paths
 * this gate can't see. The verbatim arm also starts tight when the slot's
 * position is proven tight (`TightSlotArms.verbatim`).
 */
```

### `packages/codegen/src/emitters/render-module.ts::renderNodeStruct`

#### body

```text
// Enum modelType: emit a Rust enum type with FromNapiValue / Display.
```

### `packages/codegen/src/emitters/render-module.ts::renderNodeDataStruct`

Emits a concrete native node struct and its typed render/prepare implementations. Its ordered fields come from the canonical struct slots; their record places and total word count come from nodeRecordLayout, shared with TypeScript metadata and literal accessors. Each slot carries its number (`nodeSlotNumbers`) and that place beside its read facts in one attribute; a slot with no number is refused, since neither a read nor a query could name it. Print settings remain in side metadata, and text leaves have only a record header. Fields and prepare traits let native structs and borrowed record views use the same render and prepare bodies.

#### body

```text
// 'list' shares 'branch's node struct field emission — see
// isSlotBearingCompound's doc comment, shared.ts.
```

#### body

```text
// Named and unnamed slots emit symmetric per-slot node fields. JS
// factories write `_<storageName>` keys for every slot regardless of
// named-ness, so the struct declares a field per slot keyed by that name.
```

#### body

```text
// INLINED-helper inner field storage: for each unnamed SINGULAR slot
// referencing an inlined hidden helper (`_<slotName>`, no CST node of
// its own — tree-sitter splices it), also emit the helper's inner
// NAMED fields as direct node fields on the parent struct (e.g.
// `_value: Option<ExpressionNode>` on ConstItemNode).
//
// For an inlined ref the parent level IS the parser's real shape:
// the CST native reader exposes the inner grammar fields there
// (tree-sitter places `value` directly on `const_item`, not nested
// inside `_const_item_optional1`). Adding the direct fields lets
// the codec read the CST path without a nested helper
// object. The render fn then tries the direct field first, falling
// back to the helper for factory-built nodes.
//
// An alias-VISIBLE helper ref is the opposite case: the CST
// materializes the helper's own node, the reader nests the inner
// fields inside it, and factories build the node — so a parent-level
// field could never be populated. Such refs may project their shape
// onto the factory surface (hoisting) but never into storage.
//
// MULTIPLE unnamed slots are excluded (`isMultiple` guard below): this
// hoist only makes sense for a single collapsed occurrence — a
// Vec-typed slot can hold 0, 1, or many nodes, so "hoisting" one into
// a scalar `Option<T>` field would silently drop every occurrence past
// the first. Vec-typed helpers also don't need this hoist for the
// stated CST-reader reason: the parser DOES emit the helper's inner
// fields as their own addressable per-element struct (the Vec element
// type), so the direct-field bypass this hoist exists for doesn't apply.
```

#### body

```text
// Track ALL already-emitted storage names to prevent duplicate fields.
// Includes: named slots, unnamed slots (helpers themselves), and any
// inner fields already hoisted from previous helpers in this loop.
```

#### body

```text
// Alias-visible ref → the helper has its own CST node; inner
// fields live inside it, never at the parent level (see the
// inlining-vs-hoisting note above).
```

```text
// skip unnamed inner slots
```

```text
// already present
```

#### body

```text
// Emit the inner field directly on the parent struct.
// Use the HELPER node's kind/typeName so per-slot enum references
// resolve to the helper's already-generated per-slot enum types
// (e.g. FunctionTypeTraitTraitNodeSlot, not a new
// FunctionTypeTraitNodeSlot that would be undefined).
// forceOptional=true: the outer helper is Option<HelperNode>,
// so the hoisted direct field must always be Option<T> regardless
// of whether the inner slot is required inside the helper.
```

#### body

```text
// Track to avoid emitting the same inner field from multiple helpers.
```

#### body

```text
// A separated list's data has the `_delimiter`/`_separator` sibling keys
// ONLY when the corresponding grammar-level mode/rule actually needs
// per-instance capture (design's "Field shape and wire capture"
// section) — mirror that same gating here so the struct never
// declares a field the wire can't populate.
```

#### body

```text
// Emit impl Display for this struct so any slot holding it, and the
// views over it, interpolate it without routing through the top-level
// render_node_dispatch match.
//
// All struct impls render through their layout (NodeLayout::render),
// which streams leading/trailing trivia text around the node content.
// Enums carry no layout and are handled separately.
```

#### body

```text
// Tokens are anonymous (named=false); patterns and keywords are named (named=true).
```

Every field carries its wire key (`wireField`): `$_layout` for the layout,
`_<storageName>` for a slot, `_delimiter` and `_separator` for a list's
captured flank and separator, and each spacing site's own key. The derive
expands the struct's codec from those keys.

Every struct passes its own kind id to `NodeLayout::render` (`None` when the kind has no parser id), so the sink holds a line end after a line-terminated kind (`RenderSink::end_line_after`). A leaf whose kind entry is anonymous renders in the token role (`ownsTrivia`), so its node leaves held trailing entries held and doesn't seat them ahead of itself.

### `packages/codegen/src/emitters/render-module.ts::isPrepareFilled`

Whether a slot's value is filled by `prepare` when the caller leaves it out:
a single registered choice option (`registeredOption === 'choice'`, e.g.
typescript's `terminator`). An optional one is filled too: its blank is a
stored arm (`BLANK_KIND_ID`), so a slot left unset is one the options choose,
and the option may choose the blank.

### `packages/codegen/src/emitters/render-module.ts::isNodeRequired`

Whether a slot's node field is required (a bare `SlotValue`, `NonEmptyVec`, or `String`) rather than an `Option` or a possibly empty `Vec`. A list is required when it holds at least one item (`isNonEmpty`, the predicate the types' `NonEmptyArray` reads, so the node and the types state one fact). A single slot is required when it is required and not prepare-filled. Every node-shape decision in this module (field types, render bindings, prepare loops, seat targets, napi dispatch order) asks this one predicate, so a prepare-filled slot decodes when absent and renders once `prepare` has filled it.

### `packages/codegen/src/emitters/render-module.ts::renderNodeField`

A field's optionality is `isNodeRequired`, unless the caller forces it
optional.

#### body

```text
/** When true, override required→false regardless of the slot's own multiplicity.
	 *  Used for group-lift inner fields hoisted to the parent struct: those fields
	 *  are accessible only when the outer optional helper is present, so the direct
	 *  field on the parent is always Option<T>, even if the inner slot is required
	 *  inside the helper. */
```

#### body

```text
// Generator-owned UntypedNode stores raw fields as `_<storageName>` top-level
// keys, and each slot's field is keyed the same (`wireField`), so the
// boundary reads storage keys directly. Named and unnamed slots alike.
```

The field's type is `rustNodeSlotType` of the slot's
`nodeSlotShapeOf`. A presence field is a plain `bool`: `false` is
absent, a wire object without the key decodes to `false`, and the view
treats `false` as not present.

### `packages/codegen/src/emitters/render-module.ts::slotCarrier`

```text
/**
 * The `SlotValue` carrier every slot position holds — one uniform tolerance
 * for values the position's own type cannot represent (an unhydrated read
 * stub, or free text where no text kind is admitted). `ADJACENT` rides on
 * the type because it is a grammar fact about the position, not about the
 * value that arrives there.
 */
```

### `packages/codegen/src/emitters/overlays/polymorphs.ts::parentRefs`

The strict/coerce expression pair for a parent builder; `coerce` is absent when the kind has no coercer.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::childRefs`

The strict/coerce expression pair for an arm: a direct child uses its own factories (strict builder doubling as the coerce seat when no coercer exists); a flattened arm references the decorated child const emitted above (`<childKey>.<path>.strict` / `.coerce`).

A child with one surface is forwarded as that surface on both sides. `builderRefs` gives the pair for a direct child: the raw builder, and the coercer only when the child is not an own-text leaf, since that leaf's coercer detects the spelled form and takes one argument where the entry takes the `affix` toggle. `coerceSideOf` names which member of a child's namespace is its coercing side: it follows the default variant of each flattened parent down to the kind the bare call builds, and answers `strict` when that kind has one surface, because the namespace then has no `coerce` member.

Given the wires, the refs also carry the child's arity, `max`: a route reference reads `routeArity`, a supertype or seated child's key reads `entryArity`, and a direct child reads `surfaceArity`. An arm that forwards the child's arguments takes this `max` as its own.

A flattened arm through a hoisted child references that child's private
wiring const under the same `<childKey>.<path>` spelling. Whenever the refs
spell a child's wiring const, they name that child in `set`, so the overlay
knows which private consts are read.

A supertype child (a variant-bearing kind with a flattened-parent const) is routed through that const's key, `<childKey>.strict` / `.coerce`, the same route a seated set takes; it has no raw factory of its own.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::OverlayChunk`

One wiring const's emitted lines (its methods and its const), whether it is
private (a hoisted compound's const), whether it carries methods, and the
kinds whose wiring consts its text reads (`uses`, collected from the `set`
of every ref the emitters wrote into it).

### `packages/codegen/src/emitters/overlays/polymorphs.ts::inDependencyOrder`

Orders the overlay's chunks so each const is declared before any chunk that reads it. Each chunk is keyed by the node kind it provides, and a chunk waits until every kind in its `uses` that another chunk provides has been placed. Among ready chunks the original order wins, so chunks with no such dependency keep the order the overlay built them in. A sub-factory set that routes an arm through a flattened parent's const is placed after that const, and a flattened parent after the nested parents it names.

When no pending chunk is ready, the ones left read each other in a cycle. No order of const declarations serves that, and a generated module in any order would throw on import, so the emitter raises `overlay-dependency-cycle` with the kinds still waiting. A cycle comes from the grammar: usually a hidden rule split into its arms inside a supertype, which makes that supertype a flattened parent of a kind that is itself wired through it. Keeping the arms behind one hidden rule removes it.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::renderArm`

Renders an arm entry and its nested children as one object literal and its type, the arm's pair through `bundleExpr` under its dotted route path: `name: bundle(…)` for a leaf arm, `name: { ...bundle(…), child: … }` when it has children. A namespace arm (no pair) contributes only its children. Each rendered pair records its path's arity in `PolymorphWires.routes`, which a later arm referencing the route reads through `routeArity`.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::seatsOf`

A wire set's seat emissions, flatten first, then element seats, then tuple seats; `composeSeats` folds them and `seatedArity` reads them.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::shape`

The method text and parameter type of one sub-factory arm, chosen by what the
arm supplies. A value arm stamps its literal into the slot. A node arm with no
residual keys forwards the child's own arguments. A node arm whose child merges
its keys into the parent's config reads that config, joined with only the
child's config objects (`ConfigObject`): the merge partitions the config's own
keys, so the child's text and built-node arguments have no form there. A node
arm whose child is `parameterless` has no argument to receive: it takes only the parent's
remaining keys and stamps `child()` into the slot the way a value arm stamps
its literal, so a keyword arm or an arm holding only fixed text
(`attribute.self`, `exceptClause.empty`) takes the parent's config alone. That
check comes before the seated-config one, because a parameterless child whose
factory is config-shaped still has nothing to seat. The config parameter is
optional when no remaining slot is required, so `ir.exceptClause.empty()`
takes no argument at all. A node arm whose child takes a single config
argument seats it under the slot key. Every other node arm takes the slot's
key as the child's argument tuple and spreads it. The arity is the model's
`parameterless` stamp, the fact the factories emitter reads for a
zero-argument factory; the overlay never re-derives it.

Each shape also states the arity of the call it declares, `max`: 1 for a value arm that takes only options, 2 for every shape that takes its config (or positional argument) plus options, and `'child'` for a node arm that forwards the child's own arguments, whose bound is the child route's.

`paramFor` is the form builder's public parameter list, as its declared type spells it. A list that holds a node is in its refusing form (`refusingParam`, `refusingConfig`), generic over the whole argument and passing its own type as the declared input, so a form builder refuses an untyped node and an undeclared key as a builder does. Its argument types are read through `ArgsOf`, which erases the parent's and the child's own generic checks, so without the refusing form a form builder admits what the builder it forwards to refuses. The method beside it stays erased: the declared type is the contract.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::flattenShape`

The method behind a flatten seat. Only a plain object is taken apart: any other
value is for the parent's builder, which may take its one slot's value directly.
For a config parent: partition the
caller's keys into the group's (`configKeysOf`) and the rest; when any group
key carries a value, build the group from them and seat it under the slot
key, otherwise pass the rest through — the type is the parent's own input
(the direct spelling with the built group under the seat key, and
`undefined` where the parent's argument is optional), which names none of the
group's flattened keys beside the seat (`WithoutGroup`), or `OmitEach<parent
config, seat> & { seat?: never } & (group config | NoneOf<group keys>)`, so the
flattened keys come together or not at all, and the seat and the keys exclude
each other: a config gives the group whole under its seat, or its keys, or
neither, in the strict and the loose input alike. Omitting the seat from the
keyed arm is not enough: an object literal is checked for excess keys against the
whole union, and the first arm names the seat, so a config with both would pass
as the keyed arm with an unchecked extra key, and the keys would replace the
seated group without a word. The input is one union in one parameter, never a
set of overloads: `ArgsOf` and `Parameters` read only an overload's last
signature, so an overload set would hide every arm but one from the types built
on a factory's arguments. The group's keys are read from its config type
without `$type`, and `WithoutGroup` lets a built node through as it is: a
node is not a config, and its accessors share the group's key names. The type
is written once, by `typeFor`, into the kind's rows; the method itself takes
`unknown` and partitions at run time. The parent's own input must forbid the group keys
itself: an object literal is checked for excess keys against the whole union,
so a partial group would otherwise pass as the parent's own input. The wrapped `strict` must satisfy the bundle's
signature too, which is why the parent's own input stays accepted. For a positional parent (a forwarded wrapper such as
`match_block`) there is nothing to partition: a built value or `undefined`
passes straight to the parent, and so does a config with the group's own slot
key, which is the parent's config. Anything else is the group's config and is
built first. The `$type` probe (`_built`) is what the raw forwarded wrapper
used to do; it lives here now, once, because the seating is the overlay's.

A group the method always builds (python's `string` makes its `stringStart` from
the prefix) takes the place of whatever the config gives under the seat's own
key, which the type doesn't offer. Under the run-time structure check the method
refuses that key by name instead of dropping its value. The test costs one
property read per such seat, also with the check off.

#### options

Every non-spread seat method (flatten, config elements, tuple) takes the
parent's trailing options argument and hands it to the parent through
`_fwd`, which appends it only when given: a parent such as `break_statement`
registers its `terminator` spelling there, and a seat that dropped it would
lose the spelling. Appending only a defined value keeps a bare-text call at
one argument, which the raw factory's arity dispatch depends on. The method's
own parameter is `unknown` — the methods are erased appliers, and the public
type lives on `$seated` (composeSeats).

#### wrapper seat

A visible wrapper seated on its parent (`match_pattern` on a match arm) has a config key equal to the seat's own slot key. The seated method takes the wrapper's kind id as a third argument and passes the config through untouched when the value at that key is already the wrapper, either built (its `$type` is the id) or a plain config whose keys all belong to the wrapper and that names no `kind`. Anything else at the key is the wrapper's own slot and is built into the wrapper.

### `packages/codegen/src/emitters/render-module-paths.ts::renderModuleLeftOutPath`

The sidecar beside a grammar's `test-fixtures.json`: the render fixtures the
parity extraction left out because their input, detached from the tree the
validator rendered it from, no longer renders the validated bytes, counted
by kind. The baseline collector reads it into `parityFixtures.leftOutByKind`
and the regression checker lets a kind's count only shrink, so a template
that stops reproducing its source fails the build instead of dropping out of
the fixture set unseen. Excluded from the manifest for the same reason the
fixture file is: both land in the validator's own commit.

### `packages/codegen/src/emitters/render-module.ts::gatedKindIds`

The ids a kind-gated arm tests against, and that an edge part
under the arm carries: the arm's kind names
expanded through `concreteKindsOf` (a supertype to its members) and mapped to
ids. A name with no id is an error, since a gate that can never fire would
silently drop the literal.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::elementsShape`

The method behind an elements seat. An element is the group's config when
it is a plain object without `$type` whose keys are all the group's config
keys (`configTest`); anything else passes through unchanged. A config
parent: the seat's array is mapped and the parent called with the rest. A
list, or a spread-shaped parent whose sole slot is the seat (python
`union_pattern`): the elements arrive as rest arguments and are mapped in
place, options object included, which the key test leaves alone. The
type admits the parent's own input or the group's config per element. The
array it admits is as long as the slot asks (`slotMinimum`): `[]` only where
the slot may be left out or its list may be empty. The
element type it keeps is read from every branch of the type the previous
seats produced (distributed through `infer Q`), so a slot that seats several
groups admits each group's config.

#### list options

A spread seat's parameter is the kind's own row, by name (`T.<Kind>.BuildArgs` / `LooseArgs`): `listBuiltTypeSurface` spells the list's forms once, with the seated group's config among the elements, so the options object is accepted first and rejected in every later position, and a non-empty list requires an element.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::seatEmission`

One seat's method, its application, and its parameter-type transform.
The method is named for the parent's key and the slot; a slot that seats
several element groups names each method for its group's type as well
(`sourceFile$elements$SourceFileArm1`).
Seats compose: `emitPolymorphsOverlay` threads the parent's `strict` (and
`coerce`) through each flatten seat then each elements seat, so a parent with
both gets `m2(m1(F.parent, F.g1), F.g2)`. The parameter TYPE composes the
same way, in `seatedRowsOf`: each `typeFor` takes the type the previous seat
produced, the seated group's row (`T.<Group>.BuildArgs` / `LooseArgs`) and
its config type, all as type text and none as a `typeof` reference, because
the result is printed into `types.ts`, which cannot name a factory. A spread
seat has no `typeFor`; its kind's row already holds the seated element.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::methodName`

Transformation-method identifier for one sub-factory: `<parentKey>$<name>`, with non-identifier characters in the name replaced by `_`.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::emitSub`

A positional parent (one direct slot) wraps with the raw builder in both flavors. The wrapping step's input is always the built child, and the parent's coercer would hand that child back unbuilt when it is of the parent's own kind (a self-recursive arm such as python's `parenthesized_list_splat.parenthesizedListSplat`), collapsing one level of nesting. A config-shaped parent keeps its coercer, since its residual slots arrive loose. Whether a route has a coerce flavor at all is unchanged: it still requires both the parent's and the child's coercer to exist.

Renders one sub-factory's transformation method and its two applications. Methods are generic over the function types themselves (`PF` for the parent, `CF` for the child) with parameter and return types indexed off them (`Parameters<PF>[0]`, `ReturnType<PF>`), because a type parameter constrained by another inference variable and appearing only in a contravariant function-parameter position makes TypeScript fall back to the constraint instead of inferring — any parent with a residual field would then fail to apply. The two internal calls are made through erased views (`parent as (arg: unknown) => ReturnType<PF>`); the external signature and the emitted per-wire type annotations stay exact. Shapes: literal fix (with/without residual, positional/keyed), positional/keyed seat, config merge (path-empty arms only; keys split by a baked owner list), config seat (a path-empty config-shaped arm that does not merge, `seatsConfigChild`: the child's config object sits whole under the slot key, `{ function: { macro, arguments }, arguments }`), and tuple-spread for every other residual arm — flattened arms always tuple-spread, since their seated value is the sub-factory's own argument tuple.

The emission carries its method's name, which `armPair` builds the flavor const names from, and its arity: the shape's own `max`, or the child refs' `max` for a shape that forwards the child's arguments.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::emitForm`

One form of a kind (`BuilderForm`), a declared one and one named after a token alike: the kind's own builder with the slots the form sets already given. The form is mounted on the builder the engine passes in, so it takes loose input where that builder does and strict input where it does not; a form has no raw builder of its own. A declared form returns its own `Bound`; one named after a token returns what the kind's builder does. A form that leaves one slot is also told which of the two it is on (`LOOSE_PARAM`), since only the default engine's takes a config there. Its arguments come from `formArgumentsOf`: the config without the slots it sets, or, when it leaves one slot, that slot's value.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::formMethod`

The generated function of a form. It writes the config the kind's builder takes as an object literal of its own, instead of calling a shared merge, because every form then has one object shape the engine can optimise; a shared merge at run time costs about half of a small build. A form that leaves one slot takes that slot's value, or a config that holds it (`isFormConfig`, `packages/common/src/utils.ts`) where its types admit one: always for a bare builder with a default (`takesConfig`), and only on the default engine for a form. A bare builder also hands on a node of its own kind, which the kind's builder gives back as it is. On the strict engine a form makes no test and hands on what it was given as the value, so the strict builder refuses a config under `'runtime'` as it does for a kind with one slot. A config goes through `formConfig`, so a key the form sets is refused where structure is checked at run time.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::formTypeName`

The name of a declared form's namespace under its kind's: `T.MemberExpression.Optional`. The types emitter opens the namespace by it, and the form's builder names its return type by it.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::pinnedReads`

What each slot a form sets reads on the node it builds: the catalog row of the kind id it stores. The form's own `Bound` narrows the slot's reader to it, and a fold's builder takes it as the slot's known read (`foldTypeOfPins`). A slot stored as text is left out, so its reader stays the kind's.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::bareFormOf`

How the bare builder of a kind reads its argument when the kind's default form leaves one slot: that slot's value as the default form takes it, or a config with the slots the default sets given together or left out together. `undefined` when the default leaves more than one slot, or there is none.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::refuseTakenFormName`

Refuses a declared form whose name a route of the kind already has, naming the form and what the route leads to. Mounting both would keep only the one mounted last.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::tupleShape`

The method behind a tuple seat: destructure the slot, spread it into the
child, hand the rest to the parent. An array in that slot is the seated form,
except an empty one, which the parent's own coercer reads (`emptyArrayIsAbsent`),
and anything else is the parent's own input, which is what keeps the nested
call (`fields: ir.structPatternElements.strict(a, b)`) working alongside it.
Where the slot is optional, the seated form takes `undefined` as well.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::composeSeats`

Folds a kind's seats onto its own factory and names the result
`<key>$seated`. Every mount route builds on that name instead of the raw
factory, so a mount carries the parent's seats rather than dropping them:
python `case_clause` seats its patterns as a tuple AND mounts its suite, and
`ir.exceptClause.block.strict({ content, suite })` keeps its flattened
`content`. Without the name there is nothing a mount could reference, because
a composed call expression has no `typeof`.

`<key>$seated` and `<key>$seatedCoerce` are annotated `(...args: T.<Type>.BuildArgs)` and `(...args: T.<Type>.LooseArgs)`: the seated call's type is the kind's row and is spelled nowhere else. The entry's type replaces the bundle's own `strict` / `coerce` with them (`Omit<typeof B.<key>, 'strict' | 'coerce'> & …`) rather than intersecting, since the seated row already holds the plain form and two stacked signatures make the hoisted call's argument type too deep to compare.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::seatedRowsOf`

The `BuildArgs` / `LooseArgs` rows of a kind with seats, from the same wire set the overlay emits its methods from (`PolymorphWires.byKind`) and the kind's one-parameter row (`BuiltTypeSurface.row`): the row's type folded through each seat's `typeFor`, with the trailing options kept. It returns nothing for a kind without seats, without a one-parameter row, or with a spread seat, whose rows the surface already prints. The loose row is seated only when every seat's group has a coercer (`seatedArity`), which is when the overlay emits `$seatedCoerce`; otherwise it stays the plain row, as the hoisted call then stays the bundle's coercer.

The seated pair is spread onto the entry through `bundle`, stamped with `seatedArity`, so it replaces the bundle's own stamp together with its flavors. A public entry whose seated pair has no coerce flavor keeps a bare `strict` line instead: the bundle's coercer stays the hoisted target, and the bundle's stamp is its bound.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::armTargetAt`

The node a sub-factory's path ends on: each step is a sub-factory name of the node reached so far (its own arm's target, followed through that arm's path) or, failing that, a variant route of it (`variantChildAt`).

### `packages/codegen/src/emitters/overlays/polymorphs.ts::isNestedNamespaceArm`

Whether a sub-factory with a path ends on a supertype that is itself a variant parent with no default variant. Such an arm is a namespace like a top-level one: it has no builder of its own, its leaves are the nested arms spelled under it, and it takes no route.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::isConstantLeafArm`

Whether a sub-factory with a path ends on a kind that is stored as a kind id (`true`, `none`, `...`). Its factory is a constant, not a function, so the polymorph has no sub-factory to wire for it.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::entryRowsByIrPath`

```text
Rewrites the paths recorded during emission, which start at an emitted const's name, as paths from
the public `ir` namespace. An emitted set referenced under another path (a nested parent, a child's
own sub-factory set) is reachable under every path that references it, so its entries repeat under
each; a set with no `ir` key of its own (a hoisted compound's private set) is reachable only that way.
```

### `packages/codegen/src/emitters/overlays/polymorphs.ts::variantChildAt`

```text
The kind a path of variant or alias names leads to, starting from a kind, or undefined when a step is
neither. Read from the same route and alias facts the overlay emits from.
```

### `packages/codegen/src/emitters/overlays/polymorphs.ts::seatBearing`

Whether a child must be reached through its own overlay entry rather than its
raw builder. A seat-bearing child takes the seated shape (a group's config, a
tuple), which the raw builder cannot read, so a mount or seat wired to the raw
builder silently collapses it. A seat is also what puts a `strict` on the
entry: a wire set of arms alone is a bare mount namespace with none, and a
leaf has no `strict` at all because its strict and loose forms are one call. A
child in a cycle with its parent cannot be declared first, so it keeps the raw
builder.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::childChains`

The chained arm keys recorded for a nested arm's last path key, on its
child's kind (`chainedByKind.get(sub.arm.child.kind)?.get(<last path
key>)`, empty when the arm isn't node-backed or nests at depth zero). A
parent that mounts a child variant's arms (`except_clause`'s
`exception.list`, reached through the `exception` variant) mounts the
child's chain beneath it the same way, as another route onto the child's
composed `list.block`, so the parent spells `exception.list.block` without
composing a chain of its own. Composing it at the parent would apply the
inner arm to the parent's builder instead of the variant's. `wires.order`
emits a child before its parent, so the child's chains are recorded first.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::composeAcrossSlots`

Arms of one slot chain onto arms of another. A kind with two arm-seated slots
has to name both in one call — python `except a, b:` needs the exception's
`list` and the suite's `block` — and each arm on its own is a whole route
wrapping the parent, so a caller could otherwise pick only one. A later slot's
arms are emitted again under each earlier arm, applied to it, giving
`ir.exceptClause.exception.list.block`. The applied route needs a name, since
a call expression has no `typeof` for the parameter types. Only a kind whose
arms span two slots emits any of this.

Each chain it builds is recorded by the outer arm's name, so a parent that mounts this kind's arms can mount the chains too (`childChains`).

### `packages/codegen/src/emitters/overlays/polymorphs.ts::emitPolymorphsOverlay`

Static wiring for sub-factories over bundles. One module-local transformation method per sub-factory (`<parentKey>$<name>`), applied twice — once to the strict pair (`F.*`), once to the coerce pair (`C.*`). Wiring consts carry explicit type annotations (`typeof B.<key> & { <n>: { strict: <sig>; coerce: <sig> } }`) so declaration emit never exceeds the compiler's serialization limit. Coerce applications exist only where the coerce emitter actually emits the coercer (`classifyFromEmission === 'emit'`); a child with no coercer is seated with its strict builder inside the parent's coercer. Alias wires (`variantAliasWires`) emit inside the same wiring const with no method; each is the child's variant route (below), so a child with its own overlay entry keeps its sub-factories under the alias. In per-slot node enums, id claims are ordered literal variants → enum-kind arms → other kind arms: alias-wire id sets legitimately overlap (identifier accepts primitive-keyword ids for OBJECT payloads carrying `$text`), but a bare number must reach the arm that can render it from the id alone — an `IdentifierNode` built from a number has an empty `$text` and renders nothing. Parents emit DFS post-order so flattened wires reference the decorated child const above. Skipped sub-factories print `[codegen] <parent>: sub-factory <name> skipped (<reason>): <claimants>` on console.warn.

A default route (`route.default`) binds the parent's own `strict`/`coerce` to that arm's builders, so the hoisted parent is callable and a bare call builds the default arm. A supertype whose arms carry `variantOf` gets the callable bundle through its default arm the same way (rust `ir.comment` over `line_comment`/`block_comment`).

A hoisted parent's wiring const is module-private — `const <factoryName>: {
… } = { … }` with no `export` and no `...B.<key>` spread, since the bundle
has no entry for it — and is emitted before the parents that flatten
through it (post-order).

`NoneOf<T>` (every key of `T` forbidden) and `_built` (the `$type` probe)
ride in the erased-helper block for the flatten methods.

Flattened parents emit last as plain route objects (`export const <parent> = { <variant>: … }`). A `leaf` route (`FlattenedVariantRoute.leaf`, a child with no factory of its own) skips `variantRouteOf` entirely and is emitted as the child's own kind-id expression (`empty: TSKindId.Newline`), never seated in `defaultRoutes` and never itself a nested-parent target. Every other route (`variantRouteOf`, shared by flattened routes and alias wires) is, in order of preference: a nested flattened parent's route object; a bundle entry (`B.<key>`) when the kind is bundled and has no overlay entry; the kind's overlay entry itself when that entry already carries `strict`/`coerce` (a seated entry, or a non-hoisted one spread from its bundle); otherwise `{ strict, coerce, ...entry }`, the raw pair merged with the hoisted kind's own sub-factory object. `variantRouteOf` also returns the bare `strict`/`coerce` refs it used to build `.value`, not just the rendered strings, because a route declared `arm.default` (`FlattenedVariantRoute.default`) hoists those refs onto the PARENT's own object (`{ strict: <default's strict>, coerce: <default's coerce>, <variant>: … }`) — so `hoistRoutes` sees a flavor pair at the top of the route object and makes the parent itself callable (`ir.arrayExpression(...)` builds the `list` variant, the default, while `.semi` and `.list` stay reachable). A default nested through another flattened parent only carries through when that inner parent resolved a default of its own.

It imports the grammar types as `T` when any emitted block names `T.`.

Every table the overlay emits (a wired parent, a private set, a flattened variant parent) is frozen where it is built, and so is a route pair it builds for a variant child; the pairs a sub-factory method emits are consumed by hoisting, which builds a frozen callable from them.

Alias routes, variant routes and a flattened parent's default pair are built through `bundle` with the variant child's `entryArity` as their stamp, keyed by their dotted route path; alias paths are recorded in `routes` like arm paths.

A route to a kind with one surface (`hasOneSurface`) is the kind's raw entry itself (`empty: F.buildCharLiteralEmpty`, `pass: F.buildPassStatement`), never a bundle: the same function or constant the top of `ir` holds. A default route to a pattern leaf binds the parent's call to that builder with no coercer; a kind stored as its id cannot be a default, since there is nothing to call, and throws. A forwarding sub-factory that reaches such a kind through a path (`nonSpecialToken.char.empty`) reads the kind's builder and coercer directly (`variantChildAt`), because the routed entry has no `.strict` / `.coerce` to read; it still fills the parent's slot, so its coerce flavor keeps accepting a built leaf.

The return carries, beside the module text, `entryRows`: every `ir` path whose entry is a kind's own entry, mapped to that kind (`entryRowsByIrPath`), recorded at the one place a route is resolved (`variantRouteOf`) and for a parent's default call. `forwardingPaths` are the remaining routed paths: sub-factories that build the parent. Their argument type is spelled from the parent's and the child's builders (`paramFor(parent, child) => ReturnType<parent>`), so no kind's row declares them and nothing compares them.

### `packages/codegen/src/emitters/options.ts::optionArmOf`

Resolves a preference arm to its `OptionArm`: a kind arm to the member of its catalog entry (or its numeric id when the entry has no name), the blank arm to `blank`, a delimiter bitflag member to `delimiter`. A kind with no catalog entry, and a kindless arm that is neither blank nor a delimiter member, is a build error, never a string fallback.

### `packages/codegen/src/emitters/options.ts::ArmResolver`

What `deriveAddressTables` resolves each preference arm with, so a caller can supply another catalog.

### `packages/codegen/src/emitters/options.ts::optionArmText`

The text of an `OptionArm`, the print of `optionArmType`.

### `packages/codegen/src/emitters/options.ts::optionArmType`

The type of an `OptionArm`: `TSKindId.<member>`, the numeric id as a literal, `null` for blank, or the delimiter member. Every spelling of an option value, in `types.ts` and in the options module's input, goes through it.

### `packages/codegen/src/emitters/options.ts::optionArmsType`

The arms of one site as a union type, in site order and without removing repeats.

### `packages/codegen/src/emitters/options.ts::optionArmsText`

The arms of one site written as a union, in site order and without removing repeats; two sites at one address must print the same union.

### `packages/codegen/src/emitters/options.ts::addressTablesFor`

```text
/** The one place that assembles `deriveAddressTables`'s remaining inputs —
 *  the declared `options:` block read against the grammar's public kind
 *  names, and the supertype-membership map — from a node map, kind catalog
 *  and already-collected sites. `emit.ts` calls this once per grammar and
 *  threads the resulting `AddressTables` into `emitTypes`, `emitOptions` and
 *  `emitRenderModule`, so the TypeScript hints and the Rust address trie are
 *  never derived from two independent builds of the same inputs. A caller with no `AddressTables` in hand yet (a test)
 *  may call this directly; production has exactly one call site. */
```

A label's entry reaches only the bound sites that admit the label's declared arm (`admitsArm`), the same test that decides which sites the declaration registers.

### `packages/codegen/src/emitters/options.ts::optionsEmitInput`

What `options.ts` is written from for one grammar package: the label roots with their hint bodies, the indent characters, the line-ending arms and whether lists may break, taken from the site preferences (`collectSitePreferences`, unless the caller passes them), the kind catalog and the address tables. Every fact the module needs, such as whether it imports `TSKindId` or `Delimiter`, is read off the arms' forms, never off printed text.

### `packages/codegen/src/emitters/options.ts::optionKey`

The key a segment is written under on the options surface, in TypeScript
and in the Rust trie alike: `snakeToCamel` of its `nestedKey`. It is the one
casing of an option key. Canonical paths (the `options:` block, error
messages, `SiteRef.path`) keep the grammar's snake spelling; only the key a
caller writes is camel-cased. A serde or napi rename on the Rust side would
be a second casing implementation, and the trie is a codegen table, not a
derived struct, so the rename happens here once.

### `packages/codegen/src/emitters/options.ts::DirectChild`

One address one segment below some prefix: its snake `name` (the order key),
its option `key`, and whichever of `branch`/`leaf` it is.

### `packages/codegen/src/emitters/options.ts::ChildIndex`

Every branch and leaf bucketed by its parent's canonical address, each bucket
sorted by snake name, so the hint printer and the trie printer walk the same
children in the same order with one lookup per level.

### `packages/codegen/src/emitters/options.ts::childIndexOf`

Builds the `ChildIndex`. Takes `kindEntries` because a literal segment's
name is its token's kind name (`nestedKey`), the same derivation the address
tables used for `path` and `children`.

### `packages/codegen/src/emitters/options.ts::LayoutKindAliases`

The two arm lists every layout leaf is typed by: `whitespace`, the
whitespace kinds (the `_layout` members a separator admits), and
`layout`, the layout kinds (every member, indent and dedent included,
when some site admits depth; otherwise the same as `whitespace`).

### `packages/codegen/src/emitters/options.ts::layoutKindAliasesOf`

`LayoutKindAliases` for a grammar, from `whitespaceKindsOf`/`layoutKindsOf` and
whether any site admits depth. `types.ts` declares the aliases from it and
`options.ts` re-exports them, so there is one source.

### `packages/codegen/src/emitters/options.ts::layoutKindAliasOf`

The alias a leaf's arms stand for: `WhitespaceKindId` or `LayoutKindId` when their printed union is exactly one of the two, else none.

### `packages/codegen/src/emitters/options.ts::HintEmitter`

What the types and options emitters read off the address tables: every root
of the trie as a `HintRoot`, in the shared index's order.

### `packages/codegen/src/emitters/options.ts::HintRoot`

One root of the address trie as the hint surfaces see it: its snake `name` (a kind's public name or a label), its `key` (`optionKey`), its structured `body`, and whether it is a `label`.

### `packages/codegen/src/emitters/options.ts::hintType`

A hint body or leaf as a type: nested object types of optional readonly members, an alias by name, a leaf as its arms' union. The one derivation `types.ts` reads.

### `packages/codegen/src/emitters/options.ts::hintText`

A hint body or leaf as type text, the print of `hintType`.

### `packages/codegen/src/emitters/options.ts::hintEmitterOf`

Builds each root's sites as one nested `HintBody`, from the same
`ChildIndex` the Rust trie is printed from, so the two surfaces cannot
disagree on which sites exist or how a key is spelled: a root's key is its
index entry's `optionKey`, the same key the trie root carries. Every level
is optional, so the hint is the option shape a caller writes. A root that is
not a kind's public name (`kinds`) is a label. An address that is a site at
the root has no hint home and fails at codegen.

### `render options: LabelOptions` (emitted into `options.ts`)

The virtual kinds a grammar declares in its `options:` block (`body`,
`quotes`, `statements`, …), each typed by the sites bound to it, keyed and
nested like the kind hints. They are not kinds, so they have no namespace to
carry a hint; this interface is their home. It is derived from the label
roots of the same address tables, not kept by hand, and it is the only
residual table on the TypeScript options surface.

### `packages/codegen/src/emitters/templates.ts::hasFlankSignal`

```text
/**
 * Whether a repeated slot carries any optional or mandatory flank — from
 * the rule's separator record, a value-level leading/trailing stamp, or the
 * slot's own delimiter facts. Only the seam-boundary audit reads it now: a
 * template names the slot and nothing else, so the flanks reach the view
 * through the node's `_delimiter`, never through a filter choice.
 */
```

### `packages/codegen/src/emitters/templates.ts::emitListSlot`

```text
/**
 * A repeated slot in a template is `{{ slot }}`. The view behind the slot
 * carries the separator token, the spacing around it and the flanks, so the
 * template never spells a separator; the seam-boundary audit still uses the
 * static separator text to classify the interior seam.
 */
```

### `packages/codegen/src/emitters/render-options-rs.ts::SpacingSite`

```text
/**
 * One spacing-table site of the render crate: the owning kind's visible
 * name and slot, the label that is its option key, the dense constant and
 * the node field it fills (the site key, wire `_<site key>`),
 * the default kind id and the ids it admits. `spacing`, the address of
 * the gap, is present only for synthesized spacing (a separator gap, a
 * token seam or an array flank); a declared preference has none because
 * its choice is already a slot.
 */
```

A list whose separator is a choice of literal tokens has one more row:
`role: 'separator'`, field `separator_kind`, wire key `_separator`, the
declared default's kind id and the choice's literal kinds as `allowedIds`,
and `defaultText` (the default token's text) for the render's fallback
arm. It has no `spacing` and registers no top-level label, like the
delimiter site.

`strength` (`SeamStrength`, the name of a core `spacing::SeamStrength` variant) is the sixth column of the emitted
`SPACING_SITES` row: how firmly the site's table default holds against the
mark meeting it at the same gap. `seamStrength` maps the site's origin —
declared (`preference`, `literal-default`, `word-default`) is `Declared`, `cascade` is `Cascade`, the fallback
is `Fallback`; separator sites are declared.

`display` is the owning kind's visible name, the spelling of the emitted
rows; `source` is the kind itself and `kindId` its stamped id. `kindEdge` and
`edgeArm` carry the render rules' stamps through unchanged.

### `packages/codegen/src/emitters/render-options-rs.ts::SeamStrength`

How firmly a site's table default holds against the mark meeting it at the
same gap: a declared value (a preference or literal-default row, a keyword's
word-default, or a value set on the node) outranks a cascaded one (the edge
token's face reaching the kind edge), which outranks the bare fallback. Its
members are the names of core's `spacing::SeamStrength` variants the emitter
writes them as.

### `packages/codegen/src/emitters/render-options-rs.ts::seamStrength`

An exhaustive switch over `SeamOrigin | undefined`: `preference`,
`literal-default` and `word-default` are `Declared`, `cascade` is `Cascade`, and
`fallback` or no origin is `Fallback`. A new origin fails to compile here until it is
given a strength.

### `packages/codegen/src/emitters/render-options-rs.ts::SEAM_DECLARED`

The declared strength, named once on the TypeScript side so the plan's
fixed-strength rows (separators, list flanks) and `seamStrength`'s declared
origins spell the same `spacing::SeamStrength::Declared` variant.

### `packages/codegen/src/emitters/render-options-rs.ts::edgeSitesOf`

The per-kind edge rows: for each spacing site that is its kind's own edge
(`isKindEdge`), the kind's stamped id and the site index of its before
and after edge, plus, for a kind whose edge is a choice of tokens, the arm sites
of each side: one `{ arm, site }` per arm site (`edgeArm`), keyed by the arm
token's stamped kind id. An arm token with no kind id halts emit with a `kind-id-literal-not-in-parser` diagnostic naming the site and its token. Kinds whose name
resolves to more than one id are dropped, and rows come out in id order.
`emitRenderOptions` writes them as `EDGE_SITES` (`before_arms`/`after_arms`) and
indexes them by kind id in the dense `EDGE_ROWS` table (`denseTable`), so the
runtime reaches a kind's row by one array read. A source coordinate of that
kind meets these seams like a rendered node would, and a native node's
`prepare_edges` and `w.edge` read the same rows, so the render emitter checks
a kind with edge sites against this table (`edgeIdOf`).

### `packages/codegen/src/emitters/render-options-rs.ts::isKindEdge`

Whether a spacing site is its kind's own edge: the `kindEdge` stamp the
render rules put on it. One predicate for the edge table, the node emitter's edge writes and its
field filter, so they cannot disagree on which sites live in the base.

### `packages/codegen/src/emitters/render-options-rs.ts::carriesPerNodeValue`

Whether a spacing site keeps a field on its node: only list facts do —
the separator row and a list's separator gap sites (a `separator` address), which
the reader's gap classifier stamps per node. A token seam and a list flank
have no per-node value; the body reads them from the resolved options with
`w.site_at`, and a kind edge lives in the node's base `edges`.

### `packages/codegen/src/emitters/render-options-rs.ts::SeatTable`

One slot's seat table before emission: its constant name and its rows (kind
id, site index), sorted by kind id.

### `packages/codegen/src/emitters/render-options-rs.ts::seatTableName`

`SEATS_<KIND>_<SLOT>`, the constant a slot's seat table is emitted under
and a prepare function passes to `SeatSlot::fill_seats`.

### `packages/codegen/src/emitters/render-options-rs.ts::seatEdgeSide`

The side of a seated site's edge, read from the seam address the site
carries: the seated child's own edge. A seat whose address is not the seated
kind's edge is a malformed site and fails generation.

### `packages/codegen/src/emitters/render-options-rs.ts::separatorSitesOf`

Per kind id of a list, the spacing site its items' separator reads (`SEPARATOR_SITES`, carried in `ResolvedOptions::separator_sites`). A parsed list with no gap to measure (none or one item) answers the separator the read-time options render through this table, the same site the render reads, so a list's answer never comes from a default the render does not use. A kind with two separator sites, or a separator site on a kind with no id, fails at generation.

### `packages/codegen/src/emitters/render-options-rs.ts::seatTablesOf`

Groups every seated spacing site by its list (kind, slot) into a
`SeatTable` keyed by the seated element's kind id, the id the node
carries for that element (for an alias element, the envelope's own id). A
seat must fill the element's `after` edge (a sibling gap is the preceding
element's own trailing edge); a seat on a `before` edge, a seated kind with
no id, or one kind seated twice in the same list fails at codegen. The rows
are written as a dense table indexed by kind id (`denseTable`).

### `packages/codegen/src/emitters/render-options-rs.ts::seatedTableNames`

The seat-table name of every list that seats something, from the same
grouping key `seatTablesOf` uses, so `seatedSlots` asks the tables' own
grouping whether a slot has seats.

### `packages/codegen/src/emitters/render-options-rs.ts::DelimiterSite`

```text
/** A list slot with an optional flank: its constant and the union of
 *  `Delimiter` bits the grammar lets a caller set. */
```

### `packages/codegen/src/emitters/render-options-rs.ts::RenderOptionsPlan`

```text
/** Everything `options.rs` is written from, in emission order: spacing and
*  delimiter sites, the merged path table over both, the depth walk, and
 *  the layout kinds' render text. */
```

`indentChars` is the grammar's indent characters (`indentChars`), written as `OptionTables.indent_chars`: the runtime refuses a `layout.indent` unit that is empty or holds any other character, and treats `layout.indent` as an unknown key when there are none.

`newlineArms` is the grammar's line-ending arms (`newlineArms`), written as `OptionTables.newline_arms`: the runtime refuses a `layout.newline` outside them, naming them, and treats `layout.newline` as an unknown key when there are none. `newline` is the preferred arm (`PREFERRED_NEWLINE`), written into the generated `defaults()` as `newline: "<arm>".to_string()`, so the default ending comes from the model's preference; core's own `Default` holds the writer's internal spelling only, for tables built outside a generated grammar.

`indent` is the grammar's declared indent unit (`indentUnitOf`), empty for a grammar whose whitespace admits no indent characters. `emitRenderOptions` writes it into the generated `defaults()` as `indent: "<unit>".to_string()`, so the unit is the grammar's and core has no default of its own; an empty unit emits no line and `defaults()` keeps core's empty unit.

`rootFlanks` is the sides on which the grammar root's edges are flanks only (`rootFlanksOf`). `options.rs` does not hold them: the root's generated render passes each side's to `RenderSink::root_edge` as `flank`.

### `packages/codegen/src/emitters/render-options-rs.ts::stampOf`

The kind id a planned row carries for a kind, read from the node the model stamped, or nothing for a kind with no id. A spacing site stamps its source kind with it and a seated site stamps its seat, so neither re-resolves an id by name.

### `packages/codegen/src/emitters/render-options-rs.ts::SeatWrapper`

One `SEAT_WRAPPERS` row: a wrapper's kind id and its content field, absent
for unfielded content (`seatWrappersOf`). The emitter writes it as a
`SeatPath` cell: `Field(FieldId(n))`, or `Content`.

### `packages/codegen/src/emitters/render-options-rs.ts::DepthSites`

A kind and the indices of its sites that admit `indent` or `dedent`, in
rule order. `resolve()` walks each kind's list over the resolved table and
refuses a `dedent` with no indent open before it or an indent still open
at the end, the same walk the build runs over the declared defaults
(`validateIndentDepth`).

### `packages/codegen/src/emitters/render-options-rs.ts::planRenderOptions`

```text
/**
 * Numbers the sites densely — kind, then slot, then label — so the constants
 * are stable across regenerations, resolves every arm to its kind id (a
 * missing id is a build error), and folds the delimiter arms into one
 * bitflag union. Whitespace text is sorted for the same reason.
 */
```

`spacing_text` writes each whitespace kind's literal text: a depth mark
(`isDepthText`) as it is, anything else behind a SEAM mark. `INDENT_KIND`
and `DEDENT_KIND` identify the grammar's depth tokens. Each takes its id
from every declaration of its depth move: the whitespace marker, and each
node `depthDeclarationsOf` finds. Declarations naming one kind under two
names count once; with none, the id is zero. External depth tokens can
render on their own without becoming spacing options. A grammar whose
declarations of one depth move resolve to more than one kind id is refused
(`depth-move-declared-twice`), whatever their node order: the table holds
one kind for each move.

A `source: 'separator'` site becomes a spacing-table row under its kind
(`SITE_<KIND>_<SLOT>_SEPARATOR`) that fills `separator_kind`. The
default arm's text (`node-map.ts::separatorTextOfArm`, from the arm's
`separatorArm`) is stamped on the row as `defaultText` here, so the render
emitter never re-derives it. A default that names no arm of the site halts
with `separator-default-without-text`.

A row's strength is what the sink writes the site's default arm at:
`SiteSpec` carries it into the resolved options, and `site_arm`/`edge_arm`
use it when the arm is the default and `SeamStrength::Declared` otherwise, so a value
set on the node counts as declared. A separator row carries
`SeamStrength::Declared` regardless of origin: the list view writes it at declared
strength, so the row states the strength render uses. A list flank row
(`start`/`end`) takes its origin's strength like any other site: only a
flank a grammar row or a node value declares holds its gap at declared
strength, and an undeclared flank yields to any declared token face there.
A declared flank that meets a declared token face at one gap wins it
whatever their widths (core's `RenderSink::flank_at`, which the list view
writes its flanks through): the flank is written only inside a list that
has members, so it is the more specific fact about that gap, and an empty
list leaves the gap to the face alone (`{}`). A value set explicitly to the default of a cascaded site is
indistinguishable from the default and takes the cascade tier; the
read-side inference that will set such values records explicitness when it
lands.

A site's blank arm is the blank id (`armIdOf`) in its allowed ids and as its default.

`seatWrappers` are the wrappers' seat passages (`seatWrappersOf`), sorted by kind id.

### `packages/codegen/src/emitters/render-options-rs.ts::renderOptionsInput`

Decides every fact of a render crate's `options.rs` from the plan, the address tables and the boundary arms: the sites, the edge rows and their kind-indexed `edgeRows`, the dense per-kind tables (`denseOf`), the address trie (`addressNodesOf`) and the resolve tests (`resolveTestsOf`). A kind an alias shows another as (`displays`, its id to that kind's) has that kind's edge sites where it has none of its own, as it has its boundary arms, so the edges of a node are found by the one kind its read stamps. It refuses a site, edge row or field id past `u16`, since its newtype could not hold it.

### `packages/codegen/src/emitters/render-options-rs.ts::allowed`

`allowed(site: SiteId) -> &'static [KindId]`: the arms a spacing site admits, the last
column of its `SPACING_SITES` row. It is one of the `OptionTables` a grammar's
`Sites` marker hands core, so `Options::resolve` refuses a value the site does
not admit, and the prepare walk's gap classification asks it which measured
gap a site may take.

### `packages/codegen/src/emitters/render-options-rs.ts::siteRefsOf`

The site each of a leaf's `canonical` entries names, looked up in the
`SiteIndex` by its canonical address. Exactly one site must answer each
entry, unless the sites at that address are one alias-site family
(`isAliasSiteFamily`), which the address reaches whole: none, or several
that are not one family, fails at codegen rather than silently taking the
first. One entry for an ordinary site, every bound
site for a declaration reached through bindings. A leaf whose entries mix
spacing and delimiter sites (its trie node would have to be two variants)
also fails.

### `packages/codegen/src/emitters/render-options-rs.ts::SiteIndex`

```text
/** `plan.sitePaths` bucketed by each site's own canonical address, built
 *  once per emit so `siteRefsOf` is a hash lookup instead of a scan over
 *  every site for every leaf. */
```

### `packages/codegen/src/emitters/render-options-rs.ts::siteIndexOf`

Builds a `SiteIndex`: every `plan.sitePaths` entry keyed by
`formatPreferencePath` of its own `segments`, the canonical string identity
`siteRefsOf`, `childIndexOf` and `addressNodesOf` all share.

### `packages/codegen/src/emitters/render-options-rs.ts::resolveTestsOf`

The facts of the generated `#[cfg(test)] mod resolve_tests`, one smoke test per error shape the core walk can raise, since the core trie test cannot know a grammar's real addresses: an unknown key beneath the first branch is refused naming the branch's canonical path; the first leaf with an arm every site it names admits and at least one does not hold by default (`admittedEverywhere`) changes exactly those sites' arms; the first spacing leaf refuses `65535` naming its path; and, where `unbalancedLeafOf` finds one, a single-site indent leaf refuses an indent its kind never dedents. The two tests every grammar has (no options leaves `defaults()`, an unknown root key is refused) need no fact.

### `packages/codegen/src/emitters/render-options-rs.ts::siteConstOf`

The `SITE_*`/`DELIM_*` constant name a `SitePath` stands for, from the
spacing or delimiter site it indexes.

### `packages/codegen/src/emitters/render-options-rs.ts::addressNodesOf`

One level of `ADDRESSES`: every child beneath `prefix` from the shared `ChildIndex`, in its snake-name order, as a branch carrying its canonical path (the `at` an unknown key beneath it is reported against) and its children, or a `Spacing`/`Delimiter` leaf carrying every site (constant plus canonical path) its `canonical` entries name. The key is the child's `optionKey`, the same camel spelling the TypeScript hint uses, so the key a caller writes is the key the trie matches.

### `packages/codegen/src/emitters/render-options-rs.ts::SmokeLeaf`

A leaf as the generated smoke tests see it: its key path from the root and
the sites it names.

### `packages/codegen/src/emitters/render-options-rs.ts::smokeLeavesOf`

Every address leaf as a `SmokeLeaf`, in table order, so the smoke tests pick
the first leaf of each shape they need.

### `packages/codegen/src/emitters/render-options-rs.ts::jsonAt`

A JSON object literal nesting `value` under `keys`, the wire an options
object arrives on, for the generated smoke tests.

### `packages/codegen/src/emitters/render-options-rs.ts::admittedEverywhere`

For a spacing leaf, the first arm every site it names admits and at least
one does not hold by default, or `undefined`: the value whose resolution the
admitted-value smoke test can assert changed every named site and nothing
else. A leaf naming several sites through bindings needs a value all of them
admit.

### `packages/codegen/src/emitters/render-options-rs.ts::unbalancedLeafOf`

The first single-site spacing leaf whose site admits the indent kind and
sits in a `DEPTH_SITES` row whose other sites hold neither indent nor dedent
by default, with that row's kind: setting it to indent must trip the
resolver's depth balance. `undefined` when the grammar has no such leaf
(python), and the smoke test is then not emitted.

### `packages/codegen/src/emitters/render-options-rs.ts::UNCATALOGUED_KIND_ID`

A kind id no grammar's catalog holds, one below `ERROR_KIND_ID`. The emitted resolve test feeds it to a site to show that a value the site does not admit is refused with its path.

### `packages/codegen/src/emitters/render-options-rs.ts::denseWidth`

The cell count of a dense table: one past its highest key. It fails at codegen when a key reaches `ERROR_KIND_ID`, since one ERROR row would make a 65536-cell static. ERROR carries no flag, edge or seat, so no table ever needs its row.

### `packages/codegen/src/emitters/render-options-rs.ts::fitsId`

An id that fits the `u16` of its `semmetree_core::types` newtype (`SiteId`, `FlankId`, `EdgeRow`, `FieldId`); a larger one fails at codegen.

### `packages/codegen/src/emitters/render-options-rs.ts::denseOf`

A table indexed by kind id up to the highest key present, `null` in every gap, so a runtime lookup by kind id is one array read instead of a search.

### `packages/codegen/src/emitters/render-options-rs.ts::denseFlagsOf`

`denseOf` for a flag table, whose empty cell is the empty set rather than no value.

### `packages/codegen/src/emitters/render-options-rs.ts::leafEdgesTable`

Per kind id, the leaf's `LeafEdges` packed into one cell: the leading set in the low byte, the trailing set in the high byte. Only a stamped leaf (`leafEdgesOf`) has a row; the dense table's other cells are 0, which no stamp can be (`_tight` is always taken). A kind's id is found through its node's kind name (`findEntryForKindName`): the entry a parser keys by an external's symbol name and the node keyed by its display name are one kind. The table rides in the whitespace table (`WHITESPACE.leaf_edges`), which every writer holds, rather than the resolved options, which a render built from factories may not carry.

### `packages/codegen/src/emitters/render-options-rs.ts::kindFlagsOf`

Per kind id, the OR of its flags over every kind entry that carries that id: `KIND_ANON` when the entry is the parser's anonymous token (`anon`), `KIND_LINE_TERMINATED` when it is an outermost line-terminated kind (`lineTerminatedKinds`), `KIND_LINE_BREAK_TERMINATED` when it is an outermost kind ending in the declared newline token (`lineBreakTerminatedKinds`), `KIND_JOINS_NEXT` for a kind whose last token can join the next, `KIND_TERMINATOR_ONLY` for a list item kind that spells nothing but its list's terminator (`terminatorOnlyKinds`), before which the writer breaks no line (`RenderSink::stay_on_line`), `KIND_LAYOUT_BREAKS` for a kind whose text ends in layout (`layoutBreakKinds`), or an entry whose literal is a line break alone (`isLineBreakText`), `KIND_SWALLOWS_CR` for a kind whose text can take the `\r` of the line break after it (`carriageReturnKinds`), and `KIND_KEEPS_TEXT` for a directive, or a part of one, whose slots don't spell all of its text (`triviaWithoutFullForm`): a node of it keeps that text beside its slots, and prints it until one of them changes. The layout facts (line-terminated, line-break-terminated, terminator-only, layout breaks, swallowed carriage returns) and `KIND_JOINS_NEXT` are read under the entry's model kind (`modelKindOfEntry`), the name those predicates return and the join facts' `joinsNextKinds` holds, so an entry named apart from its model kind (typescript's `_empty_member`, python's `_suite_block_class_definition`) takes its model kind's flags. `KIND_OWN_TEXT` goes on every id the read admits a kind holding its own text by (`ownTextIdsOf`): a query walk returns a node of it but does not enter it. The bit values match `semmetree_core::options::KindFlags`'s constants. The sink reads them by kind id. A coordinate onto an anonymous token is a token, not an owner, so the writer seats no held trailing entries before it. A node of a line-terminated kind, whether a native node, a coordinate or detached trivia text, holds its line end (`RenderSink::end_line_after`) as a `LineHold::Terminated`; a node of a kind ending in the declared newline token holds it as a `LineHold::Break`, which the end of a render drops. By `KIND_LAYOUT_BREAKS` the writer tells the line breaks that take the newline option from those that are a token's bytes, in a text it writes and in a slice it splits, and the engine tells how a source spells its line breaks outside tokens (`Engine::break_spelling`). By both `KIND_LAYOUT_BREAKS` and `KIND_SWALLOWS_CR` a slice starts and ends at whole line breaks (`SpacingWriter::at_whole_breaks`).

### `packages/codegen/src/emitters/render-options-rs.ts::EdgeSiteRow`

One kind's edge row before emission: its id and the site index of its
before and after edge, either absent when the kind owns no seam on that side,
and the arm sites of each side (`EdgeArmRow`: the arm token's kind id and its
site), empty when the side has one site for every token.

### `packages/codegen/src/emitters/render-module.ts::RenderOptionsInputs`

```text
/** The facts the render module needs beside the node map: the spaced render
 *  rules and the visible externals' bodies, and — when the caller already
 *  built them (`emit.ts`, the only production caller) — the kind catalog,
 *  the collected site preferences and the address tables, so
 *  `planRenderOptionsFor` never re-collects or re-derives what the caller
 *  already has. Absent, each is computed the same way a caller without one
 *  in hand would (tests on fixture node maps). */
```

### `packages/codegen/src/emitters/render-module.ts::grammarRenderInputs`

The render inputs a grammar's real emission passes: the caller's facts plus the grammar's envelope pins. `emit.ts` and the render-module test's real-model helper both call it.

### `packages/codegen/src/emitters/render-module.ts::PlannedRenderOptions`

```text
/** The three things `planRenderOptionsFor` produces together: the site
 *  table plan, the address tables, and the kind catalog they were both
 *  built from — kept together because `renderOptionsInput` needs all three and
 *  they must be the one build, not three independent ones. */
```

### `packages/codegen/src/emitters/render-module.ts::EMPTY_PLANNED_OPTIONS`

```text
/** What `planRenderOptionsFor` returns when there is no kind catalog or no
 *  spaced render rules — an emitter test on a fixture node map, never the
 *  real pipeline. */
```

### `packages/codegen/src/emitters/render-module.ts::planRenderOptionsFor`

```text
/**
 * The render-options plan, address tables and kind catalog for one grammar,
 * or `EMPTY_PLANNED_OPTIONS` when there are no spaced render rules. Uses `inputs.kindEntries`/`inputs.sites`/`inputs.addresses`
 * as-is when the caller supplied them (`emit.ts`, via `addressTablesFor`);
 * otherwise collects/derives each the same way `emitOptions` does, through
 * the same `addressTablesFor` helper — there is one derivation, never two
 * independent ones building the same `AddressTables` from the same inputs.
 */
```

### `packages/codegen/src/emitters/render-module.ts::PrepareArm`

One variant of a generated enum as its `Prepare` impl sees it: whether it holds a
node, an edged unit's edges, or nothing.

### `packages/codegen/src/emitters/render-module.ts::listSpacingOf`

A list view's spacing: the accessors and sites of the node's own separator
fields for that slot (`before`, `after`) and the sites of its flanks (`head`,
`tail`), never a token seam's site. What is absent writes nothing there.

### `packages/codegen/src/emitters/render-module.ts::rootFlanksOf`

The sites of the grammar root's two edges, which take its flanks ahead of its own
base edges. A side with no edge site (a root whose edge is tight there) admits no
gap kind, so its flank is never written. None for every other kind.

### `packages/codegen/src/emitters/render-module.ts::slotGapsOf`

Every repeated slot a prepare function fills the separator gaps of, by its field
and its slot's wire key. A list slot's stored layout holds the class most of its
separator gaps have on each side of the separator, stored only where it differs
from what the read-time options write. The fill gives every gap between two
present items those classes at slot strength (`SeamStrength::Slot`): the side
before the separator on the earlier item's `after` edge, the side after it on the
later item's `before` edge. So an item inserted or moved into the list takes the
slot's class, a gap's own deviation (trivia, which is stronger) keeps its class,
and an option fills only what the slot stores nothing for. A node built afresh
has no layout, and its gaps are the options'.

### `packages/codegen/src/emitters/render-module.ts::preparedDelimiterOf`

The delimiter a list takes when unset: its site, and whether its trailing delimiter is optional (`trailingChoice`). Such a list's prepare merges its own trailing choice into the site's default (`LayoutTarget::chosen_delimiter`), so a list read with a trailing separator, and every copy of it, keeps it, and a list without a choice takes the default; an explicit setting still wins (`Setting::fill`). The choice travels with the list, so no kind id is needed to find it.

### `packages/codegen/src/emitters/render-module.ts::delimitersOf`

The facts a delimited kind's delimiters are chosen by when its content changes
(`semmetree_core::delimiters::fill`): the slots that hold them, the content slots the
choice reads, and the kind's delimiter spec from its model facets. A facet kind
with no kind id, or a run or escape that is not one character, fails codegen. A
kind whose facets name neither arms nor a run chooses nothing, so it has none.

### `packages/codegen/src/emitters/render-module.ts::prepareFunctionOf`

The facts of a kind's prepare function (`PrepareFunctionInput`), whose steps the
pinned emitter orders (`pinned/render-prepare.ts::prepareFunctionOf`). A leaf
prepares its layout only, so all its lists are empty. The kind's children are
the fields `preparesSlot` admits.

### `packages/codegen/src/emitters/render-module.ts::listItemField`

A list kind's item slot, its one multiple slot. A list with no multiple
slot is a compile error.

### `packages/codegen/src/emitters/render-module.ts::listItemWireKey`

The wire key of a list kind's item slot (its one multiple slot), under which
its source's slot layout is stored: the key the list's `prepare` reads the
slot's stored separator by. A list with no multiple slot is a compile error.

### `packages/codegen/src/emitters/render-module.ts::synthesizedSpacingSites`

A kind's own synthesized spacing sites, each with an address (`spacing`) and
no seat, typed so the address is present for the render body's seam, edge,
separator-gap and flank lookups. Its separator gaps are the sites that own a
node field, an `Option<u16>` named by the site key.

### `packages/codegen/src/emitters/render-module.ts::kindEdgeSidesOf`

A kind's own edge sites among its synthesized sites, by field name to side:
the seams `isKindEdge` accepts, their side read from their seam address.

### `packages/codegen/src/emitters/render-module.ts::edgeArmSlotsOf`

The slot each side's arm is read from, for a kind whose edge has arm sites. For
each kind-edge seam of the body whose side has arm sites, the member beside the
seam (the one after a before seam, the one before an after seam) must be a slot;
its name is the answer, the slot the kind's prepare reads the arm from
(`preparedEdgesOf`). Anything else is an error, since the arm could not be
read at prepare time. Arm sites exist only where the compiler saw such a slot
(`spacingSitesOf`), so the error marks a disagreement between the two.

### `packages/codegen/src/emitters/render-module.ts::edgeRowsOf`

`edgeSitesOf` for one plan, keyed by kind id and computed once.

### `packages/codegen/src/emitters/render-module.ts::kindEdgeWriterOf`

The body's `edge` lookup for one struct (`KindEdge`): a seam name answers its
kind id and side when it is the kind's own edge, nothing otherwise. On the
grammar root's edges it also answers whether the side is a flank only (the
plan's `rootFlanks`), so the printer writes them through
`RenderSink::root_edge`. A kind with edge sites resolves its id once,
through `edgeIdOf`.

### `packages/codegen/src/emitters/render-module.ts::edgeIdOf`

The edge-row id of a kind that has kind-edge sites, checked against the
plan's edge-row kinds (`edgeRowKindsOf`). A kind whose id is missing, or that
`edgeSitesOf` dropped as ambiguous, has no row to prepare and write its edges
from; generation fails here rather than rendering the kind with its edges
silently gone.

### `packages/codegen/src/emitters/render-module.ts::edgeRowKindsCache`

`edgeRowKindsOf`'s memo, keyed weakly by the render plan.

### `packages/codegen/src/emitters/render-module.ts::edgeRowKindsOf`

The kind ids that have an edge row, from `edgeSitesOf`, computed once per
plan so `edgeIdOf` is a set lookup per node.

### `packages/codegen/src/emitters/render-module.ts::delimiterSiteOf`

```text
/** The flank site of a separated-list kind, if its flank is optional. */
```

### `packages/codegen/src/emitters/render-module.ts::separatorSiteOf`

The separator site of a separated-list kind whose separator is a choice of
literal tokens: the spacing-table row with `role: 'separator'`, if any.

### `packages/codegen/src/emitters/render-options-rs.ts::SpacingSite::address`

```text
// The key the site answers to under its kind, and the tail of the node
// field that carries it; an array flank's field is `<slot>_start` / `_end`.
```

### `packages/codegen/src/emitters/render-options-rs.ts::planRenderOptions`

A row names its kind by display; its path is taken from the preference it
was built from, which still holds the storage kind, so `pathOf` resolves the
display once.

Spacing sites are numbered in canonical path order rather than by kind, slot and
label. That is what makes every descendant of a prefix a contiguous index range,
so a scoped declaration resolves by binary search rather than a scan. The sort is
in place, because the depth walk identifies its sites by object and reads their
indices afterwards.

The plan takes the grammar's declared `indent` (read by `planRenderOptionsFor` through `readOptionsBlock`) and its name, and `indentUnitOf` validates it: a grammar with indent characters must declare a unit made only of them, and one without must declare none. A violation throws naming the grammar at generation time, so the runtime never meets an unusable unit.

`SITE_PATHS` holds every site — spacing and delimiter — by its formatted
address in canonical order, each entry a `SiteRef` naming the row it stands
for in `SPACING_SITES` or `DELIMITER_SITES`, and is the table a prefix is
looked up in. Delimiter rows keep kind-and-slot order among themselves so
their constants are stable; a delimiter is reached by address like any other
site, its path ending in `delimiter`.

### `packages/codegen/src/emitters/options.ts::deriveAddressTables`

Every site's address split into the two tables the generated surface needs: the
branches, each an address with what sits beneath it, and the leaves, each an
address that names a site with what that site admits. Roots and the deepest path
come out with them, so the emitted type is unrolled to the depth the grammar
actually has rather than a guess.

The tables are data, not structure. A key is `nestedKey` of the segment, joined
with `/`; two different segments that both resolve to the same joined path (a
literal whose kind name collides with a sibling's name, or with a fieldName)
would otherwise merge silently — the collision is caught by comparing each
path's incoming segments against the ones already recorded there
(`formatPreferencePath`, which keeps the quoted literal spelling), and a
mismatch is rejected as `options: address '<path>' names two segments`.

A key that is both a branch and a leaf, or an address resolving to two types, is
rejected: an address names one site or a set of them, never both.

### `packages/codegen/src/emitters/options.ts::deriveAddressTables` — supertype membership

Takes the public-name members map so a binding or declaration spelled on a
supertype counts as reaching its members' sites when the tables decide which
declared labels have a home.

### `packages/codegen/src/emitters/options.ts::deriveAddressTables` — declared labels

A label is a declaration that names no site. It reaches the surface through the
bindings that name it: the sites those addresses match give it its type, and its
path is nested like any other address, so `body/before` is emitted as `body`
carrying `before`.

Without this a label would vanish: a table built from sites alone cannot
put it back — a virtual kind has no site of its own. A consumer would lose the one
key that moves every address bound to it, which is the only reason the label
exists.

### `packages/codegen/src/emitters/render-body.ts::ADJACENT_EDGE`

```text
/// Internal-only edge sentinel for an `adjacent` node's boundary character
/// at compile-time seq classification (`classifySeqBoundary`): never reaches
/// generated Rust source.
```

### `packages/codegen/src/emitters/render-body.ts::literalOf`

```text
/// A slot's flank text lifted onto a `View`: a literal run reproducible as
/// plain `w.text(...)` on its own, with nothing that needs a `RenderSink`
/// call of its own (`adjacent`, a seam, a depth move, a token seam). A gate
/// carrying one of those stays an explicit `if`/`else` in the printed body,
/// where it can still make its own sink calls.
```

### `packages/codegen/src/emitters/render-body.ts::splitLeadingWhitespace`

```text
/// Splits off the whitespace run that immediately follows a depth move or a
/// token seam in the SAME literal, so it becomes that node's payload
/// (`w.seam(...)` right after the depth call, or folded into the token
/// seam's own text) rather than ordinary text.
```

### `packages/codegen/src/emitters/options.ts::nestedKey`

The one derivation of a segment's snake name, the order key of the shared
`ChildIndex` and the input to `optionKey`, which the TypeScript hints and
the Rust trie both write keys with: an index segment's number as a string, `_` for a
wildcard, a named segment's own name, and — for a literal segment — the
anonymous token's own kind name (`findEntryForLiteralText`), never its raw
text. The kind name it reads is `generated-metadata.ts::deriveSymbolRuntimeName`'s
own output, so a keyword-shaped literal (`class`, `await`, …) already carries
its `_keyword` suffix there (`class_keyword`, `await_keyword`) — `nestedKey`
adds no naming rule of its own for that case. A literal with no kind entry at
all is a codegen-time error, never a guessed name. The canonical address path (`formatPreferencePath`, the
`canonical` strings on leaf entries, every error message) is untouched by this
— it keeps the literal's quoted text, since that is what makes two different
segments that would spell the same nested key distinguishable.

### `packages/codegen/src/emitters/options.ts::AddressBranchEntry::segments`

```text
/** This branch's own address as typed segments — the prefix `path` was joined from. */
```

### `packages/codegen/src/emitters/options.ts::AddressLeafEntry::segments`

```text
/** This leaf's own address as typed segments — the full list `path` was joined from. */
```

### `packages/codegen/src/emitters/options.ts::AddressLeafEntry::canonical`

```text
/** The typed segment list(s) of every site this leaf sets: one for an
 *  ordinary site, every bound site's own path for a declaration reached
 *  through bindings. Kept as segments, not a formatted string, so
 *  `siteRefsOf` can match structurally (`segmentsEq`) against
 *  `plan.sitePaths` rather than by string; the formatted form is produced
 *  only where a message or an `at` prefix needs one. */
```

### `packages/codegen/src/emitters/factories.ts::textLeaves`

The text leaves one slot admits: the slot's node-stored values whose kind is a pattern leaf with a factory, hidden or visible. A strict factory never builds them from text, so the slot's rejection names their builders.

### `packages/codegen/src/emitters/factories.ts::strictNodeExpectation`

What a strict slot expects in place of a string, or `undefined` when a string is a legal strict value. A slot with text leaves (`textLeaves`) names their builders (`buildStringOpen(…)`); otherwise a slot with at least one node-stored value and no `literal`-stored value names the built types it stores (`a built Expression / ExpressionList`), a supertype copy among them as its source narrowed (`shared.ts::narrowedTypeText`). A `literal` value's text is its stored form, and a slot with no node value stores kind ids or verbatim text, so neither takes the guard. The same predicate decides the `rejectBareText` import.

### `packages/codegen/src/emitters/factories.ts::bareTextExpectation`

What a strict slot takes instead of bare text, for the bare-text refusal: the leaf builders or built node types `strictNodeExpectation` names, else `a kind id` for a slot that stores kind ids. A boolean-keyword slot takes `a boolean`. `undefined` when bare text is not refused. The slot's structure row reads it; a `'runtime'` engine refuses with it.

### `packages/codegen/src/emitters/factories.ts::bareTextLabel`

`<TypeName>.<propertyName>`: how a bare-text refusal names the slot, in the builder and in the structure row alike.

### `packages/codegen/src/emitters/factories.ts::storedSlotValueExpr`

The storage of one slot value, before the keyword-text rejection. A list slot (`isListStorage`) stores through `listStorage`, with the slot's coercion as the item function, so every list a builder holds is its own array and no caller keeps a handle on it; any other slot stores through its coercion (`slotStorageCoercion`) or as given. A strict boolean-keyword slot stores through `strictBooleanStorage`, so bare text stays visible to a `'runtime'` engine's verifier. `slotStorageFromValueExpr` composes it with `admittedSlotInput`.

### `packages/codegen/src/emitters/factories.ts::slotStorageCoercion`

The runtime helper one slot value is stored through, by the slot's storage encoding (`resolveFieldStorageInfo`): `strictBooleanStorage` or `coerceBooleanKeywordStorage`, `countStorage` with the slot's minimum and name, `kindIdStorage` for a strict kind-enum or mixed slot, and the option's own function (`optionSlotFunction`, marked `generated`) with the slot's name for an option that takes a text (`optionOf` names its owner); `undefined` for a verbatim slot, or an enum slot without kind entries. `typed` says whether the helper takes the slot's storage type. `storedSlotValueExpr` emits it and `collectStorageCoercionImports` imports it, so they cannot disagree.

### `packages/codegen/src/emitters/factories.ts::storageCallExpr`

The call that stores one value: for a list, `listStorage` over it with the coercion as the item function (the helper itself when it takes nothing more, otherwise a closure passing the rest), with `holes` passed on for a slot whose element admits a hole (`hasOptionalElements`), so that list keeps its absent positions; otherwise the coercion applied to the value, or the value as given. `storedSlotValueExpr` emits through it. The loose builders store nothing themselves; they hand the values to the strict ones.

### `packages/codegen/src/emitters/factories.ts::leafReDeclaration`

The anchored pattern constant a text leaf's factory declares: its `_leafRe_<factory>` name and its regex literal, or nothing for a fixed-text hidden leaf or a kind with no derivable pattern. The guard constants, the hidden-leaf admission table and the coercer's leaf registry read it, so all three name the same constant.

### `packages/codegen/src/emitters/factories.ts::constructionChildElementType`

`childElementType` for a construction parameter: the read-side element union, widened by the children's alias content types (`aliasContentTypes`). The read side (`wrap.ts`, `from.ts`) keeps `childElementType`, because a node read from a tree holds no alias content.

### `packages/codegen/src/emitters/shared.ts::slotAliases`

The AssembledAlias kinds a slot holds, after supertype expansion, that have a raw factory and no storage kind. An alias envelope over a storage kind (`aliasStorageNode`) is left out: a slot holding the display admits only the display, never the storage's node re-kinded. Each is a transparent wrapper the slot's builder applies itself, so the slot's input admits the alias's content (`T.<Alias>.Types`) alongside the built alias.

### `packages/codegen/src/emitters/factories.ts::kindIdsOf`

The parser ids one kind stores as: an enum's member ids, otherwise the kind's own catalog id.

### `packages/codegen/src/emitters/factories.ts::slotStoredIds`

Every id a slot can store directly: its node kinds' ids after supertype expansion plus its terminal values' stamped ids.

The eager construction probe consumes this same admission set when generating
its paired object and record builders, so it adds no independent classifier.

### `packages/codegen/src/emitters/factories.ts::aliasContentAdmission`

Wraps a slot's stored value in `admitAliasContent` with one row per alias the slot holds: the alias content's stored ids minus the ids the slot already stores directly, and the alias's raw builder. A value whose id is in a row is alias content and is built into the alias; anything else, including a built alias, passes through. `storedType` is the stored value's type (a config slot's storage entry or a list's storage elements type).

### `packages/codegen/src/emitters/factories.ts::admittedSlotInput`

A slot input's admissions: the refusals of `checkedSlotInput`, then alias content is built into its alias (`aliasContentAdmission`). The typed admissions take the slot's stored type (`storedSlotType`). Shared by config slots, the positional value, and spread children.

### `packages/codegen/src/emitters/factories.ts::constructionFieldElementType`

`fieldElementType` for a construction parameter or setter: the read-side element union, widened by the slot's alias content types (`withAliasContentTypes`) and by `number` on a numeric slot (`numericSlotShape`).

### `packages/codegen/src/emitters/factories.ts::listHasOptions`

Whether a separated list's builder takes an options object: a separator kind to choose, or a leading or trailing delimiter the caller may set. The coercer signature, the list's own options type, and the overlay's list parameter all read it.

### `packages/codegen/src/emitters/factories.ts::listOptionKeys`

The keys a list's options object may carry, `separator` and/or `delimiter`,
derived once from the surface flags. The strict factory's options-first test,
the coercer's options split, the return type of a seat over a list,
the list's `$with` option setters and the base list type's option storage
(`listOptionStorageSignatures`) all read it, so they never disagree on what
counts as an option.

### `packages/codegen/src/emitters/shared.ts::listRestParamType`

The argument tuples of a separated list, from one place: its `BuildArgs` / `LooseArgs` rows, its loose coercer's rest parameter and its seated overlay all spell them here. It is a union of labelled tuples, one per call form (`listRows`). The items come as rest arguments (`[...elements: E[]]`, `NonEmptyArgs<E>` for a never-empty list, or `[...A[], B]` where the last position takes other kinds than the ones before it, so the empty call is a type error, matching the non-empty guard the raw builder runs) or as one array (`[elements: ListItems<…>]`; its element type can be given separately). A loose row adds the list itself, given alone (`lone`). With options there is also the options-first form of each; on an empty-capable list the options object alone is a valid call, on a never-empty list it is a type error. When the options are required (`separatorRequired`: a separator site with no declared default), only the options-first forms exist, so an elements-only call is a type error, matching the raw builder's throw.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::MethodReturn`

How a generated sub-builder method spells its return type: the parent builder's own return (`PARENT_RETURN`), or a type parameter that defaults to it (`DECLARED_RETURN`), which the overlay fills where the parent is a fold and the call returns it narrowed.

### `packages/codegen/src/emitters/shared.ts::emptyOverloads`

The signatures that go in front of a function's declarations when the kind has an empty form: the zero-argument `(): T.Empty<TypeName>`, then `general` when given; none otherwise. `general` is the declaration of the implementation's own signature. Pass it when the function has no other overload, because once one overload exists the implementation signature is no longer callable. Factories, coercers and seated polymorph parents all get the empty overload here. It comes first because `ReturnType<typeof f>` reads the last overload, so the general signature has to stay last.

### `packages/codegen/src/emitters/interior.ts::interiorSlotGuards`

The anchored regex literal of each pattern and enum slot in a lexed kind's interior, by slot name, with the name of the constant that holds it (`_slotRe_<factory>_<slot>`): a pattern slot's own pattern, an enum slot's arms longest first (`interiorEnumArms`), each through `anchoredLeafRegexLiteral`. An enum slot also carries its `values`. A slot whose pattern yields no literal is left out. `buildLeafReConsts` exports one constant per entry from the raw factories module, and the raw builder's per-slot guard reads it there; the loose coercer imports the content slot's constant as `spelledInterior`'s `accepts`, so the strip and the guard test the same object.

### `packages/codegen/src/emitters/render-body.ts::adjacentInto`

Puts a tight join (`adjacent`, printed as `seam(TIGHT)`) before every slot and literal of a body, descending into the arms of a gate so the join is only written when the gated member is. A node that follows a site or token seam gets none: that seam is the flank's one seam. A lexed token's interior joins its parts through this: tree-sitter lexes the token as one unit, so no join inside it may take the word-boundary space, a literal after a slot (a bigint's `n`) included.

### `packages/codegen/src/emitters/render-body.ts::withJoinArm`

Adds join marks to the first thing a body writes: its first text or slot, or, when a gate comes first, the first of every alternative, since any of them can be the one written. Marks the node already has stay. A body that writes nothing comes back as it is.

### `packages/codegen/src/emitters/render-body.ts::withSlotArms`

A body whose slots take the join marks that the slots of the same name have in `from`, gates and repeats included. It is for a body that writes a slot once for several alternatives, each with marks of its own: Go's `var_spec` has its value alone in one alternative and after a type in another, and the one write needs the marks of both, or `var x = - -a` could lose its space. A mark too many costs nothing where the texts don't join, because the writer puts a space only between characters that do.

### `packages/codegen/src/emitters/render-body.ts::sharedBody`

The one body of several alternatives that write the same, or `undefined` when they don't. The join marks of their slots may differ (`withoutSlotArms`), and the body has the marks of all of them (`withSlotArms`). The arms of rust's `_let_chain` all write `left && right`. Only an expression on the right can end in `..`, which must not touch an `=` after it.

### `packages/codegen/src/emitters/render-body.ts::withoutSlotArms`

A body with the join marks taken off its slots, for comparing alternatives that write the same: the marks say where a slot stands and not what it writes.

### `packages/codegen/src/emitters/render-body.ts::doubledFlanks`

The one-seam-per-flank check: every internal gap and each edge of a template carries at most one seam, decided in codegen, and coalescing (strength, then rank) happens only where flanks of different templates meet. It lists each run of seam-class nodes in a body (descending into gates) that holds a join (`adjacent`) or a static word seam (`wordSeam`) beside another, and generation fails naming the kind and the run. Two declared sites at one gap, or a site beside a whitespace token, are legal and permanent: each is an option address of its own, and the writer's coalescing resolves them.

### `packages/codegen/src/emitters/render-body.ts::RenderBodyFacts::optional`

Whether a slot may be absent at render time (its node field is not required). A join after such a slot is written inside the slot's presence test, since the gap between a slot and what follows exists only when the slot does: a join with no left neighbour would otherwise coalesce with the seam of the template before it.

### `packages/codegen/src/emitters/render-body.ts::armTests`

Every slot whose presence opens an `if` arm: its `test`, then the slots of its `or`. The readers that ask which slots an arm tests (`references`, `mentions`, `weight`, seam ownership in `dropSlotSeams`, `renderStatements`) go through it.

### `packages/codegen/src/emitters/render-body.ts::alternativesOf`

The bodies an `if` node chooses among: each arm's, then its fallback's when it has one.

### `packages/codegen/src/emitters/render-body.ts::writesDepth`

Whether a body holds an `indent` or `dedent` part at any level. A kind that does must be read as a record, because a depth move is stamped on the record's side record and no row carries it; `emitRenderModule` fails generation otherwise.

### `packages/codegen/src/emitters/render-body.ts::bodySlotOrder`

Each slot a body writes, once, at its first appearance. This is a unit's place among its holder's children, since a record's cells are not in document order: a boolean slot is a presence bit ahead of every cell. Slots in different arms of one `if` are alternatives and order nothing between them; two slots written in both orders on paths through the body throw, because no single order would then describe the kind.

### `packages/codegen/src/emitters/render-body.ts::slotsPickingTokens`

The slots whose value's kind decides what else the body writes: a token beside the value, or another slot. In Go `var x = a, b` has its `=` only while the content is a list of expressions. When an edit puts a value of another kind into such a slot, the bytes around it are no longer right, so the kind's prepare function has that node laid out anew (`LayoutTarget::lay_anew_over`). A slot whose presence alone decides is not one of them, since a value that comes or goes lays its holder out anew anyway, and neither is one whose kind picks only a gap.

### `packages/codegen/src/emitters/render-body.ts::EdgePartSpec`

One thing a body can write at an edge, before its ids are resolved: a `token` by its text, a `cell` by its slot name, or a token `guarded` by the slot whose presence writes it. A cell or guarded token under an arm picked by its slot's kind carries that arm's `kinds`, and counts only when the cell holds one of them. A depth part's token is its marker text (`INDENT_TEXT`, `DEDENT_TEXT`).

### `packages/codegen/src/emitters/render-body.ts::bodyEdgeParts`

What a body can write first (`before`) or last (`after`), nearest the edge first, so a reader finds the edge token of a record without a row for it. The walk passes seams, spacing and whitespace-only text, which is no fixed token, stops at an unconditional token or a required slot, and reads past a slot `optional` names and past an `if` unless every alternative ends the walk. A slot inside the arm that tests it counts as required there. Under an arm the body picks by its slot's kind, each part carries the kinds the body stamps on that arm, so a reader takes the arm the cell's kind picks and goes on to the next part for a cell of another kind. That slot is the only one a part under the arm can name: any other slot written there throws, as does a fallback that writes at the edge beside an arm that writes nothing there.

### `packages/codegen/src/emitters/render-body.ts::repeat`

Builds a `RepeatNode`: `body` written once per occurrence the count slot `test` holds. The template emits one for a repeated literal whose slot's storage is count.

### `packages/codegen/src/emitters/render-body.ts::KindEdge`

A kind's own edge, as the body's `edge` lookup answers it for a seam name (`kindEdgeWriterOf`): the kind's id, the side, and on the grammar root's edges only `flank`, whether that side is a flank only. An edge that has a `flank` is written through `RenderSink::root_edge`, with it, and any other through `RenderSink::edge`.

### `packages/codegen/src/emitters/factories.ts::followedBy`

What has to follow the opening of a kind with a full form, so the pattern its content has to begin with; nothing where any content may.

### `packages/codegen/src/emitters/factories.ts::followedByKey`

The key under which the regex for `followedBy` is registered.

### `packages/codegen/src/emitters/factories.ts::slotGuardKey`

```text
The key under which a lexed kind's per-slot guard regex is registered.
```

### `packages/codegen/src/emitters/test.ts::patternSlotDummy`

```text
A sample that satisfies the slot pattern, so the generated construction tests pass the per-slot guard.
```

### `packages/codegen/src/emitters/factories.ts::leafTextParams`

The text parameter of a pattern leaf's builder, of the leaf's text type (`leafTextType`).

### `packages/codegen/src/emitters/factories.ts::leafTextType`

What a pattern leaf's builder takes: `string`, with the number input type (`numberInputType`) too when its pattern has a numeric shape, where the leaf's text function converts a number to the leaf's text before its checks run.

### `packages/codegen/src/emitters/test.ts::subFactoryCallArgs`

The call arguments for one sub-factory case, following the arm shapes `shape` emits in the same order: a merged config, then a parameterless child (the residual keys alone), then a seated config, then a seated tuple. The residual keys it fills are those required on their own and those needed by the parent's arm that holds the sub-factory's slot (`minimalArm` with that slot), so a parent that is a choice of arms gets a config one of its arms admits.

#### body

```text
// The parent collapsed to a direct/value factory around this
// arm's one residual slot (see polymorphs.ts's own `positional`
// branch), so the composer takes that slot's value directly
// rather than wrapped in a config object.
```

### `packages/codegen/src/emitters/test.ts::strictOptionDummy`

```text
// A registered slot's option value is always the kind-id form — the choice's
// arms (e.g. terminator's automatic-semicolon marker) are synthesized kinds
// with no source spelling, so kindEnumTextExpr's literal-text lookup (used
// for the config-surface's spelling form) can't resolve them; read the
// enum kind straight off the field's own storage facts instead.
```

### `packages/codegen/src/emitters/factories.ts::resolveConfigFactorySurface`

The loose row of a kind that takes one argument is that kind's own `Loose`, by name: a config kind's, a single-slot kind's and a single-child kind's alike. `Loose` is what the coercer accepts (the config, the built or parsed node itself, and the bare value of the kind's sole slot), so the row and the coercer's parameter are one type and a wrapper's row takes its target's config with no second spelling. A child of a supertype given as a config must carry its `$type`, because nothing else says which kind it is; the row does not admit an untagged one. A kind that spreads its children takes, per element, the strict element widened through `LooseValue` and the element the coercer resolves (`coercedChildElementType`), with `null` where the list has holes. It takes the kind itself or its config alone (`looseListOf`), never beside an item.

The rest parameter of a spreading kind is typed from the slot's own cardinality, with the function a list's elements use (`elementsTypeOf`): a slot the model marks non-empty takes `NonEmptyArray` of the admitted element (strict) and the `$with` setter takes the same, so the empty call is a compile-time refusal beside the runtime guard; the loose spread row uses that same cardinality around the widened element. The lone-array row derives from the loose rest parameter, admitting both strict and coerced element spellings and preserving non-empty cardinality.

#### body

```text
// classifyFactoryShape() already falls through to 'config' for a
// registered node whose sole slot is multiple — a rest parameter must be
// last in a JS/TS signature, so it can never sit before the trailing
// options argument. factoryTakesSpreadChildren reads that same
// classification, so this stays in sync without re-checking here.
```

#### body

```text
// The same recursive fact the loose surface's `emitBranchFrom` derives
// its own optionality from (node-map.ts `argumentOptional`): a required
// slot only blocks the no-argument call when it has no default-empty
// construction of its own (an optional sibling slot alongside it never
// blocks on its own, unlike the shallow "any slot required" scan this
// replaced).
```

### `packages/codegen/src/emitters/native-crate.ts::nativeCrateFiles`

The scaffold of a grammar's native crate (`rust/crates/semmetree-<name>`). It returns the manifests and the napi config; `build.rs` and `src/lib.rs` come from their own emitters. The crate as a whole: `Cargo.toml` (its `arena` feature turns on the core's record codec beside the object codec; `scripts/build-native.mts` enables it in every napi build, so one binary serves both node storages), `build.rs` (compiles the generated `.smtree/src/parser.c` and a C `scanner.c` as C11; a C++ `scanner.cc`, which transpile also copies, compiles in its own C++ build so `parser.c` never goes through the C++ compiler), the napi `package.json` (private: the crate is never published; its `build` scripts run `scripts/build-native.mts`, which writes the loader, typings and binary into the grammar package's `native/` directory), and `src/lib.rs` (the `LanguageFn`, the `EngineGrammar` impl over the generated render module, built with or without napi bindings so a Rust test parses through the shared engine, whose `shows` is the generated `AnyNode`'s set of display ids it claims a node by, so every coordinate stamps the display id at an alias envelope and the grammar id elsewhere, whose `Trivia` is the generated `TriviaNode`, whose `whitespace` is the render options' whitespace table and layout kinds, whose `surface_kinds` is `kind_ids.rs`'s `SURFACE_KINDS`, whose `option_tables` is the render options' site tables (the addresses a parse's inferred options are written at), whose `read_units` reads a node one level down as the generated `AnyNode` and takes the sides of its unit children from its layout, whose `slot_routes` and `router` are `AnyNode`'s routing (each child's route, and how a node's kind finds its slots for a query), whose `unit_id` is `AnyNode`'s (the id the read stores for a node it stores as a unit, which a query walk selects the node by and yields in place of its coordinate); the `RecordGrammar` impl, inside `records_codec!` so it exists only when `semmetree-core` is built with the arena, whose `render_record` is the render module's generated one, so a parsed tree renders a record from its address (`ParsedTree::render_record`); and `semmetree_core::napi_engine!`). `runCodegenInternal` writes these files on every `gen --all`, like the render module beside them, so a crate exists only alongside generated code it can compile and never lags its generator. No grammar edits its crate. A scanner that shares a header outside the generated sources (typescript's `scanner.c` includes `common/scanner.h`) needs no special case: `build.rs` follows each scanner source's quoted `#include`s at build time and has cargo rebuild when any of them changes. A new crate (no `Cargo.toml` yet) also triggers `pnpm install`. Pinned by a test: every grammar's crate files match the emitter.

### `packages/codegen/src/emitters/native-crate.ts::NativeCrateFile`

One crate file: its path under the crate and its contents.

### `packages/codegen/src/emitters/grammar-runtime.ts::EmitGrammarRuntimeConfig`

The per-grammar runtime glue shared by every grammar package, emitted into `packages/<name>/src/` next to `engine.ts`. It differs between grammars only in the grammar name, so it is emitted rather than copied into each package — a new grammar gets it from its first `gen --all`.

### `packages/codegen/src/emitters/native-crate.ts::NATIVE_RENDER_NODE_ABI`

The version of the wire between the JS packages and a native build: the render native node shape JS sends, its `$_layout` keys included (a list's `trailing`), the read shape the native reader sends back (`$type` / `$displayType`, which children and tokens arrive, when `$text` is present, which of `$handle` / `$parentHandle` / `$treeHandle` a node carries, and the error regions a parse returns beside its root), and the read calls' names and arguments and what `nodeLayout` answers (a read takes a level count; a descendant walk takes the address it starts from, kinds, a resume path, a limit, a plan and a depth, and returns its start's own handle with each batch; a plan is evaluated over a list of addresses in one call; the line starts inside tokens take a tree and an optional descendant index, and return byte offsets; a node's trivia side is read and written by tree, descendant index and side name, the edited test takes a tree, an index and whether the node's own sides count, the empty test takes a tree and an index, and a node's unit children's sides are read by tree and descendant index). It is the one source for both sides of the handshake: `emitBackend` bakes it into each package's `backend.ts`, and `nativeCrateFiles` into each crate's generated `lib.rs` (passed to `napi_engine!`, reported by the native engine). `backend.ts` refuses a native build reporting a different value. The render-module hash covers only the render templates, so a reader change with unchanged templates passes the hash check; bump this whenever any of these changes, and regenerate every grammar.

### `packages/codegen/src/emitters/types.ts::nodeSurfaceInterfaces`

The declarations of a kind's `Bound` and `Parsed` interfaces. Every `Parsed` extends `HoldsTree`, because every object a read returns holds its tree's token. A terminal kind (no main type) gets the same members twice: `Bound` over `NodeMethods<typeof ir>` and, when it holds sides, `HoldsTrivia<…, true>` (no `$trivia.with`), and `Parsed` over the same and `HoldsTree`, because a parsed leaf renders itself like any node (`leafView`). A kind with a main type extends `NodeMethodsOf` when it holds sides, and `NodeMethods<typeof ir>` with `WithEdits<typeof ir, BoundByKindId>` when it holds none (a comment kind), so every node type with a `$with` has `$withEdits` and no leaf has it. Each declares `$type` first, then `$with` over `this`, then `$query`, the node's `QueryFacet` over the kind ids of its own side (`BoundByKindId` or `ParsedByKindId`), over `PortableQueryIds<PortableReads>` (every vocabulary path, mapped to the kind ids the grammar reads there), `KindMembers` (each supertype and enum kind id, mapped to the kind ids it holds for, from the guards' module) and `FixedTextKindId` (the kind ids a walk yields as bare numbers: a unit read stores a dataless leaf, whose text is fixed), and, on `Parsed` only, `$snapshot`, the kind's `Snapshot`, then its own members. The `$query` of a `Bound` whose kind has an empty form is typed over `Bound` instead of `this`: the empty form narrows a list slot to the empty list, and a view over that would have no item type, so the empty form would no longer fit where the kind is asked for. A copy from `$with` has the `$query` of the kind's `Bound` and no `$snapshot` (`WithSlot`). A kind that seats a flattened group gets its `Bound` and `Parsed` as type aliases instead, `BoundSurface & FlatShapesOf<…>` and `ParsedSurface & FlatShapesOf<…>`, because an interface cannot extend the present-or-absent union; each unexported surface interface carries the members, and its `$with` returns the alias while reading its hints from the interface itself, so a rebuilt node keeps the union without the alias referring to itself. The kind's empty form is then an alias too, whose `$trivia` names the alias where an interface would use `this`. The order matters: the checker compares a target's properties in declaration order, and a mismatched kind must fail on the `$type` discriminant before it reaches the deep `$with` and accessor members; without it every non-matching arm of a wide union is compared structurally to the checker's depth limit.

### `packages/codegen/src/emitters/shared.ts::listOptionsParam`

The options parameter type of a generated list builder, a forwarding constructor's list overload and a list's argument rows: the list's options type under `ListOptions`, so a node is never taken as the options. The list view hint keeps the bare options type.

### `packages/codegen/src/emitters/type-expression.ts::hasTopLevelUnion`

Whether a type text has ` | ` outside every bracket pair, the test `parenthesizeUnion` applies.

### `packages/codegen/src/emitters/from.ts::optionalConfigCoercer`

Prints the coercer of a kind whose single value may be left out: declared by an `OptionalConfigSeat` over `input` (`seatFunction`), with a plain `input?: <input>` implementation running `body`. `emitSingularChildrenFrom` uses it for both its forms.

### `packages/codegen/src/emitters/factories.ts::listOptionDefaults`

The options a separated list's factory takes, each with the expression a list owner's getter falls back to when the list does not hold it: `undefined` for the delimiter, which a list built without one leaves unset (its default is the options table's, applied at render), and the separator's declared arm (`undefined` when there is none). It reads the same option flags as the options type, so a list owner's getters report what the list holds.

### `packages/codegen/src/emitters/factories.ts::listSlotTargets`

The slots of a node that hold a list: each single-valued slot whose one kind builds from items (`buildsFromItems`) and has a raw factory, whose wrapper chain leads to such a kind (`hoistedListKind`), or whose builder takes an array though its setter takes one value (`heldByArray`). Each is paired with that kind, the slot that holds it, the wrappers around it, and `emptied`: the wrappers down to the first that can do without what it holds, or `undefined` where each needs it. `clears` says that an empty array leaves the slot out: it is optional, and what it holds has no empty form (`shared.ts::standsEmpty`), the rule the coercers follow too. A slot of the last sort carries `arrays`: one array there is the list's items, and anything else is the slot's value. `arrays` names the slot and kind the items go to and the kinds between them and the list. A chain whose items are already wrapped in a list further up is of that sort too.

### `packages/codegen/src/emitters/factories.ts::listSlotHints`

The facts of each slot `listSlotTargets` names: the slot's accessor name, the kind its setter builds, the slot that holds that kind (`holder`: the slot itself, or the last one on its wrapper chain above the list), what an empty array does there (`empty`), and `arrays` where only an array is read as items, for which the types keep just the arguments that are one array (`ArrayArgs`). `slotHintMembers` stamps them as `$listSlots` (`ListSlotHint` over the arguments `heldArgumentsType` gives for the kind in `holder`), so the slot's setter takes the kind's builder arguments, narrowed where the slot holds a copy that narrows the list.

### `packages/codegen/src/emitters/factories.ts::ListSlotHintFacts`

One slot of `listSlotHints`. `alone` lists the kinds that stand for the slot's value when a node of one is an array's only item, where the builder hands the array to the kind the slot holds, or to a wrapper around its list, as its arguments (`configTupleKindAt`, `aloneInArray`); it is empty elsewhere, since there the arguments say it. `empty` is what the slot's setter makes of an empty array:

- `cleared`: the slot is left out, as with no argument.
- `emptied`: a wrapper stays, without the list. The setter also takes no argument there.
- `kept`: the array builds the list, or the wrapper around it, with nothing in it.
- `refused`: the types take no empty array. The slot needs the list and the list needs an item, or the slot holds a copy of the list that needs one where the list itself does not (`wrapper-chain.ts::needsMoreWhenHeld`), as a java method call holds its type arguments. The builder's types refuse it there too, and untyped code gets an optional slot left out.

### `packages/codegen/src/emitters/factories.ts::emptyListText`

The `empty` part of a list slot's spec: a call that builds what an empty array stands for, or nothing. An optional slot without it is cleared by an empty array. A list that needs an item gets only the wrappers that can do without it.

### `packages/codegen/src/emitters/factories.ts::hoistedItemRead`

For a list kind whose items are read through a wrapper that holds nothing but its content (`wrapperChainFor` finds a chain from its items slot): the slot's accessor name and the type of one item it gives, spelled as an element of the accessor's own return type. `undefined` for every other kind. The list view's item type, the `hoisted` fact of a view plan and the items setter's input all come from here, so what a list reads is what its setter takes back. The list's strict factory takes the wrapper only.

### `packages/codegen/src/emitters/factories.ts::ListViewFacts`

The facts `listViewHint` returns: the item type, the options type, the list's raw factory and the names the view must not collide with.

### `packages/codegen/src/emitters/factories.ts::listViewOwners`

The nodes that own a list: those `listViewTarget` finds an owner slot for. The wrap reads each of these kinds two levels at once, so the owner's list node arrives with its elements as stubs and its view is sized with no read of its own.

### `packages/codegen/src/emitters/factories.ts::listSelfViewPlan`

The list view of a separated list read as itself: its elements, count, option defaults and wrapper. Every `AssembledList` reads as a list (`listViewTarget`), so the plan always exists; the list's own wrap takes it here rather than from `seatPlanOf`'s optional `viewPlan`.

### `packages/codegen/src/emitters/factories.ts::viewPlanOfTarget`

The list view a `listViewTarget` describes: the list's elements, count and option defaults, its wrapper when the list surface has one, and the owner's accessor and storage key when a list owner forwards to it. `listViewPlanOf` and `listSelfViewPlan` both build their plan here.

### `packages/codegen/src/emitters/factories.ts::groupSeatHints`

The facts each flattened group of a node needs for its node surface, one per seat: the slot that seats the group and the parent's storage property that holds it (`stored`), the group's type and kind, its raw factory, whether the seat is optional, and the keys it flattens. Each key has the name the parent reads and sets it by (`name`), the group field it stands for (`field`) whether its setter takes rest arguments, and whether the group requires it (`required`, which lets `seatWith` refuse to build a partial group). There is one for each seat `flattenSeatsOf` names, and its keys come from that seat's own keys, so the config surface and the node surface agree on which kinds flatten a group and on every key's name. A key the seat prefixed is named with `prefixedKey` from the seat's accessor and the field's, the same rule the config key follows. A key that spells the seat's own slot reads the group's inner value, and its setter takes the inner value or the whole group.

### `packages/codegen/src/emitters/factories.ts::groupSeatRuntimeSpecs`

The object literals a kind's setters pass to `seatWith`, one per key of each seat: the seat's accessor (`slot`), the name of the key (`key`), the group field it names (`field`), its rest mark, the other keys the group requires (`missing`) and the group's raw factory (`make`). Each setter states its own key, so nothing is searched when it runs. It shares `groupSeatHints` with the type-level `$flat` stamp, so the flattened members exist at runtime exactly when the interface declares them.

### `packages/codegen/src/emitters/factories.ts::elementConfigsOf`

The elements seats of a node (`elementsSeatOf`): each hoisted config-shaped group a multiple slot seats, one fact per group, so a slot that seats several has several facts, as the slot's accessor name, the group's type and raw factory, its config keys and the type of its config object. A separated list's element slot is one when its element is such a group. The config surface takes the group's config objects in these slots and builds each through the group's factory; the node surface takes them the same way in every `$with` setter for the slot, including the setter of a slot that holds the list. The type stamp (`config` of a slot hint or a list-slot hint) comes from this one function, and the runtime spec (`element` of a list-slot spec, or an `elementsWith` call) from it together with the wrapper a list's items are (`separatedListSurface`), the same wrapper the list factory's items are built into, so a setter builds a list's items as its factory does.

### `packages/codegen/src/emitters/templates.ts::droppedLiteralTexts`

The render-only literals of a node's rule that its template does not write and no slot carries. A literal counts as written when some template text contains it or a slot holds it as a terminal value; indent and dedent markers and literals inside a token are not counted. Each result is a token a parse of the source reads but the render loses.

### `packages/codegen/src/emitters/templates.ts::positionedDroppedLiterals`

The fixed tokens of a node's rule that its template writes somewhere but not where the rule puts them. `droppedLiteralTexts` counts a token as written when any template text contains it, so a `;` the rule places after one slot is counted as written by the `;` the template writes after another. This reads each token beside the slot it sits next to in a sequence of the rule (the slot of the previous member, else of the next) and requires the body to write the token between that slot and the next slot on that side, as the body renders for every assignment of a concrete kind to each slot the body tests that the sequence (or one enclosing it) requires through its fields (a nested choice contributes the slots all its alternatives require). A slot's kinds are those its nearest member names, expanded through `concreteKindsOf` as the emitted `kind_in` does (the kinds the slot holds when the anchor names none; a slot with no known kinds is assumed to take any gate). Under one assignment a conditional takes its first arm whose slot is present and whose kinds hold the assigned kind, else its fallback; a slot the sequence does not hold is absent; a body that does not write the anchor fails. So text a gate keeps from a kind, a fallback an earlier arm pre-empts, an arm an earlier arm shadows, a gate on another slot a kind of it fails, or the arms of a choice that share a trailing slot are each judged as rendered, and gates on subtypes that together cover a supertype satisfy it. A slot's kinds that no gate in the body tells apart are one case, so the assignments are few; past 4096 of them the token is reported as undecided (`MisplacedToken.undecided`), never skipped: the diagnostic says placement was not decided within the budget and how many slots the template tests, and it blocks generation like a misplaced token does. A token is left out when a slot holds it as a terminal value, when its neighbour is a list slot (the token is the list's separator), when its neighbour is a fielded group whose members carry fields of their own (the group is not a leaf slot), when it has no single-slot neighbour, or when the neighbouring slot is not in the body. A list's separator is judged on its own terms: for each list member of the rule whose separator is a mandatory leading or trailing delimiter (the `,` of a `repeat(seq(',', x))` after another slot leads the list's items), the slot that holds the member (by its rule id, `sourceRuleIds`) must write that separator on that side, as `listDelimitersOf` says its list view does; otherwise the separator is reported `before` the slot for a leading delimiter and `after` it for a trailing one. A list slot the body does not write is not judged, and a separator held by a repeated group that is not a slot has no slot to judge. Each result is a build or an edit of the node that renders without a token a parse of it reads.

### `packages/codegen/src/emitters/templates.ts::templateTexts`

The text nodes of a template body, descending into the arms of its conditionals.

### `packages/codegen/src/compiler/model/choice-partition.ts::flatSlotOrder`

The order in which `flatSlotBody` writes the slots of arms that are runs of self-gated slots: each arm's order is a set of precedence constraints, and the slots are placed in topological order, the slot that appears first going first among those ready. So arms `[a c]` and `[b c]` give `[a b c]`, and C's sized_type_specifier gives its second arm's order. When the arms' orders disagree (a cycle, as in typescript's public_field_definition_plain), it returns the order of first appearance, and `flatSlotBody`'s check that every arm's slots appear in some arm's order decides whether the flat body is written. Whenever the order of first appearance passed that check, the arms agree, and this returns the same order.

### `packages/codegen/src/emitters/templates.ts::flatSlotBody`

The flat path of `emitChoice`, used when every arm's body splits into self-gated slot units (`selfGatedSlotUnits`) and some slot occurs in two arms. It writes each slot's unit once, in `flatSlotOrder`'s order, and returns that body with the slot names it claims. A slot that every arm holds and writes without a test is written without one, since a node always has it; any other slot is written under its presence test. Otherwise it returns `undefined`, which for a choice assemble stamped `flat` is an internal error. Arms of this shape are forms of one set of optional slots, such as typescript's public_field_definition modifier positions, or C's sized_type_specifier, whose second arm adds type_qualifier. One arm merges into another when the other's body, with the parts only the other holds left out, equals it.

A flat body renders any present subset in flat order, and the grammar accepts that only when some arm parses the order. So the flat order, projected onto each arm's slots, must be a subsequence of some arm's own order. Any subset of a subsequence is still a subsequence, so checking the full sets covers partial presence too. Arms that hold a shared slot at different relative positions fail the check (rust function_type's two forms around `parameters`). A slot whose unit differs between arms also declines, for example when one arm carries a seam beside it and another does not: one body cannot hold both. Join marks are no such difference: the units are compared without them, and each slot of the flat body gets the marks it has in any arm (`withSlotArms`).

### `packages/codegen/src/emitters/templates.ts::unitSlotOf`

The slot that a body node is a unit of, for `selfGatedSlotUnits`. That is either a bare slot reference, or a one-arm `if` with no fallback whose test is the one slot it renders, with no `or` slots and no kind test. An arm restricted to some kinds does not render its slot whenever the slot is present, so it is not a unit. Any other node gives `undefined`.

### `packages/codegen/src/emitters/templates.ts::EmitCtx::ownerKind`

The kind whose slots the rule being walked belongs to, which is the key `lookupSlot` reads `slotByRuleId` under. It differs from `currentKind` inside a hidden helper: the helper's body resolves against the helper's own slots while `currentKind` still names the kind being emitted, for diagnostics.

### `packages/codegen/src/emitters/templates.ts::noSlotError`

The compile-time error for a position that must render a slot but whose rule id is among no slot of its kind. It names the rule type, the kind and the id. A symbol, choice or pattern never recovers a slot by name, so a missing id surfaces here.

### `packages/codegen/src/emitters/templates.ts::emitPartitioned`

Renders a choice from its stamped partition. It emits every arm, restoring the claimed slot names between arms, then writes the flat body or the tree of tests and claims the slots. A flat choice whose units differ is an internal error, and a refused choice throws its stamped failure.

### `packages/codegen/src/emitters/templates.ts::bodyOfPartition`

The body of a partition tree. A leaf is one group of arms, which share one body (`sharedBody`); bodies that differ in more than their slots' join arms are an internal error. A test becomes an `IfArm` over the present side, with the absent side as its fallback, and an absent side that is itself one `if` joins the same branches.

### `packages/codegen/src/emitters/templates.ts::trailingGate`

The `if` a body ends in, when it has a single arm and no fallback. `withinTrailingGate` writes a mark inside this arm, and `tailUnlessSeamed` reads each such gate as a present case and an absent case.

### `packages/codegen/src/emitters/templates.ts::tailUnlessSeamed`

What to write after a body so a boundary holds exactly one of a token seam or `tail`: nothing where a token seam ends the body, `tail` where none does. Every trailing gate is read the same way, as its arm's answer when present and the answer for the body before it when absent, so an earlier gate's seam still counts when a later gate is absent. Equal answers need no test; different ones become an `if` on that gate, whose arm is empty when the gate's own seam already holds the boundary.

### `packages/codegen/src/emitters/templates.ts::renderBodyOf`

The render body a kind renders by: the body of its layout node (`node-map.ts::layoutNodeOf`), since only a node that owns its layout gets a body, keyed by its own kind. A folded kind, and an alias whose storage is under a fold, render by the fold's body; a kind the node map doesn't hold is looked up by its name. Every lookup of a render body by kind name goes through it.

### `packages/codegen/src/emitters/factories.ts::patternMismatchThrow`

The one place a pattern guard's refusal is worded: `<label>: text does not match pattern: <value>`, with the value written through `describeValue`. It refuses a string the pattern rejects; a non-string has already been refused by the type guard (`textTypeMismatchThrow`). The leaf-text guard and the per-slot interior guard both emit it, so the message cannot differ between them.

### `packages/codegen/src/emitters/node-members.ts::SetterEntry`

One `$with` setter of a node literal: its name, its parameter list and the rebuild expression it runs. The factory and wrap emitters collect these, and `seatedSetters` wraps the ones a seat changes.

### `packages/codegen/src/emitters/node-members.ts::StoredAccessor`

One slot reader of a node literal: its name, the storage key it reads, and, for a built node's slot whose storage holds nodes, whether it hydrates one value or a list (`hydrates`). The factory emitter builds them (`storedAccessor`) for the builder that owns the kind's members, which writes them as the kind's shared accessors (`accessorMemberLines`); a wrap names those accessors and builds none.

### `packages/codegen/src/emitters/node-members.ts::accessorRead`

The expression a kind's shared accessor returns: what the data holds for a slot that stores no nodes, and for one that does `objectSlot` or `objectSlots` with the module's `viewNode`, which show what is stored. The slot an owner keeps its list in is read through `objectList`. A spelled slot reads its spelled form, and a hoisted one reads through `hoistRead`, with the rest of the read written as one function (`hoistReader`).

### `packages/codegen/src/emitters/node-members.ts::interiorReadExpr`

The expression a view's accessor returns for a slot: for a required slot of a kind with a token interior the found value through `readInterior`, which refuses it on an opaque token, and for any other slot the value as it is. Both the arena's and the object views are written with it, so a kind without an interior has no check.

### `packages/codegen/src/emitters/factories.ts::storedAccessor`

A builder's reader for one slot: it hydrates when the slot's storage holds nodes (`storesNodes` over `resolveFieldStorageInfo`), a list when the slot is multiple; a scalar slot reads the node's data. The accessors of every object view come from it: a compound's slots and a list's content.

### `packages/codegen/src/emitters/node-members.ts::triviaInnerImports`

The inner-trivia member a grammar's builder and wrap modules import: none when no kind has an inner side (`emptyForms` is empty), `objectInner` when some does. Unused imports would fail the lint of the generated file, and a grammar can have no kind with an inner side (regex).

### `packages/codegen/src/emitters/factories.ts::narrowedStorageExpr`

The storage of a refine form's narrowed slot: the kind id the narrowing literal names (a missing one fails at emit time), `true` for a keyword-presence slot. A strict builder reads no text, so the literal is resolved here once instead of being mapped at run time.

### `packages/codegen/src/emitters/node-members.ts::seatedSetters`

The setters of a node as its literal writes them, after its seats. A list slot's setter runs through `listSlotWith`, an elements slot's through `elementsWith`, both given the node, since what it holds decides where a given item goes; an elements slot's is nested once per group the slot seats, each building its own group's configs and passing the rest on. Each key a group seat flattens onto the node gets a setter that runs `seatWith` over the seat's slot setter, and a key that spells its slot replaces that slot's own setter. A seat with no slot setter to wrap, a wrapped list owner among them, adds no keys.

### `packages/codegen/src/emitters/node-members.ts::ownerViewParts`

The lines that make a list owner's view read as an array (`ListViewParts`): the data of its list before the literal (`ownedList`); as members `length` (`listLength`), the shared array methods, the iterator, `isConcatSpreadable` and the list's options, of which `separator` asks the list itself; and after the literal its index slots (`holdOwnedItems`). An item is reached at its place in the list, so an index, `at` and iteration return what the list's own accessor returns.

### `packages/codegen/src/emitters/node-members.ts::listSelfViewParts`

The same lines for a separated list that is the list itself. Its length, its options and its items come from its own data. The view takes the items the list was made from (`given`) and, where the list shows a wrapper's content in place of the wrapper, those contents (`contents`): then its index slots are filled at once (`holdBuiltItems`). A list that is read is given none and fills them at their first use. Its `separator` is the one its builder was given or its source spells (`listSeparatorOf`), else the kind's default for a list that was built.

### `packages/codegen/src/emitters/node-members.ts::separatorLines`

The `separator` member of a list's view as a function of its own, named after the view's other hoisted members; no line for a list without that option. `readOf` gives the body from the option's default, which is what both storages' views read where the list chose none and holds no parsed tree. `self` is the type the function's `this` has.

### `packages/codegen/src/emitters/kind-id-rust.ts::kindConstName`

The Rust constant a kind has in `kind_ids.rs`: the screaming-snake name of its member and kind. `kind_ids.rs` and every generated attribute that names a kind take the name from here, so a kind has one spelling in native code.

### `packages/codegen/src/emitters/field-id-rust.ts::fieldConstName`

The Rust constant a parser field has in `field_ids.rs`: the field name in upper case. Fields stay under their module (`field_ids::NAME`) because a field and a kind can share a name.

### `packages/codegen/src/emitters/shared.ts::slotDropKindIds`

The kind ids of a slot's drop set, for the reader: the `separatorKindId` stamped on each of the slot's separated values, and the kind id of each field-tagged literal. Each id is the public symbol link stamped; a separator with no stamp is an error naming it. The ids come out once each, the separators first and then the field-tagged literals.

### `packages/codegen/src/emitters/shared.ts::reportSkippedParserSymbol`

Says why an emitter skipped a kind `classifyParserSymbolEmission` found no parser symbol for, when there is something to say. A kind the grammar inlines is named on stdout, as a note rather than a warning, since inlining is the grammar's choice. A synthesized kind and a kind tree-sitter left out of the parser are skipped silently. The kinds left out are unreachable by construction: rust's `comment` is a choice over `line_comment` and `block_comment`, which extras name directly, and `_layout` is semmetree's layout-trivia union. A kind that goes missing by mistake shows up in the phantom-kind ratchet (`packages/codegen/src/__tests__/phantom-kind-ratchet.test.ts`), which only tightens.

### `packages/codegen/src/emitters/shared.ts::typeExpressionOf`

A `TypeText` as a type expression: an expression is itself, and text a helper wrote is a `verbatimType` leaf.

### `packages/codegen/src/emitters/shared.ts::refuseUndeclared`

The type `RefuseUndeclared<typeParam>`, with the declared input as its second argument when the caller passes one: a loose builder does, and a strict builder whose whole config is generic (`refusingSlots`), so the value's keys are checked against that input and a value typed as all of it is admitted unwalked.

### `packages/codegen/src/emitters/shared.ts::RefusingParams`

A refusing overload's type parameter list (`TypeParameter`) and parameter list (`Parameter`): the two parts of a declaration that change when a parameter refuses an untyped node. The implementation keeps its plain parameters.

### `packages/codegen/src/emitters/shared.ts::refusingParam`

The refusing form of one parameter, generic over its value. A required value is `label: V & RefuseUndeclared<V>`, a rest `...label: A & RefuseUndeclared<A>`, and an optional value the rest tuple `...label: [label?: V] & RefuseUndeclared<V>`. The optional form is a tuple for two reasons: `label?: V & RefuseUndeclared<V>` reads as a union with `undefined`, against which TypeScript infers a union value one member at a time (`RefusingConfig`), and the tuple reads back through `ArgsOf` as the same optional parameter the kind's row declares. A loose parameter is `const`, as the loose input's other refusals need, and passes its declared input to `RefuseUndeclared`. A strict parameter passes `declared` when the caller gives one: the slot's words (`refusedWordsAt`), never the slot's type.

### `packages/codegen/src/emitters/shared.ts::withTrailingParam`

A refusing parameter list with one more parameter after it, as a builder's spelling `options?` follows its value. An optional value's rest tuple takes it as its last element, since nothing can follow a rest parameter.

### `packages/codegen/src/emitters/shared.ts::optionalRefusing`

The optional form of a refusing parameter list, for a chain whose final constructor takes a required value that an earlier hop leaves optional (`constructorSurface`): a single value becomes the rest tuple, and any other list marks its first parameter optional.

### `packages/codegen/src/emitters/shared.ts::declaredOverload`

The overload signatures of a refusing parameter list over a function's plain implementation, as data. A parameter list that is a seat declares the seat's own signatures (`seatOverloads`), which is what makes a coercer's type its seat alias's. The implementation's own signature stays plain, so its body never reads a refused type.

### `packages/codegen/src/emitters/shared.ts::plainParams`

A parameter list with no type parameters, for a signature none of whose parameters holds a node, so it has nothing to refuse.

### `packages/codegen/src/emitters/shared.ts::functionTypeText`

A signature printed as a function type: its type parameters, its parameters and its return. `functionTypeOf` prints a signature that has no seat through it, and a seat whose return depends on its arguments is written with it, because the `Seat` alias takes one return for every call.

### `packages/codegen/src/emitters/shared.ts::functionTypeOf`

A refusing signature as a function type, printed from the shape `refusingParam` recorded, for a declared type rather than a declaration (`declaredOverload`): a polymorph form builder's type is declared on the bundle it is seated in. A seat prints as its alias. A seated entry whose kind has an optional branch passes the names the branch requires as `branch`, the alias's `Needed`, which follows the numeric arguments (`seatRefusalArgs`). The branch belongs to the result, not the parameter, so it is not part of `ParamSeat`.

### `packages/codegen/src/emitters/node-projection.ts::SCALAR_STORAGE`

The `FieldStorageKind`s whose value is not a node: `boolean`
presence, and the `kindEnum` / `mixedEnum` kind ids. `verbatim` stores the
node.

### `packages/codegen/src/emitters/node-projection.ts::isScalarStorage`

Whether a slot stores what it holds as a scalar (a presence flag or a kind id) over a non-empty set of kinds. The reader's `scalar` slot attribute asks it, so a child a slot stores as a unit variant keeps no trivia, and the trivia view's owners come from the same placement (`EngineGrammar::sides_at`).

### `packages/codegen/src/emitters/node-projection.ts::ReadNames`

The names of the constants a read attribute refers to: `kind(id)` gives a kind id's constant in `kind_ids.rs` and `field(name)` a parser field's in `field_ids.rs`, each without its module. Both throw when the id or the field has no generated constant, so a missing fact fails at generation.

### `packages/codegen/src/emitters/node-projection.ts::readNames`

Builds `ReadNames` from the kind entries and the parser's field table. The first entry of an id names it, as `kind_ids.rs` does.

### `packages/codegen/src/emitters/node-projection.ts::ReadFactsCtx`

What the read facts are computed from: the node map, the kind entries, the names, and the kinds that own a list view (whose read reaches their items).

### `packages/codegen/src/emitters/node-projection.ts::tokenGroup`

A token as an entry of a reader table (`layout`, an unaliased `presence`, `separator`, separator `candidates`): its kind, then each raw symbol the parser folds into it (`foldedTokens`), given as a choice of paths (`KIND | RAW`). The reader takes a child as this token when the child's grammar id is any of them, and stores the kind.

### `packages/codegen/src/emitters/node-projection.ts::oneOrList`

A value, or a list of values when there are several.

### `packages/codegen/src/emitters/node-projection.ts::layoutTokens`

The tokens a kind's own rule writes and no slot takes, as the grammar ids the parser gives them: an unfielded string (at an alias site, the symbol under the alias, not the one it is shown as), an unfielded literal symbol, an external, and a fixed-text leaf that no printed slot holds, fielded or not. `nodeArgs` prints each with the raw symbols folded into it (`tokenGroup`). Tokens inside a printed slot's field belong to the slot. The reader skips these tokens where it routes children. Every string reads its stamp: link stamps the public symbol on each string site, duplicates and `token(…)`-wrapped strings included, so there is no lookup by text. A string with no stamp, and a fixed symbol with no kind id, is a diagnostic naming the kind and the token, so nothing drops silently. The indent and dedent render markers are not tokens and are skipped.

### `packages/codegen/src/emitters/node-projection.ts::listItemSlot`

The item slot of a separated list that has a delimiter flank or a separator, or `undefined`. It names the slot the reader's flags and separator kind are computed over.

### `packages/codegen/src/emitters/node-projection.ts::nodeArgs`

The `#[node(…)]` arguments of a struct: an alias envelope reads by its display id and selects envelope reading through `content = content`, a text leaf as its text (with the fixed text it reads when its span is empty, and with `swallows_cr` for a kind whose text can take the `\r` of the line break after it (`carriageReturnKinds`): the view of such a leaf over a built record then leaves that `\r` to the break, as a slice of the leaf does), a token interior by its pattern, and every other kind by its own id with its minimum depth, layout tokens and `item = <slot>` when it selects list reading. A kind on either side of a fold (`kind-id-rust.ts::foldedTokens`), one the parser folds into another kind's token or one whose token others fold into, also takes `DECIDED_STAMP`, a kind a copy folds into among them, so its node admits exactly the nodes that stamp as its kind: where the parser shows a folded kind as the other token, it is that token, read as a fixed token, not this node (a C# interpolation quote shown as `"`), and a token folded into this kind is this node only where the parser shows it as this kind (a C# `into` used as a name, not the `into` that continues a query). The node names no folded tokens of its own. The content and item field arguments select their reader modes without separate marker flags. The reader seats no trivia, so no inner gap is named here: a node's sides are the trivia table's. Each fact comes from the derivation the wrap already uses.

### `packages/codegen/src/emitters/node-projection.ts::takesUntagged`

Whether a slot takes children that carry no field: when it has no field route or names kinds as well.

### `packages/codegen/src/emitters/node-projection.ts::slotArgs`

The `#[slot(…)]` arguments of one slot: its field routes, `untagged` when it also takes untagged kinds, the keyword a presence slot reads (`display(KIND)` for an aliased one, `presenceKeyword`), its separators, read from the stamps (`slotDropKindIds`; a list's item slot also takes the list's separator candidates), and `scalar` for a text slot stored as a unit. An unaliased keyword and each separator are printed with the raw symbols folded into them (`tokenGroup`). The `scalar` fact controls unit trivia-side capture for routed text slots; token interior captures use `captureArgs` instead. Empty means a bare `#[slot]`.

### `packages/codegen/src/emitters/node-projection.ts::captureArgs`

The `capture` argument of a token interior's slot: the named group of the interior's pattern it reads. A capture kept as a bit (a presence slot with no kind, per `nodeSlotShapeOf`) also carries `spelling`, the fixed text the bit spells when set, so the derive names the slot a text flag in its record shape.

### `packages/codegen/src/emitters/node-projection.ts::flankArgs`

The flanks a list leaves optional, each with the number of mandatory flank tokens on the other side: the arguments `_hasSeparatorFlank` checks. `undefined` when no flank is optional.

### `packages/codegen/src/emitters/node-projection.ts::separatorKindArgs`

The kinds a list's separator can be: the `candidates` the node derive turns into the list's `separator_kind_of`, which maps a separator's grammar id to the candidate's kind. A list's `prepare` maps its slot's stored separator through it. `undefined` for a list with no separator. The candidate ids come from one derivation shared with the item slot's `separator =`, each printed with the raw symbols folded into it (`tokenGroup`), so a separator matches by its grammar id. The read does not set the separator: a source's separator is its slot layout's (`slotGapFills`).

### `packages/codegen/src/emitters/node-projection.ts::enumKindArgs`

The `#[node(…)]` arguments of an enum kind: its own id, and `spelled` so its node reads as the member its spelling tokens display.

### `packages/codegen/src/emitters/node-projection.ts::variantKindArgs`

The `#[kind(…)]` arguments of a variant: the ids it claims, and `display` when they are display ids. An alias envelope's id is printed `display(kind)`, because the parser shows it only by its public symbol. No raw symbol the parser folds into a claimed kind is printed: the choice picks a variant by the node's `DECIDED_STAMP`, which stamps a folded token as the claimed kind only where the parser shows it as that kind, and as itself elsewhere, where only a variant that claims it takes it. An enum's members take their ids from the arms its decoder holds, so the reader and the decoder read one list.

### `packages/codegen/src/emitters/node-projection.ts::assertOneUntaggedSlot`

Refuses a kind with two slots that take an untagged child of the same kind, naming the kind, both slots and the shared kind: the reader could not choose between them.

### `packages/codegen/src/emitters/node-projection.ts::PresenceKeyword`

What `presenceKeyword` answers for a presence slot: `id`, the kind id the reader matches the keyword by, and `envelope`, whether that id is an alias envelope's display id (printed `display(KIND)` and matched by the child's display id) or a token's grammar id (printed with its folds and matched by the child's grammar id).

### `packages/codegen/src/emitters/node-projection.ts::presenceKeyword`

The keyword a presence slot reads, and how the reader matches it. A keyword the site aliases (`presenceIsAliased`) is an alias envelope: its id is the display id the alias shows, and `envelope` marks it to be matched by display id, as an envelope's admits are. Otherwise its id is the parser symbol of the slot's literal, else a hidden marker keyword's own literal id, else the fixed-literal kind the slot references, matched by grammar id with its folds. `slotArgs` prints it as `presence`, and the diagnostic that checks untagged slots takes the slot's admitted id from it, so one lookup answers both.

### `packages/codegen/src/emitters/node-projection.ts::presenceIsAliased`

Whether a presence slot's value is a keyword the site wraps in an alias, read from the value's stamps. A literal is aliased unless the id the parser shows for it is its own anonymous token with its text. A referenced kind is aliased when the kind the parser shows differs from the kind it stores. A hidden symbol aliased to one name everywhere shows that name under its own id, so its display id and grammar id agree.

### `packages/codegen/src/emitters/render-module.ts::ReadPrint`

What the node printers share while they state the read facts: the facts' context, the template bodies by kind, the kind ids each printed type admits, the choices that carry a blank arm, the payload types the choices hold (`choicePayloads`), which the ceiling assertions check, the variants each printed enum holds (`variants`), which the seat-target matches name, and the nodes printed (`nodes`), which `grammarTriviaStatement` lists. One value is threaded through every printer so a type's ids and name are recorded where it is printed and checked after all of them are. The record layout of each struct it prints is kept on `records`, by struct name, for `records.ts`.

### `packages/codegen/src/emitters/render-module.ts::readPrintOf`

Builds the `ReadPrint` of one emit: the names are the kind and field constants, and the list owners are the kinds whose read reaches their items.

The fold table it reads is `shownFolds`, the parser's own plus the relaxed keyword tokens: the relaxed keyword tokens fold into the word rule's native node, so a slot that holds the word rule admits a relaxed keyword node by its grammar id and reads it as the word.

### `packages/codegen/src/emitters/render-module.ts::admit`

Records ids a printed type admits, so a slot typed by it can be checked against the other slots of its struct.

### `packages/codegen/src/emitters/render-module.ts::variantKindAttributes`

The `#[kind(…)]` attribute of one choice variant. An alias envelope reads by its
display id alone; the other ids the decode claims for it are recorded for the
pin check and given in `decodes(…)`, ids the derive's codec decodes as the
variant and its reader ignores. A variant the decode gives no id gets no
attribute and is never read.

### `packages/codegen/src/emitters/kind-id-rust.ts::foldedTokens`

The raw string-literal symbols the parser folds into a kind's public symbol (`ts_symbol_map`), from the stamped fold table, restricted to kind rows that carry their literal text: a token the grammar writes twice gets a second raw symbol the parser reports under the first one's id, and the typed reader admits it as that kind. It also keeps the kinds under a fold (`foldedInto`), a `merge`'s or a copy's, so a fold admits each of its kinds' ids. Any other folded raw symbol with no literal text is a lexical symbol of its own and is not admitted.

### `packages/codegen/src/emitters/node-projection.ts::separatorCandidateIds`

The kind ids of a list's separator candidates, resolved from the model's candidate names; a candidate with no kind row gives none.

### `packages/codegen/src/emitters/envelope-claims.ts::EnvelopeClaims`

The display kind id an envelope variant shows as, and the further kind ids the decode claims for it, as the printer sees them. The pin compares them by kind name.

### `packages/codegen/src/emitters/envelope-claims.ts::ENVELOPE_PINS`

The display kind and the further kinds, by kind name, per grammar and envelope variant, that the decode claims for the variant beyond its display kind (`EnvelopePin`). The reader does not accept them. The pin is a ceiling: it lists the kinds that exist today so none is added unnoticed. Names, not parser ids, so a grammar edit that renumbers symbols does not touch it. The real pipeline hands the table in through the emitter inputs (`grammarRenderInputs`); an emission without one checks nothing.

### `packages/codegen/src/emitters/envelope-claims.ts::assertEnvelopeExtrasPinned`

With a pin table given, refuses a pin whose enum the generation did not print or that names a kind the grammar does not have (naming the entry), a variant that claims a kind outside its pin (a new claimed kind is a decision, never a raised pin), and a pinned variant that is no longer an envelope variant, displays as another kind, or no longer claims a pinned kind (the pin is lowered or removed to match). Claimed ids are turned into kind names through the kind entries, so the comparison and every message speak in kinds. Without a table nothing is checked.

### `packages/codegen/src/emitters/envelope-claims.ts::EnvelopePin`

One pinned envelope variant: its display kind name and the kind names it may claim beyond it.

### `packages/codegen/src/emitters/render-module.ts::alternatesOf`

The alternate ids a slot's fixed-literal variant folds into its stored id: the wrap folds them before the wire, so the decode never meets them, and the reader, which reads the parser's own id, lists them on the variant.

### `packages/codegen/src/emitters/render-module.ts::fixedLiteralIds`

The ids a fixed-literal node takes: its accepted ids, or its own id. The decode and the reader's attribute both list them.

### `packages/codegen/src/emitters/render-module.ts::structSlotsOf`

The slots a struct has fields for, in order: the slot model's named and unnamed slots in the node's own slot order, then the named slots of each hidden helper node an unnamed slot hoists, all optional. The field order is the order the read writes the native node's keys, so a read native node's keys follow the model's slots. The printer and the check that follows it walk the same list.

### `packages/codegen/src/emitters/render-module.ts::nodeSlotNumbers`

Each slot's number by storage name: its position in `structSlotsOf`. Codegen stamps it on the slot's field (`slotAttr`), and the derive reads it there: the number the native read routes a child to (`Route::Slot`), an interior's capture takes, the record shape keeps the slot at (`RecordShape::slots`), and an envelope's one slot, its content, takes as 0. A node with no struct (not compound) numbers none. The query slot table and the portable read tests take their numbers here, so a plan names a slot exactly as the read does.

### `packages/codegen/src/emitters/render-module.ts::slotAttr`

The `#[slot]` attribute of one slot, its one attribute: first its `number`, the slot's number among its node's slots as `nodeSlotNumbers` gives it, which the read's routes, an interior's captures, the query's slots and the record shape all use and which the derive reads here and never counts; then its read facts, then its record place (`recordArgs`) and, for a count slot whose least is above 0, its `least` (`countLeastOf`), below which the derive's decode refuses a count, then its prepare capabilities (`PrepareFlags`). The read facts are a capture for each slot of a token interior, else the routes, presence keyword, separators and scalar mark `slotArgs` computes. An alias envelope's content has no read facts, only its place: it is not a parser field but the aliased node itself, which the derive's envelope mode reads as the slot `content = …` names. `seated` marks a slot whose gaps its seat table fills (`seatedSlots`), `defaulted` one its option site fills when unset (`defaultedSlots`); the derive bounds the slot's prepare handle by them.

### `packages/codegen/src/emitters/render-module.ts::readsItsSlots`

Whether a kind's reader routes children to its slots: a leaf, an alias envelope and a token interior read otherwise.

### `packages/codegen/src/emitters/render-module.ts::slotNodeTypeName`

The type a slot's carrier wraps: the kind's node, the supertype's enum, the slot's own choice, or `AnyNode`. The field type and the untagged-slot check name the type once.

### `packages/codegen/src/emitters/render-module.ts::assertReadableNodes`

The checks that need every type printed. Two slots of a kind that take an untagged child of one kind are refused, naming the kind and both slots. A slot's registration as a blank option must agree with its choice having a blank arm, since a choice is shared by every slot with the same variants.

### `packages/codegen/src/emitters/render-module.ts::isCompoundOf`

Whether a kind prints a layout field and its slots: a branch, an envelope, a list, an alias, or a polymorph that is not a supertype.

### `packages/codegen/src/emitters/factories.ts::buildDelimitedConsts`

Emits one `_delimited_<factory>` constant per delimited kind into the raw module: the kind and its kind id, the excluded characters as a `u`-flag class, the fixed delimiter texts, the parse-back host and the node kinds. The host is resolved here, once, from the grammar's `reparseHosts` block through the supertype closure; a trivia kind (an extra) falls back to the bare `$r` host, and any other kind with no host throws at generation time.

### `packages/codegen/src/emitters/factories.ts::builderHandleLines`

The lines every builder opens its node with: the engine handle in scope (`currentHandle`), then, for a builder with slots, its children's admission (`admitChildren`) under that handle, by each slot's config key and storage variable (`AdmittedSlot`). A builder outside any engine admits without a check, having no language to compare. The field-carrying, refine-form, separated-list and text builders all take their handle here.

### `packages/codegen/src/emitters/factories.ts::refusingWhole`

A positional value's or a rest's refusing form (`refusingParam`), over the parameter's own strict type, with the slot's words, when it refuses some, as its declared input (`refusedWordsAt`).

### `packages/codegen/src/emitters/factories.ts::refusingSlots`

A config's refusing form: one type parameter per node-valued config slot (`storesNodes`), constrained by the config's own field type and mapped through `RefusingConfig`, which also takes the node type (`nodeType`), whose words its refusal reads per key, when one of the slots refuses words (`wordSiteOf`). Each is named `<ConfigKey>Slot`, so it cannot shadow a name the signature itself uses (`ReturnType`, `T`). A config with numeric text slots keeps its literal check's parameter first, generic over the whole config, so TypeScript's excess-property check no longer reaches the config; it refuses an undeclared key through `RefuseUndeclared` with the strict config as its declared input. `undefined` when the config has neither.

### `packages/codegen/src/emitters/factories.ts::publicParams`

A surface's declared parameter list: its refusing form, or its plain parameters when it refuses nothing.

### `packages/codegen/src/emitters/factories.ts::declarationOf`

A declared parameter list without its initializers (`declaredParameters`), as an overload declaration needs.

### `packages/codegen/src/emitters/factories.ts::ledByOptions`

A declared parameter list with the list options leading it, keeping its type parameters.

### `packages/codegen/src/emitters/factories.ts::textTypeMismatchThrow`

The one place a text guard's type refusal is worded: `<label>: text must be a string: <value>`, with the value written through `describeValue` so the refusal shows what was passed. The leaf guard (`buildLeafGuards`) and the per-slot interior guard (`emitFieldCarryingFactory`) both emit it ahead of any pattern test, and an own-text builder emits it ahead of removing the affixes of text given with `affix: false` (`ownTextArgs`), so a non-string is refused with this one message wherever it is passed, and the pattern message is left to a string the pattern rejects.

### `packages/codegen/src/emitters/factories.ts::listOptionStorageSignatures`

The members under which a separated list's interface stores its settings, `_separator` and `_delimiter`: the options argument's own members (`listOptionParts`), each optional. So the interface names only the separators and delimiters the list can have, and the config takes the same (`ListSettings` in the types package).

### `packages/codegen/src/emitters/test.ts::delimiterSamples`

The sample text of every leaf that ends a delimited composite: the shortest text its pattern accepts, so the generated tests build a string with a matching start and end instead of `test` on both sides.

### `packages/codegen/src/emitters/test.ts::armSeats`

The slots a build must fill so a rule writes one arm of each choice it requires. An optional or repeated position and a seam choice need nothing, and a sequence needs what each of its positions needs. A choice needs nothing when one arm is empty, writes only fixed text, or holds only required slots. Otherwise a choice a slot holds needs that slot, and a slotless choice needs the slots of its first arm.

### `packages/codegen/src/emitters/test.ts::minimalSlots`

The slots a minimal build of a kind fills: its required slots and the `armSeats` of its rule. `factoryCallArgs`, `childInput` and `rendersText` read this one set, so a generated test's config and its non-empty render assertion agree.

### `packages/codegen/src/emitters/test.ts::MinimalSlotsCtx`

What `minimalSlots` reads: the node map.

### `packages/codegen/src/emitters/node-model.ts::printNodeModel`

The text of `node-model.json5`, one node per line (`printRecordLines`). `generate` builds the record once (`buildNodeModel`), prints it, and hands the same record to the bindings' routes input.
### `packages/codegen/src/emitters/render-options-rs.ts::isAliasSiteFamily`

Recognizes distinct parser identities merged under one explicit display alias, either at their own edge or as seated children of the same owner slot, with the same admitted/default spacing. Their common option address reaches every physical site. Unrelated duplicate canonical paths remain errors.

`emitOptionsHints` accepts multiple non-owning carriers only when the canonical `NodeMap.displayUnions` explicitly lists them under the option root. Every such type gets the root hint; its map entry names their hint union. Coincidental display collisions retain the refusal. `RenderOptionsPlan` retains that same canonical display-union map for physical site address projection.

### `packages/codegen/src/emitters/render-options-rs.ts::seamOf`

A spacing row's seam address, for a row that must be a seam: a kind's edge
or one of its edge arms. A row without one is malformed and fails generation,
naming the site.

### `packages/codegen/src/emitters/render-module.ts::preparedEdgesOf`

The facts that fill a kind's unset base edges from its edge row, for a kind that
owns kind-edge sites: its kind id, and the slot beside each edge the edge's arm is
read from (`edgeArmSlotsOf`), so the edge takes that arm's site and not the shared
one. A side with no arm sites reads none. A kind with kind-edge sites and no kind
id fails codegen.

### `packages/codegen/src/emitters/render-module.ts::seatedSlots`

A kind's seated slots (`seatedListFields`), each as its struct field and
its seat table (`SeatedSlot`): the one list both the prepare function's
seats and the slots' `seated` stamps (`slotAttr`) read, so a
slot is seated in its body exactly when its handle can be.

### `packages/codegen/src/emitters/render-module.ts::SeatedSlot`

A seated slot (`seatedSlots`): its struct field, the seat table
(`SEATS_<KIND>_<SLOT>`) its gaps are filled from, and its run tables when it has
any. One entry of `PrepareFunctionInput`'s `seats`.

### `packages/codegen/src/emitters/render-module.ts::defaultedSlots`

A kind's prepare-filled slots (`isPrepareFilled`), each as its struct
field and the option site that fills it (`DefaultedSlot`): the one list both
the prepare function's `units` and the slots' `defaulted`
stamps (`slotAttr`) read. The site is the one choice site in the render plan
for the kind and slot, with no side and no seat. A slot with no such site
fails codegen: the option would have nothing to resolve from.

### `packages/codegen/src/emitters/render-module.ts::DefaultedSlot`

A prepare-filled slot (`defaultedSlots`): its struct field and the
choice site whose resolved arm fills it when unset. One entry of
`PrepareFunctionInput`'s `units`.

### `packages/codegen/src/emitters/render-module.ts::preparesSlot`

Whether a slot is a place the prepare body walks into: not a presence
(a slot whose record place is a bit) and not a capture (a slot of a token
interior). The derive gives those no prepare handle, by the same stamps
(`bit`, `capture`), so the body never names them.

### `packages/codegen/src/emitters/render-module.ts::PrepareFlags`

A slot's prepare capabilities as `slotAttr` stamps them: `seated`
(`seatedSlots`) and `defaulted` (`defaultedSlots`).

### `packages/codegen/src/emitters/render-module.ts::spaceAttr`

The `#[space(slot = …, side = …, site = …)]` stamp of a spacing field that
carries a per-node value, from its spacing site (`SpacingSite`), never from
the field's name: the record word of the list slot it spaces (the place
`recordLayoutOf` gives the slot `site.slot` names), the side of the
separator its render writes it on (`separatorSideOf`), and the site prepare
fills it from. A site on no side of a separator, or spacing a slot that is no
list of the struct, fails codegen.

### `packages/codegen/src/emitters/render-module.ts::separatorSideOf`

The side of a list slot's separator a spacing site is written on, read from its address (`SpacingAddress`): a separator address's own side, and `after` for one with no side (a list with no separator token, whose render writes it after); `undefined` for a seam or a flank. It takes the synthesized sites `synthesizedSpacingSites` gives, whose address is always present. The list view's `before` and `after` (`listSpacingOf`) and the field's `#[space]` stamp (`spaceAttr`) both read it.

### `packages/codegen/src/emitters/render-module.ts::rustNodePrepareTraitName`

The name of a kind's prepare trait, `<Kind>Prepare`: the one spelling
codegen stamps on the struct (`#[node(prepare = …)]`, from which the derive
emits the trait, its parts struct and the struct's impl) and bounds the
kind's prepare function by.

### `packages/codegen/src/emitters/render-module.ts::rustTypedPrepareFnName`

The name of a kind's prepare function, `prepare_<kind>`, generic over its
prepare trait (`prepareFunctionOf`), as `rustTypedRenderFnName` names its
render function.

### `packages/codegen/src/emitters/render-module.ts::nodeRecordLayout`

The canonical record layout of a compound, cached per assembled node map and shared by native struct emission, TypeScript record metadata, public literal accessors and eager builders. The singular-reference SCC analysis supplies recursion facts. A scalar slot embeds compound records only when every admitted concrete kind is non-recursive; its capacity is the largest admitted record, computed recursively once. Lists keep run pointers. Presence bits, captured text and leaf cells retain their compact forms. Embedded slots also reserve enough room for lazy coordinates and parsed-arena links, which do not materialize a child. Enums and kinds with no compound record answer undefined.

### `packages/codegen/src/emitters/render-module.ts::recordLayoutOfSlots`

Places a struct's printed storage slots through `recordLayoutOf`. Each slot's form comes from whether its shape is a presence and whether it repeats (`slotRecordForm`): a presence is a bit, a repeated one a count; any other slot is a one-word cell, a repeated one's naming a run.

### `packages/codegen/src/emitters/render-module.ts::recordLayouts`

Caches canonical record layouts by assembled node-map identity, together with that map's singular-reference recursion facts and the active layout walk. Node maps are settled before emission. The active set diagnoses an unexpected layout dependency cycle instead of allowing recursive size computation.

### `packages/codegen/src/emitters/record-layout.ts::RECORD_HEADER_WORDS`

The words every record opens with: word 0 the kind's grammar id, word 1 its
side record's address (0 for none). The presence words follow, then the cells.

### `packages/codegen/src/emitters/record-layout.ts::PRESENCE_BITS_PER_WORD`

A presence word holds 32 presence bits, one word of the `u32` arena.

### `packages/codegen/src/emitters/record-layout.ts::RecordForm`

What a slot needs in its record: a presence `bit`, a `count` word, or a one-word
`cell`, with `run` for a list's, which names the run of its items' cells.

### `packages/codegen/src/emitters/record-layout.ts::RecordField`

A slot that holds part of its struct's record, by Rust field name, with its
form.

### `packages/codegen/src/emitters/record-layout.ts::RecordPlace`

A placed field: a presence's word and bit, a count's word, or a cell's word with `run` saying whether it names a list's run. The layout pass stamps the facts once; generated Rust attributes, TypeScript accessors and builders consume the same place.

### `packages/codegen/src/emitters/record-layout.ts::RecordLayout`

A struct's record: its `words` and each placed slot.

### `packages/codegen/src/emitters/record-layout.ts::slotRecordForm`

A slot's form from whether it is a presence and whether it repeats: a presence is a bit, a repeated one a count word; any other slot takes a one-word cell, a repeated one's naming the run of its items' cells.

### `packages/codegen/src/emitters/record-layout.ts::recordLayoutOf`

The one derivation of a struct's record layout. The presence bits fill words
from `RECORD_HEADER_WORDS`, 32 to a word, each count slot takes the next
word, and each cell takes the next word, in slot order. Codegen is the single source of every word and bit: Rust reads
them from each slot's `#[slot(…)]` and the struct's `#[node(words = …)]`,
JavaScript's arena builders (`factories/records.ts`) have each word written into
their code, and neither computes one. A slot's one
attribute holds its read facts and its layout together.

A record holds structure, and its side record holds layout. Every record
cell is a slot: a node, a list, text, a presence bit, and an alias
envelope's `content`, the envelope's one slot. A field that states how to
print goes in the side record beside `edges`, `gap` and `flank` and takes no
cell here: a spacing site's per-node value, and a preference the tree
records, such as the separator or delimiter a list's occurrence used
(`delimiter`, `separator_kind`). A leaf holds no cell of its own: its text is
in the cell that holds it. A field added later lands by the same split.

### `packages/codegen/src/emitters/record-layout.ts::recordArgs`

A place as the arguments the derive reads on a slot: word and bit for a presence, word and `count` for a count, otherwise the cell's word, with `run` for a list's. All values are stamps, and the derive only checks their fit.

### `packages/codegen/src/emitters/node-model-read.ts::module`

The read side of `node-model.json5`: what a reader derives where the record leaves a fact out because another field already carries it. `bindings/input.ts` and the tools' `parseNodeModel` both read through it, so every reader fills the same omissions the same way.

### `packages/codegen/src/emitters/node-model-read.ts::factorySlotMetaOf`

A slot's factory metadata read back from the slot itself: its model name (`slotPropertyName` of the written name and value multiplicities, which the record omits), its `required` and `nonEmpty` flags and whether it stores a list (`multiple`, from `isWrittenListStorage`), which equal the factory map's for every kind with a factory shape, and `registered` and `optionDefault` where the slot carries them. A reader builds it only for kinds with a `factoryShape` (`buildNodeModel` throws on a kind with factory slots and no shape).

### `packages/codegen/src/emitters/membership.ts::membershipKindsOf`

The kinds a value of any of `names` can read as, each once: a supertype's transitive parse kinds (`expandToConcreteParseKinds`), with each enum kind among them replaced by its members (`memberKindsOf`). The enum kind's own id is left out: a read stores the member id and never the enum's, a query walk yields such a node as that member id rather than as a coordinate, and a coordinate's `$type` is the shared stamp, so no value a guard or `ofType` meets has the enum's kind. It is the one membership derivation: the `is` guards' rows in `_members` (so `isMember`, `membersOf` and a query's `ofType` read the same sets), the same rows as types in `KindMembers` (which the guards and a query view's `ofType` narrow through), and the portable flag tables' kinds (`emitPortable`'s `typesOf`, `slotFlagsOf`'s `kindsOf`) all come from it.

### `packages/codegen/src/emitters/membership.ts::nestsIn`

Whether a value of one of `wholes`, the kinds that stand for all a slot holds, can also be found inside it: as its content (`contents`), as an item of a list among them, or as what such an item's transparent wrapper holds. A setter given one such node cannot tell from its kind which was meant, so it asks what the slot holds, and only the slots this names pay for the question.

### `packages/codegen/src/emitters/membership.ts::listNests`

`nestsIn` for a list slot: whether an item of `list` can be of the list's own kind or of another kind the slot takes in its place (`forms`).

### `packages/codegen/src/emitters/record-construction.ts::recordPlacesOf`

The record cell of each of a node's slots, by storage key, from the one layout pass (`nodeRecordLayout`), found by the slot's Rust field name (`rustFieldIdent` of its storage name): the places a record view reads and a record builder writes. `undefined` for a kind with no record view: one whose seat plan has groups, or one with a slot the layout gives no cell.

### `packages/codegen/src/emitters/record-construction.ts::RECORD_CONSTRUCTION_IMPORTS`

The shared helpers a record builder calls, imported into `records.ts` with the builders' other helpers and pruned where no builder uses them.

### `packages/codegen/src/emitters/record-construction.ts::RecordConstruction`

What a record builder's tail is made from, the facts the object builder's literal is made from too: the node and its kind discriminant, the slots it stores, which list settings it chose, the `$with` setters and inner positions its row binds, the checks it runs on its result and the type it returns. For a list owner, `ownerStorage` names the slot it keeps its list in, the owner's seat plan's (`ListViewPlan.owner.storage`).

### `packages/codegen/src/emitters/record-construction.ts::slotStore`

The store a slot's place takes: a count writes its word, a presence bit sets its flag, a list writes its run and the cell naming it, and any other place writes one cell. The word and the mask are literals from the layout.

### `packages/codegen/src/emitters/factories.ts::Backend`

Which construction a builder module's builders end in: `objects`, a node's data and the view of it (`objects/build.ts`), `records`, the record stores (`factories/records.ts`), or `drafts`, a construction staged in the session of the callback that builds it (`draft/build.ts`). The modules come from one pass over the node map, and the backends hold that pass's `DataConstructors`, so a kind's slots and a leaf's spelling check are written once, in `factories/data.ts`, and each builder calls them; only what follows differs. The objects backend also holds the pass's `ObjectViewTable`. The records backend holds its `BuiltViewTable`, which only its tails write to, and the texts of the setters. A kind has one set of setters for both storages, which end in `setSlots`, and they go to a module of their own (`factories/setters.ts`).

### `packages/codegen/src/emitters/factories.ts::stageLine`

The return of a compound's or list's draft builder: its kind and the slots its data constructor filled, staged and typed as the object builder's result.

### `packages/codegen/src/emitters/factories.ts::DraftArguments`

How a kind's stored slots are passed back to its builder: the storage key of its one value, of its items, or its config's slots, and the list settings it stores (`[option, storage key]`). With `settings` present, even empty, the builder takes options.

### `packages/codegen/src/emitters/factories.ts::draftBuildOf`

The call of a kind's own builder on its stored slots, and on options for a kind that takes them: what `fromSlots` answers for the kind. A draft builds through it, so a value written in a draft is stored exactly as the builder stores it. Items take their options first, as list builders do.

### `packages/codegen/src/emitters/factories.ts::draftWrappers`

The kinds between a slot and the content its accessor shows, outermost first, out of the slot's own wrapper chain (`wrapperChainFor`). The whole chain goes into the table with the slot each kind holds its content in (`DraftKindTable::addChain`).

### `packages/codegen/src/emitters/factories.ts::draftGroupKeys`

Each key a seated group shows on its parent, with the slot the group is in and the group's kind. A key the group itself calls by another name fails generation, since a draft reads both by one name.

### `packages/codegen/src/emitters/factories.ts::draftItemsOf`

What a draft needs of a kind that is read as an array of items: the slot that holds them, the wrapper its list view doesn't show, and whether one item always spells a trailing separator. `undefined` for any other kind.

### `packages/codegen/src/emitters/factories.ts::readsAsList`

Whether a slot of a node reads as a list through its wrappers (`chainReadsAsList`), so that it reads as an empty one where they are left out.

### `packages/codegen/src/emitters/factories.ts::draftFactsOf`

What a draft needs to edit a node of a kind, beside its builder: which slots repeat, can store a node as its kind id, hold text or must count at least one, which arms a slot clears, the slots of an optional branch, list settings, the wrapper of a slot's content, the keys of a seated group, the slots that hold one list kind, the slots that read as a list through a wrapper, the kind's own items, and the check a delimited kind runs on its finished node.

### `packages/codegen/src/emitters/kind-functions.ts::KindSource`

One kind as an answer is written for it: its kind id as source text, the text after `case`.

### `packages/codegen/src/emitters/kind-functions.ts::KindFunction`

One generated function that answers a question about a kind. `answer` gives the statements of a kind's case, or `undefined` for a kind that takes the answer every other kind gets, `otherwise`. A function without `otherwise` returns nothing.

### `packages/codegen/src/emitters/kind-functions.ts::KIND`

The first parameter of every kind function, the one its `switch` reads.

### `packages/codegen/src/emitters/kind-functions.ts::kindIdLiteral`

A kind id as generated source: the number with the member's name beside it, or the number alone for a kind without a name (`KindEnumEntry`'s `nameless`), such as a copy that folds into its source. `slots.ts` keeps such a copy's cases, since the generator reads a copy's slots back from there.

### `packages/codegen/src/emitters/kind-functions.ts::answering`

The statement that returns a value, or `undefined` where there is no value to return.

### `packages/codegen/src/emitters/kind-functions.ts::isOneOf`

The condition that a parameter is one of some names.

### `packages/codegen/src/emitters/kind-functions.ts::answerByName`

The statement that returns a value by a parameter's name: names with the same value share a condition.

### `packages/codegen/src/emitters/kind-functions.ts::kindFunctionLines`

Writes a `KindFunction` over its kinds: a `switch` on the kind id in which kinds with the same answer share a case. A parameter no case reads is written with an underscore, and a function without cases as its answer for every other kind alone.

### `packages/codegen/src/emitters/slots-module.ts::slotsModule`

The grammar's `slots.ts`: the functions that answer for the slots of a kind (`LanguageSlots`), from the rows `querySlotRows` finds. Each is a `switch` on the kind id (`kindFunctionLines`), so the engine looks nothing up in a table. A slot is named by its number, as conditions name it; the functions that say what a slot is take that number.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftKindSource`

One kind's draft facts: its kind discriminant and the call of its builder as source text, and what `draftFactsOf` found.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftFacts`

What a draft needs to know of one kind, each by the slot's accessor name. `wrappers` gives the kind around a slot's content, `keys` the names a seated group shows on this kind, `lists` the list kind an array assigned to a slot builds, for a slot without a wrapper, and `listed` the slots with a wrapper that read as a list (`chainReadsAsList`), as the node's own readers do. `lone` is the slot and the side of a list whose grammar spells its separator beside a lone item, where the kind takes a `delimiter` (`loneDelimiterSideOf`). `check` is the source of the check a staged node can't run.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftGroupKey`

One key of a seated group as its parent shows it: its name, the parent's slot that holds the group, and the group's kind.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftItems`

A kind that is read as an array: the slot that holds its items, the wrapper its view doesn't show, and whether one item always spells a trailing separator.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftHop`

One wrapper of a slot's chain: its kind and the slot it holds its content in.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftKindTable`

Collects one pass's draft facts for `draft/build.ts` and writes them as functions. Each question a draft asks about a kind is one function with a `switch` on the kind id, and kinds with the same answer share a case, so nothing is looked up in a table when a program runs and nothing is built when it loads.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftKindTable::add`

Adds a kind. Two builders of one kind fail generation, since a draft of the kind would have two ways to be built.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftKindTable::addChain`

Adds the wrappers of one slot, outermost first, each with the slot it holds its content in. A list kind that isn't read as an array counts as a wrapper of its items, so that a draft can fill it from an array. The generated functions answer for one wrapper at a time (`wrapperAt`, `contentSlot`), and a draft goes from one to the next. A wrapper kind with two content slots fails generation, and so does a chain that this walk would not give: one whose next wrapper isn't the one its content slot has by itself.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftKindTable::addLeaf`

Adds a leaf kind with the call that checks its text (`DataConstructors.text`). `lines` writes them as one function, `leafText(kind, text)`, a `switch` on the kind id whose arms call the checks directly; it answers `undefined` for a kind no builder makes a leaf of (`DraftSession::leafText`). A guarded word kind is added with the builder that refuses reserved words, not with its unguarded one.

### `packages/codegen/src/emitters/draft-kinds.ts::DraftKindTable::lines`

The source of the functions `draft/build.ts` answers a draft with (`DraftFunctions`), `triviaInterior` apart. `kindFunctionLines` writes each of them.

### `packages/codegen/src/emitters/draft-kinds.ts::triviaInteriorLines`

The grammar's `triviaInterior(kind)`: a `switch` on the kind ids whose views have no `$trivia` (`triviaPositionsOf`), the comment kinds and what they are made of, compound or leaf. The draft refuses sides on a part of those kinds (`DraftEdit::setSides`). It isn't among the facts of a kind's builder, since a leaf kind has none (`DraftFacts`).

### `packages/codegen/src/emitters/draft-kinds.ts::refusedCommentsLines`

The grammar's `refusedComments(kind, side)`: a `switch` on the kind ids beside which some comment cannot stand (`commentSidesOf`), kinds with the same answer together. A kind is found under its rule's name, and under its alias only when the rule has no answer of its own. The whitespace members are left out of the answers, since they are layout.

### `packages/codegen/src/emitters/factories.ts::assertFacetDrafted`

Fails generation when a kind's builder sets an option on the child it is given (a string its quote on its start) and that child's builder does not take one value and options, so a draft could not build the child again with the option.

### `packages/codegen/src/emitters/factories.ts::BuilderModule`

The modules `FactoryEmitter` assembles from one preamble: each backend's builders, the setters of the built kinds, and the data constructors they share. `MODULE_IMPORTS` names what each imports of the others, and `MODULE_UTILS` the helpers it calls beyond the ones they all share. The data module imports none of the others, not even a type, so the package stays acyclic and a program can load any of the modules first: a data module that took its builders from `raw.ts` would close the cycle `objects` → `data` → `raw` → `objects`, and `raw.ts` reads the object module's kind-id constants while it loads.

### `packages/codegen/src/emitters/factories.ts::dataParamOf`

A builder's own parameter as its data constructor takes it: the strict type, with `undefined` in it for an optional parameter that has no default. The builder passes every parameter its slots read, so none is optional there.

### `packages/codegen/src/emitters/data-constructors.ts::DataConstruction`

What a builder's data constructor is made from: the builder's name, the kind's type name, the parameters its slots can read, the lines that normalize, check and store each slot (`head`), and the storage keys those lines bind (`fields`).

### `packages/codegen/src/emitters/data-constructors.ts::DataParam`

A parameter a data constructor can take, by the name the head reads it under.

### `packages/codegen/src/emitters/data-constructors.ts::slotLinesOf`

A builder's head split by the slot each line fills: a slot's `const` line starts its part, and the checks that follow belong to it. Lines before the first slot, which read the arguments, are under the empty key.

### `packages/codegen/src/emitters/data-constructors.ts::differenceOf`

What two versions of one builder's data constructor disagree on, for the failure `DataConstructors` raises: the first slot whose lines differ or that only one of them fills, else their arguments.

### `packages/codegen/src/emitters/data-constructors.ts::Declared`

A function the pass has declared: which backend's builder declared it, its text, and for a data constructor what it was made from, so a later mismatch can be explained.

### `packages/codegen/src/emitters/data-constructors.ts::reads`

Whether the code, with its string literals blanked, reads `name` as a variable and not as a member.

### `packages/codegen/src/emitters/data-constructors.ts::DataConstructors`

The data constructors of one emission pass: for each compound's or list's builder a `<builder>$data` function that turns the builder's arguments into the kind's stored slots, and for each leaf's builder a `<builder>$text` function that checks a text and returns it. A backend's builder calls the function and then attaches its own ending, so no slot expression or spelling check is written twice in a package. The first backend to emit a builder declares its function; a later one that would write it differently fails the generation, which holds the backends to one definition. The failure names both backends' builders and what differs: the slot they fill differently (`differenceOf`), their arguments, or the leaf's text check.

### `packages/codegen/src/emitters/data-constructors.ts::STRING_LITERAL`

A quoted string in a head's lines. The scan for the parameters and builders a head uses blanks them first, since a refusal names the builders a slot expects in its message.

### `packages/codegen/src/emitters/data-constructors.ts::CHILD_BUILDER`

A builder a head calls or passes on, by its name in the builder modules; a data constructor's own name (`<builder>$data`) is not one.

### `packages/codegen/src/emitters/data-constructors.ts::DataConstructors::constructor`

Takes the type name of the kind each builder builds, by the builder's name. A head that calls a builder with no entry fails the generation.

### `packages/codegen/src/emitters/data-constructors.ts::DataConstructors::construct`

Declares the builder's data constructor and returns the line that calls it and binds its slots; for a kind with no slot it declares nothing. The function takes only the parameters its head reads, then each builder the head calls for a default or a hoisted child. The caller passes those builders, so a child is built by the same backend as its parent and the data module imports none. A builder named only in an error message is not taken. Its parameter is typed by the kind it builds, in the form a slot admits: naming the object builder's own type would import the module that imports this one. The result is typed as the kind's own stored slots.

### `packages/codegen/src/emitters/data-constructors.ts::DataConstructors::text`

Declares the leaf builder's text function and returns the expression that calls it. `type` is what the leaf takes, a number too for a numeric leaf, which the guard converts first.

### `packages/codegen/src/emitters/data-constructors.ts::DataConstructors::lines`

The functions declared so far, in the order the builders were emitted: the body of `factories/data.ts`.

### `packages/codegen/src/emitters/data-constructors.ts::childBuildersIn`

The builders a piece of generated code calls or passes on, each once, in the order it names them. A name inside a quoted string, as in a refusal's message, does not count.

### `packages/codegen/src/emitters/factories.ts::optionSlotsImportLine`

A builder module's import of the option slot functions, from the folder that module reaches `factories/` by.

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::finalizeWith`

`factories/with.ts`: the `$with` setter functions of every kind, one for each setter name. The node views of both storages name them, so they stand in neither storage's own module.

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::finalizeViews`

`objects/views.ts`: the node views of object storage and `viewNode`. `objects/build.ts` imports from it the names its builders call, and no view calls a builder, so the import goes one way. It is the only module of object storage that names the `$with` setter functions.

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::finalizeRecords`

The text of `factories/records.ts`: the record backend's builders, with the same preamble and maps as `objects/build.ts` and the shared record stores added to its imports. Its table of views names each kind's setters from `setters.ts`. Only an engine that builds records loads it (`useRecordConstruction`).

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::finalizeDrafts`

The text of `draft/build.ts`: each builder with the object builder's parameters and data constructor, ending in `stageNode` or `stageLeaf`. It has no overloads and no factory map, since nothing names it but the dispatch of `factories/raw.ts`, which types it by the object module, and a callback's `build` is typed from the engine's own namespace.

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::finalizeData`

The text of `factories/data.ts`: the builder constants, which are kind ids and the same in every storage, and the pass's data constructors (`DataConstructors.lines`) under the builder modules' preamble, with no factory map. Call it after every node is dispatched.

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::finalizeDispatch`

The text of `factories/raw.ts`, the module every other module imports builders from. It imports no builder module: each builder it exports runs the builder of the same name in the module of the engine in scope (`dispatched`, `engineBuilders`), so an engine loads the builders of its own storage alone, and a call outside an engine throws. The storage is chosen on each call, since an engine can be created after the module is imported. Each dispatching builder's call is marked pure, so a bundler keeps only the builders a program reaches. A builder that `records/build.ts` lacks is refused here, at generation: at run time an engine that builds records would have nothing to call. The builder constants (kind ids) and the names the builder modules share (leaf patterns, reserved words) are re-exported from `factories/data.ts`, and only types come from `objects/build.ts`, whose types describe every storage's module: all are generated from the same signatures, and TypeScript cannot prove two copies of a generic overload set assignable to each other.

After the exports it marks each builder that takes a fixed number of arguments (`counted`), with the count the objects module recorded for it as it was written (`Backend`'s `counts`). The exports themselves are unchanged by the marks.

### `packages/codegen/src/emitters/factories.ts::builderArityOf`

How many arguments the public builder of `node` takes, or `undefined` when it takes any number (items, leading options) or the kind is not a compound with a builder of its own. A builder that forwards to another takes the most any of its declared signatures takes, and an affixed text builder takes its input and the affix flag. The route emitter reads it to know whether a parent has an options place.

### `packages/codegen/src/emitters/factories.ts::arityOfConstruction`

`builderArityOf` from a surface and a forwarded construction the caller already holds. Resolving a forwarded construction walks every kind it forwards to, so the builder emitter, which has both in hand, does not resolve them a second time.

### `packages/codegen/src/emitters/shared.ts::placesOf`

How many arguments a parameter list takes, or `undefined` for any number. A rest parameter typed by a parameter tuple is not open: a refusal wraps fixed places that way (`optionalRefusing`), so it counts as the places of its tuple. A rest of any other type takes any number.

### `packages/codegen/src/emitters/shared.ts::arityOf`

The most arguments any of `signatures` takes, or `undefined` when one of them takes any number (`placesOf`).

### `packages/codegen/src/emitters/shared.ts::BuilderStamp`

What `factories/counts.ts` marks one builder with: the expression for the kind it is, and the number of arguments it takes.

### `packages/codegen/src/emitters/from.ts::countingCoercer`

`declaration` unchanged, its count recorded when its implementation takes a fixed number. A coercer is what the default engine hands out, and it passes a fixed number of arguments on to the builder, so it needs a mark of its own.

### `packages/codegen/src/emitters/from.ts::countCoercer`

Records one coercer's mark on the context. `factories/counts.ts` prints the marks, so `factories/coerce.ts` holds no statement and a bundle of one coercer keeps no other.

### `packages/codegen/src/emitters/from.ts::FromEmitter::counted`

The coercers' marks, recorded as they are emitted, for `factories/counts.ts`.

### `packages/codegen/src/emitters/node-members.ts::oneValueSetters`

The names of the `$with` setters among `setters` that take exactly one value, so that a second argument is refused: not a rest setter, and not a hoisted slot that holds many values or a list. A seated key's setter takes rest arguments to forward them, so it isn't among these; `BuiltViewTable` takes its count from the group setter it writes through.

### `packages/codegen/src/emitters/factories.ts::utilsImportLine`

The builder modules' import from `@semmetree/common/utils`; the record module adds the record stores to the names the others share, and `pruneUnusedImports` leaves each module the ones it uses.

### `packages/codegen/src/emitters/factories.ts::givenItems`

The expression by which a list builder reads its items from the arguments it was called with (`restItems`). A draft builder first keeps a sole argument that is a node: a list of a draft is an array too, and `restItems` would take its items in its place.

### `packages/codegen/src/emitters/record-construction.ts::recordRefusalLines`

The tail of a kind the record backend cannot build yet, because it has no record view to read its record back through: the builder refuses, naming the kind, rather than writing a record nothing reads.

### `packages/codegen/src/emitters/record-construction.ts::recordParts`

A record builder's tail, after the prelude it shares with the object builder: the values that prelude stored, written as a record. It takes the engine's arena (`engineArenaOf`), checks the values when the engine verifies structure at run time (`verifyStored`), allocates the record at the layout's length, and writes each slot at its literal word offset through the shared stores. A list's chosen delimiters and separator go in its side record. The node it returns is the record's view (`Arena::view`), bound to a row of the builder's `$with` setters and `$trivia` members (`builtRowLines`), so a `$with` rebuilds through the same record builder; then the builder's checks run on it. A list owner's builders hand `arena.view` the list they stored in the slot it keeps its list in (`ownedListSlot`), with that slot's word. A kind without record places gets the refusal instead. A setter that runs the whole prelude ends in `patchTail`: the same checks around `setSlots`, which is given every slot with its place's number and its storage key.

### `packages/codegen/src/emitters/record-construction.ts::ownedListSlot`

The slot a list owner's record keeps its list in, among the slots its builders place, found by the storage key the owner's seat plan names (`RecordConstruction.ownerStorage`); `undefined` for a kind that owns no list. A list owner keeps its list as one record named by one cell, so a key naming no placed slot, or a slot placed as a count, a flag or a run, is refused as the builders are emitted.

### `packages/codegen/src/emitters/record-construction.ts::SETTER_IMPORTS`

The shared helpers a setter calls, imported into `setters.ts` and pruned where no setter uses them.

### `packages/codegen/src/emitters/record-construction.ts::BuiltViewTable::withNodeLines`

`withNode`, through which every `$with` reaches the setters of a node's kind (`setterOf`): a `switch` over the kind ids that have setters. A kind no builder writes is refused.

Beside it the module exports `setterTakes(kind, setter)`, a `switch` over the same kind ids that answers 1 for a setter of one value and `undefined` otherwise. A kind's own setters are read by `oneValueSetters`; a setter that writes through a group takes what the group's setter takes, so the count has one source. A group with no record builder fails generation. Only an engine under `verifyStructure: 'runtime'` asks it, so no setter contains a check.

### `packages/codegen/src/emitters/factories.ts::sharedNames`

The constants the builder modules share, as import specifiers: the leaf and slot patterns, the delimiter specs and the reserved-word sets. They are declared once, in `data.ts`, so each pattern is one literal in the package. `records.ts` imports the ones it uses; `objects.ts` imports them all and exports them on, since the coercing builders and the wrappers read them from the builder namespace.

### `packages/codegen/src/emitters/built-from-text.ts::builtFromText`

The kinds a builder can make from text, each with the form its text takes. This is the one place the fact is decided; the loose builders' slot functions (`SlotFunctions`), the leaves a view function shows (`viewedKinds`) and the grammar's `jsonFacts.leaves` all read it. A layout kind (`layoutTokenKindsOf`) is not built from text: its bytes come from the render options, so it is left out and the loose text table never matches a layout text.

- `fixed`: a visible keyword or punctuation leaf (`isBuilderTextLeaf`), whose one spelling is its text; a slot holds it as a kind id.
- `affixed`: a token whose text differs from its content by a required fixed member (`isAffixedLeaf`); its text input is the content.
- `interior`: a token with named interior slots (`interiorOf`), whose text is split into those slots.
- `stored`: a pattern leaf whose node stores its text as `$text` (`storedTextKinds`).
- `alias`: an alias envelope of a pattern leaf, built from the leaf's text.

Only kinds the factory emitter emits are listed (`classifyFactoryEmission`). A kind there is no factory for cannot be built from anything, and a parse never yields it: the grammars' scanner tokens and error sentinels, such as rust `string_close` and `_error_sentinel` and typescript `_ternary_qmark` and `__error_recovery`, are pattern leaves with a kind id and no corpus instance. A pattern leaf with a factory but no text pattern is skipped when no slot references it, and is an error otherwise.

`fixed` and `stored` kinds have no slots, so text is their only input. The other forms also take the kind's config, which is why a tagged config of such a kind may hold a text or slots (`TaggedResult`, `textOrConfig`).

### `packages/codegen/src/emitters/built-from-text.ts::storedTextKinds`

The `stored` kinds of `builtFromText`: the pattern leaves whose nodes hold their text. `viewedKinds` has them shown as leaves, and their kind ids are the grammar's `jsonFacts.leaves`, so the nodes with a `$text` member and the nodes whose JSON carries `$text` are the same set.

### `packages/codegen/src/emitters/built-from-text.ts::BuiltFromText`

The text-built kinds of one grammar, each classified into the form its builder takes: `fixed` (a keyword or punctuation leaf), `affixed` (a leaf with a prefix or suffix), `interior` (a node whose content is an interior region), `stored` (a leaf whose text is stored and matched by a pattern), and `alias` (an alias envelope over a leaf). `builtFromText` produces the list from the node map. The JSON facts record the text-built kinds as one fact, so the reviver can tell which kinds it builds from text.

### `packages/codegen/src/emitters/factories.ts::ElementConfigFact`

A list element's config fact: the element kind and its config surface.

### `packages/codegen/src/emitters/factories.ts::EmitFactoriesConfig`

The options the factory emitter takes.

### `packages/codegen/src/emitters/factories.ts::GroupSeatKey`

The key a group seat takes, by which a flattened key is named.

### `packages/codegen/src/emitters/factories.ts::ListViewPlan`

How a list's view is planned: its owner and its element view.

### `packages/codegen/src/emitters/factories.ts::SeatPlan`

The plan for a node's seats: its view, its list slots, its elements slots and its groups, each group with what its keys give the group's builder while the node holds no such group (`given`, from `absentGroupValue`).

### `packages/codegen/src/emitters/factories.ts::SlotStorageCoercion`

How a slot's stored value is coerced to its factory argument.

### `packages/codegen/src/emitters/node-model.ts::EmitNodeModelConfig`

The options the node-model emitter takes.

### `packages/codegen/src/emitters/render-module.ts::RenderModuleBundle`

The bundle the render-module emitter produces.

### `packages/codegen/src/emitters/render-module.ts::RenderModuleEmitter`

The render-module emitter, which produces the render module for a grammar.

### `packages/codegen/src/emitters/render-module.ts::RenderModuleEmitterConfig`

The options the render-module emitter takes, extending the render options.

### `packages/codegen/src/emitters/render-module.ts::VERBATIM_FIELD`

The Rust field that holds the text of an opaque token, a token its kind's interior doesn't read, in the object form of a kind with an interior. It is no slot: the derive gives it a role of its own (`#[verbatim]`), and a record has no cell for it, since the token's side record holds the text.

### `packages/codegen/src/emitters/render-module.ts::fixedTextSeam`

The render seam a fixed text writes. An indent or dedent depth text gives the kinds its depth break breaks at; a whitespace-only text gives the layout kinds it names; any other text gives `undefined` and is written as text.

### `packages/codegen/src/emitters/render-module.ts::edgeTokenId`

The stamped grammar id of the fixed token a kind's body spells `text` at an edge, looked up among that kind's own `layoutTokens` at generation. No id, or two ids for one text, fails generation naming the kind, so nothing resolves a token by text at run time.

### `packages/codegen/src/emitters/render-module.ts::bodyFactsArg`

The `order` and `edges` arguments of a struct's `#[node(…)]`, from its render body. A text leaf, a token with an interior and an envelope get none: the parser gives the first two no children, and an envelope's shape is its list's. An edge part with kinds prints them as the slice the arm's own test reads (`gatedKindIds`). A slot with a place that the body never writes follows the written ones in `order`, so the macro's check that every cell and flag is listed holds.

### `packages/codegen/src/emitters/render-module.ts::numberedSlotsOf`

A kind's native node slots in number order, the list `nodeSlotNumbers` numbers (`structSlotsOf`): its named and unnamed slots in model order, then the named slots of a hidden helper that an unnamed single slot stands for, each forced optional. A node that is not compound has none. Codegen's family coverage check (`overlays/portable/covered.ts::familyCoverageOf`) fills a kind's tested slots from it, so the slot a case holds under a number is the one a plan names by it.

### `packages/codegen/src/emitters/render-module.ts::StructSlot`

A slot of a kind's native node struct: the model slot, the node that owns it (the kind itself, or the hidden helper its slot comes from), and whether the struct holds it optional although its model slot may be required, as it does a helper's slot.

### `packages/codegen/src/emitters/render-module.ts::anyNodeUnitsOf`

`AnyNode`'s unit variants: one per fixed-literal kind, then one per fixed-text
alias, named by the alias and claiming its kind id alone. An alias variant
renders and prepares as its storage's literal does (`FixedAlias.storageKind`),
and answers `kind_in` with its own id. Every other enum names a fixed-text
alias's node through its storage's literal (`fixedLiteralOf`); a supertype's
conversion into `AnyNode` takes the unit that claims every id its variant
claims.

### `packages/codegen/src/emitters/render-module.ts::DECIDED_STAMP`

The `#[node(…)]` argument naming the function a native node stamps a kind with from its grammar and display ids: each grammar's `kind_ids.rs` `decided_kind` (`kind-id-rust.ts::decidedKindOf`). A choice picks its variant by it, and a struct that carries it admits only a node that stamps as the struct's kind (`node-projection.ts::nodeArgs`).

### `packages/codegen/src/emitters/shared.ts::forwardedOptionsTarget`

The target a forwarding builder takes its options from: the immediate target of a kind whose factory forwards its arguments, when the target has registered slots and is neither a list nor a spread kind. The strict surface and the loose coercer both read it, so the options a forwarder admits are the target's options, passed on as received.

### `packages/codegen/src/emitters/shared.ts::KindEnumTextEntry`

One entry of a kind enum's text table: a kind and its text.

### `packages/codegen/src/emitters/shared.ts::ScalarLeafKinds`

The kinds that are scalar leaves.

### `packages/codegen/src/emitters/is.ts::EmitIsConfig`

The options the is-guard emitter takes.

### `packages/codegen/src/emitters/kind-discriminant.ts::kindEnumEntryOf`

The `TSKindId` row of a catalog row a node carries as its stamp (`AssembledNodeBase.kindEntry`): the row with the same id and catalog key, which adds the member name the enum spells it with. An emitter that holds a node reads its kind id this way rather than re-resolving the node's name (`findKindEntry`). A stamp with no member throws, since every catalog row is a member.

### `packages/codegen/src/emitters/kind-discriminant.ts::kindIdRef`

How the generated TypeScript spells a kind's id: `TSKindId.<member>`, or the bare number when the entry is `nameless` (`KindEnumEntry`). Every emitter that writes a kind id writes it through this function, so a copy that gets no generated name (`node-map.ts::isNamelessCopy`) is keyed by its id wherever a table or a type names it.

### `packages/codegen/src/emitters/kind-id-rust.ts::EmitKindIdRustConfig`

The options the Rust kind-id emitter takes.

### `packages/codegen/src/emitters/kind-id-rust.ts::relaxedWordTokenIds`

The catalog ids of the tokens of `relaxedWordTexts`: the keyword tokens `decided_kind` reads as the word. A text with no catalog row is left out.

### `packages/codegen/src/emitters/kind-id-rust.ts::shownFolds`

The parser's fold table with the relaxed keyword tokens added under the word rule's kind id: what each shown kind admits by grammar id. `decided_kind` reads it, and so does an enum kind member's `folded` list, the one native item that takes no stamp.

### `packages/codegen/src/emitters/kind-id-rust.ts::TokenFolds`

A fold table: the raw symbol ids each shown kind id takes.

### `packages/codegen/src/emitters/node-model-read.ts::isWrittenListStorage`

Whether a slot of a written node-model record stores a list: it repeats (`multiple`) and its storage doesn't collapse the repeat into one value (`storageCollapsesMultiplicity`). The record keeps a count's `multiple: true`, the multiplicity of the tree; the factory metadata (`factorySlotMetaOf`) and the bindings' slot model (`slotModelOf`) both take `multiple` from here, so no reader of the record indexes a count or a flag as a list.

### `packages/codegen/src/emitters/node-projection.ts::displayClaimedIds`

The kind ids a display name claims.

### `packages/codegen/src/emitters/node-projection.ts::NodeProjection`

The projection of a node onto its emitted form.

### `packages/codegen/src/emitters/node-projection.ts::ReadFactsCtx::displayIds`

The display ids the facts read.

### `packages/codegen/src/emitters/node-projection.ts::layoutTokenIds`

The distinct grammar ids of a kind's `layoutTokens`, in the order its rule writes them. `nodeArgs` prints each with the raw symbols folded into it (`tokenGroup`).

### `packages/codegen/src/emitters/node-projection.ts::LayoutToken`

A fixed token a kind's own rule writes: the grammar id stamped on its site, and the text its render body spells it with, undefined for a token whose symbol carries no fixed text. The text is what ties a body's token part back to the stamped id, within that one kind (`edgeTokenId`).

### `packages/codegen/src/emitters/node-projection.ts::literalTokenOf`

The parser's anonymous token whose literal text is a slot value's text, or `undefined` for a value that holds no literal. An aliased literal keeps two kinds: the one it shows as (`parseKindId`) and this token, which is the kind a read stores and a query reports for it.

### `packages/codegen/src/emitters/node-projection.ts::listedTokens`

The anonymous tokens a slot's grammar aliases to a visible named kind, emitted as the slot's `listed` stamp. A parsed unit cell holds only the token's kind, so this stamp is what lets navigation report such a unit as named: regex `class_range` holds `-` in `start` and `end`, shown as `class_character`. An alias to a hidden kind is left out, since the parser shows no named node for it.

### `packages/codegen/src/emitters/render-options-rs.ts::EdgeArmRow`

One row of the edge-arm table.

### `packages/codegen/src/emitters/render-options-rs.ts::SitePath`

The path to a render site.

### `packages/codegen/src/compiler/model/node-map.ts::isAuthoredSupertype`

Whether a supertype was authored, not synthesized.

### `packages/codegen/src/emitters/types.ts::EmitTypesConfig`

The options the types emitter takes.

### `packages/codegen/src/emitters/types.ts::FoldNarrowing`

The set of a node map's fold narrowings, as a slot-type derivation consults it (`has`): the members `foldNarrowingsOf` settled, or, while it settles them, the candidate set of the current round. Every derivation of a slot's value type takes it: the storage and read types here, the factories' setter, config and slot-hint types (`fieldElementType`) and the coercers' resolvers. So all of them name a fold position by the same narrowing, and a loose surface built over the storage types cannot admit a value its setters refuse. A derivation reached while the set is being settled (a read type's blank-arm setter) is passed the candidate; asking `foldNarrowingsOf` for the set then throws rather than recursing.

### `packages/codegen/src/emitters/types.ts::foldPositionsOf`

The fold positions among a slot's values: for each fold the values reference, the grammar kinds under it that the slot holds, when every reference to that fold is a kind that narrows it (`FoldNarrowing`); a fold referenced through any kind that does not narrow it is held whole and left out. A separated list's elements name their kinds without resolving them, so a fold an element names is found through the node map (`node-map.ts::nodeOfRef`), as `foldedKindOf` finds its member: rust's use list holds only use paths, and its builder and `$listSlots` hint say so. It is the one derivation of what a fold position holds: `foldPositionTypes` names the kinds for the type emitters, and the structure table checks the same kinds at run time.

### `packages/codegen/src/emitters/types.ts::bareArrayType`

The `BareArray` marker for the kind an array builds at the slot `holder`: the kind's type, and the key of its slot that takes the items. Where the slot holds the kind only in a form that takes fewer items (`from.ts::arrayFormAt`), the items are the form's own: a rust macro's matcher takes matcher tokens in an array and no transcriber's repetition, as it does in a built token tree. Where the kind's own slot holds several kinds and an array builds one of them, the marker is that inner kind's: an array as the alternative of python's `if` takes what the block inside the `else` takes. `prefix` is the namespace the types stand under where the text is written.

### `packages/codegen/src/emitters/types.ts::foldPositionTypes`

`foldPositionsOf` as type text for a module whose type names take `prefix`: each fold's type name, prefixed, maps to the type text of each grammar kind under it the position holds (`foldMemberTypeText`), a `merge` member's internal alias or a folded copy's narrowing written inline. A slot type, a supertype union and the factories' value types replace the fold's name with these, so a position names the narrowing of the grammar kind it holds.

### `packages/codegen/src/emitters/types.ts::foldNarrowingsOf`

The narrowing of each kind under a fold: for a slot-bearing kind folded into a slot-bearing display, by accessor, the read type of each of the display's slots where the kind's own slot, read through the display's accessor, differs from the display's (`narrowedSlotsOf`; a slot the kind lacks reads `undefined`). A node of the fold is always read through the display's accessors, so a slot the display reads through a wrapper reads the wrapper's items whichever kind holds it: two kinds that hold the same wrapper don't narrow that slot. A kind that holds a copy of the wrapper reads the copy's items there (`compiler/model/wrapper-chain.ts::chainHeldBy`), so it narrows the accessor when the copy's items do. A copy that folds whole narrows nothing and is left out. A kind whose reads all equal the display's has none. Where the display takes a list of one item, a kind that needs two is read at the display's minimum (`withoutMinimum`), so how many items it needs is no narrowing: a node of the fold takes its form from its items. The reads count the narrowings themselves (a slot holding a narrowed kind reads its narrowing), so the set is settled to a fixed point: a kind left with no narrowed slot drops out and the rest are read again. It is cached per node map, and a slot type asked for while the set is being settled throws, since that caller must pass the narrowing being settled through. `emitFoldNarrowings` writes a `merge` member's as a type of its own, named under the fold by the claim's final PascalCase segment (`narrowingType`: the fold's `$type` and each narrowed accessor's read); a folded copy's is written inline at each position instead (`foldMemberTypeText`).

### `packages/codegen/src/emitters/types.ts::foldMemberNameOf`

The name of a folded kind built from any name of a node: a folded copy takes its source's name and its kind id, since its own rule is hidden, and every other kind its own name. The generated types name by type (`foldNarrowingNameOf`), the grammar map's arms by kind.

### `packages/codegen/src/emitters/types.ts::foldNarrowingNameOf`

The internal name used to refer to a narrowing in the portable map. A folded copy takes its source's type name and its kind id, as in `Pair$261`. A merge member keeps its grammar type name, as in `ScopedTypeIdentifier`, an internal alias for `QualifiedIdentifier.TypePath`.

### `packages/codegen/src/emitters/types.ts::foldMemberType`

A named narrowing references its public type under the fold's namespace, as in `QualifiedIdentifier.TypePath`. A folded copy reads as an inline object containing its fold's kind id and the accessors it narrows.

### `packages/codegen/src/emitters/types.ts::foldMemberTypeText`

The text of `foldMemberType` with the prefix required by the consuming module. A merge member can refer to itself through its public name. A folded copy is written inline because the fold check excludes recursive copies.

### `packages/codegen/src/emitters/types.ts::narrowingMembers`

The fold's kind discriminant and each narrowed accessor's read type. `emitFoldNarrowings` declares an interface under the display kind's namespace to keep recursive reads tractable. A folded copy uses it inline.

In the types modules it also looks up the fold's `__slotHints__` and `__draftSlots__` (`hinted`), so a draft of a node the parent's type narrows has the fold's properties. The factories write the narrowing only in argument types, where no draft is derived from it, and leave the look-ups out.

### `packages/codegen/src/emitters/types.ts::emitFoldNarrowings`

Declares a named narrowing under its kind, together with its bound and parsed surfaces. The portable map can refer to it through an internal alias under the grammar production's name. A name already used in that namespace stops generation, and so does the kind's own name, which would hide the kind inside it.

### `packages/codegen/src/emitters/types.ts::foldPlaceDiagnostics`

Generation fails when a merge member with narrower reads lacks a name (`fold-place-missing`). A member that reads as the fold does may have one, which names its form and gives no type. Folded copies have no name and read inline.

### `packages/codegen/src/emitters/types.ts::fieldInputHintMembers`

Returns an interface's input-hint members, each present only when some slot has one:
- `__defaultForm__`: the fields the kind's declared default form pins, when it pins several. A loose config gives all of them or none.
- `__inputHints__`: the strict config input, keyed by raw field name.
- `__wrapperHints__`: the wrapper a hoisted slot also admits.
- `__looseHints__`: the loose widening. An option is always here, as an optional entry: the node always holds a value for it, and a loose config may leave it out wherever it stands. The one field a default form pins is here for the same reason.
- `__bareNodes__`: for each slot that holds several kinds, the ids of the nodes it takes besides its own kinds (`bareNodeKindsAt`), or `never`. A slot of one kind has no entry. The type `BareNodesAt` reads it.
- `__placedIds__`: for each slot, the kind ids it takes besides those it stores (`placedIdsAt`, given alone). The type `PlacedIdsAt` reads it.
- `__refusedWords__`: the node's words table, each word slot's key mapped to the interned union of the words it refuses.
- `__foldKeywords__`: on a fold, the keywords only some kinds under it refuse (`foldKeywordEntries`), each text with its kind id.
- `__shadowedTexts__`: the texts each slot refuses by name, its shadowed member texts and the reserved words that build nothing there (`shadowedSlotTexts`).

The words table comes from `wordSiteOf`, the same site map the run-time check reads. Unlike the hints, the three tables are keyed by the slot's key (`propertyName`), the name every surface looks it up by: config key, setter name and loose key alike.

### `packages/codegen/src/emitters/types.ts::emitFoldFacts`

Writes `FoldFacts` in the grammar's internal types module when the grammar has folds: its nodes by kind id, its leaves' scalars, and per fold what text builds at each slot (`foldSlotType`). Every fold builder's return type names it. It is one table for the grammar because a fold's config may hold another fold's config, whose slots are read in turn, and it is internal because no caller names it.

### `packages/codegen/src/emitters/types.ts::foldSlotType`

What text builds at one slot of a fold, as the generated resolver decides it (`compiler/model/bare-text.ts::slotTextKinds`). `texts` maps each keyword or enum member's text to its kind id, and a text a keyword branch claims to that branch's kind. `leaf` is the union of the leaves other text builds and the kinds it goes into as a leaf (`leafArms`), or `never` where other text goes to a compound kind's coercer. A slot that reads through its wrapper is described by the last slot of the chain, the one its accessor returns, and `through` names the accessor of the wrapper by the wrapper's kind id, for a wrapper passed whole (`FoldThrough`). `list` is the kind id of the list an array builds there (`bareArrayKindOf`), stated where the slot reads that list as a node, since only then can the type of an array not say which node was built.

### `packages/codegen/src/emitters/types.ts::readType`

What a slot's accessor returns. A slot read through its wrapper reads what the wrapper holds. Where that is a list beside other nodes, or in a copy that holds only the list, it is the list node and not its items, and nothing where the wrapper is empty.

### `packages/codegen/src/emitters/types.ts::narrowedWrapperTypes`

The wrapper nodes a loose slot takes bare for a kind it holds only as a narrower copy: typescript's arrow function takes a `formal_parameters` without a receiver where it holds a call signature. The widening reads a whole kind's wrapper off that kind's own hints (`WrapperHintsOf`); a narrowing states only what its accessors read, so the slot's loose hint names the wrapper, in the form the copy holds it.

### `packages/codegen/src/emitters/types.ts::leftOutRead`

What a fold's accessor returns for a slot the narrowing copy leaves out: an empty list for a list slot, as the accessor of a list never returns `undefined`, and `undefined` for any other.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundarySide`

Which side of a kind a boundary arm applies to: before or after the kind's own text.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryMark`

A mark on a boundary arm: a site, a flank of a site, or a seam between kinds.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryMark::at`

The mark's form: `site`, `flank` or `seam`.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryMark::site`

The site number a `site` or `flank` mark refers to.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryMark::kinds`

The kinds a `seam` mark is between, as the seam records them.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryArm`

One boundary arm: the state it leads to, the field it is for, and the marks it requires.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryArm::next`

The successor state the arm leads to.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryArm::field`

The field id a child must be tagged with for the arm to apply, when one `next` reaches the edge through more than one slot. An arm with no field takes any child shown as its `next`, so the table places it after the field-scoped arms of that `next`: it is the arm of a fixed token of the template, which the tree tags with no field. A field-scoped arm that places no marks is kept when such an arm follows it, so the child its field tags does not reach the fixed token's marks.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryArm::marks`

The marks that must hold for the arm to apply.

### `packages/codegen/src/emitters/boundary-arms.ts::KindBoundary`

The boundary arms of one kind, before and after its text.

### `packages/codegen/src/emitters/boundary-arms.ts::KindBoundary::kind`

The kind id the boundary belongs to.

### `packages/codegen/src/emitters/boundary-arms.ts::KindBoundary::before`

The arms applied before the kind's text.

### `packages/codegen/src/emitters/boundary-arms.ts::KindBoundary::after`

The arms applied after the kind's text.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryDelimiting`

How a list delimiter may appear: mandatory, optional or none.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryToken`

A token in a boundary: its text and its kind id, when it has one.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryToken::text`

The token's text.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryToken::id`

The token's kind id, or undefined when it has none.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryList`

A list slot's boundary facts: head and tail states, leading and trailing delimiting, and separator tokens.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryList::head`

The head state index of the list, when it has one.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryList::tail`

The tail state index of the list, when it has one.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryList::leading`

Whether a leading delimiter is mandatory, optional or absent.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryList::trailing`

Whether a trailing delimiter is mandatory, optional or absent.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryList::separators`

The separator tokens the list accepts.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryElement`

One element of a slot: its kind, id, hidden flag and text.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryElement::kind`

The element's kind name, when it has one.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryElement::id`

The element's kind id, when it has one.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryElement::hidden`

Whether the element is hidden (not a visible node).

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryElement::text`

The element's literal text, when it is a token.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundarySlot`

A slot's boundary facts: presence, prefix and suffix text, list facts, elements and field indices.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundarySlot::presence`

Whether the slot is required, optional or never present.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundarySlot::prefix`

The text the slot is preceded by.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundarySlot::suffix`

The text the slot is followed by.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundarySlot::list`

The slot's list facts, when the slot is a list.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundarySlot::elements`

The slot's elements.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundarySlot::fields`

The field indices the slot occupies.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryTemplate`

A kind's template as the boundary walk reads it: its body and accessors for seams, optionality and slots.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryTemplate::body`

The template's body node.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryTemplate::ownEdge`

Whether a seam is the template's own edge.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryTemplate::site`

The site number of a seam.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryTemplate::optional`

Whether a slot is optional in the template.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryTemplate::slot`

The slot facts for a named slot.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryMember`

A boundary member: a token with the state indices before and after it.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryMember::before`

The state index before the member, when it has one.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryMember::after`

The state index after the member, when it has one.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryKind`

A kind's id and hidden flag, as the boundary walk reads them.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryInputs::displays`

Each display kind, by name, with the name of the kind it shows: an alias node's kind and its storage node's kind (`node.modelType === 'alias'`, `node.storageNode`), for every alias node that has a kind id. A record of the shown kind is stamped with the display kind where its node shows it, and the writer asks the boundary table by that stamped kind alone, so the display kind needs a row of its own.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryKind::id`

The kind's id, or undefined.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryKind::hidden`

Whether the kind is hidden.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryInputs`

The inputs the boundary walk needs: templates, members, each display kind with the kind it shows, kind lookup, token ids and concrete-kind expansion.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryInputs::templates`

The templates, by kind name.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryInputs::members`

The members, by kind name.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryInputs::kindOf`

Looks up a kind's id and hidden flag by name.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryInputs::tokenIdOf`

The id of a token by its text, or undefined.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryInputs::concrete`

Expands kind names to the concrete kinds they cover.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryDrop`

Why a boundary arm was dropped: ambiguous, unmodeled or unknown.

### `packages/codegen/src/emitters/boundary-arms.ts::DroppedBoundaryArm`

A boundary arm the walk dropped, with its reason and the variants it covered.

### `packages/codegen/src/emitters/boundary-arms.ts::DroppedBoundaryArm::kind`

The kind name whose arm was dropped.

### `packages/codegen/src/emitters/boundary-arms.ts::DroppedBoundaryArm::side`

The side (before or after) of the dropped arm.

### `packages/codegen/src/emitters/boundary-arms.ts::DroppedBoundaryArm::drop`

The reason the arm was dropped.

### `packages/codegen/src/emitters/boundary-arms.ts::DroppedBoundaryArm::next`

The successor state of the dropped arm, when it has one.

### `packages/codegen/src/emitters/boundary-arms.ts::DroppedBoundaryArm::variants`

The variant names the arm covered.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryTable`

The boundary table: one row per kind, and the arms that were dropped.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryTable::rows`

One row per kind.

### `packages/codegen/src/emitters/boundary-arms.ts::BoundaryTable::dropped`

The dropped arms, with their reasons.

### `packages/codegen/src/emitters/boundary-arms.ts::boundaryTableOf`

Builds the boundary table from the inputs, recording each dropped arm. A display kind (`BoundaryInputs::displays`) whose own row places no arm on a side takes the arms the kind it shows places there; a side its own row places some keeps them. The rows come out ordered by kind id. Why: the writer reads a record's boundary arms by its stamped kind alone (`spacing.rs::boundary_marks`), one lookup an edge; a display kind with no arms of its own would place nothing where the kind it shows places arms, so the table gives it that kind's, and the codegen census (`boundary-row-census.test.ts`) refuses a stamped kind that lacks a side its shown kind has.

### `packages/codegen/src/emitters/boundary-arms.ts::memberMarks`

The site mark an enum member's own arm places on one side, none where the member has no site there. The enum's row uses it for each member. A holder of a visible enum uses it too, joined after its marks for the enum: an arena record's chain reaches the member from the holder with no level for the enum, because the cell stores only the member, so the holder's arm for the member places what the two levels placed. A member spelled in two tokens, such as `unique symbol`, is shown under the member's own kind on its last token, so it takes its own site on both sides.

### `packages/codegen/src/emitters/factories.ts::splicedEnvelopeAdmission`

The admission expression for a spliced envelope slot: `admitSplicedEnvelope<stored type>(value, [envelope kind id, content key, envelope name], '<Kind>.<property>')`, which takes a value that is the envelope as the envelope's content. The envelope is the one the slot shows (`splicedDisplayOf`): a copy folded into its source envelope is admitted under the source's kind id and name. `admitSplicedEnvelope` returns its type argument, and the argument is the slot's stored type (`storedSlotType`), so the admitted value keeps the type its storage expression gave it, and a list slot's value reaches `storeList` as a list. A slot with no envelope returns the value expression as given. The builders and the setters print it (`admittedSlotInput`).

### `packages/codegen/src/emitters/factories.ts::splicedEnvelopeTypeExpression`

The type expression a spliced envelope slot takes, `Admit<…>` of its envelope, or undefined when it has no envelope. `splicedEnvelopeType` is its printed form.

### `packages/codegen/src/emitters/factories.ts::splicedEnvelopeType`

The type a spliced envelope slot takes, `Admit<…>` of its envelope, or undefined when it has no envelope. A copy folded into its source envelope has no type of its own, so it is admitted as its source narrowed by the copy (`types.ts::foldMemberTypeText`).

### `packages/codegen/src/emitters/factories.ts::widenSlotInputsType`

Widens a type expression so each slot admits its numeric spellings and its spliced envelope, with a repeated slot widened by its elements. The type is returned whole when no slot widens.

### `packages/codegen/src/emitters/factories.ts::widenSlotInputs`

Widens a slot's input type text to admit its spliced envelope, where the slot has one; the printed form of `widenSlotInputsType`.

### `packages/codegen/src/emitters/factories.ts::ParamFactorySurface`

The factory surface of a construction that takes one parameter: it has a param and no nullary flag. Its counterpart is NullaryFactorySurface; FactorySurface is the union of the two.

### `packages/codegen/src/emitters/factories.ts::NullaryFactorySurface`

The factory surface of a construction that takes no parameter: nullary is true, and there is no param, no spread facts and no leading options. FactorySurface is ParamFactorySurface or this.

### `packages/codegen/src/emitters/interior.ts::numericSlotInputs`

The numeric slots of a node, each with its input type.

### `packages/codegen/src/emitters/node-members.ts::TriviaPositions`

Where a node's trivia may sit: inside the node or outside it.

### `packages/codegen/src/emitters/node-members.ts::TriviaPositions::inner`

Whether trivia sits inside the node.

### `packages/codegen/src/emitters/node-members.ts::triviaPositionsOf`

The trivia positions of a kind, or undefined.

### `packages/codegen/src/emitters/node-members.ts::StoredAccessor::slot`

The slot a stored accessor reads.

### `packages/codegen/src/emitters/render-options-rs.ts::DelimiterSite::kindId`

The kind id of the delimiter site, when it has one.

### `packages/codegen/src/emitters/render-options-rs.ts::ownTextIdsOf`

The ids `KIND_OWN_TEXT` goes on: every id the read admits a kind holding its own text by (`isOwnText`, `admittedIdsOf`), over every kind of the model. A kind with no node struct of its own, such as an anonymous token, is flagged too and changes nothing, since it has no children to enter. An id the read also admits a kind the walk enters by halts with `own-text-id-shared`: one bit per id could not say whether to enter a node of it.

### `packages/codegen/src/emitters/render-options-rs.ts::rootFlanksOf`

The sides on which the grammar root meets its neighbours tight (its entry in `tightSides`): on those sides its edges are flanks only, written at a render's start or end and nothing where a node of the root kind sits inside another node, since a space there would change the parse. It is the plan's `rootFlanks`, which `kindEdgeWriterOf` reads for the root's own edges; no other kind's tight sides reach it.

### `packages/codegen/src/emitters/ir.ts::builderNamespaceOf`

The namespace reference the IR module exposes for a node map, given how each member is referenced, and the group namespaces it holds. A group entry's type is named through the overlay (`groupTypeOf`); its value stays spelled in `builderNamespace`.

A root that is a namespace of the module's own (a family with routes, or a group) is wrapped in `namedRoot` with its kind, since a refusal at a route names the kind first and the value's own mark, if it has one, may be another kind's: a choice copies the mark of the form it builds by default.

### `packages/codegen/src/emitters/ir.ts::BuilderNamespace`

The result of `builderNamespaceOf`.

### `packages/codegen/src/emitters/ir.ts::BuilderNamespace::ref`

The reference to the whole namespace.

### `packages/codegen/src/emitters/ir.ts::BuilderNamespace::groups`

The members reference of each group namespace, by group key; the `Groups` interface is emitted from their types.

### `packages/codegen/src/emitters/ir.ts::irEntryModule`

The IR entry module of one builder surface as a types-module input: the namespace function and its interface imported, the surface's builder module imported as a namespace, and the exported `ir` constant with the comment saying which builders it takes. When a declaration of the namespace reads the surface parameter (`asksSurface`), the call passes whether this is the loose surface; otherwise `builderNamespace` takes the builders alone.

### `packages/codegen/src/emitters/ir.ts::irModulePath`

The path of the IR module for a builder surface.

### `packages/codegen/src/emitters/overlays/builder-namespace.ts::BuilderNamespaceFiles`

The generated builder namespace and builder modules of one grammar: the emit inputs they are written from and the row each entry takes.

### `packages/codegen/src/emitters/overlays/builder-namespace.ts::OverlayModulePath`

The overlay modules written as emit inputs: the routes, the groups, the builder namespace, the loose and strict builder modules and the two `ir` entry files. The seated builder bodies of the loose and strict modules stay one named text field.

### `packages/codegen/src/emitters/overlays/builder-namespace.ts::BuilderNamespaceFiles::modules`

The overlay modules as emit inputs, by path. Their imports are derived from what their declarations and combinator text name; the combinator bodies are one named text field.

### `packages/codegen/src/emitters/overlays/builder-namespace.ts::BuilderNamespaceFiles::entryRows`

The row each entry is emitted as, by entry name.

### `packages/codegen/src/emitters/overlays/builder-namespace.ts::builderNamespaceFiles`

Builds the builder namespace and both builder modules for a node map and its tight join seams (`InnerSideCtx`, which the seated parents' empty forms read), given the polymorph wires.

### `packages/codegen/src/emitters/overlays/module.ts::BUILDER_SURFACES`

The builder surfaces an engine can load: `loose` and `strict`.

### `packages/codegen/src/emitters/overlays/module.ts::BuilderSurface`

One of the builder surfaces, `loose` or `strict`.

### `packages/codegen/src/emitters/overlays/module.ts::BUILDER_MODES`

The builder modules, one per builder surface, in emit order.

### `packages/codegen/src/emitters/overlays/module.ts::OVERLAY_NAMESPACE`

The name `factories/overlays/ir.ts` imports the group module under; the types it spells are written `Overlay.Routes<Builders>` and `Overlay.Group<Builders, K>`.

### `packages/codegen/src/emitters/overlays/module.ts::GROUP_TYPE`

The name of the emitted type that picks one group namespace by key, `Group<Builders, K>`.

### `packages/codegen/src/emitters/overlays/module.ts::GROUPS_TYPE`

The name of the emitted interface that holds every group namespace, `Groups<Builders>`.

### `packages/codegen/src/emitters/overlays/module.ts::groupTypeOf`

The type expression of a group namespace entry, `Overlay.Group<Builders, key>`.

### `packages/codegen/src/emitters/overlays/module.ts::irModuleOf`

The IR module source file for a builder surface.

### `packages/codegen/src/emitters/overlays/module.ts::Ref`

A reference to a value in a generated module: its value and type as expressions, and its local name or members.

### `packages/codegen/src/emitters/overlays/module.ts::Ref::value`

The value of the reference, as a value expression.

### `packages/codegen/src/emitters/overlays/module.ts::Ref::type`

The type of the reference, as a type expression.

### `packages/codegen/src/emitters/overlays/module.ts::Ref::usesBuilders`

Whether the type expression names the `Builders` parameter. Set where the reference is made and carried up through members and spreads, so an emitted interface can tell whether its own parameter is used without reading the type back. A path reference, resolved only after every chunk is declared, is marked as naming it: it spells a `Routes<Table>` lookup unless a member answers it, and it reaches no group namespace.

### `packages/codegen/src/emitters/overlays/module.ts::Ref::refs`

The names of the wiring locals the value refers to, set where the value is decided and carried up through members, spreads and the callable, each once. A module reference and a builder-module entry name none. Reachability over the generated wiring follows these names, so no emitted text is scanned for identifiers.

### `packages/codegen/src/emitters/overlays/module.ts::Ref::local`

The local binding name, when the reference is a local.

### `packages/codegen/src/emitters/overlays/module.ts::Ref::members`

The members the reference carries, by key.

### `packages/codegen/src/emitters/overlays/module.ts::Ref::spreads`

The spread references the reference includes.

### `packages/codegen/src/emitters/overlays/module.ts::Member`

A member of an object literal: a keyed reference, or a spread.

### `packages/codegen/src/emitters/overlays/module.ts::Member::key`

The key of a keyed member.

### `packages/codegen/src/emitters/overlays/module.ts::Member::ref`

The reference a keyed member holds.

### `packages/codegen/src/emitters/overlays/module.ts::Member::spread`

The reference a spread member spreads.

### `packages/codegen/src/emitters/overlays/module.ts::BUILDERS_PARAM`

The name of the builder module parameter in generated code (`$builders`).

### `packages/codegen/src/emitters/overlays/module.ts::BUILDERS_TYPE`

The name of the builder module type parameter in generated code (`Builders`).

### `packages/codegen/src/emitters/overlays/module.ts::LOOSE_PARAM`

The parameter of the generated `builderNamespace` that says whether the builders it was given take loose input. It is declared only where a form uses it.

### `packages/codegen/src/emitters/overlays/module.ts::BUILDERS_ACCESS`

The name of the helper that reads one builder off the module in generated code (`$at`).

### `packages/codegen/src/emitters/overlays/module.ts::ROUTES_TYPE`

The name of the routes type in generated code (`Routes`).

### `packages/codegen/src/emitters/overlays/module.ts::IR_TYPE`

The name of the IR type in generated code (`Ir`).

### `packages/codegen/src/emitters/overlays/module.ts::ANY_BUILDERS_TYPE`

The name of the type that is any builder module (`AnyBuilders`).

### `packages/codegen/src/emitters/overlays/module.ts::keyedRef`

A reference to the builder module entry for a key.

### `packages/codegen/src/emitters/overlays/module.ts::moduleRef`

A reference to a named export of a module namespace.

### `packages/codegen/src/emitters/overlays/module.ts::routesType`

The routes type for a path of steps.

### `packages/codegen/src/emitters/overlays/module.ts::localRef`

A reference to a local binding by name.

### `packages/codegen/src/emitters/overlays/module.ts::memberAt`

The reference reached by following steps through a locals map, or undefined when a step is missing.

### `packages/codegen/src/emitters/overlays/module.ts::refsOf`

The names of several lists of references together, each once, in the order first met.

### `packages/codegen/src/emitters/overlays/module.ts::objectOf`

An object literal reference with the given members.

### `packages/codegen/src/emitters/overlays/module.ts::withMembers`

A callable reference with the given members attached. `owned` says that the callable is the entry's own function, which can carry the members itself; a shared one is wrapped first (`delegate`). `isOtherForm`, for a choice with a default form, is the code that recognizes the kind id of the choice's other forms (`kindTestValue`), and the wrapper is then `choiceBuilder`.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::builderKeyOf`

The builder module key a node's builder is stored under.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::keyedRefOf`

A reference to a node's builder in the builder module.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::Decl`

A generated declaration: its name, type and value, and the names its value refers to.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::Decl::name`

The declared name.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::Decl::type`

The declared type expression.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::Decl::value`

The declaration's value reference.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::Decl::refs`

The names of the wiring locals the declaration's value refers to.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::ERASED_HELPERS`

Helper names erased from the generated output.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::WiringChunk`

One chunk of polymorph wiring: a name, its declarations, the combinators it uses and the kinds it seats.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::WiringChunk::name`

The chunk's name.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::WiringChunk::decls`

The declarations the chunk emits.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::WiringChunk::combinators`

The combinator names the chunk uses.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::WiringChunk::seated`

The seated kinds the chunk covers.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::WiringChunk::seatedRefs`

The names each seated declaration refers to, by builder surface: the seated locals of the kinds it seats and the wiring locals of its parent.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::PolymorphsOverlay::chunks`

The wiring chunks the overlay emits.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::SMTREE_TYPES`

The `@semmetree/types` names a wiring module may import, each imported only when the module's declarations or combinator text name it.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::declOf`

A declaration of a name bound to a reference.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::seatedDeclarationOf`

The printer of a kind's `$seated` table entry, for the strict or the loose surface: a `Seat` over the surface's row and the builder's return, carrying the numeric refusal the surface applies (`numericSeatRefusal`). Both `composeSeats` and `composeBranch` declare their entries through it, so every seated parent with a numeric slot refuses the literals its builder refuses, and one without prints the seat it always did.

A fold over a list (`foldItemsNodeOf`) is declared as a function type of its own, with the return `foldItemsBuiltType` gives. `Seat` has one return for every call, so it would hide what the builder underneath says about its items, and a slot that holds one item would refuse a list built from one. The combinator then returns the declared type (`DECLARED_RETURN`), since its own `ReturnType` of the parent is the widest one.

### `packages/codegen/src/emitters/shared.ts::SeatGeneric`

The generic a seat is spelled with: `Seat`, `ConfigSeat` or `OptionalConfigSeat`.

### `packages/codegen/src/emitters/shared.ts::RefusingParams::seat`

The seat a refusing parameter list is, when it is one (`ParamSeat`): what both its alias (`functionTypeOf`) and its declaration (`declaredOverload`) print from.

### `packages/codegen/src/emitters/shared.ts::Implementation`

A function's plain implementation: its parameters, return type and body, written after its overload declarations (`seatFunction`).

### `packages/codegen/src/emitters/shared.ts::Implementation::params`

The parameter list text.

### `packages/codegen/src/emitters/shared.ts::Implementation::returnType`

The return type text.

### `packages/codegen/src/emitters/shared.ts::Implementation::body`

The body text.

### `packages/codegen/src/emitters/shared.ts::seatDeclaration`

Prints a seat's const declaration: a seated polymorph entry, a combinator's result typed by its seat alias and wrapped in `withEmptyForm` when the kind has an empty form. It is the one place a seat const is written. A coercer is declared by its seat's signatures instead (`seatFunction`).

### `packages/codegen/src/emitters/interior.ts::numberShapes`

The number shapes of a node map, by kind.

### `packages/codegen/src/emitters/interior.ts::numberSlotsSpellValue`

Whether a number kind's slots spell its value. One slot does only when its number shape has the base of the kind's whole text, so the digits before a point, or after a fixed one, are not the number. A float kind with no number slots does only when its whole text can hold a fraction, so a kind that requires an exponent cannot. When this is false the arm's `numeric` is empty: it takes no `$value`, and a read keeps its node.

### `packages/codegen/src/emitters/interior.ts::InteriorTextForm`

How a token kind with one text slot spells a value: its fixed text, with a NUL where the slot sits, and the pattern of the slot.

### `packages/codegen/src/emitters/interior.ts::interiorTextForm`

The text form of a kind whose interior holds the named slot and nothing else besides fixed text. A kind with a flag or a second slot has none, because its value is not spelled by that one slot.

### `packages/codegen/src/emitters/interior.ts::textFormsCollide`

Whether one slot value could be spelled by both forms with different fixed text, so that building it through the wrong form changes what the source means. Two forms with the same fixed text never collide. A pattern with no automaton counts as colliding, since carrying the node is always safe and a guess is not.

### `packages/codegen/src/emitters/interior.ts::RoutedTextForm`

An arm's text form together with the name of the portable slot that routes to it.

### `packages/codegen/src/emitters/interior.ts::collidesWithEarlier`

Whether the arm at this position shares a portable slot with an arm before it and collides with that arm's text form. A build tries arms in table order and takes the first whose pattern admits the value, so only the later arm loses its values, and its read carries the parsed node. Only forms of the same part collide (`RoutedTextForm::part`): go's rune escapes and rust's character escapes read their text as a `literal.string.escape` part and their plain arms as text, so `'\n'` reads as the escape `n` and never rebuilds as the plain `'n'`.

### `packages/codegen/src/emitters/interior.ts::InteriorTextForm::fixed`

The kind's fixed text in order, with a NUL at the slot.

### `packages/codegen/src/emitters/interior.ts::InteriorTextForm::pattern`

The pattern of the slot's text, or the alternatives of its enum values.

### `packages/codegen/src/emitters/interior.ts::RoutedTextForm::name`

The portable slot the arm routes to this form.

### `packages/codegen/src/emitters/interior.ts::RoutedTextForm::form`

The arm's text form.

### `packages/codegen/src/emitters/interior.ts::bareNumberShape`

The number shape of the bare value a kind's loose entry takes as its whole text: the shape of its interior when the kind is a lexed leaf that takes a bare string, otherwise that of its sole numeric slot, `undefined` when it takes none. `numericInputRefusal` (the coercer's own refusal) and `numericSeatRefusal` (a seat's) both read it, so a bare number is judged one way wherever it is refused.

### `packages/codegen/src/emitters/interior.ts::RoutedTextForm::part`

The part the arm's text seat reads as, if any. Text forms of one slot collide only when their parts are the same, since a part seat and a plain text seat never take the same value.

### `packages/codegen/src/emitters/interior.ts::affixedInterior`

An own-text leaf's affixes, for the reader that reads its one slot by them: its interior must be its open text, the slot, then its close text. Adjacent literals of the interior are joined first, so an affix the rule spells as several literals (go's rune escape writes `'` and then `\`) is still that affix. Any other interior fails with `own-text-interior-not-affixed`.

### `packages/codegen/src/emitters/interior.ts::groupedTextGuard`

The whole-token pattern of a lexed kind that has an optional group of several slots, with the name of the one generated constant that holds it. The builder's check and the reading of a text into parts both use that constant. Other kinds give nothing.

### `packages/codegen/src/emitters/interior.ts::storedTextExpression`

The template literal that writes a lexed kind's text from its stored parts, in the order of its interior: fixed text as it is, a flag as its text when set, and an absent part as nothing.

### `packages/codegen/src/compiler/model/interior.ts::isOwnText`

Whether a kind's node is one token, its own text, whether built or read: a text leaf (`isTextLeaf`) or an interior kind (`interiorOf`), the two the node struct's stamp writes as `text` and `interior` (`nodeArgs`). The kind flag table's `KIND_OWN_TEXT` comes from it (`ownTextIdsOf`), so a query walk returns such a node but does not enter what the parser nests inside it.

### `packages/codegen/src/types/diagnostics.ts::PickDiagnosticCode`

The codes a pick diagnostic can carry, read from `PICK_DIAGNOSTIC_CODES`.

### `packages/codegen/src/types/diagnostics.ts::PICK_DIAGNOSTIC_CODES`

Every code the portable build table raises, as a value, so the stale check of `expectDiagnostics` can tell the table's codes from the compiler's: the surface judges an entry of any other code once a compile's records are known, and `generate.ts::generate` judges an entry of one of these once the table's records are known (`staleExpectEntries`). `PickDiagnosticCode` is read from it.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PickDiagnostic`

A diagnostic from choosing a build arm for a path.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PickDiagnostic::code`

The diagnostic code.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PickDiagnostic::path`

The path the diagnostic is about.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PickDiagnostic::kinds`

The kinds the diagnostic names.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PickDiagnostic::holder`

The holder the diagnostic names, when it has one.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PickDiagnostic::slot`

The slot the diagnostic names, when it has one.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PickDiagnostic::arms`

The number of arms the diagnostic counts, when it counts them.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildInput`

What the portable build reads: routes, the slot model, the node map, the kind entries, and the flag plans.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildInput::routes`

The grammar's routes.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildInput::model`

The slot model.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildInput::nodeMap`

The node map.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildInput::kindEntries`

The kind-enum entries.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildInput::modifierPlans`

The query plans for each flag path, by holder kind.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildInput::unreadTokens`

The keywords no claim accounts for (`routes.ts::unreadTokens`), stamped on the arms they belong to.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildInput::declares`

Whether the vocabulary declares a slot on a path. The table emitter asks it for the `split` count that a list slot needs when two of its routes reach places that hold one kind.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildOutput`

The portable build table and the diagnostics raised while building it.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildOutput::table`

The build table.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildOutput::diagnostics`

The diagnostics raised while building the table.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildOutput::claims`

By kind id, the kind's readable claims (`SlotClaim`), as the grammar's own rows hold them.

### `packages/codegen/src/emitters/overlays/portable/build.ts::portableBuildTable`

Builds the portable build table and its diagnostics from the build input. A route with `reads` stamps each of its seats' outer containers with the container's kind (`PortableContainer.kind`), which `readsWhole` tests. A list route's `minimum` is two where its grammar rule needs two items, and where the claim's own tests say the slot holds other than one node (`Guaranteed.many`): python's comparison chain, whose claim takes two comparators side by side, since a comparison with one reads as its operator's path. A slot that stores a count routes as one value, never a list, and its seat is a count seat (`PortableSeat.count`). A text goes to a slot's one leaf that is no variant; where every leaf is a variant, to the one the grammar declares the default (rust's `comment.line` builds its text through `lineCommentRegular`). A presence slot is built by a flag, or as an item of a list that claims it (`PortableSeat::presence`), so a route that seats one as a slot of one value raises `portable-presence-unflagged`, naming the slot's holder and the slot. A preset that takes no step, which a claim testing the claimed node's own text or kind makes, raises `portable-preset-stepless`, naming the path and the kind: a read tests a preset at the slot its last step names and a build sets it there, so a preset with no step can be neither read nor built.

A claim's child kind becomes an arm's preset only where its grammar slot admits that kind in the bound node model. A receiver claim written against the source parser (typescript's `(required_parameter pattern: (this))`, rust's `(parameter name: (self))`) names a slot the bound parser splits off into `receiver_parameter_declaration`, so the plain parameter builds no receiver arm: it would build a tree its own parser can't produce. For the same reason, an arm whose read entry names its literal claim's split (`ReadEntry.splitCopy`) gives way to the split's arm on the same path, since the parser reads the claim's text only as the split. Where the split has no arm on the path, the arm stays.

A route that reaches through a node another route of the arm fills whole needs no route of its own for that node's other slots when the whole route takes one value and reads the node's kind: the whole route fills them, and the deep route `requires` it. Two routes landing on one key take separate forms, unless the shorter stops at a key the longer goes on through by one builder (a `merge` mount's, or that of the child itself where the key holds no list) and every seat of the shorter takes only kinds that builder builds, with no leaf, text, token or container: its value then builds through the same builder into the same holder. Two routes with the same steps share a form where each holds a list there (`holdsList`), whose items they divide; in a place that holds one node each takes a form of its own: java's arm of a switch expression fills its `body` from `body` or, for a `throw`, from `statements`. A claim's child test at a slot is told by the one route that fills the slot whole, whatever routes go on through that slot's `merge` mount, so it adds no preset there. Java's member call takes `function`, `arguments` and `typeArguments` in one form, `typeArguments` only beside `function`; python's docstring, whose filler is a list, and rust's impl, whose routes through `traitClause` go by a keyed mount, keep their forms.

An arm whose kind spells a member as one word (`bindings/routes.ts::spelledMemberText`) states that member and tests it, `{ spelled, value }`, and is tried before the arms that spell none: java's `qualified_super` builds from an `expression.member` whose `property` is `'super'`, and any other `property` falls through to `field_access`. Such an arm is told apart by that test, so it never competes for the path's root build below. Arms that spell the same member with different words are told apart by the word.

Arms that each hold exactly one slot no other arm of the group holds, that slot a list, are told apart by that list being given: each arm's presence test requires its own list, and an empty list given counts as given. Rust's construction pattern builds `S {}` from `{ type, fields: [] }` and `S()` from `{ type, arguments: [] }`, the read giving each its empty list, and builds at the root; a structure that gives neither list or both is refused.

Where the kinds of a path hold different slots, the ones that hold the same slots are one group, and the group needs only what every one of its kinds needs, so a kind that may leave a slot out is not made to need it by another that may not. Kinds that hold one slot with different kinds in it are told apart by those kinds, and a kind that lacks the slot is a part of its own beside them: python's dotted name, `a` or `a.b`, stands beside a copy that needs its qualifier and one that has none.

Of arms that meet in one place, a holder slot that takes them all or the root where none has a holder, and that no other test parts, the one that needs more slots and builds no slot the others don't build is tried first, tested by the slots it needs: a structure that gives them all is that form's, and any other falls through to the wider one. Arms that never stand in one place are left to their places, so the arm that covers the others still builds standing alone (typescript's type parameter against the `infer` form of a conditional type).

A list whose container may be written empty is not needed by its arm: the read gives an empty list for it, and the build writes the empty container. Beside an arm of the same path that has no such slot, giving the list is what tells the arms apart, so there the arm needs it. The list may stand any number of containers down, as long as the first is always there: typescript's `export {} from "m"` holds its `names` in a specifier list its clause may leave out, and `export * from "m"` has no `names`. A container the grammar may leave out counts as always there where the arm's claim says it stands: C#'s `x is ()` and `x is {}` are one kind, and `arguments: []` is what makes the first. Its list is needed only when nothing else the other arm needs tells the two apart; a list both arms hold does not, since either may read it empty.

A route that takes one value out of a slot holding a list builds that item where it is given and leaves it out where it isn't, unless the claim's own test says the list holds such an item. A route reads every kind its slot shows but those another route of the claim takes. A kind that is shown for copies goes to the other routes where each copy it is shown for there is one they take, so java's typed parameter list, shown as `formal_parameters`, isn't read a second time as a whole. Where several routes, presets and flags fill one list, each carries the place its kinds have among those the slot names (`PortableSlotStep::order`), and the routes of one portable slot through different holders come in the order the grammar writes them, so a list builds in the grammar's order whichever order the claims are written in: java's `<T> @A int f()` holds its annotations before and after its type parameters.

A slot of one value is not required, though the steps to it are, when every seat of it that takes a kind sits in an optional member of its container and takes a kind that is not a text leaf: the read leaves the slot out where the container holds nothing, and the holder builds the container without it. Go's `struct{}` reads `type.object` with no slot and builds back. A seat of text leaves keeps its slot required, since the read gives the text, an empty string where the member holds nothing: rust's `/*!*/` reads its block doc comment with `$value: ''`.

A path whose arms no pick test tells apart builds each arm at the holder slots that take it alone. Where a holder slot takes several of them, those are decided on their own, and the table keeps them in the order that decision gives, since a build takes the first arm whose tests pass: rust's `macro.token_tree` holds the variants of a matcher's tree and of a transcriber's, and at each holder the parenthesized one, the grammar's default, comes first. An arm states a test once, however many holder slots take it. An arm only one seat takes (one holder kind and slot) is that seat's own form, reached only from its holder. Of the group's arms that more than one seat takes, the one whose built slots include every other's is the path's root build, the arm a structure with no holder builds; when no one arm covers the rest, none of the group builds at the root. An arm outside the group still does: rust's `clause.case.match` tells its block-ended arm by the body's kind, so that one builds at the root, while the two forms that end in a comma build in the match block. An arm that alone is taken by several seats covers itself. An arm every seat of which is a slot of the path's own kinds never stands alone, so it is no candidate: python's `elif`, which sits only in an `if`'s or another `elif`'s alternative, leaves the `if` to build at the root. So typescript's `f<T>` builds at the root as its instantiation expression and the form `typeof f<T>` holds only at the type query's seat, python's bare tuple builds at the root as its expression list, typescript's destructuring declarator builds at the root over the for binding, whose one `name` it also holds, an identifier builds at the root as the word that takes its text over the alias forms that take none, and python's `*x`, whose two forms each sit in several seats and hold the same slot, has no root build. The rule reads which seats take an arm's kind, never how the grammar layer wrote the rule.

A step that holds a list and is followed by another step carries the bindings' anchor (`PortableSlotStep::anchor`). A list route whose first item another route of the arm takes through an anchored step is stamped `anchored` with that route's name (`takesFirstItem`): the other route follows the list route's steps, anchors `first` where the list route ends, and anchors `first` or `only` at every list step after it. The two routes do not conflict, so one owner holds both, and python's `def` builds `doc` and `statements` through one form. An anchored route that takes any other item of a list route, or two routes that each take a list's first item, fail the emitter. Of two routes of one list slot that the arm builds together (one owner holds both), that reach apart (`reachApart`) and that seat a kind in common, the second is stamped `split`, naming the holder's count slot, since no item's kind tells its place; the emitter fails when the path's vocabulary declares no `split` (`PortableBuildInput::declares`), and when more than two routes of the slot hold one kind. Over the finished table it names each kind a route seats that no claim or container reads (`portable-kind-unclaimed`): a branch or envelope kind with no arm, not a container, not a fold or its member, and not read as text, a token or a leaf at that seat, which the route's `reads` does not leave out. The read of such a kind carries the node. A lexed pattern is read by its interior, and the read reasons that carry it opaque count it, not this one. One record per kind lists every route that seats it, read-only routes included, and the grammar floors the kinds it accepts for now in its `expectDiagnostics`.

An arm is known by its grammar kind, also where a fold shows it. So a slot's holders are the kinds a parse produces, and a merge's display is none (`isMergeDisplay`): counted as one, it would hold every one of its kinds' slots at once and leave each pick there undecided. And a supertype's default variant is the grammar kind its subtype holds (`storageKindOfValue`), not the display: two supertypes whose variants are merged with each other's share the displays, and each still defaults to its own.

Where `decide` reaches a group of arms no splitter parts, every one an arm of one fold building the same slots, it drops each arm no holder slot takes when an arm of the group a holder slot takes builds every input it builds, the same way, and decides the rest: the fold's one builder chooses no grammar kind, so a dropped arm would build the same node from the same values and no seat picks it. The kept arm takes it seat by seat: for each of the dropped arm's routes a route with the same steps, and in it, for each seat, one at the same place that reads text the same way (its default leaf, text leaves, pattern, part and tokens), stands at the same list positions, within the same containers and takes every kind the dropped seat takes; it requires no slot the dropped arm doesn't, and its presets, modifiers, template and content are the dropped arm's. So a seat of two text leaves, which seats text by no default leaf, keeps a seat of one beside it, and a seat naming a supertype keeps the seat that names its concrete kinds (a missed drop, not a lost input). The kept arm must also build wherever the dropped arm builds: an arm no holder slot takes builds at the root, so a kept arm that builds only at its own holders (some holder slot of the path doesn't take it) keeps the dropped arm beside it. An arm whose kinds no such arm builds stays, though its group then has no pick test: dropped, its values would have no form. The drop is made only there, after every pick test, so an arm a test tells apart, its slots taking different kinds, stays as the route for its own kinds' values however its group splits. Typescript's union forms, the list and the leading `|`, fold into `or_type_expression`; every type position takes the list form, so the leading-`|` arm goes and the path builds at the root, where two arms no pick test tells apart would leave it none. Arms of one fold that different holders take each stay, as their holders' own forms.

A path builds at the root through an arm every holder slot of the path takes. Where each arm is missing from some slot, it builds through the one whose built slots include every other arm's, in two cases: no pick test tells the arms apart, or every other arm is a fixed word, so any other text is that arm's. Rust's `identifier` is the second: its `super`, `crate` and `self` arms stay with their holders. A kind whose other arms are fixed words or copies shown by its name builds at the root itself, whatever slots a copy lacks: go's `parameter_declaration`, beside the copy without names that a lone result is. The read of such a copy goes by the shown name, so it states the lists the copy lacks as empty; the copy's arm tests them as empty (`{ empty }`), and a structure that fills one takes another form. Arms a modifier tells apart all build at the root, whichever slots take them, since a structure names its arm by stating the modifier or leaving it out: typescript's `x is T` and `asserts x`, though the second nests the first and so each is missing from some slot, and java's `--j` beside `j++`, though the operand of a postfix update takes only the postfix form. So do arms told apart by what a slot they require holds, where the kinds the arms take there don't overlap. Where one arm is taken at every holder slot, an arm its slots tell from each of the others builds at the root beside it, though it is missing from a slot itself: of every two such arms, one requires a slot the other lacks, so a structure names its arm by the slots it gives. Rust's `fn(u8)` builds from a structure with no `trait`, though a type's bound takes the `Fn(u8)` form alone. Where each arm is missing from some slot, arms their slots tell apart keep to their holders, and the path has no root build. The slots an arm is taken at are counted once each, though a list with a last seat of its own lists its slot twice.

Of the variants of one supertype, the grammar's default is tried first, by whether the texts a structure gives fit it. Where a variant beside it takes a kind the default does not take in the same slot, the default is also tested by the kinds it takes there, so a structure with any other kind goes to the variant that takes it: go's `make([]int, n)` has a type among its arguments, which only the allocation form holds.

### `packages/codegen/src/emitters/overlays/portable/build.ts::wrapperSeatsDiffering`

The table's check that a built wrapper has one place. Within each arm, the seats of a slot that reach a wrapper kind leave one chain once the wrapper is dropped; and a wrapper that an arm's kind test admits can hold no kind the test refuses, since neither build looks inside a wrapper. A build takes the first seat that holds a node's kind, so where the first fails it would be choosing, and where the second fails it would take a node the arm refuses bare; each failure is `portable-wrapper-seats-differ`, which stops generation.

### `packages/codegen/src/emitters/overlays/portable/build.ts::unreadListItems`

The first route of an arm, and its step, that leaves some items of a list unread. A step with `kinds` that holds a list takes only the items of those kinds; the read drops the rest. They are read only where another route of the arm reads the holder of that list, or one of its holders, whole (its steps are a prefix of the route's, each taking at least what the route's step takes), or where the routes that reach the same step take, between them, every kind its grammar slot holds (`held`). Python's docstring routes, which take the first statement of a body's block where it is a string, are read whole beside the arm's `body` route, which reads the body. The build table refuses an arm this finds anything in: no grammar has one.

### `packages/codegen/src/emitters/overlays/portable/build.ts::landsTwice`

The first route of an arm, and the landing it shares, where two routes of one slot land on the same grammar slot through the same containers and their kinds overlap. A route's kinds are its `reads`; a route without `reads` reads every kind its grammar slot holds, so it overlaps any other. Routes whose kinds don't overlap may share a landing: typescript's `else` reads a lone `if` through one route of its body and every other statement through another. The build table refuses an arm this finds anything in, as a vocabulary mismatch.

### `packages/codegen/src/emitters/overlays/portable/build.ts::directBuilderUnfilled`

Whether an arm has nothing to pass to a direct builder whose kind requires a slot: no route, preset, flag, number or text value fills it. Such an arm keeps no builder and is seated like a kind without one of its own, so it builds through its holder. A direct builder whose one slot is optional is still called bare.

### `packages/codegen/src/emitters/overlays/portable/build.ts::PortableBuildOutput::textChoices`

The fixed texts of each enum seat the table holds, keyed by holder kind id and slot key, passed on as the emit input's `textChoices`. They stay out of the generated table.

### `packages/codegen/src/emitters/overlays/portable/index.ts::PortableOutputs::pickDiagnostics`

The pick diagnostics the build raised.

### `packages/codegen/src/emitters/shared.ts::blankArmImports`

The runtime helpers a generated module imports for blank arms: `blankArmRead` and `blankArmStored` when any node in the map has a slot with a blank arm, and none otherwise.

### `packages/codegen/src/emitters/shared.ts::blankForRead`

The read expression for a slot value: `blankArmRead(expr)` when the slot has a blank arm, and the expression unchanged otherwise.

### `packages/codegen/src/emitters/shared.ts::typeNamed`

A type named by a module's type names: a plain identifier, or one qualified by the prefix (`T.`) under which a factory module imports them.

### `packages/codegen/src/emitters/shared.ts::namedMemberType`

The public reference to a named member in a union or an exclusion. A narrowing lives under its display kind, even in a module that prefixes imports with `T.`.

### `packages/codegen/src/emitters/shared.ts::narrowedType`

The type expression behind `narrowedTypeText`: a supertype copy narrowed from its source, or nothing for a kind that is no narrowing.

### `packages/codegen/src/emitters/shared.ts::nodeType`

The type expression behind `nodeTypeText`: a narrowed supertype copy, else the kind's type name under the prefix, else the kind as a literal where it has no type name.

### `packages/codegen/src/emitters/shared.ts::FoldMemberType`

`FoldMemberText` for the producers that hold type expressions.

### `packages/codegen/src/emitters/shared.ts::arrayTypeOf`

The array type of a list's elements for its minimum item count: `TwoOrMoreArray` when its rule needs two items, `NonEmptyArray` when it needs one, otherwise a readonly or mutable array of the element, parenthesized when it is a union.

### `packages/codegen/src/emitters/shared.ts::arrayTypeExpression`

The type expression behind `arrayTypeOf`: the same choice by minimum item count and form, over an element that is already a type expression. `arrayTypeOf` is its printer for the producers that hold element text.

### `packages/codegen/src/emitters/shared.ts::finalSeatOf`

The rest and last seats of a slot whose values end in a final value, or undefined when none is final.

### `packages/codegen/src/emitters/shared.ts::slotListTypeOf`

The type of a list slot: an array of the element type, or, when the slot has a final value, a tuple whose leading rest is an array and whose last element is the final value. The array is non-empty (`NonEmptyArray`) when the slot is, and when the caller passes `armRequired` (`factories.ts::armRequiredSlot`): every arm of the kind's choice that holds the slot needs it, so an empty list would leave a build no arm admits. The factory setters (`factories.ts::restSetterType`) and the wrap's rest setters pass the same fact.

### `packages/codegen/src/emitters/shared.ts::slotListType`

The type expression behind `slotListTypeOf`: the same choice between an array and a tuple with a final value, over elements that are already type expressions. A final value whose position takes the repeated kinds too adds a non-empty array of those as an arm of its own (`lastTakesRest`). A list held to one item (`node-map.ts::slotMaximum`) is a tuple of one, or that or an empty one where it may be empty. `slotListTypeOf` is its printer for the producers that hold element text.

### `packages/codegen/src/emitters/shared.ts::lastTakesRest`

Whether a list's final seat takes every kind its repeated elements have, so that a list of those alone is one it takes: a Go block of statements, with or without a label at its end. The two sets are compared by the kinds the slots store.

### `packages/codegen/src/emitters/shared.ts::possiblyEmptyListTypes`

The arms of the type of a list that may be empty: a plain array for a list with no final seat; otherwise its non-empty type (`slotListType`) and the empty case, an array of the repeated kinds where the last position takes them (`lastTakesRest`) and an empty tuple where it doesn't. The storage and accessor types of a list slot (`types.ts`) both read it; the open items of a builder (`openItemsOver`) read it in the `mutable` form.

### `packages/codegen/src/emitters/shared.ts::OpenItems`

What a builder takes for a list that may be empty, in both of its forms: `items` types the spread arguments, `array` the one array of them.

### `packages/codegen/src/emitters/shared.ts::openItemsOver`

The open items of a list slot: the possibly empty list (`possiblyEmptyListTypes`) as its spread arguments and as one array. A list with a final seat is a union of tuples, and its array is `Readonly<…>` of that union and not `ListItems<…>`: TypeScript accepts a wrong order for a union of an empty tuple and tuples intersected with an object type, so `ListItems` would let the final item stand anywhere.

### `packages/codegen/src/emitters/shared.ts::spelledReadExpr`

The expression that reads a spelled slot: a `spelledMember` call over the expression with the slot's spellings, or the bare expression when the slot has no spelled read.

### `packages/codegen/src/emitters/shared.ts::spelledReadImports`

The imports a file needs for spelled reads: `spelledMember` when any slot of the node map has a spelled read, otherwise none.

### `packages/codegen/src/emitters/shared.ts::spelledReadTypeExpression`

The type expression behind `spelledReadType`: the union of the literals a slot's read is spelled as, or nothing for a slot with no spelled read. `spelledReadType` prints it for the producers that hold text.

### `packages/codegen/src/emitters/shared.ts::spelledReadType`

The type text of a spelled slot: its members as a union of string literals, or undefined when the slot has no spelled read.

### `packages/codegen/src/emitters/shared.ts::ListDelimiters`

What a list view writes between and around a list slot's items: `separator`, the text between two items (`''` when the slot has none), and whether that separator also comes before the first item (`leadingDelimiter`) and after the last (`trailingDelimiter`), each `mandatory`, `optional` (only a list kind, whose `delimiter` field records it per node) or `none`. `listDelimitersOf` produces it.

### `packages/codegen/src/emitters/shared.ts::listDelimitersOf`

The separator and delimiters (`ListDelimiters`) of the list view a slot renders through: the one source the render module's list view (`renderTypedBranchFn`), its boundary facts (`boundarySlotOf`'s `list`) and the template placement check (`positionedDroppedLiterals`) read. It reads the slot for every kind (`AssembledNonterminal.leadingDelimiter`, `trailingDelimiter` and `separator`): a list kind's own delimiters and separator are getters over its elements slot (`canonicalSeparatedListField`), so the slot is the one source for a list kind and a compound alike. So a `repeat(seq(',', x))` after another slot, which simplifies to a list member whose separator leads its items, writes its `,` before the first item, as Go's `make([]int, 1)` needs. With no slot, or a slot without a separator, the separator is `''`: a list slot never takes another slot's separator. A compound kind has no `delimiter` field to record per node whether an optional delimiter is present, so an optional leading or trailing delimiter on a compound kind's slot is refused (`optional-delimiter-on-compound-slot`). The caller passes the slot whose storage the view reads, so a name that aliases a slot's storage takes that slot's delimiters.

### `packages/codegen/src/emitters/shared.ts::ParamSeat`

The seat a refusing parameter list is, as `refusingParam` records it on `RefusingParams`: which alias (`SeatGeneric`), the declared input, whether a negative number can build one of the grammar's numeric literals, and the numeric refusal's arguments when the seat names any. `functionTypeOf` and `declaredOverload` both print from it, so a seat's alias and its declaration cannot drift apart.

### `packages/codegen/src/emitters/shared.ts::seatRefusalArgs`

The arguments a seat's alias and its `RefusingInput` share after the declared input (and, for the alias, the result): `Signed`, then `Bare` and `W` when the seat names a numeric refusal. `padded` writes `Bare` and `W` as `undefined, {}` when the seat names none, for an alias whose `Needed` follows them.

### `packages/codegen/src/emitters/shared.ts::seatOverloads`

A seat's overload signatures, the same signatures in the same order as the seat's alias: `Seat` is one row call `<const A extends Args>(...args: RefusingInput<A, Args, …>)`, `ConfigSeat` one config call `<const A extends [input: Loose]>(...input: A & RefusingArgument<A, Loose, …>)`, and `OptionalConfigSeat` that call with `[input?: Loose | undefined]`. A call of one argument is declared over its argument list so that a value typed `any` can be refused. A coercer declared this way has its alias's type, which each grammar's `coercer-is-its-seat` type test pins by identity. No coercer seat names the branch `Needed` a `Seat` may take, so every declaration returns the coercer's result as it is.

### `packages/codegen/src/emitters/shared.ts::TypeText`

A type as a producer holds it: a type expression, or text a helper still writes.

### `packages/codegen/src/emitters/shared.ts::typeText`

The printed text of a `TypeText`.

### `packages/codegen/src/emitters/shared.ts::Signature`

One signature of an emitted function: type parameters (the item model's), parameters (`Parameter`) and return type (text or a type expression), without the name.

### `packages/codegen/src/emitters/shared.ts::signatureText`

A signature printed after its head as a declaration ending in `;`.

### `packages/codegen/src/emitters/shared.ts::FunctionDeclaration`

An exported function as data: its name, overload signatures, implementation signature and body lines.

### `packages/codegen/src/emitters/shared.ts::functionText`

The text of a `FunctionDeclaration`.

### `packages/codegen/src/emitters/shared.ts::seatFunction`

A coercer declared by its seats, as a `FunctionDeclaration`: the zero-argument overload when the kind has an empty form (`emptyOverloads`), each seat's signatures (`declaredOverload`), then the plain implementation and its body. It is the one place a seated coercer is declared. A coercer is a function declaration and never a const typed by its seat: TypeScript checks a function against its overloads by a looser rule that never evaluates the refusal over the loose input, where a const assigns a plain implementation to the generic seat. That assignment costs type-check time and memory in every grammar, and for a loose input such as C#'s `global_statement` it fails as a union too complex to represent.

### `packages/codegen/src/emitters/shared.ts::Parameter`

One parameter of an emitted signature, held as data: label, optional marker, rest marker, type, refusal and default. The type is text or a type expression, or a list of parameters for a rest tuple (`...child: [child?: V]`). `refusal` is what the parameter is intersected with so that an untyped node is refused. `optional` means the `?` is printed, so a parameter with an `initializer` does not set it. Factory surfaces hold lists of these, and a change to a list (a trailing `options`, leading options, an optional first parameter) edits an entry instead of rewriting text.

### `packages/codegen/src/emitters/shared.ts::parameterListText`

The text of a parameter list, without the parentheses. An empty list is empty text. Each parameter prints as the item model's (`printParameter`), with its default after it.

### `packages/codegen/src/emitters/shared.ts::isParameterTuple`

Whether a parameter's type is the list of a tuple's members. A type is otherwise text or a type expression.

### `packages/codegen/src/emitters/shared.ts::declaredParameters`

A parameter list as it appears where an initializer is illegal: an overload declaration and a tuple element reject `= {}`, so a defaulted parameter is declared optional.

### `packages/codegen/src/compiler/model/node-map.ts::isSupertypeCopy`

Whether a node is a copy of a supertype: a declared supertype (`isDeclaredSupertype`) with a `splitFrom`. Among declared supertypes it is the complement of `isAuthoredSupertype`. Tree-sitter never shows a supertype as a node, so no generated name comes from such a copy: a slot that holds one is typed as its source narrowed (`narrowedTypeText`), and an authored supertype that lists one lists the copy's members in its place (`subtypesThroughCopies`).

### `packages/codegen/src/emitters/shared.ts::SupertypeCopyNarrowing`

How a supertype copy narrows the supertype it copies: the `source`, the first node up its `splitFrom` chain that is no supertype copy; the kinds of the source the copy leaves out (`excluding`); and the kinds the copy holds that the source does not (`including`, members the copy shows under another name). Each list names the fewest kinds that cover the difference (`namedCoverOf`), sorted.

### `packages/codegen/src/emitters/shared.ts::subtypeNodesOf`

A supertype node's subtypes as nodes: a subtype held by a folded copy as that copy (`compiler/model/node-map.ts::foldedKindOf`), any other by its name as written or with a leading underscore, as the supertype unions resolve them. A node that is no supertype has none.

### `packages/codegen/src/emitters/shared.ts::leafKindsOf`

The kinds a node stands for at the bottom of its supertype tree: the node itself when it is no supertype, else the leaf kinds of each of its subtypes (`subtypeNodesOf`), visiting each node once.

### `packages/codegen/src/emitters/shared.ts::namedCoverOf`

The fewest kinds that cover a set of leaf kinds within a supertype's tree, sorted. A subtype whose leaf kinds all lie in the set is named whole when it can be named: a kind that is no supertype, or a declared supertype that is no supertype copy. Otherwise the walk descends into its subtypes.

### `packages/codegen/src/emitters/shared.ts::narrowingOf`

Derives a kind's `SupertypeCopyNarrowing`, none unless the kind is a supertype copy. `excluding` covers the source's leaf kinds the copy lacks, within the source's tree; `including` covers the copy's leaf kinds the source lacks, within the copy's tree.

### `packages/codegen/src/emitters/shared.ts::supertypeCopyNarrowing`

A kind's `SupertypeCopyNarrowing` (`narrowingOf`), derived once per node map and kept.

### `packages/codegen/src/emitters/shared.ts::narrowedTypeText`

A supertype copy's type as TypeScript prints it: `Exclude<Source, A | B>` over the kinds it leaves out, or the source alone when it leaves none, then `| C` for each kind it adds. It is parenthesised when it adds any, so an array suffix applies to the whole. Every name takes `prefix`, the one the module names types by: `''` in types.ts, `'T.'` elsewhere. A member held by a folded copy (`compiler/model/node-map.ts::foldedKindOf`) counts as the copy: its source is left out and the copy added, written by `foldMemberText` as its fold narrowing (`types.ts::foldMemberTypeText`), never by its own name; with no writer (a refusal message), the copy prints as its fold's display. A kind that is no supertype copy has none.

### `packages/codegen/src/emitters/shared.ts::subtypesThroughCopies`

A supertype's subtype names with each supertype copy replaced by the copy's own subtypes, recursively, in order and without repeats. The types emitter declares an authored supertype's union and scoped kind enum from it: a supertype copy has no type of its own, and its narrowed form would name the union being declared.

### `packages/codegen/src/emitters/shared.ts::nodeTypeText`

The type a node slot value prints as: a supertype copy narrowed (`narrowedTypeText`), else the kind's type name under `prefix`, or the kind's quoted name when the type name is no identifier. The slot printers of the types and factories emitters share it, and pass `foldMemberText` for a folded copy a supertype copy includes (`narrowedTypeText`).

### `packages/codegen/src/emitters/shared.ts::refusingTypeParam`

The name of the type parameter a refusing parameter infers its value as: `A` for a rest parameter, else `V`. `refusingParam` declares it, and a fold builder's return type (`factories.ts::foldBuiltType`, through `foldReadsOf` and the separated-list builder) reads the same parameter, which is how a fold builder returns the type of its input.

### `packages/codegen/src/emitters/shared.ts::FoldMemberText`

Writes one kind under a fold where a supertype copy includes it (`narrowedTypeText`). The types and factories emitters pass `types.ts::foldMemberTypeText` bound to their kind table, fold narrowings and prefix, so the supertype copy and a slot holding the copy directly write the same narrowing.

### `packages/codegen/src/emitters/shared.ts::LIST_ROW_TYPES`

The `@semmetree/types` names a list's argument rows are written with. Every generated module that can hold such a row (the types, the factories and the loose coercers) lists them among its imports, and `pruneUnusedImports` drops the ones a grammar doesn't use.

### `packages/codegen/src/emitters/shared.ts::itemsTypeOf`

The items type of a list's rest parameter for its minimum item count: `TwoOrMoreArgs<E>` for a list whose rule needs two items, `NonEmptyArgs<E>` for a never-empty list, else `E[]`. The one-array form wraps the same type in `ListItems`.

### `packages/codegen/src/emitters/shared.ts::slotItemsTypeOf`

The items type of a repeated slot's rest parameter: `itemsTypeOf` by the slot's cardinality, unless the slot has a final seat, whose fixed last position `slotListTypeOf` spells as a tuple, or is held to one item, a tuple too. A builder's children and the records setter that rebuilds them through `$set` both type the items here.

### `packages/codegen/src/emitters/shared.ts::listRows`

Spells a list's argument tuples from its item forms, the rest form and the one-array form. It gives each form alone and then each led by the options, or only the options-led forms when the options are required. `listRestParamType` passes it both forms, so a row, the builder's overloads and the setter's arguments all come from one list.

### `packages/codegen/src/emitters/shared.ts::optionsTypeOf`

The name of a kind's options type, `T.<Kind>.Options`. A kind folded into another is built by that kind's builder and has no namespace, so it names that kind's.

### `packages/codegen/src/compiler/model/node-map.ts::isNamelessCopy`

Whether a copy gets no generated TypeScript name: a supertype copy (`isSupertypeCopy`), or a copy whose kind id implies its text (`node-map.ts::kindIdText`), such as typescript's getter `()`, which every getter carries as a fixed token. `kind-discriminant.ts::collectKindEntries` marks such a copy's entry `nameless`. The types emitter declares no type for it, `classifyFactoryEmission` skips it (`skip-nameless-copy`), and so do the factory map (`factories.ts::buildFactoryMapEntries`) and the IR's flat leaves (`ir-surface.ts::isFlatLeafOrKeyword`).

### `packages/codegen/src/typecheck.ts::TypeCheckDiagnostic`

One error from type-checker output: the file, position, code and message from its first line, and the indented lines that follow it.

### `packages/codegen/src/typecheck.ts::TypeCheckDiagnostic::head`

The error's first output line, verbatim.

### `packages/codegen/src/typecheck.ts::TypeCheckDiagnostic::file`

The file the error is reported in, when the line names one.

### `packages/codegen/src/typecheck.ts::TypeCheckDiagnostic::line`

The 1-based line of the error, when the line reports one.

### `packages/codegen/src/typecheck.ts::TypeCheckDiagnostic::column`

The 1-based column of the error, when the line reports one.

### `packages/codegen/src/typecheck.ts::TypeCheckDiagnostic::code`

The compiler's diagnostic code, such as `TS2339`.

### `packages/codegen/src/typecheck.ts::TypeCheckDiagnostic::message`

The error message after the code.

### `packages/codegen/src/typecheck.ts::TypeCheckDiagnostic::detail`

The trimmed, indented lines that follow the error, in order.

### `packages/codegen/src/typecheck.ts::parseTypeCheckDiagnostics`

Parses type-checker output into one diagnostic per `error TS` line. Each indented line that follows is attached to the diagnostic before it. Other non-indented lines are dropped.

### `packages/codegen/src/typecheck.ts::typeCheckOutput`

Runs a type-checker command in a directory and returns its output. A non-zero exit that still prints `error TS` lines counts as a result; any other failure is rethrown. The output is requested without colour.

### `packages/codegen/src/typecheck.ts::tsrsOutput`

Runs tsrs with the given arguments from `cwd`, a directory of the workspace, and returns what it printed, through `typeCheckOutput`: a program with type errors returns its error lines, any other failure throws. Every caller that reads something other than diagnostics from the checker, such as a type count or the program's file list, starts it here.

### `packages/codegen/src/typecheck.ts::tsrsDiagnostics`

Type-checks the program a tsconfig names with tsrs, run from `cwd`, and returns its diagnostics, parsed. tsrs is the one checker the repo type-checks with.

### `packages/codegen/src/typecheck.ts::TypeCheckProbe`

A program of probe files to type-check: the tsconfig its own tsconfig extends, the files' text by file name, and compiler options laid over the probe defaults.

### `packages/codegen/src/typecheck.ts::TypeCheckProbe::extends`

The path of the tsconfig the probe's tsconfig extends.

### `packages/codegen/src/typecheck.ts::TypeCheckProbe::sources`

The probe files' text by file name. They are the program's only includes; what they import comes in through their imports.

### `packages/codegen/src/typecheck.ts::TypeCheckProbe::compilerOptions`

Compiler options laid over the probe defaults, after them, so an option set here wins.

### `packages/codegen/src/typecheck.ts::probeDiagnostics`

Type-checks a probe with tsrs and returns its diagnostics, through `tsrsDiagnostics`. The probe's files and tsconfig go in a fresh temporary directory, which is removed afterwards. The directory is marked as an ES module package. The tsconfig sets `noEmit`, the node types from `cwd`'s `node_modules/@types`, and `.ts` imports with no rewrite, so a probe file may import any module of the repo by its absolute path. Without those type roots, tsrs stops at the missing node types and checks no file.

### `packages/codegen/src/emitters/factories.ts::chainItemsAt`

The hop of a chain where its first list kind sits, when that hop is the last, or the one before an assembled list that is last: the point a hoisted read stops walking wrappers and returns the list's stored elements.

### `packages/codegen/src/emitters/factories.ts::chainItemsHop`

The expression that reads a list kind's stored elements from `this`: `hoistElements` over the list view's owner and the list's canonical field.

### `packages/codegen/src/emitters/factories.ts::storedHoistOf`

The hops a holder's hoisted read takes over a stored (built) holder: one stored hop per wrapper up to the list-elements hop, and whether the read is a list. `undefined` for a slot with no chain.

### `packages/codegen/src/emitters/factories.ts::hasShapes`

Whether a kind's node has a present and an absent shape: it seats a flattened group (`groupSeatHints`) or has an optional branch (`coOptionalBranchOfNode`). The node-member emitters read it to put `$has` on exactly the nodes whose type declares it, so the type and the runtime answer from one predicate.

### `packages/codegen/src/emitters/factories.ts::anyShapes`

Whether any kind of the grammar has a present and an absent shape (`hasShapes`). The generated factories and wrap files import `hasSlot` only when it does, so a grammar with no such kind gains no unused import.

### `packages/codegen/src/emitters/factories.ts::armCrossingClears`

The slots a setter clears when it sets `slot` on a kind that is a required choice of arms: every slot some arm holds that no arm holding `slot` holds (`armsAfter`). Setting a slot only another arm holds so gives that arm and drops the old arm's slots; a slot every arm holds clears nothing. Empty for a kind without arms and for a slot no arm holds. `setAcrossArms` clears them only for a value that fills the slot. A cleared slot is given to the builder as `undefined`.

### `packages/codegen/src/emitters/factories.ts::setAcrossArms`

The body of a setter on a kind that is a required choice of arms, written from `set`, which gives the rebuild for the slots it is told to clear. A value that fills the slot (`arm-check.ts::fillsSlot`) clears the slots of the other arms (`armCrossingClears`); `undefined` or an empty list clears the slot alone. A slot that clears nothing is `set`'s rebuild unchanged. Whether the result has an arm is checked only under run-time verification, on the rebuilt node (`checkArms`). Every setter of such a kind takes its body from it.

### `packages/codegen/src/emitters/factories.ts::armRequiredSlot`

Whether a slot's setter takes no `undefined`: clearing the slot from any node an arm admits leaves a node no arm admits (`armsRequireSlot`, over `exclusiveArmsOf`'s arms), so it is a type error. When some node's clearing is admitted, by an arm that needs nothing or one that needs only what remains, the setter keeps the clearing form, and a clearing that leaves no arm is refused only under run-time verification (`checkArms`). The setter's input is made non-nullable (the config's optional property would otherwise let `undefined` through) and it loses its zero-argument form.

### `packages/codegen/src/emitters/factories.ts::armClearsOfNode`

For each slot of a kind that is a required choice of arms, the names of the slots its setter clears (`armCrossingClears`), omitting a slot that clears none. The node's `$clears` hint is printed from it, so the type a setter returns reads each cleared slot as `undefined` instead of the refinement an earlier setter in the chain gave it. Empty for a kind without arms and for a list.

### `packages/codegen/src/emitters/factories.ts::storedSlotType`

The type a slot's stored value has: `NonNullable<T.<Kind>['<storage key>']>`, the kind's storage entry for the slot. Every typed storage call and admission of a slot reads it: `storedSlotValueExpr`'s storage call, `admitSplicedEnvelope` and `admitAliasContent` in `admittedSlotInput`.

### `packages/codegen/src/emitters/factories.ts::armRowsOf`

A kind's `arms` structure entry: each arm `exclusiveArmsOf` reads from the kind's slots, as the `[storageKey, slot]` pairs it holds and the storage keys it needs. The runtime check reads the same arms the builder's `ArmRows` types do. Empty for a kind with no choice of arms, so `structureRow` drops it.

### `packages/codegen/src/emitters/factories.ts::leafLiteralTypeOf`

The type a text leaf's builder returns: `LeafLiteral` of the kind's id, read from its bound type, so the builder's result names the kind and holds no read members. Given a word kind's text type parameter, it is `LeafLiteral<Kind, W>`, carrying the literal text.

### `packages/codegen/src/emitters/factories.ts::objectMembersOf`

The name prefix of a kind's shared object member functions (`object<TypeName>`): one fact for the objects module that writes them and the wrap module that names them (under `O.`).

### `packages/codegen/src/emitters/factories.ts::foldSlotsOf`

The slots a fold's builder gives values for, in the order its config lists them: the config's slots that hold nodes, those whose values tell the folded kinds apart (a keyword slot that one folded kind gives fewer words than another, as C#'s attribute target), or a list's one item slot. Empty for a kind that is no fold. `foldBuiltType` and the emitted `FoldFacts` table both read it, so a builder names no slot the table lacks.

### `packages/codegen/src/emitters/factories.ts::FoldInput`

Where a fold builder's input holds its slots: `slots`, each slot in a type parameter of its own (the strict builders); `config`, one config, or the value of the slot the builder takes directly (`direct`); `value`, one slot's value or a config holding it; `items`, a list builder's arguments, with the option keys an object that leads them may hold, none where the list takes no options (`options`), and whether a lone config may hold them under the slot's key (`keyed`).

### `packages/codegen/src/emitters/factories.ts::foldBuiltType`

The return type of a fold's builder, strict or loose, or `undefined` for a kind that is no fold. A fold position narrows its slot type to the grammar kind it holds, so a builder that returned the fold's widest type would be refused where its input fits (a parsed case tuple's case patterns rebuilt with `bareTuplePattern` and placed at `case_clause.pattern`) and accepted where it does not. It writes only how the input is put as a config of the fold's slots (`FoldInput`) and names the grammar's `FoldFacts` for the rest, so what a slot builds from text or a scalar has one source for every builder. A fold that holds its own kind is flagged (`holdsOwnKind`), since its builder takes a node of that kind as the slot's value. The loose emitter declares the builder as an overload with this return over an implementation that keeps the builder's own return type, since the body can't produce a type that depends on its input.

### `packages/codegen/src/emitters/factories.ts::foldItemsBuiltType`

The return type of a fold's builder that takes a list's items as its arguments (`foldBuiltType` over `FoldItems`), or `undefined` for a kind that is no fold. `items` is the kind whose builder takes the items: the node itself for a list, or the list it forwards to. That kind decides which option keys an object that leads the arguments may hold (`listOptionKeys` or `leadingOptionsOf`), and `FoldItems` takes those keys: a seat also takes a group config as an item, and only an object whose keys are all options is skipped. Coercers and seats pass the same keys. `keyed` says whether a lone config may hold the items under the slot's key, which the loose builders take and the strict ones don't. The loose coercers and both surfaces' seats (`polymorphs.ts::seatedDeclarationOf`) write the type through it.

### `packages/codegen/src/emitters/factories.ts::forwardedFoldType`

The return type of a fold's builder that forwards its arguments to the builder of the one list it holds: the fold narrowed to what the arguments build (`foldBuiltType` over that one slot), so `parameterList(p)` fits a receiver, which takes no variadic parameter. `undefined` for a kind that is no fold, has another slot, or whose forwarded builder infers no single type; its caller then keeps the implementation's own return type.

### `packages/codegen/src/emitters/overlays/polymorphs.ts::foldTypeHolding`

What a sub-builder of a fold returns: the fold's node with the slots it fills (`known`) read as what it puts there. `foldBuiltType` reads a slot missing from its input as absent, and a sub-builder's caller may still fill the others, so each of those is stated as `{} | undefined`, which reads as the slot does. `undefined` when the sub-builder fills no slot whose type is known, and it then returns what its parent returns.

### `packages/codegen/src/emitters/factories.ts::foldPlacementsOf`

A slot's `folds` entries in the structure table: for each fold the slot holds narrowed (`foldsHeldBy`), the slot's storage key and label before the fold's kind id and the names of the grammar kinds under it the slot holds. The entry is keyed by storage because `common/src/verify-structure.ts::checkRow` reads it off the stored values, of an object node and of a record about to be written alike. The reads each grammar kind narrows live once on the fold's own row (`foldNarrowingRows`), so a fold reached through a supertype that many slots hold costs each of them one short entry.

### `packages/codegen/src/emitters/factories.ts::foldNarrowingRows`

A fold's `narrowings` in the structure table: for each grammar kind under it that narrows it, the reads that narrowing record differs in (`foldReadsUnder`). Empty for a kind that is no fold. Each is keyed by the name the slot entries give it (`narrowingNameOf`); run-time placement reads their reads here.

### `packages/codegen/src/emitters/factories.ts::foldHoldingsOf`

What a slot holds of each fold it reaches, directly or through the supertypes among its values, followed to their members: the grammar kinds under the fold it holds, or `'whole'` when any path holds the fold itself. A value whose reference is not resolved yet is found through the node map (`node-map.ts::nodeOfRef`), the resolution `foldPositionsOf` reads, so the structure table's fold placements and the fold types reach the same folds. Each supertype narrows its own members (`foldPositionsOf`), as its type union does, and the paths are taken together: `field_declaration.type` holds `_type`, whose members hold `qualified_identifier` as `scoped_type_identifier`, so the slot holds that narrowing.

### `packages/codegen/src/emitters/factories.ts::foldReadsUnder`

The run-time reads of one narrowing record: for each accessor it narrows, the kind ids the grammar kind's own slot admits (its node kinds and, for a slot stored as kind ids, those ids) and whether that slot is required. A fold slot the grammar kind lacks reads as no kinds and not required, so it must be absent. A slot whose kinds cannot all be resolved to ids is left out, unchecked, rather than refusing what it may admit. The run-time check reads the fold's accessor, so the kinds are those of the slot whose values the accessor returns: where the fold reads through a wrapper (`compiler/model/wrapper-chain.ts::wrapperChainFor`), the last slot of that chain as the grammar kind's slot holds it (`readThroughSlots`), required only when every slot on the way is. A list held to fewer items than the fold's (`node-map.ts::slotMaximum`) gives the most it holds in the read's fifth element. When the grammar kind's slot holds a narrowed fold that the fold's slot of that name does not hold alike (`foldsHeldBy` of each), the read lists it in its fourth element, one `[fold, held]` for each such fold, and the run-time check places each node of a listed fold the read holds through that fold's row (`common/src/verify-structure.ts::placementMisfit`). A copy holding another copy of its source is checked so at every depth, and so is a merge's member that holds only its own form of the merged kind, since the merge's other member shares its kind id. A fold both slots hold alike needs no element, since the fold's own row places it on every node of the fold.

### `packages/codegen/src/emitters/factories.ts::AdmittedSlot`

A slot a builder admits: its config key and the storage variable holding its value.

### `packages/codegen/src/emitters/factories.ts::admittedSlot`

The `AdmittedSlot` of one model slot: its property name and its storage key.

### `packages/codegen/src/emitters/factories.ts::narrowingNameOf`

The name a fold member goes by in the structure table, as the holder's `folds` entry lists it and the fold's `narrowings` row keys it, and as the run-time refusal prints it (`common/src/verify-structure.ts::placementMisfit`). A `merge` member is its grammar kind's name. A copy folded into its source (`compiler/model/node-map.ts::isFoldedCopy`) has no name the user ever meets, so it is named by what it holds, from the same reads the row records (`foldReadsUnder`): `a pointer_type whose type is identifier / generic_type / qualified_type`, kinds in id order, `one` before them where the read is a list held to one item, `or absent` after an optional read. A read that holds narrowed folds names each one's kind by the narrowings of it the read holds, in parentheses (`a pair whose left is word / (a pair whose left is word)`), so two copies that differ only in what they hold nested are not given one name. A kind id with no kind entry throws, since the read could not be named.

### `packages/codegen/src/emitters/factories.ts::checkedSlotInput`

The refusals a slot's input passes before alias content is built, in order:
1. a list slot with optional elements refuses an `undefined` hole (`admitHoles`);
2. a spliced envelope is taken as its content (`splicedEnvelopeAdmission`).

`admittedSlotInput` runs them on every config slot, positional value and spread children. A single-field separated list runs them on its canonical slot, before its own `aliasContentAdmission`. That way, a list refuses what a slot of the same type refuses. A word's text is checked once, where the loose resolver makes it a leaf (`wordSiteOf`); a built node's text is not checked again here.

### `packages/codegen/src/emitters/factories.ts::positionalElementSlot`

The slot a builder fills from items given positionally. For a builder of spread children it is the spread slot (`factoryArgumentsOf`'s `spreadFacts`). For a single-field separated list it is the canonical slot (`canonicalSeparatedListField`). It is undefined otherwise, including for a list whose elements go through a wrapper (the wrapper's builder takes their bare content) and for a multi-field list, whose flat elements no one slot governs. The import collector asks it whether a grammar's builders call `rejectBareText`, the same question each builder answers for itself (`bareElementRejection`), so the check and its import agree.

### `packages/codegen/src/emitters/factories.ts::bareElementRejection`

Wraps a builder's positional items in `rejectBareText(items, '<Kind>.<propertyName>', <expected>)` where the slot's `strictNodeExpectation` says it takes built nodes. The builder then refuses, at build and in both storages, a string or an object with no `$type` among them, naming its slot and what it expects. So python's strict `expressionList({ items })` and `globalStatement({ names })` are refused, while `expressionList(a, b)` and `globalStatement(a, b)` still build. The separated-list builder applies it to `elements` before `checkedSlotInput`; the builder of spread children applies it to `children` before `admittedSlotInput`.

### `packages/codegen/src/emitters/factories.ts::wordSiteOf`

The words a slot refuses where text becomes its word leaf, each with the reason its refusal prints: the slot's stamped `reservedWords` as `is a reserved word`, then its `seatedKeywordTexts` as `is this slot's keyword`, which wins for a text that is both, as the keyword arm is what the parser reads there. `undefined` when the slot refuses nothing. Each distinct set of words is written as one function that answers a word's reason (`emitRefusedWords`); the loose resolvers ask it once, where they make the word (`_word`), and name the slot by the label `'<Kind>.<slot>'`. Nothing checks a built node's text again: a word built in a looser context and moved into this slot is not refused.

### `packages/codegen/src/emitters/factories.ts::wordMakerOf`

The raw builder a loose resolver makes one of the grammar's word kinds (`wordLeafKinds`) with at a site, after the site's lookup: the builder that runs only the shape guards (`unguardedFactoryName`) when the grammar's word builder carries the reserved-word guard (`wordLeafGuarded`), else the word builder itself. `undefined` for any other kind. The leaf registry writes it as the row's `word`, so a site's set replaces the bare guard's and the word costs one pattern test and one lookup.

### `packages/codegen/src/emitters/factories.ts::wordLeafGuarded`

Whether the grammar's word builder carries the reserved-word guard: its stamped `wordLeafReserved` is non-empty. `buildLeafReConsts` emits the guard's set on it and `wordMakerOf` picks the unguarded builder on it, so the two never disagree.

### `packages/codegen/src/emitters/factories.ts::unguardedFactoryName`

`<raw factory>_unguarded`: the storage builder of a guarded word kind that runs `buildLeafGuards`'s shape guards and not the reserved-word guard. The underscore keeps it a `build\w+` name, so `finalizeDispatch` dispatches it in `raw.ts` like every builder, and no kind's builder can take it, since a kind's builder name is PascalCase. It is not re-exported from the strict surface.

### `packages/codegen/src/emitters/factories.ts::textFactoryFunction`

The lines of one text-leaf builder: its signature under the given name, and the return of the kind's leaf literal over the text its text function returns (`DataConstructors.text`). A guarded word kind's unguarded builder is the same function under `unguardedFactoryName` with the shape guards only. A word kind's builders take `WORD_TEXT_PARAMS`, so they return the literal text in their type.

### `packages/codegen/src/emitters/factories.ts::refusedWordsAt`

The declared type a positional or list builder's refusal walks for a slot that refuses words (`wordSiteOf`): `RefusedWordsAt<T.<Kind>, '<key>'>`, the node's words at the slot's key. A slot that refuses none gives nothing, and its builder's refusal keeps no declared input. It names nothing of the slot's `Config`, which a builder signature must not instantiate (see the types glossary's `RefusedWordsAt`). `refusingParam` passes it to `refuseUndeclared` only for a strict parameter; a loose parameter walks its own loose type, whose values carry the words.

### `packages/codegen/src/emitters/factories.ts::WORD_TEXT_PARAMS`

The type parameters of a word kind's leaf builders: `<const W extends string>`, so the text a caller passes is inferred as its literal and the builder returns `LeafLiteral<Kind, W>`. A word placed in a slot is then checked against the words the slot refuses at compile time. Text known only as `string` stays `string` and is checked at run time where the word is made. The guarded builder narrows its own parameter to `W extends <reserved words> ? never : W`.

### `packages/codegen/src/emitters/factories.ts::finalRowsOf`

The structure row of a slot's final seat (`finalSeatOf`), or none when it has no final seat: its storage key, its label, and the kind ids of its rest and last seats. A compound slot (`compoundStructureRow`) and a list's elements (`listStructureRow`) row their final seat with it, and `common/src/verify-structure.ts::checkFinal` checks it in the `'runtime'` mode: an element before the last of a kind only the last takes is refused.

### `packages/codegen/src/emitters/factories.ts::foldsHeldBy`

What a slot holds narrowed of each fold it reaches (`foldHoldingsOf`), as `[fold, held]`: the fold's kind id and the names (`narrowingNameOf`) of the grammar kinds under it the slot holds. A fold held whole, held under every kind under it, or with no kind id is left out, since any node of it fits. A holder's row lists each with the slot (`foldPlacementsOf`); a narrowing read carries the one its fold's slot does not hold alike (`foldReadsUnder`).

### `packages/codegen/src/emitters/factories.ts::NarrowingRead`

One read of a fold's narrowing as the structure table writes it, `[accessor, kinds, required, fold?]`, taken from `@semmetree/types`' `StructureRow['narrowings']`, so the emitter writes the type the run-time check reads (`foldReadsUnder`, `narrowingNameOf`).

### `packages/codegen/src/emitters/factories.ts::itemsArrayForm`

The one-array overload of a children builder whose sole slot repeats. It gives the parameters (`(children: ListItems<…>)`, typed by `itemsArrayOf`), their refusing declaration, and the fold reads for the array's own type parameter, so a folded return type reads the array this overload takes. `undefined` when the builder takes no repeated children. `constructorFamilySurface` carries the form to the wrappers that forward to the builder.

### `packages/codegen/src/emitters/factories.ts::itemsArrayOf`

The one-array type of a builder whose sole slot repeats, strict or loose, with that slot and its parameter: `ListItems` over the parameter's items type. `undefined` when the builder takes no repeated children. The `BuildArgs` / `LooseArgs` rows and the builder's overloads (`itemsArrayForm`) both take the type from here, so a row and its call cannot drift apart.

### `packages/codegen/src/emitters/factories.ts::itemsElementConfigOf`

The config object of the element group of a kind built from items (`buildsFromItems`): the group's kind and the slot its items fill. A list slot's setter admits it beside each element, as the list's own builder does. `undefined` when the kind has no grouped element.

### `packages/codegen/src/emitters/factories.ts::leadingOptionsSet`

A setter body that takes the options a builder takes before its items. When the arguments lead with an options object for the kind's `options` (a plain object, neither an array nor a node, every key one of theirs), `setWith` renders the body for the items after it, given each option by its key, and sets items and options in one build. A setter that set the items first and the options on the result would throw the first result away, with the nodes that had moved there. An option not given keeps the node's own. Otherwise `set` renders the body for all the arguments as items, and for a kind with no options that is the whole body. `param` names the rest parameter. The test is written inline, by the function that writes a builder's own (`leadingOptionsSplit`), so a setter and its builder split the same arguments alike with no call.

### `packages/codegen/src/emitters/factories.ts::heldArgumentsType`

The arguments a builder or a setter takes for the kind a slot holds, on the strict (`BuildArgs`) or the loose (`LooseArgs`) row. Where the slot holds the whole kind, that is the kind's own row by name (`T.<Kind>.BuildArgs`). Where it holds only copies that narrow the kind, it is the row each copy's own surface gives (`builtTypeSurfaceOf`), joined: a list held to one item takes one item, and a list held with fewer kinds takes those kinds. A copy has no namespace of its own, so its row is written out.

Every place that offers a held kind's arguments reads this one: a list setter (`slotHintMembers`), the strict and loose rows of a builder that takes its list's items (`fieldCarryingBuiltTypeSurface`), a forwarded row with no constructor surface (`forwardedConstruction`), and the coercer's spread overload.

### `packages/codegen/src/emitters/factories.ts::ArgumentRow`

Which argument row of a kind's namespace a type is written from: `BuildArgs` for the strict builders, `LooseArgs` for the loose ones.

### `packages/codegen/src/emitters/factories.ts::heldArgumentsText`

`heldArgumentsType` printed, for the rows and signatures that are written as text.

### `packages/codegen/src/emitters/factories.ts::heldNodeCast`

The cast a coercer puts on a node it built with the kind's own coercer before handing it to the strict builder, where the slot holds only copies that narrow the kind. The coercer's result is typed as the whole kind and the strict builder takes only the narrowed one; the coercer's declared arguments are what keep the value inside it. Empty where the slot holds the whole kind.

### `packages/codegen/src/emitters/factories.ts::kindsHeldAs`

The nodes whose arguments stand for a kind in one slot: the copies the slot holds, itself or through a supertype, where it holds nothing but copies that narrow the kind (`foldHoldingsOf`), and otherwise the kind itself.

The builder that runs is always the kind's own, so a copy stands in only where that builder takes items or forwards its arguments, and only where the copy's builder would have the same shape (`classifyFactoryShape`). A copy left with a single kind in its one slot would forward to that kind on its own; the kind's builder does not, so such a slot takes the kind's arguments. Those admit more than the slot holds, and the structure check refuses the rest at run time.

### `packages/codegen/src/emitters/factories.ts::constructorKindsOf`

The nodes at the end of a forwarding chain, whose constructors give the arguments: `constructorTargetKind` with each step taken through what the slot holds (`kindsHeldAs`), so a copy further down the chain keeps its narrowing.

### `packages/codegen/src/emitters/factories.ts::looseNodeOf`

The loose type of a node passed whole: the kind's `T.<Kind>.Loose` (or `own`, where the caller names another), or for a kind folded into another, which has no namespace, the loose form of its narrowed type (`foldMemberTypeText`).

### `packages/codegen/src/emitters/factories.ts::looseListOf`

What a list builder takes for the list itself: its node or its config, given as the only argument. It is not the list's `Loose`. That also holds the bare forms of the items, which the row already spells as arguments and as one array, and naming them again goes past the compiler's depth limit on python's patterns.

### `packages/codegen/src/emitters/factories.ts::forwardedKindsOf`

The nodes a forwarding builder hands its arguments to: its `forwardedTargetKind` as its one slot holds it (`kindsHeldAs`). Empty when it forwards nothing.

### `packages/codegen/src/emitters/factories.ts::GivenOption`

How a setter's body reads one option of the options object its arguments lead with: the expression for the option of the given key (`leadingOptionsSet`).

### `packages/codegen/src/emitters/factories.ts::listSettings`

A list's options with the key a node keeps each under and the statement that refuses a value it can't have: a comparison with each kind id of the separator, or each member of `Delimiter`, that the option's type names, and a call only where none matches. The builders' shared data step, the setters and the drafts' `checkSetting` all take the statement from here. The refusal writes a kind as `kinds.<member>`, as a caller does.

### `packages/codegen/src/emitters/factories.ts::loneItemDelimiter`

How a list whose one item always spells its separator treats a `Delimiter.None`, or `undefined` for any other list. `dropped` writes the test that one item is left with `None`, over the items and the delimiter the caller names, and `refusal` the call that refuses it (`packages/common/src/utils.ts::refuseLoneDelimiter`). A builder and a `delimiter` setter refuse there. A setter that puts in new items stores no delimiter there instead, since the caller asked for the items and not for the delimiter. A setter given the items and the options refuses the `None` it is given and drops one the list already had. The builder and the setters (`emitSeparatedListFactory`) both write it from here, so the two hold the same rule.

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::finalizeSetters`

The text of `factories/setters.ts`: for each kind the function that makes a node's `$with` members, and the functions they build through. A setter reads its node's other values, runs the kind's data constructor over them with the new one, and ends in `setSlot`, `setSlots` or `setListOptions`, so its text names no storage. Call it after every node is dispatched.

### `packages/codegen/src/emitters/factories.ts::FactoryEmitter::finalizeCounts`

The text of `factories/counts.ts`: one `counted` statement for each raw builder and each coercer that takes a fixed number of arguments. It is the only module that marks them, and importing it is what marks them, so an ES module's single evaluation marks a language once. An engine imports it under `verifyStructure: 'runtime'` and no other module does, which keeps the builder modules free of statements that would hold every builder in a bundle.

### `packages/codegen/src/emitters/factories.ts::childBuilderImports`

The import of the builders the setters call for a default or a hoisted child. They come from `raw.ts`, so the child is built by the backend of the engine in scope, which is the one its holder was built by.

### `packages/codegen/src/emitters/node-members.ts::HoistSet`

What a hoisted slot's `$with` setter takes from the emitter: the storage key, the wrapper slot it sets through, whether the holder slot is optional, whether the slot reads as many values (`multiple`), the list spec, the wrap expression, the kinds the value may already be (`whole`), the kinds whose node alone in an array stands for the list (`alone`, from `aloneInArray`), whether a wrapper can hold one of its own kind (`nests`), and the placed setter bodies for a whole wrapper and for a list.

The setter of a slot with `multiple` turns a lone array into its items before anything else looks at them. A read value then passes straight back, and an empty array empties the slot as no arguments do.

### `packages/codegen/src/emitters/node-members.ts::StoredHoist`

A hoisted read over a built holder: the expression that reads each wrapper on the way, from `this`, and whether the read is a list.

### `packages/codegen/src/emitters/node-members.ts::hoistReader`

The function a hoisted read hands to `hoistRead`: it returns the first wrapper's read, and reads that through a second function where the slot goes through two. The objects views and the record views both write it, so no reader walks a list of steps.

### `packages/codegen/src/emitters/node-members.ts::withHoists`

Each setter entry of a node that reads a hoisted slot, given its hoist: `$with` on that slot sets through the existing wrapper chain instead of replacing the stored slot.

### `packages/codegen/src/emitters/node-members.ts::groupSeatMembers`

The literal lines of a kind's group seat keys. Each names the kind's seat reader for that key (`groupSeatMemberLines`), or is `undefined` when the data stores no group there.

### `packages/codegen/src/emitters/node-members.ts::accessorMemberLines`

A kind's accessor functions, written once in the objects module beside the kind's view, whose literal names them. Each reads `this` as `accessorRead` says.

### `packages/codegen/src/emitters/node-members.ts::setterMember`

The name of the function every `$with.<name>` of a grammar is. All kinds with a setter of that name share it, because it only hands its node, the name and the arguments on (`callSetter`).

### `packages/codegen/src/emitters/node-members.ts::triviaMembers`

The line of a view's maker that gives the view its `$trivia`: one member per side the kind takes, named by `member`, and the view itself as their receiver. A kind that takes no trivia gets the line that stores the view under `SELF` instead, since `nodeEquals` needs one of the two. The arena's, the built leaves' and the object views are all written with it. A node with slots also gets `with` (`triviaWith`); a leaf maker passes `copies` false, since a copy of a leaf holds no comment.

### `packages/codegen/src/emitters/node-members.ts::UPDATE_MEMBER_LINE`

The `$update` member of every view's literal (`handleUpdate`): object views, record handles and leaf makers.

### `packages/codegen/src/emitters/node-members.ts::WITH_EDITS_MEMBER_LINE`

The `$withEdits` member of the literal of every view that has a `$with` (`handleWithEdits`): object views and record handles; a leaf maker writes none.

### `packages/codegen/src/emitters/node-members.ts::ObjectView`

What a kind's object view is written from: the name its functions start with (`objectMembersOf`), its `$type`, its accessors, its setters' names, its group seats, the parts that make it a list (`ListViewParts`), its trivia positions, whether it has arms to ask for (`$has`), whether it is the grammar's root, and whether it is a token with an interior (`interiorOf`), whose view shows the text of an opaque one (`$verbatim`).

### `packages/codegen/src/emitters/node-members.ts::objectViewLines`

A kind's object view: its shared accessor, seat and list functions, and `<members>$view(data, handle, route)`, which makes the node that shows `data`. Builders, setters, reads and edits all make a node of the kind through it, so its members are written once and it has one shape however it came about.

Every string key of the literal stands before the first computed one, for the reason `Routed` gives. What only a parsed node has is added after the literal (`showPosition`).

### `packages/codegen/src/emitters/node-members.ts::ListViewParts`

What makes a view read as an array: the slot an owner keeps its list in (`owns`), the parameters the view takes for the items it was made from (`given`), the constants and functions beside the view, and the lines before, in and after its literal.

### `packages/codegen/src/emitters/node-members.ts::ObjectViewTable`

The object views of one pass, by kind.

### `packages/codegen/src/emitters/node-members.ts::ObjectViewTable::setterFunctionNames`

The name of each setter function a node's `$with` names, in order: what a module that writes the views imports.

### `packages/codegen/src/emitters/node-members.ts::ObjectViewTable::setterFunctionLines`

The setter functions themselves, one for each setter name whatever kinds have it: each takes its arguments to `callSetter` under that name.

### `packages/codegen/src/emitters/node-members.ts::ObjectViewTable::add`

Holds a kind's view for `objects/views.ts`. A second view for a kind fails generation.

### `packages/codegen/src/emitters/node-members.ts::ObjectViewTable::viewOfBuilt`

The name of the view a builder calls, for the builder that is writing the call: recording it here is what makes `objects/views.ts` export that view and `objects/build.ts` import it.

### `packages/codegen/src/emitters/node-members.ts::ObjectViewTable::builtViewNames`

The views some builder calls, sorted: the names `objects/build.ts` imports.

### `packages/codegen/src/emitters/node-members.ts::viewName`

The name of the view function of a kind, from the name its functions start with.

### `packages/codegen/src/emitters/node-members.ts::ObjectViewTable::has`

Whether a kind has a view.

### `packages/codegen/src/emitters/node-members.ts::ObjectViewTable::settersOf`

The names of a kind's setters, in the order its `$with` lists them.

### `packages/codegen/src/emitters/node-members.ts::ObjectViewTable::lines`

`objects/views.ts`'s declarations: each kind's view, in the order they were added, then `viewNode`, which shows data as its kind's view. `viewNode` is a `switch` over the kind ids of `viewedKinds`, with a comment naming each kind. The parser's error kind is tested after it, since its id lies far from the others and would keep V8 from a jump table. Data of a kind with no view is refused.

### `packages/codegen/src/emitters/node-members.ts::ViewCall`

One kind of a view `switch`: the call that shows it, its kind id entry and the name written beside the case.

### `packages/codegen/src/emitters/node-members.ts::leafViewCalls`

The view calls of the leaf kinds, which both storages' switches over data use.

### `packages/codegen/src/emitters/node-members.ts::viewSwitchLines`

A function that shows data as the node its `$type` says: a `switch` with the cases of one call together, then an `ERROR`'s view, then a refusal. Arena storage words its refusal for read data, which is what reaches it: a compound there has a record view and no data view.

### `packages/codegen/src/emitters/viewed-kinds.ts::viewedKinds`

Which kind ids a node can have and what shows each, for the dispatch over data (`ObjectViewTable::lines`) and over records (`WrapEmitter::finalize`), so both show the same kinds.

A compound's or list's view serves its own id and the ids of the kinds folded into it. Two kinds of the model can name one catalog entry, a hidden kind and its alias: then the kind whose own entry it is shows it, or an alias envelope, and the first otherwise. A leaf's id is that of a kind whose nodes hold their text (`storedTextKinds`), or of trivia a read gives as a node; one a compound has already is left to the compound.

### `packages/codegen/src/emitters/viewed-kinds.ts::ViewedKinds`

The kind ids shown by a kind's own view, and those shown as leaves.

### `packages/codegen/src/emitters/viewed-kinds.ts::ViewedNode`

One kind id and the compound or list whose view shows it.

### `packages/codegen/src/emitters/viewed-kinds.ts::ViewedLeaf`

One kind id shown as a leaf. `interior` says that the kind stands only inside a token, where no comment can stand.

### `packages/codegen/src/emitters/node-members.ts::groupSeatMemberLines`

A kind's group seat readers, one function per seat key, written beside the kind's view: the seat's group as its stored slot reads it (`objectSlot`), then the key's field of that group (`groupField`).

### `packages/codegen/src/emitters/node-model.ts::emitNodeModel`

The emitter of `node-model.json5`: it writes the record `buildNodeModel` builds, its keys sorted and its values printed one entry per line.

### `packages/codegen/src/emitters/render-options-rs.ts::RunTable`

A list slot's run sites as `options.rs` writes them: a kind's own run by the seat site its items read, and the wildcard's run, if declared.

### `packages/codegen/src/emitters/render-options-rs.ts::runTableNames`

The names of a list slot's two run statics, which `options.rs` declares and prepare's `fill_runs` call reads.

### `packages/codegen/src/emitters/render-options-rs.ts::runTablesOf`

One `RunTable` per list slot with a run site. A kind's run is keyed by the kind's seat site rather than its kind id, because that site is what the seat descent answers with, through a wrapper as directly.

### `packages/codegen/src/emitters/inputs/index.ts::EmitInputs`

What each pinned emitter is handed, keyed by module: a path relative to the grammar package or crate. A module that joins adds its key here and its emitter to `EMITTERS`, and the two can't be mismatched.

### `packages/codegen/src/emitters/inputs/index.ts::EmitModule`

A module a pinned emitter writes: a key of `EmitInputs`.

### `packages/codegen/src/emitters/inputs/index.ts::EmitRequest`

One emit: the module and the module's input. All of it is plain data, sent to the pinned child as JSON.

### `packages/codegen/src/emitters/inputs/index.ts::EmitCode`

The diagnostic codes a pinned emitter reports.

### `packages/codegen/src/emitters/inputs/index.ts::EmitDiagnostic`

One diagnostic of an emit: its code, the module, the message, and the path and slot when it is about one. `emit-pinned-gap` stops generation; gen reports the others as grammar warnings.

### `packages/codegen/src/emitters/inputs/index.ts::EmitOutput`

What an emit returns: the rendered text and the diagnostics. The text is absent when a pinned gap stopped the module.

### `packages/codegen/src/emitters/pinned/engine.ts::pinnedEngine`

A TypeScript engine of the pinned build. `PinnedBuilders` is its builders' type.

### `packages/codegen/src/emitters/pinned/engine.ts::PinnedBuilders`

The builders of a pinned TypeScript engine, which a `.ts` module's emitter builds through.

### `packages/codegen/src/emitters/pinned/engine.ts::pinnedRustEngine`

A Rust engine of the pinned build. `PinnedRustBuilders` is its builders' type.

### `packages/codegen/src/emitters/pinned/engine.ts::PinnedRustBuilders`

The builders of a pinned Rust engine, which a `.rs` module's emitter builds through.

### `packages/codegen/src/emitters/pinned/index.ts::EmitBuilt`

What a pinned emitter returns: the root node it built, for the pinned engine to render, and its diagnostics.

### `packages/codegen/src/emitters/pinned/index.ts::PinnedEmitter`

One module's emitter: from the pinned builders of the module's language, its input and the pin, to the root it built.

### `packages/codegen/src/emitters/pinned/index.ts::EMITTERS`

Each module's pinned emitter.

### `packages/codegen/src/emitters/pinned/index.ts::emitInProcess`

Emits one module in the current process: it loads the pinned build, opens an engine of the module's language, runs the module's emitter and renders what it built. A pinned gap gives no text: one the emitter throws becomes an `emit-pinned-gap` diagnostic, and one it reports for a part it left out is returned with the others. Any other error propagates. The engine is disposed when the call returns. The pinned child calls it for its `emit` mode, through `EMITTERS_ENTRY`.

### `packages/codegen/src/emitters/projection-input.ts::portableModuleInputsOf`

The emit inputs of a grammar's path, guards, query and reader modules, made from its read table, its build table, the native slot readers of its object read module and its node model. The kinds each arm reads, the slots its tests cover, the containers that wrap an element and the folds are derived from the tables once, here, so a test and `gen` emit the same modules. A slot stamped `readsAsList` is a `list` in the reader's input.

### `packages/codegen/src/emitters/projection-input.ts::PortableModuleInputs`

The emit inputs of a grammar's four portable read modules, from one reading of its tables.

### `packages/codegen/src/emitters/projection-input.ts::PortableTables`

A grammar's two portable tables: how its nodes read (`PortableReadTable`) and how each path is built (`PortableBuildTable`).

### `packages/codegen/src/emitters/inputs/small-modules.ts::ConfigEmitInput`

The emit input of a grammar package's `vitest.config.ts`.

### `packages/codegen/src/emitters/inputs/small-modules.ts::IndexEmitInput`

The emit input of `src/index.ts`, which holds no fact.

### `packages/codegen/src/emitters/inputs/small-modules.ts::DescriptorEmitInput`

The emit input of `src/descriptor.ts`. `portable` is present where the grammar has bindings.

### `packages/codegen/src/emitters/inputs/small-modules.ts::PortableGuardsInput`

The modules a bound grammar's descriptor imports its portable guards and kinds from: `surface` for their types, `is` for their values. `map` is the module and the name of the grammar's map type, which the descriptor re-exports so that the package publishes it.

### `packages/codegen/src/emitters/inputs/portable-is.ts::PortableIsEmitInput`

What a grammar's guards module (`portable/is.ts`) is emitted from: its paths, the kinds each token text spells, the kinds with modifier steps (`stepped`) and the modifiers they list, each with its tests (`listed`). The tests read slots, so it holds the slot facts a path function is written from (`PortableReadInput`).

### `packages/codegen/src/emitters/inputs/portable-is.ts::ListedModifier`

A modifier by its name, and for each grammar kind that can have it the plan that tests a node for it.

### `packages/codegen/src/emitters/inputs/portable-is.ts::SteppedGuard`

A kind whose guard has modifier steps: the values its paths keep, each with its narrower ones, and the names it lists in `$modifiers`.

### `packages/codegen/src/emitters/inputs/portable-is.ts::GuardedPath`

One path a guard is written for: the kinds that decide it, those of which only some nodes read there, and, where there are any of those, the name of its test, which the guards module declares and the query module imports. `texts` are the texts a claim reads there, which no kind spells (`guarded-paths.ts::textsClaimedAt`).

### `packages/codegen/src/emitters/inputs/portable-structures.ts::PortableStructuresEmitInput`

What a grammar's structures module (`portable/structures.ts`) is emitted from: the paths the language reads, and `unread`, the other paths of the contract's tree, each with the `$path`s its guard holds for, whether it is a namespace, and the read paths that state its facts (`readsStating`). `stepped` are the kinds with modifier steps, as in the guards module.

### `packages/codegen/src/emitters/inputs/portable-structures.ts::StructuredPath`

A path and the `$path`s of the structures its guard holds for.

### `packages/codegen/src/emitters/pinned/portable-structures.ts::emitPortableStructures`

Writes a grammar's structures module through the pinned builders: `portableStructures(is, kinds)`, the guards of the portable surface, which is the language's guard at each path wrapped so that it also holds for a structure with a `$path` of that path (`structureGuard`). A path's test is `pathsUnder` of the path, or, where an alias or facts in another order add to it, an arrow that tests each root and listed `$path`. A path of the contract's tree that the language has no spelling of gets, in place of a language guard, its guards at the read paths that state the path's facts, or `unreadGuard` where none does, and in the surface's `kinds` a `pathKind` or `namespaceKind`, so both trees of a contract are whole on every language. `kinds` rewrites only the branches that hold such a path and spreads the rest from the language's. A kind with modifiers gets them as steps (`guardSteps`), where a listed one is asked of a structure's `$modifiers` and of anything else through the language's own guard (`listedGuards`). It is a module of its own so that only a program that makes a portable surface loads it.

### `packages/codegen/src/emitters/inputs/portable-is.ts::GuardedKind`

A kind of which only some nodes read at a path: the paths it can read as that hold the guard's path, those that do not (`null` where it may read as none), and whether its bare id holds.

### `packages/codegen/src/emitters/inputs/portable-query.ts::PortableQueryEmitInput`

What a grammar's query module (`portable/query.ts`) is emitted from: the guards' paths, and the modifier plans of each kind and slot.

### `packages/codegen/src/emitters/pinned/small-modules.ts::emitConfig`

Per-package `vitest.config.ts`: test include/env plus `resolve.alias` from `sourceAliases()`, which maps every workspace package's `exports` entry to its `src/` file — package-scoped test runs resolve to source, never to a stale `dist/` build. `passWithNoTests` is emitted only for a grammar that is not stable (`isStableGrammar`), so a freshly bootstrapped grammar with no tests yet runs clean while a stable package fails if its tests go missing.

### `packages/codegen/src/emitters/pinned/small-modules.ts::emitIndex`

The grammar's `index.ts`: the descriptor module (`emitDescriptor`) as the default export (`export * as default`), so `import rust from '@semmetree/rust'` is that module's namespace, with its values and its types under one name, and the descriptor's types again by name. It depends on nothing but the file layout.

### `packages/codegen/src/emitters/pinned/small-modules.ts::emitDescriptor`

The grammar's `descriptor.ts`, the language descriptor. A namespace cannot merge with a `const`, so the descriptor is a module: its values are `name`, `fileTypes` (the model's file types, an empty list for a grammar with none), `kinds` (the grammar's `TSKindId`; a bound grammar's adds `portable`, its portable kinds typed by `PortableKinds`), `is` (the grammar's guards, built by its `guardsWith` with the language's kind test against the module itself, `languageGuards`; a bound grammar's adds `portable`, its generated portable guards, typed by its `PortableIs` and built by `languageGuards`' `shared` builder (`portableGuards`), which checks the language itself), `load`, which imports `./api.js` on demand, and `createEngine`, which imports `@semmetree/common` on the first call and delegates to the one `createEngine` there. Its types are the grammar's types, its options, `IsGuards`, the language API type and `Engine`, the engine type for a surface. At import it loads only the kind-id module, the guards, `@semmetree/common/language` and, for a bound grammar, its guards and path modules with `@semmetree/common/portable/utils` (the portable surface is imported for its types only), so naming the language loads no factories, no wrap, no 824 KB types module and no native binding; `rust.is` and `rust.kinds` work before any engine exists, and every engine's `is` and `kinds` are these objects. The module checks itself against `Language` (`satisfies`).

### `packages/codegen/src/emitters/pinned/portable-is.ts::emitPortableIs`

Writes a grammar's guards module through the pinned builders: the paths nested by segment as one function (`PathTree`), each with its test (`PathTest`), and the grammar's `portableKinds` and `portableGuards`, both made from that function. A test compares the kind id with the kinds that decide the path, and for the others compares the path the kind's path function returns with the paths that hold, each listed: no path is tested by its beginning. Where only one path of a kind fails, it compares with that one. A set of paths or of more than three kinds is one shared function. A test that reads the node is a constant of its own, exported for the query module and shared by the paths that have the same one (`GuardedPath.test`); a test of the kind alone stands where it is used. A path a claim reads texts at has a test of those texts beside it (`guards.ts::TextTest`), one function for the paths that list the same ones. A kind with modifiers is made by the tree's third function (`PathTree`), with the values its paths keep and, for each name it lists, a test written from the read table: a `switch` on the kind, which answers at once for a kind that always has the modifier and looks into the node for the others. There is one test per name, whatever the kinds that list it. A descriptor loads the module before any engine exists, so its size counts.

### `packages/codegen/src/emitters/pinned/portable-query.ts::emitPortableQuery`

Writes a grammar's query module through the pinned builders: `queryPaths`, which gives the kinds of a path and its guard's test where they do not decide it, and `queryModifiers` and `querySlotModifiers`, which give the plan of a modifier. Each is a `switch`. A plan that several kinds or slots share is one constant, handed to the native walk as it is.

### `packages/codegen/src/emitters/engine.ts::renderEngineEmitInput`

What `src/render-engine.ts` depends on: the grammar's name and its root type's.

### `packages/codegen/src/emitters/engine.ts::apiEmitInput`

What `src/api.ts` depends on: the language API's type names, the root kinds, the builder modes and their modules, the trivia builders, and, for a bound grammar, the specifiers of its portable surface and table.

### `packages/codegen/src/emitters/grammar-runtime.ts::backendEmitInput`

What `src/backend.ts` depends on: the grammar's native loader, binary and platform package, and the render node ABI the loaded build must report.

### `packages/codegen/src/emitters/inputs/engine-modules.ts::BuilderModeImport`

One builder mode of the language API: the mode, the module its builders are in and the alias that module's `ir` is imported as.

### `packages/codegen/src/emitters/inputs/engine-modules.ts::RenderEngineEmitInput`

The emit input of `src/render-engine.ts`.

### `packages/codegen/src/emitters/inputs/engine-modules.ts::ApiEmitInput`

The emit input of `src/api.ts`. `portable` is present for a grammar with a portable surface.

### `packages/codegen/src/emitters/inputs/engine-modules.ts::PortableModulesInput`

The portable modules a bound grammar's `api.ts` names: the types of its surface, its query module, and its build functions and projection, which are loaded on demand, and the module and name of the type that maps the grammar's paths.

### `packages/codegen/src/emitters/inputs/refused-words.ts::RefusedWordsEmitInput`

The emit input of `src/refused-words.ts`: each distinct list of refused words with the name of its function.

### `packages/codegen/src/emitters/inputs/engine-modules.ts::BackendEmitInput`

The emit input of `src/backend.ts`.

### `packages/codegen/src/emitters/inputs/consts-options.ts::OptionArm`

One value an option may take, as a fact: a kind by its `member`, a kind with no name by its `id`, `blank`, or a delimiter bitflag member. The form says which import the written module needs; an arm of any other kind is refused where it is resolved.

### `packages/codegen/src/emitters/inputs/consts-options.ts::HintAlias`

`WhitespaceKindId` or `LayoutKindId`, the two union aliases the options module re-exports.

### `packages/codegen/src/emitters/inputs/consts-options.ts::HintLeaf`

The end of a hint path: an alias, or the arms the site admits.

### `packages/codegen/src/emitters/inputs/consts-options.ts::HintBody`

The sites under one hint path, each a named member holding another body or a leaf.

### `packages/codegen/src/emitters/inputs/consts-options.ts::HintMember`

One optional member of a hint body: its camel-cased `key` and what it holds.

### `packages/codegen/src/emitters/inputs/consts-options.ts::LabelInput`

A label root of the options module: its key and its hint body.

### `packages/codegen/src/emitters/inputs/consts-options.ts::OptionsEmitInput`

Everything `src/options.ts` is written from: the label roots, the indent characters, the line-ending arms and whether lists may break (the width option).

### `packages/codegen/src/emitters/pinned/options.ts::emitOptions`

Writes the generated `options.ts` through the pinned builders: the `DerivedOptions` type import, a value import of `Delimiter` only when a label arm is a delimiter, the `./types.js` type imports (`TSKindId` only when a label arm is a kind), the alias re-export, `IndentChar` and `LineEnding` as unions (`never` when empty), `LabelOptions` as nested optional readonly members, and `Options` (with the width flag only when lists may break).

### `packages/codegen/src/emitters/type-expression.ts::tupleParameter`

One labelled member of a tuple type, named for the grammar's `tuple_parameter`: a name, a type, and whether it is optional or a rest. It is valid only as an element of a `tupleType`; a parameter list typed as a tuple (`...input: [input?: I, options?: O]`) is built from these.

### `packages/codegen/src/emitters/type-references.ts::typeParameterTypes`

The types a declaration's type parameter list names: each parameter's constraint and default. Functions, interfaces and aliases share it, both for the import scan and for the pinned renderer's reading of verbatim text ahead of printing.

### `packages/codegen/src/emitters/type-references.ts::itemTypes`

Every type expression an item holds, a namespace's members included. The import scan and the pinned renderer's reading of verbatim text both take an item's types from here, so neither can miss a position the other sees.

### `packages/codegen/src/emitters/type-references.ts::itemValues`

Every value expression an item holds, shared by the import scan and the pinned renderer as `itemTypes` is.

### `packages/codegen/src/emitters/shared.ts::signatureInput`

A helper signature as the item model's signature, which `type-items.ts` prints and the pinned renderer builds. A refusal is intersected with its parameter's type and a rest tuple becomes labelled tuple members. A parameter with a default throws: an item signature has no place for one.

### `packages/codegen/src/emitters/type-items.ts::printSignatureLine`

One function signature as text, under the head the caller gives (`export function name`, `function name`): the type parameter list, the parameter list and the return type. The one place that lays a signature line out, for item functions and for the signatures a text module still writes.

### `packages/codegen/src/emitters/type-items.ts::printTypeParameters`

A type parameter list as text, empty when there are none.

### `packages/codegen/src/emitters/type-items.ts::printParameter`

One parameter as text: rest marker, name, optional marker and type.

### `packages/codegen/src/emitters/inputs/grammar-shape.ts::Json`

A value of `grammar.json`: a string, number, boolean or null, a list of values, or an object of them.

### `packages/codegen/src/emitters/inputs/grammar-shape.ts::GrammarShapeEmitInput`

One grammar's shape file as data: the constant's name, its type alias's name and the shape itself.

### `packages/codegen/src/emitters/pinned/grammar-shape.ts::emitGrammarShape`

A grammar shape module through the pinned typescript builders: the `GrammarJson` type import, the shape as a literal asserted `as const` and checked with `satisfies`, and the alias of its type. A negative number is a unary minus over its magnitude, which is how the grammar reads it.

### `packages/codegen/src/emitters/inputs/grammar-bindings.ts::BindingsRuleInput`

A rule an edit of the generated layer writes, by the authoring call that makes it:
- `field`: a field of that name around the member the edit replaces.
- `text`: a string.
- `member`: the member the edit replaces.
- `blank`: nothing, in the place of a member a copy leaves out.
- `copy`: a copy of a kind's rule, with edits of its own when it is narrowed.
- `alias`: the content shown as a name, or the replaced member shown as it when there is no content.
- `choice`: one of several rules.
- `dynamic`: a rule under a dynamic precedence.
- `widened`: the replaced choice with more members after its own.

### `packages/codegen/src/emitters/inputs/grammar-bindings.ts::BindingsRuleEditsInput`

The edits of a narrowed copy, each at its path in the copied rule.

### `packages/codegen/src/emitters/inputs/grammar-bindings.ts::BindingsEditInput`

What the generated layer does at one path: a rule in the member's place, a `function` of the grammar's symbols (and of the replaced member) that returns one, a `merge` of several kinds under one name, or a `lead`.

### `packages/codegen/src/emitters/inputs/grammar-bindings.ts::BindingsEditSetInput`

Edits applied together, each at its path in the rule as it stands before the set.

### `packages/codegen/src/emitters/inputs/grammar-bindings.ts::GrammarBindingsEmitInput`

One grammar's generated layer as data: the command its header names, the layer it stands over, the hash of its sources, the renames, and each edited kind with its edit sets in the order they apply.

### `packages/codegen/src/emitters/pinned/grammar-bindings.ts::emitGrammarBindings`

A grammar's generated layer (`grammar.bindings.ts`) through the pinned typescript builders. It imports the authoring helpers its edits call and no others: the names are collected as the calls are built. Helpers that tree-sitter's globals already give (`blank`, `choice`, `grammar`, `prec`) are not imported. A kind with one edit set gets it bare, one with several gets an array.

### `packages/codegen/src/emitters/inputs/rebuild.ts::RebuildEmitInput`

A generated rebuild as data: the command its header names, the grammar, the names its engine and the grammar's descriptor are bound to, whether the engine takes strict builders only, the name of the function it exports, and the value that function returns.

### `packages/codegen/src/emitters/pinned/rebuild.ts::emitRebuild`

A rebuild (`examples/*.generated.ts`) through the pinned typescript builders. The engine is bound to its name, and `Delimiter` is imported, only when the value reads them (`referencedValueNames`).

### `packages/codegen/src/emitters/inputs/tests.ts::NodeTestMatcher`

What a test asserts about a value: equality, presence, a length above zero, a substring, or that a call does not throw.

### `packages/codegen/src/emitters/inputs/tests.ts::NodeTestStatement`

One statement of a generated node test: a binding, an expectation, or the check that a node was factory-built.

### `packages/codegen/src/emitters/inputs/tests.ts::NodeTestCase`

One `it` of a generated node test. `knownFailure` is the reason it is skipped, written above it.

### `packages/codegen/src/emitters/inputs/tests.ts::NodeTestBlock`

One `describe` of a generated node test. `knownFailure` is the reason the whole block is skipped.

### `packages/codegen/src/emitters/inputs/tests.ts::NodeTestsEmitInput`

What `tests/nodes.test.ts` says for one grammar: its blocks, and the cases no builder call can build, listed in the file as untested.

### `packages/codegen/src/emitters/value-expression.ts::assertedValue`

A value asserted to `any` or `never`, for an argument or receiver a test passes outside its declared type.

### `packages/codegen/src/emitters/value-expression.ts::nonNullValue`

A value followed by `!`.

### `packages/codegen/src/emitters/value-expression.ts::nullishValue`

`left ?? right`.

### `packages/codegen/src/emitters/value-expression.ts::spreadValue`

`...expression`, as a call argument.

### `packages/codegen/src/emitters/test.ts::nodeTestsEmitInput`

Decides every block of a grammar's node tests from the node map: which kinds are tested, the arguments each builder is given and what is asserted. The values it states are data, so the text of the file is left to whatever writes it.

An alias kind gets no test of its own: it is not on `ir`, and every parent test that seats one exercises its builder.

Every node a test builds passes through the file's `expectBuiltNode`: it has no `$source` member, `isNode` takes it, and its string-key twin (`Object.fromEntries(Object.entries(node))`), the same keys without what makes it a node, is none. That pins the node fact for every built kind of the grammar.

#### body

```text
// Use catalog kinds (parser-symbol universe) as the basis for kindEntries.
// TSGrammar-only kinds (no parser symbol) are excluded from the catalog
// and therefore have no factory to test.
```

#### body

```text
// Branch/container/polymorph tests
```

#### body

```text
// TSGrammar-only kinds (no parser symbol — tree-sitter inlined) can
// never appear at runtime; no factory was emitted for them, so no test.
```

```text
// synthesised group or skipped kind
```

#### body

```text
// Skip kinds whose irKey isn't a valid JS identifier — those are
// anonymous tokens that surface as leaves but can't be accessed
// via `ir.<key>(...)` syntax. The external externals-inheritance
// pass surfaces new such kinds for grammars that declare them.
```

#### body

```text
// Known-failing kind (`expectTestFailures:` in grammar.smtree.ts): emit the
// tests into a scratch buffer, then splice them in as `describe.skip`
// with the declared reason. Skipping at the describe level (rather than
// per-`it`) keeps the override surface to one kind→reason entry.
```

### `packages/codegen/src/emitters/factories.ts::valueStorageValue`

The value a slot stores for a fixed text: the kind id where the slot stores ids, else the text.

### `packages/codegen/src/emitters/factories.ts::kindEnumTextValue`

The value a kind-enum slot takes for a bare text with no value in hand: the generated tests read a slot's first text without walking its values, so the text is matched against the catalog's literal entries and is kept as a string where none spells it. It is the one place a text match is the lookup; every value-bearing site goes through `valueKindIdExpr`.

### `packages/codegen/src/emitters/factories.ts::groupStatement`

The lines of a builder's shared data function that check the parts of the kind's optional group under `verifyStructure: 'runtime'`. A lexed kind has its text made of the stored parts matched against its whole-token pattern (`admitText`), and before that an option that spells the group is refused where the group is absent (`admitGroup`). A kind with no pattern has only the second check, over the group's slots. Each is an optional call on the handle, so with the check off no argument is evaluated. The lines sit in the data function because both storages' builders, the setters that rebuild and the draft builders all run it.

### `packages/codegen/src/emitters/pinned/tests.ts::emitNodeTests`

Builds `tests/nodes.test.ts` from its emit input: the imports, the two engines and `expectBuiltNode`, which every grammar spells the same way, then one `describe` per block inside a `describe.each` over the engines. The `build` parameter is destructured through an explicit `lhsExpression`, because the parameter builder does not choose that layer for a bare object pattern.

### `packages/codegen/src/emitters/value-expression.ts::needsReceiverParentheses`

Whether a value needs parentheses where it is called, constructed, read from or followed by `!`: an assertion, a nullish or an arrow would otherwise take what follows into itself. The text printer and the pinned builder both ask it, as the two type printers ask `needsOperandParentheses`.

### `packages/codegen/src/emitters/value-expression.ts::needsAssertedParentheses`

Whether a value needs parentheses before `as`: a nullish or an arrow would otherwise assert only its last operand.

### `packages/codegen/src/emitters/inputs/id-tables.ts::IdConstantInput`

One constant of a generated id table: the Rust name it is declared by and the parser's id it holds.

### `packages/codegen/src/emitters/inputs/id-tables.ts::FieldIdsEmitInput`

What `src/render/field_ids.rs` is written from: the grammar, which the header names, and one constant per parser field in id order.

### `packages/codegen/src/emitters/pinned/id-tables.ts::emitFieldIds`

Writes `field_ids.rs` through the pinned Rust builders: the parser-tables header, the import of `FieldId`, and one `pub const` per field. The blank lines are `'\n\n'` trivia, since Rust output is written as rendered and no formatter follows.

### `packages/codegen/src/emitters/field-id-rust.ts::fieldIdsEmitInput`

The emit input of `field_ids.rs`: the parser's fields in id order, each under its constant name.

### `packages/codegen/src/util/generated-source.ts::parserTablesNotice`

The sentence a file derived from `parser.c` opens with, without its comment marker, so a string writer and a comment builder share it.

### `packages/codegen/src/emitters/inputs/id-tables.ts::FoldedDisplayInput`

A display id that folds some grammar ids: a node with one of them under it stamps the display id.

### `packages/codegen/src/emitters/inputs/id-tables.ts::KindNameInput`

One arm of `kind_name_from_id`: the id, the string the tree shows for it, and the grammar kind the arm's comment names.

### `packages/codegen/src/emitters/inputs/id-tables.ts::SurfaceKindsInput`

The kind ids of each list `SURFACE_KINDS` holds, and whether the grammar has trivia that isn't whitespace. `inner` lists the kinds a row holds that have an inner side: those whose template renders one, and each kind shown as one of them whose row keeps its own id. A parsed row names its decided kind, so a reader that tests that id and the row's stamp finds nothing for a union member unless the member is listed itself.

### `packages/codegen/src/emitters/inputs/id-tables.ts::KindIdsEmitInput`

What `src/render/kind_ids.rs` is written from: every constant, the constant that must equal the error id, the surface and root kinds, the arms of `decided_kind` and the arms of `kind_name_from_id`.

### `packages/codegen/src/emitters/kind-id-rust.ts::kindIdsEmitInput`

Decides every fact of `kind_ids.rs` from the node map and the parser's tables, and refuses a kind id that doesn't fit a unit cell. Only a unit cell limits the width of a kind id (`UNIT_KIND_BITS`): a record header and a `TextRef` head hold a whole `KindId`, so no per-grammar kind width is emitted.

The `ERROR` constant is followed by an assert that it equals `semmetree_core::types::KindId::ERROR`, so the id TypeScript emits from `ERROR_KIND_ID` and the one the Rust core names can't differ.

### `packages/codegen/src/emitters/pinned/id-tables.ts::emitKindIds`

Writes `kind_ids.rs` through the pinned Rust builders, from its emit input alone. A run of three or more claimed ids is written as a range. A block's final arm is its own kind, `LastMatchArm`. A struct literal takes the renderer's layout, on one line, with its trailing comma kept.

### `packages/codegen/src/emitters/inputs/native-modules.ts::RenderModEmitInput`

What `src/render/mod.rs` is written from. The grammar, which the header names, is all that differs between grammars: every one declares and re-exports the same modules.

### `packages/codegen/src/emitters/pinned/native-modules.ts::emitRenderMod`

Writes `src/render/mod.rs` through the pinned Rust builders: the generated notice, the render module declarations and the re-exports of the dispatch, the hash and the kind ids.

### `packages/codegen/src/emitters/native-crate.ts::nativeCrateInput`

What a crate's `build.rs` and `src/lib.rs` are written from, for one grammar.

### `packages/codegen/src/emitters/inputs/native-modules.ts::NativeCrateEmitInput`

The facts that differ between grammar crates: the grammar's package name, the parser's name (the `tree_sitter_<name>` entry point, which upstream may spell differently), the display name, the render-node ABI and the trivia node type.

### `packages/codegen/src/emitters/pinned/native-crate.ts::emitBuildRs`

Writes a grammar crate's `build.rs` through the pinned Rust builders: it compiles the generated `parser.c` and its scanners as described under `nativeCrateFiles`.

### `packages/codegen/src/emitters/pinned/native-crate.ts::emitLibRs`

Writes a grammar crate's `src/lib.rs` through the pinned Rust builders: the parser entry point, the `EngineGrammar` and record grammar impls, and the engine class from `semmetree_core::napi_engine`.

### `packages/codegen/src/util/generated-source.ts::generatedNotice`

The two sentences a generated Rust file opens with, without comment markers, so a string writer and a comment builder share them.

### `packages/codegen/src/emitters/inputs/render-options.ts::RenderOptionsEmitInput`

What `src/render/options.rs` is written from: the sites, the edge rows, the dense per-kind tables, the whitespace facts, the address trie and the resolve tests.

### `packages/codegen/src/emitters/inputs/render-options.ts::RenderOptionsSpacingSite`

A spacing site's constant name, its row in `SPACING_SITES` and its default arm with that default's strength.

### `packages/codegen/src/emitters/inputs/render-options.ts::RenderOptionsDelimiterSite`

A delimiter site's constant name and its row in `DELIMITER_SITES`.

### `packages/codegen/src/emitters/inputs/render-options.ts::ArmSiteInput`

An edge arm token's kind id and the site its seam reads.

### `packages/codegen/src/emitters/inputs/render-options.ts::EdgeSiteInput`

One kind's `EDGE_SITES` row: its edge sites, their arm sites and its boundary arms.

### `packages/codegen/src/emitters/inputs/render-options.ts::SeatPathInput`

How a wrapper's seat passes through to the node it holds: its unfielded content, or the child a field tags.

### `packages/codegen/src/emitters/inputs/render-options.ts::SeatTableInput`

One dense `SEATS_*` table: per kind id, the site a seated element's after gap reads.

### `packages/codegen/src/emitters/inputs/render-options.ts::RunTableInput`

One slot's run sites: per seat site of an item that ends a run, that kind's own run site, and the one every other kind's run takes.

### `packages/codegen/src/emitters/inputs/render-options.ts::AddressNodeInput`

A node of the address trie: a branch with its children, or a leaf with the sites its address names.

### `packages/codegen/src/emitters/inputs/render-options.ts::RefusalTestInput`

The options object a resolve test feeds in, as JSON, and the message the resolver refuses it with.

### `packages/codegen/src/emitters/inputs/render-options.ts::ResolveTestsInput`

The resolve tests a grammar's addresses allow; a shape no address has is left out.

### `packages/codegen/src/emitters/pinned/render-options.ts::emitRenderOptions`

Writes `src/render/options.rs` through the pinned Rust builders: the site constants, `SPACING_SITES`/`DELIMITER_SITES`/`SITE_SPECS`, the edge rows and `EDGE_ROWS`, the per-kind tables, `spacing_text`, `defaults()`, the address trie, a `Sites` marker implementing `semmetree_core::options::OptionSites` over those tables, `pub type Options`, and the resolve tests. No per-grammar struct, deserializer or resolver is emitted: reading a JS object through the trie and resolving it over a base table live once in core, and this file only supplies the tables. `defaults()` builds `spacing` through `ResolvedOptions::default_spacing`, so every site is already a `SeamArm` at its default arm and strength.

### `packages/codegen/src/emitters/pinned/rust-code.ts::rustKit`

The pieces every pinned Rust emitter writes: module paths of two, three and four names (one helper each, since no one builder type covers a path of any depth), absolute paths into `semmetree_core` (an item of a module, or a member of it), a set of layout kinds, an integer literal, and an escaped string or character literal.

### `packages/codegen/src/emitters/pinned/rust-code.ts::rustCodeOf`

The Rust forms the render module's emitters share, over `rustKit`: calls and
method calls, field access, references, blocks, statements, `Some`, `Ok(())`,
kind ids, option sites, and the types every generated signature names (`types`).

### `packages/codegen/src/emitters/pinned/rust-code.ts::RustItem`

What a Rust expression slot takes: a name, or a built expression.

### `packages/codegen/src/emitters/pinned/rust-code.ts::RustType`

What a Rust type slot takes: a name, or a built type.

### `packages/codegen/src/emitters/pinned/rust-code.ts::RustStatement`

What stands in a generated block: a statement, or a block-like expression that
needs no semicolon.

### `packages/codegen/src/emitters/render-module.ts::RustRenderModuleParts`

What one `emitRenderModule` pass gives: the inputs `node.rs` and `options.rs` are written from, which the pinned builders write afterwards, and the helper slot reads.

### `packages/codegen/src/emitters/render-module.ts::RenderModuleDraft`

The render module before `options.rs` and the hash files are written, with the grammar it was emitted for.

### `packages/codegen/src/emitters/render-module.ts::completeRenderModule`

Writes `node.rs`, `options.rs` and the two hash files for a render module's parts. The hash covers the text of `node.rs` and `options.rs`, so it is taken once both are written.

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderHashEmitInput`

What the two hash files are written from: the grammar, its render module's directory and the hash.

### `packages/codegen/src/emitters/pinned/native-modules.ts::emitHashRs`

Writes `src/render/hash.rs` through the pinned Rust builders. The native module exports the hash as `SemmetreeEngine.renderModuleHash`, and the package's backend compares it with its own copy to detect a binary built from older generated code.

### `packages/codegen/src/emitters/pinned/render-module-files.ts::emitHashTs`

Writes `packages/<lang>/src/hash.ts`, the TypeScript copy of the render module hash, through the pinned builders.

### `packages/codegen/src/emitters/render-module.ts::ModuleWriter`

Writes one module's text from its emit input, as `generate.ts` does through the pinned builders.

### `packages/codegen/src/emitters/inputs/render-module.ts::NodeRsItem`

A piece of `node.rs`, by what it is: the file's head, a struct or enum, a type
alias, a trait impl or function of a type, a render or prepare function of a kind, the
items inside `records_codec!`, the word matcher, the entry points every grammar
shares, the `grammar_nodes!` list, or a size assertion. Each trait has its own input
shape, already resolved, so no piece is Rust text.

### `packages/codegen/src/emitters/inputs/render-module.ts::JoinArmInput`

A `JoinArm` of the core by its member name, `arm`: which sides of a write may join the text beside them. `ends`, when it is there, lists the last characters after which the `next` side applies (`JoinArm::ending`).

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderTestInput`

What an `if` arm of a render function tests. `present` holds when one of the slots is, or, with `inner`, when the node holds inner trivia; `kindIn` when the slot's value is of one of the kinds.

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderStatementInput`

One statement of a render function, resolved: Rust field names, kind ids, site constants and layout kinds, so the emitter only writes it. `slot` renders a view, inside the layout of its unit when it has one. `write` and `writeItems` are what a kind without a body does with a slot: it writes the value, or each item of a list, through its own `Render`. `flank` is given only for the grammar root's edge, and says whether the source flanks that side. `joinsNext` says that the token just written can join whatever is written after it (`RenderSink::joins_next`).

### `packages/codegen/src/emitters/inputs/render-module.ts::SeparatorSpacingInput`

One side of a list's separator: the accessor of the node's own stamp and the site it falls back to, each absent when the list has none.

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderListInput`

What a list slot's view is made of. `items` is absent when the node has no field for the slot, and then the list is empty. `candidates` are the texts of a separator chosen per node, by its kind; `separator` is then the default.

`leading` and `trailing` follow the slot's delimiter modes (`ListDelimiters`). A `mandatory` one is always written, `none` never, and `optional` asks the node's `delimiter` field, which only a list kind has. `opensItems` is a slot stamped `singleElementNeedsLeading`: a list whose one item always spells the separator is one whose separators open their items, as a union's operators do, so a blank line between two items stays before the separator, and one item is led by it whatever the delimiter says. In every other list a separator ends the item before it, so a blank line goes after it.

`singleElement` is a terminated list that writes its separator after a single element (`singleElementNeedsTrailing`), except one of the kinds in `exceptKindIds`: one kind compare, made only when the list holds one element.

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderViewInput`

The local a render function reads a slot through, bound before the first write. `read` is the accessor's value; `template` writes the slot's flanks around it, and nothing when it is absent; `presence` is a flag that renders as a kind's variant; `list` is a list view; `empty` is an empty text, for a slot the node has no field for.

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderFunctionInput`

A kind's render function: its name, the fields trait it reads its node through, its views and its statements.

### `packages/codegen/src/emitters/inputs/render-module.ts::LeafFunctionInput`

A leaf's render function, which writes its text, read through its fields trait. `kindId` is named to the writer first, for a leaf whose edges it reads by kind. A leaf enum has none: it writes its own text. `joinsNext` calls `RenderSink::joins_next` after the text.

### `packages/codegen/src/emitters/inputs/render-module.ts::FixedLiteralFunctionInput`

A fixed literal's render function, which takes no node. `own` is the kind the literal has, and `depth` marks one that moves the depth, which writes nothing when it is rendered alone. `role` says whether the kind owns trivia or is a token.

### `packages/codegen/src/emitters/inputs/render-module.ts::ImplSubjectInput`

The type an impl or a choice's function is written for. `view` marks a record view,
whose name takes a lifetime.

### `packages/codegen/src/emitters/inputs/render-module.ts::KindOfImplInput`

How a type answers whether it is one of some kinds: from the kind it stores (`field`),
from its own `kindIds`, or by the variant held. A variant that holds a node and names no
kind ids asks the node; any other answers from its kind ids, none being no.

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderArmInput`

What a choice writes for one variant. `held` renders the node it holds, `boxed` when it
is behind a box. `fixed` calls a fixed literal's render function, between its kind's
edges when `edgedKindId` is given, and between the sites the holder's seams have for it.
`depth` moves the writer's depth, `blank` writes nothing. `tight` puts a tight seam
first.

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderMatchInput`

A choice's match: the path its variants are named by, the name each binds what it holds
to, and an arm per variant.

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderImplInput`

A type's `Render` impl. `variants` matches the choice, `choice` calls a supertype's
function and `literal` a fixed literal's. `layout` renders a node through its layout,
for its kind id and trivia role, and `verbatim` names the accessor of the source text a
node with a token interior may hold instead. `texts` writes a leaf enum's member, between
its sites when it has them.

### `packages/codegen/src/emitters/inputs/render-module.ts::ChoiceFunctionInput`

The function a supertype's enum, or its record view, renders through.

### `packages/codegen/src/emitters/inputs/render-module.ts::PrepareImplInput`

A type's `Prepare` impl: `nothing` to prepare, through the kind's prepare `function`, or
by the variant held, which is a node, an edged unit's edges, or nothing. `codecOnly` marks a type
no read produces.

### `packages/codegen/src/emitters/inputs/render-module.ts::SeatTargetImplInput`

Where a type's seat is. A node has its own (`kindId`), or passes the question to the slot
it wraps (`through`), or both. A choice asks the node an arm holds, or answers for an
edged unit by its kind id; the variants in `rest` answer none.

### `packages/codegen/src/emitters/inputs/render-module.ts::EdgedImplInput`

A node's `Edged` impl: the kind id its edge row is found by.

### `packages/codegen/src/emitters/inputs/render-module.ts::DelimiterTokenImplInput`

A delimiter token's reads, each by the accessor of its fields trait: the facet that
chooses it, its content and its gate where it has them, and the source text it holds
when nothing chose it.

### `packages/codegen/src/emitters/inputs/render-module.ts::SetFacetImplInput`

The field a delimiter token's facet is set on.

### `packages/codegen/src/emitters/inputs/render-module.ts::FromTriviaTextImplInput`

The trivia variant each layout kind reads as. `holdsText` marks one that keeps the text it
was read from.

### `packages/codegen/src/emitters/inputs/render-module.ts::TriviaSeamImplInput`

What a trivia variant means to a seam: the layout kinds a whitespace variant stands for,
and the step a depth variant moves.

### `packages/codegen/src/emitters/inputs/render-module.ts::TypeAliasInput`

A public type alias.

### `packages/codegen/src/emitters/inputs/render-module.ts::DelimiterSpecInput`

A delimited kind's `DelimiterSpec`: the arms its delimiter is chosen from, the character a
run repeats and how often it may, what closes it, what escapes it, and the content kinds
the choice reads. `gate` lists the spellings that open the content to more.

### `packages/codegen/src/emitters/inputs/render-module.ts::ContentKindInput`

A kind a delimiter's content may hold, by name and id.

### `packages/codegen/src/emitters/inputs/render-module.ts::PrepareFunctionInput`

A kind's prepare function: its name, the prepare trait it takes its `parts` through, and the facts of each
step it has. The order of the steps is the emitter's
(`pinned/render-prepare.ts::prepareFunctionOf`). Fields are Rust field names, sites and tables the names
of their constants in `options.rs`, and `pickingTokens` the wire keys of the slots `slotsPickingTokens` lists.

### `packages/codegen/src/emitters/inputs/render-module.ts::WordMatcherInput`

The grammar's word characters below 128, and the character pairs that join two of its
tokens into a third.

### `packages/codegen/src/emitters/inputs/render-module.ts::RenderEntriesInput`

The types the entry points name: the grammar's node, its record view and its trivia.

### `packages/codegen/src/emitters/inputs/render-module.ts::RecordsCodecItem`

A piece of `node.rs` that can stand inside `records_codec!`, which keeps its items only in
a build with the arena.

### `packages/codegen/src/emitters/inputs/render-module.ts::NodeRsEmitInput`

What `src/render/node.rs` is written from: its pieces in order.

### `packages/codegen/src/emitters/pinned/render-node.ts::emitNodeRs`

Writes `src/render/node.rs` through the pinned Rust builders, each piece by the emitter
of its kind (`renderFunctionsOf`, `renderTraitsOf`, `prepareFunctionOf`,
`renderEntriesOf`). Attribute arguments are written as the token trees they are. Each
piece starts after a blank line, before the comments it already leads with; size
assertions that follow each other stay together.

The generator models the 64-bit layout, so only 64-bit targets assert the exact
size and that each boxed payload exceeds the inline ceiling. A payload can shrink
on a narrower target and still be boxed. Every target checks that each inline
payload fits under the ceiling or equals it.

A macro's braces hold a token tree, not items, so the pieces inside `records_codec!`
are built as items, rendered (`PinnedPrint`), and read back inside the macro with the
pinned engine (`PinnedRead`). The builders' types then check them like any other item.

### `packages/codegen/src/emitters/pinned/render-functions.ts::renderFunctionsOf`

Writes the render functions of `node.rs` through the pinned Rust builders: a kind's, a leaf's and a fixed literal's. Each statement and view of the input is one piece of Rust, and nothing is decided here but Rust's own form: an edge's side is a `Side`, and a fixed literal's body that doesn't end in a text write, which gives the result, ends in an explicit one.

A path is written by a helper of its depth, and a call's arguments by its first and the rest, since that is what the builders' types take.

### `packages/codegen/src/emitters/pinned/render-traits.ts::renderTraitsOf`

Writes the trait impls of `node.rs` and the functions a choice renders through,
each from its own input shape.

- `KindOf` answers from the kind a struct stores, from its own ids, or from the
  variant held. A verbatim value stands for whichever pattern kinds the position
  admits.
- `Render` calls the kind's render function, inside the layout's render protocol
  for a node: a struct passes its own layout, a record view its `RecordLayout`. A
  leaf enum writes its variant's text, with one write for the whole match when no
  variant has sites.
- `Prepare` has one signature; an impl that never reads the context names it
  `_ctx`. An enum with nodes or edges also answers `gap_edges` and
  `source_coordinate` from the variant held, so a list's gap fill reaches the
  edges of whichever kind the item is. Every type the reader
  reads into also reads a coordinate (`read_coordinate`), `AnyNode` among them: a
  render root is a coordinate of it, read when a write lies in its range. A type
  no read produces (`codecOnly`) reads none.
- `SeatTarget` names the context only where it descends. A struct's own seat is
  tried before the slot it wraps. A wrapper keeps its own edges: the descent is a
  separate trait, not an `Edged` delegation, so filling a seat never overwrites
  the wrapper's own kind edges.
- `Edged` gives a node's edge-row id and its base edges. `edges()` answers
  `Edges::NONE` for a node not yet prepared.

### `packages/codegen/src/emitters/pinned/render-prepare.ts::prepareFunctionOf`

Writes `prepare_<kind>`, generic over the kind's prepare trait (`<Kind>Prepare`,
which the derive emits from the struct's stamps), so one body prepares the struct
and a record alike. It takes every place at once (`prepare_parts`) and writes each
through its handle's core trait (`semmetree_core::prepare`): the layout through
`LayoutTarget`, a slot through `SlotTarget` (and `SeatSlot`, `UnitSlot`, `ArmOf`
where its stamp gives it them), a print setting through `Setting`. Every
operation, a read as well as a write, passes the overlay the function takes beside
the node: a record's facts go there, since a record is never rewritten. A read's
answer borrows from the handle alone, so a call that reads into the argument of a
write first binds what it read.

The steps stand in one order, and a kind has only the ones its input names:

1. The layout, leaves included: a trivia entry that is a source coordinate takes
   its kind's edges there, as a coordinate in a slot does.
2. The grammar root's flanks, from its layout or its side record (`root_flanks`),
   on the sides the wire left unset.
3. The kind's own base edges, from its edge row.
4. Each repeated slot's separator gaps, from the classes its stored layout holds.
5. The seats: each seated element's gap into that element's own `after` edge. The
   core walk skips the last present element, since a child's edge is written at the
   end of its own body and cannot know whether a sibling follows.
6. A list's delimiter, then its separator: from its slot's stored separator before
   its site, so every gap of a rebuilt list writes the list's separator.
7. A choice option the caller left unset, from its site's resolved arm. A value the
   caller set is never replaced.
8. The children.
9. A delimited kind's delimiters, chosen over the rendered content.

The order matters: a seat fills the child's base edge only when unset, and the
child's own prepare fills that same edge from its kind's row, so the parent seats
before the child sees it.

### `packages/codegen/src/emitters/pinned/render-entries.ts::renderEntriesOf`

Writes what every `node.rs` holds alike: its header comment, allowed lints and
imports (`head`), the word matcher, and the entry points.

`render_root` is the grammar's one root writer; a native root's dispatch and a
record's render both call it, each with its own document test. `write_source_root`
writes a coordinate root: a depth token rendered alone writes nothing
(`RenderSink::standalone_depth`), so its depth move never reaches a writer that
holds no owner to close it. A coordinate written inside a render goes through
`write_coordinate` and keeps its depth move.

`render_record`, inside `records_codec!`, renders the record a root cell names. A
parsed root with no write in its range renders as its row's coordinate, so an
untouched parsed node renders as its source bytes. Any other root is prepared into
a fresh overlay and read through `AnyNode`'s record view over it. Built input is an
`ArenaRead` borrow, so native-owned records and caller-owned chunks take the same
path without a copy.

`render_node_parts` is the entry the napi engine calls: it prepares the whole tree
before a single byte is written, so a coordinate the sources cannot resolve fails
before the writer exists.

The module allows a name that is no camel case, since a token with no name is named
for its text's code points, and an unused variable, since a render function takes its
node whatever it writes. It allows `clippy::large_enum_variant` because the generated size
assertions (`SizeAssertionInput`) enforce the payload ceiling in both directions.
See [Clippy policy](../clippy-policy.md) for the CI command and the separate
legacy-deserializer exception.

### `packages/codegen/src/emitters/inputs/render-module.ts::RustTypeInput`

A Rust type as data: its name, its generic arguments (`true` is a const argument), and its path when it is named in `semmetree_core` or one of that crate's modules. The boxing rule sizes the same types the builders write.

### `packages/codegen/src/emitters/inputs/render-module.ts::RustAttributeInput`

An outer attribute: its name and, where it has them, its arguments (`RustArgumentInput`).

### `packages/codegen/src/emitters/inputs/render-module.ts::RustFieldInput`

A struct field with its attributes. `public` is `false` for a field only its own module reads, like a node's height.

### `packages/codegen/src/emitters/inputs/render-module.ts::RustVariantInput`

An enum variant with its attributes and the one type it holds, or none for a unit.

### `packages/codegen/src/emitters/inputs/render-module.ts::RustDeclarationInput`

A public struct or enum of `node.rs`: its attributes, its name, and its fields or variants.

### `packages/codegen/src/emitters/inputs/render-module.ts::SizeAssertionInput`

A `const` assertion on a type's Rust size, which fails the Rust build when the byte rule (`boxed-payloads.ts`) sized the type wrong. `exactly` holds for one size on 64-bit targets; `over` and `within` put a choice's payload on its side of the payload ceiling, boxed ones over it. Each assertion is its own item, so one build reports every type sized wrong.

### `packages/codegen/src/emitters/rust-types.ts::rustType`

A type `node.rs` names without a path.

### `packages/codegen/src/emitters/rust-types.ts::coreType`

A type at the root of `semmetree_core`, named by its absolute path.

### `packages/codegen/src/emitters/rust-types.ts::coreModuleType`

A type in a module of `semmetree_core`, named by its absolute path.

### `packages/codegen/src/emitters/render-module.ts::Declared`

One struct or enum of `node.rs` with the text of the impls that follow it. That text is written only once the boxed payloads are known, since an arm that hands a boxed payload on unboxes it; the declaration is what decides them.

### `packages/codegen/src/emitters/boxed-payloads.ts::nodeSizesOf`

The size in bytes of every declared struct and enum on a 64-bit target, by name, from declarations whose payloads are already boxed. Each becomes an `exactly` assertion (`SizeAssertionInput`).

### `packages/codegen/src/emitters/inputs/render-module.ts::RustArgumentInput`

One argument of an attribute, as the node derive reads it: a path, a number, a string, a list, a tuple, a choice of values (`A | B`), a call, or a name with its value. `kindIds` is a slice of kind ids by number, which an edge part's gate tests against.

### `packages/codegen/src/emitters/rust-arguments.ts::rustArg`

Builds attribute arguments (`RustArgumentInput`). `either` gives a single value as it is, with no choice around it.

### `packages/codegen/src/emitters/node-projection.ts::kindArg`

A kind's constant as an attribute argument, `kind::X`.

### `packages/codegen/src/emitters/node-projection.ts::listedTokens`

The anonymous tokens a slot shows under a visible named kind, as regex's `-` under `class_character` at the ends of a range. The reader's `listed` argument and `client-utils.ts::namedUnitsAt` both take it.

### `packages/codegen/src/emitters/rust-arguments.ts::orderedKindIds`

Kind ids as a generated slice lists them: each once, in ascending order.
