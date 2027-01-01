# `packages/tools/src/vocabulary` — Function Glossary

The vocabulary feature tool, `semmetree tool vocabulary-features`. The vocabulary under `packages/types/src/vocabulary/` has two authored parts:

- **The base:** the namespace files.
- **The feature folders:** `features/<name>/`, nested where one feature extends another. Each folder has a marker interface in its `index.ts` and stub files that mirror the base's namespace files.

The tool reads both and plans which feature owns which kind and member. It then generates the two files the folders imply:

- `augment.ts` merges each feature's kinds and gated members into the base namespaces and declares every level's `Any`.
- `features/index.ts` exports every marker.

`--write` writes them. `--check` reports a planning issue or a generated file that differs from what the folders generate; the tool's test holds the same check at a ceiling of none. The tool, the bindings inventory and codegen read the vocabulary through one reader, `codegen/src/bindings/vocabulary.ts::readVocabularySource`.

---

### `packages/tools/src/vocabulary/plan.ts::plan`

The planner. It works in five parts.

**Kinds.** Every base kind and every kind a feature declares, keyed by path. These are issues:
- a path declared twice;
- a qualified name two declarations give different paths (the later declaration is left out);
- a kind a feature declares in a namespace no base file declares, since only the base adds a namespace and its key in the context;
- a parent that is not a kind;
- a parent that is not a level above the kind (a prefix of its path);
- a fact a path keeps that no feature declares a value of, or that no kind takes;
- a line that names what is no value of its fact, or that takes no value where no kind above it takes one;
- a path segment that the path before it declares as a flag (`flagSegments`);
- two unrelated features that declare one flag, at the kind and at a kind beneath it (`flagOwners`);
- a base kind under a kind a feature adds.

A feature kind under another feature's kind is only a note, when its own feature does not extend that feature.

**Members.** Each member-only stub declares its members at the kind with the same qualified name, gated by its feature. A stub for a kind the vocabulary does not declare is an issue.

**Ownership and inheritance lines.** `ownership` decides who owns each member at each kind. Then, along each inheritance line, nothing but the owning feature may declare an owned member at a kind above or below. Otherwise the gated and the ungated declarations would disagree in every context that lacks the feature. A kind that a feature adds beneath the owning kind may still declare the member itself, with the type the owner gives it: its declaration replaces the inherited one (`SubKindOf` leaves that out), so the kind has the member with or without the owner's feature. A base kind may not, since the member would then stand in every language. A line whose declarations are all gated and unowned has no owner, and `ownership` has already reported it.

A member that some kinds gate while base kinds leave it ungated is a note naming those kinds; it is probably one feature's member left in the base.

**Restated members.** Each kind's `restated` is `restatedAt`, computed once every member-only stub has declared its members. A kind may redeclare any member it inherits: the list is derived, not checked against what its heritage names, and `--write` puts it there.

**Levels.** Computed by `levels`, over the kinds.

**Direct references.** `directReferences` reports, as issues, the members that reach a restated kind without the slot table.

**Aliases.** Every alias of the base and the features (`declaredAliases`) joins the levels above it. These are issues: a path that is already a kind or a namespace; two owners; a target that is neither a kind nor a namespace; a path that is not its namespace and its target's last segment, where it may not depart from it (`aliasIssues`); a target with kinds beneath it not written as its `Any`; and an alias that closes a cycle through the aliases.

**Shared unions.** Each `AnyWith…` type a feature declares has one owner and lies in a namespace that is a level. A base file declares its own directly.

### `packages/tools/src/vocabulary/plan.ts::ownership`

At each kind, collects each member's declarations: the kind's own (from the base, or from the feature that adds the kind) and the gated ones from member-only stubs. The owner is the first that applies:
1. the kind's own declaration;
2. otherwise, the one optional gated declaration;
3. otherwise, a gated declaration that is the only one.

These are issues:
- two optional gated declarations, meaning two features own the member;
- several required declarations and no optional one;
- a required owner on a kind another feature adds, or on a kind above one, unless one of the kind's `gates` extends the owner's feature. A language with the kind composes all of its gates. Where none brings the owner's feature, the member would be required with a type no value has (`Missing`), which leaves the kind impossible to write.

Every other declaration must restate the owner: required, gated, with the same printed type as the owner's optional declaration, and from a feature that extends the owner's feature. This is how a feature that needs a member requires it. Each restating feature is recorded against the kind in `restated`.

A gated owner is recorded in `owned`. A kind's own declaration is not, since the kind already carries it.

### `packages/tools/src/vocabulary/plan.ts::aliasIssues`

The issues of the vocabulary's aliases. An alias path ends in its target's last segment, and may end in another name in two cases. Inside one sub-grammar it may take the construct's own word, as `type.union` does for `type.expression.binary.logical.or`. Elsewhere it may where the target's last segment already names a kind or a namespace beneath the alias's namespace, at any depth: `declaration.function_expression` covers `expression.function`, since `declaration.function` is the function statement. Another alias that has the segment doesn't count. The check allows the other name and never asks for it. An alias from one sub-grammar to another is `crossingsOf`'s to report, whatever its name.

### `packages/tools/src/vocabulary/plan.ts::flagOwners`

The flags two owners declare at a kind and at a kind beneath it by its path, where the lower one doesn't inherit from the upper. A guard and a builder step use a flag's bare name (`declaration.function.public.default(…)`), so one name may mean only one thing from a kind down. A feature that extends the owner restates its flag and is no second owner. Where the lower kind inherits from the upper, the planner's ownership check reports the same conflict for every member, flags included, so this leaves those pairs out.

### `packages/tools/src/vocabulary/plan.ts::flagSegments`

The path segments that name a flag of the path before them. The flags of a prefix are the ones declared along the inheritance line of its nearest kind. A claim resolves each segment of its path to a kind or to a flag of the kind before it, so a segment that could be both has no single reading: `declaration.member.method.static` cannot be a kind while `static` is a flag of `declaration.member.method`. Each segment is reported once, at the path it ends (`declaration.member.method.static: static is a flag of declaration.member.method`), however many kinds lie below it.

### `packages/tools/src/vocabulary/plan.ts::levels`

The levels are every proper prefix of each kind's qualified name, plus each top-level namespace, so a namespace whose only kind is its root still has a level.

A level's path is the path of the kind with its name. When no kind has that name, it is the parent level's path plus the last segment in snake case.

A level's arms are every kind at or under its path, ordered by qualified name in codepoint order. Abstract kinds and the kinds features add are included, so `Declaration.Function.Any` holds `declaration.function.public`, which `visibility` adds, and `Declaration.Function.Public.Any` holds each public level's refinement.

### `packages/tools/src/vocabulary/plan.ts::checkedFeatures`

The feature-level checks. Each of these is an issue:
- a feature name declared by two folders;
- a parent that is not a feature;
- a folder nested in another feature's folder whose marker does not extend that feature;
- two markers with the same key;
- a key every context already has (a top-level namespace, or `slots`);
- two folders whose names give the same stub alias, or an alias the augmentation reserves (`RESERVED_ALIASES`);
- a stub file the folder's `index.ts` does not re-export.

### `packages/tools/src/vocabulary/plan.ts::RESERVED_ALIASES`

The aliases the augmentation imports for itself: `features` (the markers), `gate` (`In`) and `V` (the vocabulary).

### `packages/tools/src/vocabulary/plan.ts::stubAlias`

The alias under which the augmentation imports a feature's stubs: its folder's base name in camel case (`async-await` becomes `asyncAwait`).

### `packages/tools/src/vocabulary/plan.ts::closure`

A feature together with every feature it extends, transitively.

### `packages/tools/src/vocabulary/plan.ts::under`

Whether a path is at or below another, compared by whole dotted segments.

### `packages/tools/src/vocabulary/write.ts::GENERATED_FILES`

The files the tool generates whole, relative to the vocabulary directory. It also rewrites the restated keys of authored `SubKindOf` heritages and writes each grammar's restated-member test, which lives outside the directory. Everything else in the vocabulary is authored, and the inventory's test checks that no other file says it is generated.

### `packages/tools/src/vocabulary/write.ts::augmentation`

The augmentation.
- **Feature kinds:** each kind a feature adds is declared again in its namespace's module, extending the feature's stub (`interface X<G> extends alias.Q<G> {}`), so the base namespace exports it.
- **Owned members:** each member a feature owns at a kind is merged into that kind as `readonly m?: gate.In<G, features.F, alias.Q<G>['m']>`. Its type is the stub's, and it is present only in a context that composes the feature.
- **Levels:** every level gets `type Any<G>`, the union of its arms.
- **Facts a path keeps:** each value is declared in its namespace (`AccessLevel.Public<G, K>`), and each path a fact gives as an interface that extends `gate.RefinedBy` with the kind that takes the value and the value.
- **Paths:** `Paths<G>` holds each kind at its path, gated on all of its `gates` (`gate.In<G, features.A & features.B, V.Q<G>>`).
- **Flags:** `FeatureOf` maps each feature's flag to its marker, so a contract written as flags is completed to the features those markers extend.
- **The contract tree:** `PathTree<G, M>` nests every vocabulary path, alias paths included, by segment: its build function, its guard or its kind, as `M` says. A guard's `$path` is open under the kind of the path, and of what its aliases reach (`portableKindOfPath`), because a value outside the contract can hold more facts than the contract names; its members leave out the ones `unfit-restated.json` lists for any kind the guard holds for.

Entries are grouped by the module of their top-level namespace and nested into namespace blocks by `nest`. The imports name only what the file uses.

- **Aliases:** each alias a feature owns is declared in its namespace's module, gated on its owner (`type If<G> = gate.In<G, features.F, V.Statement.If<G>>`). A base alias stays in its base file, and a level's arms include the aliases beneath it, the feature's through their gate.

- **Shared unions:** each `AnyWith…` type a feature owns is exported from its namespace's module, ungated.

### `packages/tools/src/vocabulary/write.ts::nest`

Nests entries into namespace blocks by qualified name. Children are sorted in codepoint order with `Any` last. An interface comes before the namespace of the same name, which holds its refinements and its level.

### `packages/tools/src/vocabulary/write.ts::featuresIndex`

`features/index.ts`: every marker exported by name, sorted, so a language composition imports all of them from one place.

### `packages/tools/src/vocabulary/write.ts::restatedHeritage`

Rewrites the restated keys of each `SubKindOf` heritage in one vocabulary file to the list `restatedOf` gives for the declaration's path (the default of its `$path` type parameter). A heritage that already names that list, in that order, is left exactly as it is laid out; any other is written on one line, the parent type first and then the keys as a union of string literals, or the parent alone when the list is empty. A `SubKindOf` that does not directly follow `extends`, such as its own declaration or the one inside `RefinedBy`, is left alone. It returns the text and the paths whose heritage it found, and throws on a heritage whose declaration has no path default.

### `packages/tools/src/vocabulary/write.ts::UnfitRestated`

The restated members known not to fit their parent's member, read from `unfit-restated.json` in the vocabulary folder: per kind path, per member, the reason it does not fit. Each becomes a `@ts-expect-error` carrying its reason above that member's check in every grammar's restated-member test, so the test fails when a member not listed stops fitting and when a listed one starts to fit. Generation refuses an entry that names no restated member, or that no grammar's test checks, so the list only shrinks.

### `packages/tools/src/vocabulary/write.ts::RestatedTestInput`

What `restatedTest` needs beyond the plan: the type name of the grammar's map, the module specifiers of the vocabulary's index and of the map as the test file imports them, the features the grammar's composition holds, and the expected failures (`UnfitRestated`).

### `packages/tools/src/vocabulary/write.ts::restatedChecks`

The restated members one grammar checks, per kind path in codepoint order: each kind's `restated`, where the composition holds the kind (a base kind, or one whose feature it holds), keeping the members whose owner at that kind it holds too (a member no feature owns there is always kept). A kind left with no member is dropped.

### `packages/tools/src/vocabulary/write.ts::restatedTest`

One grammar's restated-member test. For each kind `restatedChecks` keeps, a namespace named by the kind's qualified name holds the kind (`Child`) and its parent instantiated at the kind's path (`Parent`), both at the grammar's map, and one `Fit<Child[m], Parent[m]>` per member, which fails when the member's type is not assignable to the parent's. An expected failure's reason sits above its member's check as a `@ts-expect-error`. Every check stays on its own short line, so formatting never moves a check away from its directive.

### `packages/tools/src/vocabulary/write.ts::UNFIT_RESTATED`

The file in the vocabulary folder that lists the restated members known not to fit (`UnfitRestated`). It is authored; a vocabulary without it has no expected failures.

### `packages/tools/src/vocabulary/write.ts::RESTATED_TEST`

The name of each grammar's restated-member test in its package's `tests` folder. It ends in `.test-d.ts`, so the package's own type-check covers it.

### `packages/tools/src/vocabulary/index.ts::generate`

Plans the vocabulary. When the plan has no issues, it renders both generated files, every authored file holding a `SubKindOf` heritage with its restated keys rewritten (`restatedSources`), and each binding grammar's restated-member test (`restatedTests`). The generated files and the tests are formatted the way codegen formats its output (`formatSource`), so the check compares them byte for byte; an authored file changes only where a heritage's list does. When the plan has issues, it renders nothing, so a broken tree is reported rather than thrown by the writer.

### `packages/tools/src/vocabulary/index.ts::unclaimedDefaultForms`

Each default form the vocabulary gives by name (`Path`) that no portable language's bindings give to a claim of that path, their synonyms resolved. `generate` refuses the vocabulary with them: such a name says nothing, and where every language has one kind on the path, no generation would miss it. A vocabulary that no language composes isn't checked.

### `packages/tools/src/vocabulary/index.ts::drift`

Each file the tool writes that is missing, or that differs from what `generate` renders: a generated file, an authored file whose restated keys are out of date, or a grammar's restated-member test.

### `packages/tools/src/vocabulary/index.ts::vocabularyFeatureIssues`

The gate: the plan's issues, or the drift when there are none. Empty means the vocabulary is consistent and its generated files are current.

### `packages/tools/src/vocabulary/index.ts::run`

`semmetree tool vocabulary-features`. It prints:
- the counts: features, the kinds they add, the members they own, kinds and levels, and the members kinds restate;
- the notes;
- the issues, exiting 1 if there are any.

`--write` writes each file that drifts, and only those. `--check` reports drift, exiting 1 if there is any.

### `packages/tools/src/vocabulary/index.ts::restatedSources`

Every vocabulary file that holds a `SubKindOf` heritage, with the restated keys `restatedHeritage` writes from the plan. Returning each one lets `--check` report an authored heritage whose list is out of date and `--write` fix it. It throws when a kind restates members and no `SubKindOf` heritage declares it, which leaves no list to write them into.

### `packages/tools/src/vocabulary/index.ts::restatedTests`

The restated-member test (`restatedTest`) of each binding grammar whose composition the vocabulary declares, written to `tests/vocabulary-restated.test-d.ts` in the grammar's package, which the package's own type-check covers. Its key is relative to the vocabulary folder, like every other file the tool writes. It reads the expected failures (`UnfitRestated`) and refuses an entry that names no restated member, or that no grammar's test checks.

### `packages/tools/src/vocabulary/plan.ts::Kind::gates`

The features a language must compose to have the kind: its own, those of the kinds on its inheritance line, and for a path a fact gives the one that adds the line taking the value, without a feature another of them extends. `declaration.member.property.private` needs `ClassVisibility` and `AutoAccessors`, since a language without auto-accessors has none that is private. A text kind inherits nothing, so its own feature is its only gate: python has `type.primitive.string` and no bare `type.primitive`. The generated `Paths` and the feature guard both read it.

### `packages/tools/src/vocabulary/plan.ts::composes`

Whether a composition has a kind: it holds every one of the kind's `gates`. A path that is no kind has none to hold.

### `packages/tools/src/vocabulary/plan.ts::Owned`

A vocabulary entry owned by a kind.

### `packages/tools/src/vocabulary/plan.ts::Kind::defaultForm`

The default form of the kind's path, as the vocabulary's reader resolves it (`VocabularySource::defaultForms`).

### `packages/tools/src/vocabulary/plan.ts::Kind::value`

The value a derived path takes, which no declared kind has.

### `packages/tools/src/vocabulary/plan.ts::Plan`

The plan that builds a vocabulary.

### `packages/tools/src/vocabulary/plan.ts::restatedAt`

The members a kind restates, which become its `Kind::restated`: those declared at the kind (its own, and those member-only stubs add there) that a kind above it on its inheritance line also declares, in codepoint order. They are exactly the keys of its parent type that it redeclares, base and augmentations together, so they are the keys its `SubKindOf` heritage names. Naming them stops TypeScript relating each one to the parent's member at the declaration, a check over deferred `Slot` types whose cost grows with everything else the checker has related; each grammar's restated-member test makes that check instead, at the grammar's concrete map.

### `packages/tools/src/vocabulary/plan.ts::crossingsOf`

Lists what crosses a sub-grammar boundary in the vocabulary plan: an alias whose target lies at another level than its own path, and a slot whose type spells kinds of two levels outside an `AnyWith` type. Declaration, expression and statement make up the host level; macro, pattern and type are each a level of their own. The plan carries the list as `crossings`, which `vocabulary-features --check` prints without failing, since a crossing is a finding to weigh rather than a drift.

### `packages/tools/src/vocabulary/builds.ts::LanguagePaths`

What one language with a portable surface does at the vocabulary's paths: the features it composes, the paths its `portableBuild` has a function at (`built`), and the paths whose guard answers true for some bare text (`takingText`).

### `packages/tools/src/vocabulary/builds.ts::LanguagePaths::emptyListsKeptApart`

By path, the list slots this language's build table tells apart from no slot, read from its generated table.

### `packages/tools/src/vocabulary/builds.ts::WithheldBuild`

A path some language that composes it does not build, with those languages, and whether any language builds it.

### `packages/tools/src/vocabulary/builds.ts::UnbuiltPaths`

Withheld paths split in two: `refinedOnly`, a grouping built through a path beneath it, and `unbuilt`, a path nothing is built at or beneath.

### `packages/tools/src/vocabulary/builds.ts::WithheldReport`

The generated list of withheld builds. `builtByNone` holds the paths no language with the feature builds. `builtByOthers` holds, per language, the paths it does not build and another does; a language that has a feature has all of it, so each of those is a gap, and their number only falls.

### `packages/tools/src/vocabulary/builds.ts::languagePaths`

Reads each language's built paths from its generated `portable/build.ts`, and asks the guards of its portable surface (`portable/structures.ts` over `portable/is.ts`) which paths take a text, so both are decided in one place. The candidate texts are the fixed and claimed texts of the language's committed portable tables, which are every text a guard can answer. Every grammar with bindings and a composition counts, stable or not, because each has a portable surface that `withFeatures` can widen. The generated files must be current: regenerate the grammars before the vocabulary.

### `packages/tools/src/vocabulary/builds.ts::portableIn`

The languages with a portable API whose composition the vocabulary declares. A vocabulary of a test declares none.

### `packages/tools/src/vocabulary/builds.ts::withheldBuilds`

The kind paths a contract may not offer to build. A language composes a path when it has each of the path's gates.

### `packages/tools/src/vocabulary/builds.ts::keptApartReport`

The union over every language of the list slots each tells apart from no slot (`emptyListsKeptApart`), by path, sorted: what `empty-lists-kept-apart.json` holds.

### `packages/tools/src/vocabulary/builds.ts::withheldReport`

Sorts the withheld builds into `WithheldReport`. For `builtByNone`, a path is `refinedOnly` when any language builds beneath it; per language, when that language does.

### `packages/tools/src/vocabulary/write.ts::WITHHELD_BUILDS`

The generated file that lists the withheld builds.

### `packages/tools/src/vocabulary/write.ts::languageTables`

The `LanguageFeatures`, `NotBuilt` and `TakesText` augmentations, from which a contract's type works out the builds it offers and the members its guards keep. A vocabulary that no language composes gets neither.

### `packages/tools/src/vocabulary/write.ts::defaultForms`

The `DefaultForms` augmentation: each path whose default form is a path beneath it, with that path (`headOf`). A form that the bindings name has no path and isn't here. A vocabulary without such a path gets none.
