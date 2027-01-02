# `packages/codegen/src/bindings` — Function Glossary

The bindings facts and the derivation over them. The facts are what a grammar's `bindings.scm` states, as the pinned `@semmetree/scm` reads them (`read.ts`). The derivation turns them, with the grammar's slot model, into the vocabulary's kinds, members, refinements and routes.

### `packages/codegen/src/bindings/doc-openings.ts::docOpeningsOf`

How the doc comments of a grammar open, read off the `comment.…doc` claims of its bindings, for the kinds `ofKind` takes. A claim with a `#match?` pattern states its opening in the pattern: plain text after `^`, then optionally the characters that must not follow (`[^x]`, or `([^x]|$)`). A claim that names a kind inside the comment (`(line_comment (line_comment_doc_outer))`) opens with the comment's own fixed start and then that kind's, and is no doc comment where another kind of the same slot opens with more of it (`////` beside `///`), or where what follows that kind's text is refused by its `followedBy`: `/***` and `/**/` for Rust's `/**`. A claim that gives no fixed text either way fails the generation. The answer is used to write each language's test as code; nothing reads it at run time.

### `packages/codegen/src/bindings/doc-openings.ts::openingOfPattern`

The opening a `#match?` pattern states: the plain text after `^`, and what may not follow it. `undefined` for a pattern of any other shape. It is the one reading of such a pattern, for the doc openings and for the doc mark a read strips and a build writes back.

### `packages/codegen/src/bindings/doc-openings.ts::plainDocStartsOf`

Where the text of a plain comment of a kind would read as a doc comment: the kind's doc openings (`docOpeningsOf`) less the kind's own fixed mark. A language without doc comments of the kind has none.

### `packages/codegen/src/bindings/facts.ts::BindingFacts`

What a bindings file says, before the slot model is consulted: the claims (`ClaimFact`, with the kinds enclosing a claim made below the top), the member captures (`SlotFact`: a `rename` of the slot its selector finds, the `presence` of a token, the presence of a `kind` in the slot another member names (a flag), or a `nested` member with the kinds it routes through and the selector of its slot), the containers (`ContainerFact`: the element's selector, every other capture, the selectors of the slots it drops on purpose with the pattern's reason, and the line and text of its pattern), the templates (`TemplateFact`) and the unclaimed kinds (`UnclaimedFact`, each with its reason). `flagsByPath`, stamped by `vocabulary.ts::resolveFlags`, maps each claimed vocabulary path to the names of its flag members, so the routes tell a flag without the vocabulary. Facts come in file order and, within a pattern, in pre-order, which the derivation's first-claim and rename rules rely on. A presence member keeps its token's text (`"async" @isAsync` has the name `isAsync` and the token `async`); codegen resolves the text to a kind id through the stamped public symbol, never by a text lookup of its own.

### `packages/codegen/src/bindings/facts.ts::Anchor`

Which end of its parent's named children an anchored child is pinned to: `first` for a leading `.`, `last` for a trailing one, `only` for both, tree-sitter's meaning. It is `@semmetree/types` `StepAnchor`, so the bindings, the read tests and the query plans spell the anchor one way. As a step's anchor (`routes.ts::SlotStep`, `@semmetree/types` `PortableStep`) it narrows the step to its slot's first, last or only value instead, a node or a unit, or to every one after the first (`rest`), where the captured child follows the slot's anchored first one. An anchor constrains only a step below a claimed node; the reader refuses one anywhere else.

### `packages/codegen/src/bindings/facts.ts::Sibling`

One node child of a pattern node, in order: the selector that finds its slot, with its anchors, and whether it is `bare`, stating nothing below itself.

### `packages/codegen/src/bindings/facts.ts::BindingsSyntaxError`

The refusal of a bindings file that does not parse, with the lines of the regions that did not. It carries the lines across the reader's process boundary, so `read.ts` rethrows the same refusal the reader raised.

### `packages/codegen/src/bindings/facts.ts::PatternReference`

A name a pattern uses: a field, a named node kind or an anonymous token. `bindingIssues` looks each one up in the grammar's parser.

### `packages/codegen/src/bindings/facts.ts::BindingPattern`

A top-level pattern as the inventory's issue check needs it: its line, its source text and every name it references (`PatternReference`), negated fields and an alternation's options included. It is plain data, so it crosses the reader's process boundary; the parsed definition it was read from stays inside the reader.

### `packages/codegen/src/bindings/facts.ts::BindingsRoundTrip`

A `bindings.scm` read and rendered back by the pinned engine: the regions that did not parse and the rendered text. The pin is sound for a file when there are no regions and the text renders byte for byte.

### `packages/codegen/src/bindings/facts.ts::PredicateFact`

A claim's `#…?` predicate: its operator, the capture it tests (`null` for a property predicate such as `#is-not? local`), and its arguments, each a capture or text (`#eq? @name "__init__"` is `eq` on `name` with the text `__init__`). A claim with any predicate, known or not, is never read as unconditional. A read entry tests it on the captured node's text; a build entry pins it. Its `subject` is where the tested capture sits relative to the claimed node (`CaptureSite`), `null` when it tests no capture or the capture is not in the pattern.

### `packages/codegen/src/bindings/facts.ts::CaptureSite`

Where a predicate's capture sits, relative to the node a claim captures: `up` enclosing named nodes of the pattern (0 is the claimed node itself; 1 its nearest enclosing node, the first kind in the claim's `within`), then the `down` selectors from that node to the capture, outermost first. A self-text test is `{ up: 0, down: [] }`; a hidden capture under the claimed node, such as python's `(string (string_start) @_p)`, steps down through the slot holding it; and python's `(decorated_definition (decorator (identifier) @_d) (function_definition) @declaration.member.method.static)` places `@_d` one node up, then `decorator`, then `identifier`. Groups are not nodes, so they count neither up nor down.

### `packages/codegen/src/bindings/facts.ts::KNOWN_PREDICATE_OPERATORS`

The predicate operators the derivation knows. A claim's predicate with another operator is a derivation diagnostic (`Derivation.unknownPredicates`), never silently dropped. `kind-eq` and `not-kind-eq` test a captured node's kind against kind names (`KIND_PREDICATE_OPERATORS`).

### `packages/codegen/src/bindings/facts.ts::KIND_PREDICATE_OPERATORS`

The predicate operators whose text arguments are kind names, not text: `bindFacts` binds them like any other kind, and a portable read test compiles them into a test of the node's type.

### `packages/codegen/src/bindings/derive.ts::unknownPredicates`

Every claim predicate whose operator is not in `KNOWN_PREDICATE_OPERATORS`, one line each, naming the grammar, the operator, the capture and the claim. The inventory prints them when there are any and fails.

### `packages/codegen/src/bindings/derive.ts::derive`

```text
The derivation over every grammar's binding facts and model. In order: resolve
each grammar's routes (`routes.ts::resolveRoutes`: read entries with their pins,
member routes, container unwraps), and make templates hole members of every
claim in their pattern; fold each read entry's own member routes, claim by claim
in file order, into member types (a slot route's slot resolved, a presence or
a flag an optional `boolean`, a nested member its named kind or the kinds of the slot its
selector finds in its parent. A nested repeated capture remains a required collection even
when its empty wrapper is absent; a single capture stays optional, including one whose
captured wrapper resolves to a list.
A member is optional when some kind the path is read from in that
grammar does not carry it, a supertype counting as none since its forms stand in for it). An
entry a form inherits from its supertype's claim folds in only when that path is the form's own
vocabulary kind (`GrammarRoutes.vocabOf`): a form its own claim names by another path brings its
members there, so the supertype's path gets none of them. Fold pinned claims into refinements, each pin
named by the kind's converged member (a capture on the field renames it)
rather than by the grammar's field; assign container captures to
the kinds the element slot names directly; collapse the leaves of a host
namespace or a sub-grammar (`HOST_NAMESPACES`, `SUB_GRAMMARS`) when the
namespace itself is admitted; and report inclusion cycles, the containers
whose captures have no direct target, the container slots no capture names,
and the unmapped placeholders.

A container's captures land only on the kinds its element slot names directly,
by their direct claim (the first two steps of the resolution below), never on a
kind reached through a supertype or a further container: a capture spread
through a supertype would give every kind of a namespace a member only one
wrapper carries. A kind split into variants is not such a supertype: its
forms (`routes.ts::formsOf`) are the one kind's, so each form's direct claim is
a target. A container whose element slot names no directly claimed kind
carries information of its own, so its captures are reported (`untargeted`)
instead of placed, and the bindings claim the container as a vocabulary kind.
A container also reads as its element only when nothing else it holds is lost:
every non-layout slot besides the element is captured (a token capture keeps
the slot whose terminals hold its text) or dropped on purpose, and each other
slot is reported with its pattern (`uncaptured`). A drop is on purpose only with
a reason: a `@dropped` slot whose pattern gives no non-blank `#set! reason`, and
a `@dropped` node that names no slot, are reported the same way. A wrapper that keeps a slot
of its own beside its element is claimed as a kind instead.

A grammar kind in a slot resolves to the first of: a claim placed by the
enclosing kinds it sits in; its own claim; nothing, when it is unclaimed; a
minted text, the enum's texts, or a keyword or punctuation literal; its
element, when it is a container; its supertype's subtypes, each resolved the
same way, when at least half of the subtypes that carry a kind resolve, and at
least two of them when two or more carry one (a whole namespace is admitted
only when every claimed kind in it is covered). A subtype that resolves to a
keyword or punctuation literal alone carries no kind and does not count, so
python's `_match_block` resolves through `match_block_block` although
`match_block_empty` holds only a newline; otherwise an `<grammar:kind>`
placeholder. A container is a kind with a container unwrap among the routes
(`routes.ts::containerOf`). The element slot's terminals and kinds resolve with the container added to
the chain of enclosing kinds, and a container never resolves through itself.
A layout slot is never a member (`routes.ts::isLayout`). A resolution is a
list when the container is a list or a part is, and scalar when a part is
scalar, so a member admitting both reads `T | T[]`.
```

### `packages/codegen/src/bindings/derive.ts::unmappedToken`

The `<grammar:kind>` placeholder for a grammar kind no claim maps, named by the grammar kind itself.

### `packages/codegen/src/bindings/derive.ts::inclusionCycles`

```text
The cycles in the per-grammar set-inclusion graph (a union admitting a namespace
that admits the first back), of any length: every strongly connected component
of more than one union is reported once, as `<grammar>: a <-> b <-> c`.
```

### `packages/codegen/src/bindings/derive.ts::levelSlots`

```text
A level's members: the union over every kind beneath it by path and every
refinement that names it as parent, `T | T[]` where multiplicity disagrees. A
member is required only when the level's own claim carries it in every
claiming grammar and every claimed child by path carries it required; a
literal refinement declares only its pin and so inherits the rest. A claim a
content predicate determines (`#eq?`, `#match?`) declares no members of its own
and inherits the level's, so it neither relaxes a member nor counts as a grammar
that fails to carry it. A level no
grammar claims takes a member as required when every claimed child does.
```

### `packages/codegen/src/bindings/derive.ts::Resolution`

What a grammar kind or slot resolves to as a member type: its type tokens (vocabulary paths, `text:` and `literal:` spellings, `boolean`, and `<grammar:kind>` for an unmapped kind), and whether it holds a list or a single value.

### `packages/codegen/src/bindings/derive.ts::SlotFacts`

One member of one vocabulary path as the grammars together describe it: the union of its type tokens, whether any grammar leaves it optional, whether it is a list anywhere or a single value anywhere, and which grammars supply it. It is mutable while the derivation folds the grammars in.

### `packages/codegen/src/bindings/derive.ts::Refinement`

A vocabulary path that refines its parent by literals rather than members: the parent path, and per member the literal texts its pins fix.

### `packages/codegen/src/bindings/derive.ts::Derivation`

Everything the vocabulary derivation finds across the bound grammars, which the inventory prints and checks against the authored vocabulary: the claimed paths and their prefixes, who claims each, the paths derived from content predicates, refinements, template holes, members per path, set-inclusion cycles, and the report lists (untargeted containers, uncaptured slots, unmapped references with their counts, unknown predicates, wildcard containers, wildcard claims with unrouted members, forms left with no entry for their supertype's claim).

### `packages/codegen/src/bindings/derive.ts::facts`

A fresh, empty `SlotFacts`.

### `packages/codegen/src/bindings/derive.ts::isVocabularyKind`

Whether a member type token names a vocabulary kind, as opposed to an unmapped kind, a text or literal spelling, or `boolean`.

### `packages/codegen/src/bindings/derive.ts::scalarOf`

A single-value `Resolution` over the given tokens; it is a scalar only when it has a token.

### `packages/codegen/src/bindings/derive.ts::collect`

Folds one grammar's templates and claims into the derivation's path set: each template's target and holes become the holes of the paths it serves, every claimed path is recorded, and a claim with predicates marks its path as content-derived for that grammar.

### `packages/codegen/src/bindings/derive.ts::KEY_SEPARATOR`

The separator in an inclusion key, a character no grammar or kind name contains.

### `packages/codegen/src/bindings/derive.ts::inclusionKey`

The key of one grammar's kind in the set-inclusion graph, so the same kind name in two grammars stays two nodes.

### `packages/codegen/src/bindings/derive.ts::childrenOf`

The paths one segment below a path, among the claimed paths and their prefixes, sorted.

### `packages/codegen/src/bindings/derive.ts::claimedBeneath`

The path itself and every claimed path beneath it that is not a refinement, sorted: the kinds a namespace's union spans.

### `packages/codegen/src/bindings/derive.ts::Scalar`

The member types that are plain values rather than kinds.

### `packages/codegen/src/bindings/facts.ts::VOCABULARY_DIR`

The authored vocabulary's directory, `packages/types/src/vocabulary`. The inventory reads the vocabulary from it, and the bindings hash covers its sources.

### `packages/codegen/src/bindings/facts.ts::RefinementKind`

How a refinement claim tells its nodes apart from the claim it refines: a predicate on the captured text, a literal pinned in a field, a token in the pattern, or a child pattern.

### `packages/codegen/src/bindings/facts.ts::RefinedClaim`

A claim with what it refines: `refines` is the deepest path, among all the claims on the same kind in the same placement, that the claim's path extends, so claim order never decides it; and `refinement` is how it tells its nodes apart. A top-level claim that refines nothing still carries a refinement kind when it pins something (a predicate, a field literal or a token); one that pins nothing has none and is a plain claim. `basePath` is, for a tested claim that refines nothing, the path of its kind's base: the untested claim on the same kind in the same placement whose reading the claim's replaces where its test holds, though the claim's path lies outside it (`basePathOf`). It is kept apart from `refines`, which the vocabulary and the grammar layer read: a literal split on a claim that refines nothing mints its kind whether or not the claim has a base.

### `packages/codegen/src/bindings/facts.ts::refinementKindOf`

The claim's `RefinementKind`, in order: any predicate, then any field literal, then any token, else a child pattern.

### `packages/codegen/src/bindings/facts.ts::refineClaims`

Every claim as a `RefinedClaim`, derived from the claims and the forms each kind takes (`formsOf`, passed by the caller), so the reader stays a reader and every consumer refines the same way. A claim refines the deepest claim at a prefix of its path in the same placement, on its own kind or on a supertype its kind is a form of. A form's claim that refines a supertype's claim and tests nothing of its own (no predicate, field literal, token or child pattern) is no refinement: the form's kind tells its nodes apart, so the claim names the form. A wildcard or group claim refines nothing. A tested claim with no such parent takes its kind's base as `basePath` (`basePathOf`), by path facts over the vocabulary's `namespaces`, passed by the caller.

### `packages/codegen/src/bindings/facts.ts::bindSelector`

Binds a selector and its after/adjacent selectors through the kind mapping and the field mapping of their shared owning kind. Portable capture names stay unchanged.

### `packages/codegen/src/bindings/facts.ts::bindFacts`

Binds all grammar kind and field references in claims, member routes, containers and their selectors. Field mappings are scoped to the original owning kind; predicates, literals, nested paths, anchors and lead matches use the same mapping. Portable paths, member names and templates stay unchanged. The input supplies the field mapping, beside the existing kind mapping: the canonical binding patch effects through `boundFieldNameOf`, keyed for an alias kind by the kind it is stored as.

### `packages/codegen/src/bindings/facts.ts::bindSite`

Binds a capture site from the claimed kind, or its counted enclosing kind when `up` is nonzero, through the owning kind of each down step.

### `packages/codegen/src/bindings/vocabulary.ts::readVocabularySource`

Reads the vocabulary's declarations structurally, never by matching lines or calling the compiler. Each file is parsed in the pinned child by the pinned build's TypeScript package (`runPinned`; `pinned-vocabulary.ts::vocabularyDeclaredInProcess` and `vocabularyFeatureIndexInProcess`), so a regeneration of `packages/typescript` cannot move how the vocabulary reads; a failure names its file. This process lists the files and assembles what the child returns:

- **Base kinds:** the namespace files (every top-level source but the augmentation) give the base kinds, each an interface with a string-literal `$kind`. An interface there without one (the context's typemap, `Unmapped`) is not a kind.
- **`modules`:** maps each top-level namespace to the file that declares it. That file is the module the augmentation's `declare module` block for the namespace names.
- **Feature folders:** read whenever `features/` exists (`readFeatures`).

### `packages/codegen/src/bindings/vocabulary.ts::readVocabulary`

The vocabulary as the bindings consult it, assembled from `readVocabularySource`:

- A stub that declares a `$kind` is a kind of its own.
- A stub that does not declare one adds its members to the kind with the same qualified name.
- A member declared more than once is optional when any declaration of it is optional, which is how the augmentation gates it.

Every kind is keyed by its `$kind` and carries its own members (each optional or required, and a flag when `Member.flag` says so), and its parent. The paths derived from the facts a path keeps (`path-facts.ts::pathFacts`) are kinds too: each has its value's members as its own, the path above it as its parent, and the kind that takes the value as its `owner`. `members(path)` adds the inherited members, nearest first. So `declaration.function.public.restricted` has the `path` that `scoped-visibility` gives the level `Restricted`, beside what a function has. `flags` is every name some kind or stub declares as a flag. An interface with no `$kind` and no kind of the same name is not a vocabulary kind.

### `packages/codegen/src/bindings/vocabulary-paths.ts::VOCABULARY_PATHS_FILE`

Where the vocabulary path list is written: `packages/common/src/portable/vocabulary-paths.ts`. It sits in the runtime package because `@semmetree/types` holds no runtime values and every top-level file in the vocabulary folder is read as a vocabulary source (`isVocabularySource`).

### `packages/codegen/src/bindings/vocabulary-paths.ts::emitVocabularyPaths`

The source of the vocabulary path list: every kind path of the vocabulary (`readVocabulary`'s `kinds`, which includes the kinds features declare), sorted by code point, one quoted path per line, in a frozen `vocabularyPaths` array declared `as const`, so its element type (`VocabularyPath`) is the union of the paths. After it, the same way, `vocabularyNamespaces`: the vocabulary's namespaces (`Vocabulary::namespaces`). The text is already in the repository's format, so the committed file and this emitter's output compare byte for byte.

### `packages/codegen/src/bindings/vocabulary-paths.ts::emitVocabularyNestedValues`

The source of the module that lists the vocabulary's nested values (`Vocabulary::nestedValues`), sorted by code point, one to a line, in the frozen `vocabularyNestedValues`. It stands in codegen, not beside `vocabularyPaths`, since only generation compares paths by their parts.

### `packages/codegen/src/bindings/vocabulary-paths.ts::VOCABULARY_NESTED_VALUES_FILE`

The file `writeVocabularyPaths` keeps the nested values in, which `portablePathHasFacts` reads.

### `packages/codegen/src/bindings/vocabulary-paths.ts::writeVocabularyPaths`

Reads the vocabulary and writes `emitVocabularyPaths`'s output to `VOCABULARY_PATHS_FILE` and `emitVocabularyNestedValues`'s to `VOCABULARY_NESTED_VALUES_FILE`, leaving a file untouched when it already holds that text. Output holding a character past ASCII is refused (`assertAsciiSource`). The path list belongs to no grammar, so it has one writer, `regenerateGrammars`, which calls this once per run before any grammar generates; the per-grammar generations run in parallel and would otherwise race on the file.

### `packages/codegen/src/bindings/vocabulary.ts::Declared`

One interface as declared, plain JSON so it crosses the pinned child:
- its qualified name, the namespace path plus the interface name;
- its `$kind` string, if it has one;
- its parent, the qualified name its `extends` clause names through `V.`;
- the paths the constraint of its `K` names (`within`) and leaves out with `Exclude` (`without`), which for a value of a fact are the kinds it applies to;
- the names in its tuple of strings, when it is one (`facts`), as `PathFacts` is;
- the fact it is a value of, which its `extends` clause names with `ModifierOf` (`fact`);
- its own property members (`DeclaredSlot`).

A declaration with a `$kind` is a kind (`DeclaredKind`, `isKind`). In a feature folder, a declaration without one adds members to the kind with the same qualified name.

A type alias whose right side is a `V.`-qualified name is an alias (`DeclaredAlias`, `isAlias`): neither a kind nor members added to one.

A type alias named `AnyWith…` is a shared union (`shared`): neither a kind nor an alias.

### `packages/codegen/src/bindings/vocabulary.ts::DeclaredSlot`

A property member, with facts stamped from its parse tree: its name; whether it is optional; whether it is a modifier, its type being the marker `Modifier` (`MODIFIER`; a `boolean` member is data); whether it says that the kind takes a fact its path keeps, its marker naming values (`fact`); the `V.`-qualified generic types it references (`references`, which the planner's direct-reference check reads); and its type as written in the source. Two declarations of a member have the same type when that text is equal, so the planner's restatement check is formatting-sensitive: the engine's query facet exposes no anonymous tokens and no structural rendering of a parsed node, so a type cannot yet be compared by its tokens.

### `packages/codegen/src/bindings/vocabulary.ts::MODIFIER`

The marker type a modifier is declared with (`utils.ts::Modifier`).

### `packages/codegen/src/bindings/vocabulary.ts::MODIFIER_OF`

The marker type that names the fact a kind is a value of (`utils.ts::ModifierOf`).

### `packages/codegen/src/bindings/vocabulary.ts::REFINED_BY`

The name of the helper a derived path extends (`utils.ts::RefinedBy`), which only the generated augmentation writes.

### `packages/codegen/src/bindings/vocabulary.ts::PATH_FACTS`

The name of the tuple that lists the facts a path keeps (`utils.ts::PathFacts`).

### `packages/codegen/src/bindings/vocabulary.ts::MODIFIED`

The name of the helper that types a kind made of text with the modifiers its texts carry (`utils.ts::Modified`).

### `packages/codegen/src/bindings/vocabulary.ts::EXCLUDE`

TypeScript's `Exclude`, with which a value's `K` leaves out some of the kinds beneath those it names.

### `packages/codegen/src/bindings/vocabulary.ts::ANY`

The name of a level's union, `Any`. In a line that takes a fact it means every value the fact has.

### `packages/codegen/src/bindings/vocabulary.ts::NEVER`

TypeScript's `never`: a member that a kind leaves out, or a fact that a kind beneath takes no value of.

### `packages/codegen/src/bindings/vocabulary.ts::writtenPath`

The path whose claims write a path: the kind that takes the value for a derived path, and the path itself otherwise. A claim's modifiers and its facts of a decorator resolve against it, so `declaration.member.method.static.private_name` is read as a `static` method.

### `packages/codegen/src/bindings/vocabulary.ts::leavesOut`

Whether a path has no member of a name because the nearest kind that declares it says `never`. A value leaves a modifier of its kind out this way (`PrivateName` and `abstract`), and the bindings then give the path no route for it.

### `packages/codegen/src/bindings/path-facts.ts::pathFacts`

The facts a path keeps, with the paths they give (`PathFacts`). It reads them from the vocabulary's declarations: the values from the namespaces named after a fact, which only features declare, and the lines from the kinds' members of that name.

A kind has a path for a value when the value applies to it (`within`, `without`) and a line takes it. Of the lines at the kind and at the kinds above it, the nearest that names the value decides, else the nearest that takes any value. A nearer `never` ends the search. A path gets the facts in `order`, so `extern` stands before the access level, and a value beneath another (`Public.Internal`) gives a path beneath that one's.

A kind that says twice whether it takes a value is refused: two lines that take any, two that name one value, or a line beside a `never`.

### `packages/codegen/src/bindings/path-facts.ts::withoutFacts`

Declarations with the values of facts and the lines that take them left out, so that what reads the vocabulary's kinds and members sees neither.

### `packages/codegen/src/bindings/path-facts.ts::FactValue`

One value of a fact a path keeps: the segments it adds to a path (`Public.Internal` adds two), the kinds it applies to and those it leaves out, its members, and the feature that declares it.

### `packages/codegen/src/bindings/path-facts.ts::FactLine`

What one kind says about a fact: that it takes values, all of them or the ones named, or that it takes none; and the feature that says so.

### `packages/codegen/src/bindings/path-facts.ts::DerivedKind`

A path that a fact gives: a kind like a declared one, with the kind that takes the value (`owner`), the value, the line that takes it (`line`), and the feature that declares the value.

### `packages/codegen/src/bindings/path-facts.ts::PathFacts`

The facts a path keeps, in order, with their values, the lines that take them, and the paths derived from both.

### `packages/codegen/src/bindings/vocabulary.ts::byCodepoint`

The order every vocabulary list follows: plain string comparison (`<`, by UTF-16 code unit), independent of locale, so the output is the same on every machine.

### `packages/codegen/src/bindings/vocabulary.ts::Feature`

One feature folder:
- the marker interface's name;
- its key, the marker's one member, typed `true`, which a language context declares to compose the feature;
- the features its marker extends;
- its folder, relative to `features/`;
- the declarations in its stub files;
- the stub files its `index.ts` does not re-export with a star export.

### `packages/codegen/src/bindings/vocabulary.ts::FeatureIndex`

What the pinned child reads from a feature's `index.ts`: its marker (`pinned-vocabulary.ts::markerKey`) and the files its star exports name.

### `packages/codegen/src/bindings/vocabulary.ts::readFeatures`

Every folder under `features/`, depth first and in codepoint order, each one a feature. A folder nested in another holds a feature that must extend the outer folder's feature; the planner checks this.

### `packages/codegen/src/bindings/vocabulary.ts::readFeature`

Reads one feature folder. Its marker is the first interface in `index.ts` that is one; a folder without one is refused. The stub files are every other source in the folder (`vocabularySources`). Nested folders are read separately, as features of their own.

### `packages/codegen/src/bindings/vocabulary.ts::isVocabularySource`

Whether a path relative to the vocabulary directory is a source the reader reads: a top-level `.ts` file other than the generated augmentation, or a `.ts` file in a feature folder. The generated `features/index.ts` is not read.

### `packages/codegen/src/bindings/vocabulary.ts::vocabularySources`

Every vocabulary source (`isVocabularySource`), as posix paths relative to the directory, in codepoint order. The reader, the bindings hash and the generated-output manifest all take the vocabulary's sources from this one list, so the staleness stamp covers exactly what the reader reads. The manifest adds `EMPTY_LISTS_KEPT_APART`.

### `packages/codegen/src/bindings/vocabulary.ts::modifierSegment`

Reads a claim path whose last segment is a flag of the path before it as that parent path and the flag: `declaration.member.method.static` claims `declaration.member.method` with its flag `static`. The segment is matched in snake case against the camel-case member name. A path whose last segment is a kind, a member that is data, or nothing the parent declares is no flag. A path that names a vocabulary kind and is also a flag of its parent is refused: one name names one thing.

### `packages/codegen/src/bindings/vocabulary.ts::resolveModifiers`

The facts with their flags resolved against the vocabulary. Each flag claim (`modifierSegment`) claims the parent path with its flag (`ClaimFact.modifier`). Each named member whose name is a flag at a path its owner's claims carry, a claim on the owner or on a kind whose forms include it (`routes.ts::formsOf`), is marked a flag (`SlotFact.flag`): a rename capture is then routed as a fact rather than as the slot it captures (`routes.ts::flagRouteOf`), and every flag's route carries the mark (`SlotRoute.flag`), which the query flag table reads. A capture that is a flag at one of those paths and data at another is refused: one name names one thing. It also stamps `BindingFacts.flagsByPath`: a slot read under its own member name, with no capture, is a flag too when that name is a flag at a path the kind is read under, and its slot route carries the mark (`routes.ts::slotsOf`).

### `packages/codegen/src/bindings/pinned-vocabulary.ts::vocabularyDeclaredInProcess`

The interfaces one file declares (`vocabulary.ts::Declared`), kinds and stubs alike, read by the pinned build's TypeScript engine through its typed nodes. It runs in the pinned child (`pinned-reader.child.ts::READS`), never in the workspace process, and imports `@semmetree/typescript` for types only (`parsed`).

### `packages/codegen/src/bindings/pinned-vocabulary.ts::vocabularyFeatureIndexInProcess`

A feature `index.ts`'s marker and the files its star exports name (`vocabulary.ts::FeatureIndex`), read in the pinned child.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::parsed`

A file's statements (`pinned-typescript.ts::parsedTypescript`) with the vocabulary's reading helpers over them. A file that does not parse cleanly is refused, never read from what the parser recovered: a recovered tree can turn a member into a different one (the TypeScript grammar does not parse an optional property named `abstract` without `readonly`). Every name is compared as written, so one spelled with an escape (`\u0046lag` for `Flag`) is refused rather than read as a different name.

### `packages/codegen/src/bindings/pinned-typescript.ts::module`

Codegen's reader of TypeScript sources, run in the pinned build's process: one parse of a file with the pinned TypeScript package, shared by every reader of a `.ts` input (the vocabulary's, `pinned-vocabulary.ts`, and the generated layer's exported strings).

### `packages/codegen/src/bindings/pinned-typescript.ts::typescriptReader`

The pinned TypeScript package's kinds and engine, with the pinned build they come from, loaded once per child and shared by every read; a failed load is forgotten so the next read tries again.

### `packages/codegen/src/bindings/pinned-typescript.ts::TypescriptSource`

The reading helpers over one parsed file: the kinds, the engine, a node's text as written (`spelled`: its source span, or an anonymous token's rendered text) and a node's span.

### `packages/codegen/src/bindings/pinned-typescript.ts::parsedTypescript`

A file's statements and the reading helpers over them. A file that does not parse cleanly is refused, never read from what the parser recovered.

### `packages/codegen/src/bindings/pinned-typescript.ts::isNode`

Whether a child is a node rather than an absent child or the kind id that stands for an anonymous token.

### `packages/codegen/src/bindings/pinned-typescript.ts::exportedStringsInProcess`

The string constants a module exports, by name: each `export const <name> = '<text>'`, in single or double quotes, its text as written between them, escapes included. Other exports, and declarations whose value is not a string, are not read.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::identifier`

A member's or namespace's name as written, refused unless it is a plain identifier (a keyword such as `static` included): a quoted or computed name would otherwise be read with its quotes or brackets as a different name.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::collect`

Walks a file's statements, each read through its wrappers (`unwrap`): a namespace, spelled `namespace` or `module`, adds its name to the scope and is walked in turn, and an interface is declared (`declare`). A module named by a string (`declare module './declaration.ts' { … }`) augments another file and names no namespace, so it is passed over; `augment.ts` is made of such blocks. One that declares a vocabulary kind (an interface with a `$kind`) is refused rather than passed over, since its kind would vanish from the vocabulary.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::unwrap`

The declaration a statement holds, read through every wrapper the TypeScript grammar puts around one: `export`, `export default` and `declare`, and the expression statement a bare `namespace` parses as. The compiler sees each of these as the declaration itself, so the vocabulary reads the same however a declaration is exported or declared.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::Wrapped`

A statement, or what one of the wrappers `unwrap` reads through holds.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::declare`

Records an interface: its qualified name, its path when its `$kind` is a string literal (any other literal, a boolean or a number, makes no kind, as no `$kind` does), its parent (`vocabularyReference`), the kinds its `K` is bound to, and its members (`vocabulary.ts::Member`).

### `packages/codegen/src/bindings/pinned-vocabulary.ts::vocabularyReference`

The vocabulary interface a heritage clause names through `V.`: the first `V.`-qualified type name among its descendants (`engine.query`), however the reference is written, so `SubKindOf<V.X<G>>`, `SubKindOf<(V.X<G>)>` and `V.X` all name `X`. Given a span, only a name inside it counts.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::references`

The `V.`-qualified generic types a member's type annotation references, in source order: the names `V.X<…>` spells, read from the parse tree.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::markerKey`

An interface's marker key: its one property member, typed `true`, named by an identifier or a string. An interface with any other shape is not a marker.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::heritageNames`

The names an interface's `extends` clause gives, each without its type arguments: a marker's parent features.

### `packages/codegen/src/bindings/pinned-vocabulary.ts::exportedFrom`

The file a star export (`export * from './x.ts'`) names, without its quotes.

### `packages/codegen/src/bindings/hash.ts::bindingsSourceHash`

The SHA-256 of a `bindings.scm` and every vocabulary source the reader reads (`vocabulary.ts::vocabularySources`), each keyed by its path relative to the vocabulary directory in posix form, in path order, over their bytes. An edit to, a move of or a deletion of any of them marks the grammar bindings stale; the generated `augment.ts` and `features/index.ts` are not read, so not hashed. Nothing is parsed, so the hash is checked without the scm parser.

### `packages/codegen/src/bindings/hash.ts::grammarBindingsHash`

`bindingsSourceHash` of a grammar's own `bindings.scm` and the vocabulary.

### `packages/codegen/src/bindings/hash.ts::StaleBindingsError`

Generation refused over a grammar's committed grammar bindings: missing, or derived from other sources than the grammar's `bindings.scm` and the vocabulary now.

### `packages/codegen/src/bindings/hash.ts::assertBindingsFresh`

Codegen's check of a grammar's generated layer: it throws `StaleBindingsError` with the message `bindingsStaleness` gives, and passes when that gives none. `generate.ts::compileForGeneration` runs it before it evaluates a package's top layer (`module.ts::assertPackageBindingsFresh`, with the hash `module.ts::loadBindingsHash` reads), so a stale layer is reported as stale and never evaluated. Compiling layer 1 alone (`unbound`) skips it, since that is the compile the inventory regenerates the layer from. The base grammar's own staleness is the generated-output freshness check's.

### `packages/codegen/src/bindings/hash.ts::bindingsStaleness`

Why a grammar's committed grammar bindings cannot be used, or nothing. The grammar has a `bindings.scm`, and its `grammar.bindings.ts` exports no hash, or a hash other than that of `bindings.scm` and the vocabulary now; each message names `REGENERATE_BINDINGS_COMMAND`. A grammar with no `bindings.scm` is never stale. `assertBindingsFresh` throws it, and the inventory's `--check` reports it (`generatedLayerReport`).

### `packages/codegen/src/bindings/grammar-bindings.ts::GrammarBindingsEdit`

One grammar change at a patch position: a field of the member's name. A reference shown under a bound name is a `merge`, not an edit.

### `packages/codegen/src/bindings/grammar-bindings.ts::GrammarBindingsPatch`

An `GrammarBindingsEdit` at a patch path of its rule, in the patch stage's path syntax.

### `packages/codegen/src/bindings/grammar-bindings.ts::GrammarBindings`

The derived grammar bindings: per rule, its patch sets (field edits first, then alias edits); the kind renames; the leads (`leads.ts::deriveLeads`); and the splits. `printBindingsModule` prints it as the `Bindings` the grammar applies.

### `packages/codegen/src/bindings/grammar-bindings.ts::GrammarBindingsResidue`

A claim or member the derivation did not turn into a grammar change, with the cause.

### `packages/codegen/src/bindings/grammar-bindings.ts::GrammarBindingsReport`

What the derivation realized and left: the claim and member totals, the aliases, field renames and field wraps behind the patches, the claims realized as kinds (and those realized by their parent), the members realized as field names and the implicit routes fielded, and the residue. The inventory prints it as convergence.

### `packages/codegen/src/bindings/grammar-bindings.ts::GrammarBindingsInput`

The derivation's inputs: the `bindings.scm` path its diagnostics name (`file`), its binding facts in base names, its grammar evaluated without its grammar bindings (`base`, canonical), the rules of that layer as it evaluates them, before canonicalization (`layerRules`: the coordinates the patches are written in), each vocabulary path's members, the ones its interface declares and the ones it inherits (a member an interface inherits is its member), what every bound name the derivation gives reads (`naming`, a `BoundNaming`: the namespaces the vocabulary shortens and the sub-grammars' sub-namespaces), the grammar's routes as `resolveRoutes` gives them over the model of the grammar compiled without its grammar bindings (`routes`: each claimed kind's member routes and each kind's vocabulary path, `vocabOf`), and that model (`model`), whose forms the claims refine through (`refineClaims`).

### `packages/codegen/src/bindings/names.ts::boundKindName`

The bound name of a vocabulary path: its segments reversed, subkind first, keeping hiddenness, with each segment whose path is one of the namespaces the vocabulary shortens left out (`Vocabulary::shortened`, `vocabularyShortened`). So `declaration.function` is `function_declaration`, a hidden kind's is `_function_declaration`, `declaration.member.method` is `method_declaration` since `declaration.member` is no kind and every name beneath it is unique within `declaration`, `expression.binary.shift.left` keeps `shift` since `left` is a slot of `expression.binary`, and `statement.loop.counted` keeps `loop`, a kind that `counted` refines. The last segment always stays. A name that keeps a sub-grammar's sub-namespace (`Vocabulary::subNamespaces`, `vocabularySubNamespaces`) puts the sub-grammar before it, so the name ends `<sub-grammar>_<sub-namespace>`: `type.expression.binary.logical.or` is `or_type_expression`, and `type.expression` itself is `type_expression`. A name that keeps none ends in its namespace as any other does: `type.literal` is `literal_type`, since it holds no kind, `type.primitive.boolean` is `boolean_primitive_type`, since no top-level namespace is named `primitive`, and `pattern.expression.collection.tuple` is `tuple_pattern`, since `pattern.expression` is shortened. The one place the naming lives; what it reads from the vocabulary is a `BoundNaming`. Callers pass the base rule name's hiddenness by tree-sitter's own convention (`rule-patterns.ts::isParserHiddenName`): a bound name keeps the rule's hiddenness, so the rename never flips it. Parse-tree visibility is a different fact: the catalog stamps every supertype hidden, visible rule name or not.

### `packages/codegen/src/bindings/grammar-bindings.ts::slotFieldName`

A vocabulary member's field name: its camelCase name in snake case, so every slot a member reaches is named by the member.

### `packages/codegen/src/bindings/grammar-bindings.ts::SINGLE`

The rule types with one `content` child, which the patch walk descends at path index `0`.

### `packages/codegen/src/bindings/grammar-bindings.ts::fieldOfReference`

The field a rule holds a reference to a child kind in, if any.

### `packages/codegen/src/bindings/grammar-bindings.ts::targetKey`

What a field request edits: a field of the owner by its name, or the owner's token or symbol it wraps.

### `packages/codegen/src/bindings/grammar-bindings.ts::fieldKey`

The field a request leaves on its owner.

### `packages/codegen/src/bindings/grammar-bindings.ts::deriveGrammarBindings`

```text
The grammar bindings from a grammar's facts, against its grammar evaluated
without them. A placed claim on the grammar's word is refused with
`placed-claim-on-word`, naming the claim, since a word in a role slot stays
the word and the slot names its role. Claims: a kind is named by its first plain top-level
claim, the first in file order as in `resolveRoutes`: that claim renames the
kind to its path's bound name. A further kind named by the same path aliases to
it only when nothing about its shape tells it from the path's first kind
(`sameShapeAs`); otherwise it is kept apart under its own grammar name, and a
path left with one kind is renamed as a single claim is. Only base rules take
part in a merge: a claimed kind that is no base rule (an external token, such
as rust's `doc_comment`) takes no patch, so counting it would turn a lone
alias into a rename. When a path's claimed kinds do not all merge, the residue
says so under `claimed kinds not merged`, with the partition: the merged group
(`a + b`), each kind kept apart, and the kinds that are no base rule.
A later plain claim on the kind stays a mapping, as a refinement does. A placed
claim splits its kind by placement, its containers named by the placement's
bound name and the member that holds them. A step of the placement may be a
name the grammar shows a hidden rule as: it is read through that rule, as a
claimed kind the grammar shows is, and the owner it ends at is a rule. Renames apply at once, so a name is
free when its holder is renamed away; an alias target must be free too;
clashing ones are dropped until stable, and a kind claiming its own parent's
path is realized by the parent, its arms staying the parent's variants.

Members: a member the vocabulary kind the routes name its owner by
(`GrammarRoutes.vocabOf`, the path its read entries name it by) does not
declare stays a mapping. A flag reads structure the grammar already has and
needs no field; every other member becomes a field. A member routed to a whole field
renames that field, unless the member also reads through a form the field holds
(a nested route of the same member entering that field, as typescript's loop
`statements` read through a `statement_block` body and as the bare statement
the body holds): the field holds forms of the member, not the member, and keeps
its name. A flag claimed by a token that a field holds alone names that field
(typescript's `accessor_kind` holding `*` becomes `generator`), unless a slot of
another storage already has the flag's accessor, after this run's other renames:
then the field keeps the layer's name, since the rename would make an accessor
class clash, so rust's `defaultness` keeps its name beside the parameters' `default`
value. A member routed to an unfielded child, or to a token's
presence, wraps the child or token in a field of the member's name. A child that shares a union slot with other kinds takes no field: its member reads the slot by kind (`isUnionSlotMember`), and a field on one arm would only mix a field-routed arm into the union. A child or
token the bindings leave unfielded may already sit in a field of the enriched
base. A vocabulary member with no route resolves implicitly when the owner, any
kind the routes name (a form named through its supertype's path included), has
an unfielded child whose kind spells it. One target feeding several members,
or two fields routing to one member, are refused. A field in a hidden rule
several kinds share is edited in place only when every kind reaching it asks
for the same edit; an edit counts only while it is itself accepted, so the
batch narrows until it agrees with itself.

Everything not turned into a grammar change is residue, with its cause.
```

Leads: `deriveLeads` derives them from the same facts against the same grammar, and its `lead-refused` records come back beside the bindings as `diagnostics`, which the writer gates on. So does a `bound-name-collision` for each kind of the vocabulary whose bound name another kind has too (`boundNameCollisions` over the paths of `vocabSlots` and the input's `naming`), which names both kinds and stops generation.

### `packages/codegen/src/bindings/grammar-bindings.ts::sameShapeAs`

The kinds one path names that the grammar bindings may merge under the path's name: the path's first kind and every further kind that supplies the same member names and has the same terminal/nonterminal class in the canonical predicted symbol catalog, where neither is read as a kind (a flag's kind), and, when it is given the names the bound grammar gives the slots (the merge grouping; the grouping by name alone passes none), that agrees in shape with every kind already taken (`foldsInShape`), each in the path's order. A terminal and a nonterminal cannot share a parser display union even when neither supplies portable members (Python's `escape_interpolation` and `escape_sequence`). A kind's members are its routed members (`GrammarBindingsInput.routedMembers`): its captures, renamed, and every other non-layout slot by its property name, so a slot no claim captures still tells two kinds apart (python's `assignment_typed` carries a `type` that `assignment_untyped` lacks). A slot a kind's claims drop is still a slot the kind holds and counts by its property name: java's `method_invocation_member` drops its `type_arguments`, which its call reads, and stays apart from `field_access`, which holds none. A member the form spells as one word (a `spelled` kind route that is no flag) supplies that word, not an open slot, so it counts with its kind: java's `qualified_super` spells `property` as `super` and stays apart from `field_access`, whose `property` is a slot, though both supply `object` and `property`. A form restricted to a context is a legitimate merge: go's pointer type of an embedded field supplies `pointer_type`'s `type`, and differs only in what that slot admits. It is the other face of injectivity: two kinds share a vocabulary leaf only where a holder's flag or a member's absence tells them apart, and a kind told apart that way keeps its own grammar kind so the reader and the builder can tell it. Containment is no distinction: a container member admitting both kinds does not keep them apart.

### `packages/codegen/src/bindings/grammar-bindings.ts::withoutHeldFoldDifferences`

The merge groups less every kind whose slots hold other kinds of a merge than the kinds of its own group already taken (`merge-shape.ts::heldFoldDifference`), since the compile refuses such a merge. A path's group of one kind is no merge. The names compared are those the bound grammar gives the slots. A kind taken out ends a merge or makes it smaller, so what other kinds hold of it changes, and the groups are worked out again until none loses a kind. Java's `scoped_identifier` and `scoped_type_identifier` share a path and a shape, and each may hold itself before its dot, so they stay two kinds. A kind reached only through a supertype is not compared, as in the compile.

### `packages/codegen/src/bindings/grammar-bindings.ts::grammarBindingsPatches`

The grammar changes as patch-stage edits: each field rename and wrap the derivation accepted, and each alias, as a patch at the position where it applies in layer 1's rules as that layer evaluates them (`GrammarBindingsInput.layerRules`), for the rules the canonical grammar keeps. Each request is resolved on those rules directly. The patch stage indexes raw members, so a blank member counts; the canonical rules drop a blank member and peel a lone one, so a path counted there can name another member.

- A rename applies at every `FIELD` of its name in the hosts `bind.ts::fieldHosts` finds. Renames apply in order, so one can rename another's result.
- A wrap applies at a site `bind.ts::isWrapSite` matches in the hosts `bind.ts::wrapHosts` finds, and its field is the patch. Nothing below a wrapped site is wrapped again, and a wrap does not reach inside `OPAQUE_RULES`, aliases (whose contents belong to the aliased kind) or a visible group's alias.
- Enrich's group lifts and visible-group aliases are transparent at the patch stage, as are precedence wrappers, so the walk passes through them without a path segment. A lift's body is patched through the first rule reaching it. A lift no rule reaches but that would take an edit is an error.

Alias patches are positions in the fielded rules: a wrapped site gains a `0` segment for its new `FIELD`, so an alias below a wrap is addressed through the field. A site directly under an `ALIAS` other than a visible group's is dropped, since that alias names it already. Each rule's patch sets go through `pathMode`, on the root below its precedence wrappers; for the alias set that is the fielded root, a `FIELD` when the root itself is wrapped.

### `packages/codegen/src/bindings/grammar-bindings.ts::WalkSite`

Where the patch walk stands: the rule whose fields it is in (`host`, which changes when the walk enters a lift), whether a wrap may still apply, the path in layer 1's geometry (for field patches), the path in the fielded geometry (for alias patches), and the type of the rule that holds the site.

### `packages/codegen/src/bindings/grammar-bindings.ts::byHost`

Requests grouped by each host rule they apply in, in request order.

### `packages/codegen/src/bindings/grammar-bindings.ts::pathText`

A walk path as a patch key: its indices joined by `/`, or `.` for the root.

### `packages/codegen/src/bindings/grammar-bindings.ts::pathMode`

A rule's patches as keys that read in path mode. A set whose keys are all plain indices is read flat: a key indexes the members of the first SEQ under the root, and on a CHOICE root inside every arm. The walk's paths mean path mode, where a CHOICE root's index picks the arm, so on a root that is not a SEQ such a key is written as the same position counted from the end, which reads in path mode. A set holding a deeper key or the root key reads in path mode already.

### `packages/codegen/src/bindings/grammar-bindings.ts::isUnionSlotMember`

Whether the owner's model node holds a child kind in a slot that holds other kinds too: a union slot, which collect-slots routes by kind. The model is the grammar evaluated without the bindings, so the answer does not depend on the fields the bindings add.

### `packages/codegen/src/bindings/grammar-bindings.ts::GrammarBindingsInput::wordMatcher`

The grammar's word matcher, passed in with the other inputs. It is `undefined` when the grammar declares no `word`.

### `packages/codegen/src/bindings/grammar-bindings.ts::relaxSitesOf`

The choices where a relaxed literal's display joins: for each rule, each choice whose named aliases of strings to one display hold the whole family but not every text, with the path to it. A choice nested directly in a choice belongs to the outer one's site, since the patch adds its arm to the choice the whole alternation reads as. An optional (a choice with a blank arm, as both runtimes build one; `optionalContentOf`) is a boundary, as any single-content wrapper is. An optional of one member steps to that member by its index and starts a new site there. An optional of several arms is a site of its own, so an arm outside it never admits a display for it. So the patch path reaches the same choice in both runtimes.

### `packages/codegen/src/bindings/grammar-bindings.ts::admitsDisplay`

Whether a rule can produce a node shown as `display`: a symbol of that name, a named alias to it over content that admits the word, or a choice with an arm that does. It reads through precedence, through an optional in either form (`optionalContentOf`), since an optional produces what its content does, and through hidden rules, each entered once.

### `packages/codegen/src/bindings/grammar-bindings.ts::foldsInShape`

Whether every pair of the given kinds agrees in the shape `foldDifference` checks, over each kind's `mergeShapeOf` read from the model of the grammar compiled without its bindings: each slot's name, requiredness and multiplicity, then the template layout, every slot under the name the bound grammar gives it, with the kinds each slot holds. A kind with no merge shape (the model holds no template layout for it, as for a supertype, a leaf or a kind with no record, or the derivation's edits split one of its slots) folds with no kind, because the compile's fold check sees such a kind with the grammar's bindings applied, where it can be a compound whose template the unbound model never shows. `sameShapeAs` asks it of its group with each further kind added, so the kinds it proposes to merge agree pair by pair, as the compile-time merge check (`linkFold`) requires.

### `packages/codegen/src/bindings/grammar-bindings.ts::mergesOf`

The merges the bindings propose, from the alias map (kind → shared display name): one `MergeEntry` per display name, holding every kind that displays as it, in the alias map's order, with the place of each kind whose claim states one. The printed layer writes it as one `merge` entry at its first kind, in place of an alias at every site a reference sits.

### `packages/codegen/src/bindings/grammar-bindings.ts::relaxedFamilyOf`

The family of a literal split: the contextual keywords of the slot the claim names its kind by, read from the model (`ModelSlot::contextualKeywords`). A new contextual keyword has to stay a name wherever the whole family already is one, which is what `relaxSitesOf` looks for. A globally reserved word is not in the family: where one is admitted as a name (a property key), it never becomes a name elsewhere, so it says nothing about where the new keyword must stay one.

### `packages/codegen/src/bindings/grammar-bindings.ts::mergeShapeOf`

A kind's merge shape as the derivation compares it (`MergeShape`), from the model record: its slots' names, requiredness and multiplicity (a slot whose one kind is a list, such as Go's `expression_list`, counts as several, since its builder takes the items: `a, b = b, a` and `v = <-c` stay two kinds) and its template layout, each slot under the name the bound grammar gives it (`boundName`: the field one of the derivation's own edits adds or renames it to, else its grammar field name; `withSlotNames` renames the layout), and the kinds each slot of the layout holds (`slotKindsInLayout`), its kinds as concrete kinds (`routes.ts::concreteKinds`) and its fixed tokens by quoted text. So two kinds whose lists sit in swapped slots differ, as the compile sees them, while python's `list_splat_pattern` and `splat_pattern_list`, holding `target` and `name` unbound, both compare as `pattern`, the field the derivation renames each to, and fold. The held kinds let the derivation agree with the compiler's fold check on a list one kind leads with its separator. Undefined when the record holds no template layout, so only compounds fold by shape, and when the derivation's edits split a slot (`splitSlotsOf`), whose bound fields no projection of names shows. `foldsInShape` compares a group of them, and the residue for a path whose kinds stay apart says which reason holds.

### `packages/codegen/src/bindings/grammar-bindings.ts::fieldRequestsOf`

The field edits the derivation makes from a grammar's named slot facts: the renames of grammar fields to their captures' names (`FieldRename`), the fields it adds over a child or token no field holds (`FieldWrap`), and the rows each slot or implicit route realizes, refusing through `left` every request that conflicts or cannot be applied (one child feeding several slots, two fields routing to one slot, an edit the grammar's rules refuse). It reads only the grammar's facts, model, routes and rules, nothing of the merges, so `deriveGrammarBindings` runs it before it groups kinds and compares their shapes under the names these edits give (`slotNamesOf`), and appends its residue where the edits are reported, after the kinds' rows.

### `packages/codegen/src/bindings/grammar-bindings.ts::slotOfRequest`

The model slot a field edit names: for a rename, the slot of the field it renames; for an added field, the first slot holding its token or child kind (`slotsHolding`); else the slot already carrying the edit's field name. Undefined when the owner's record holds none of them. An added field may change more than this one slot, which `splitSlotsOf` reads from every slot holding its child.

### `packages/codegen/src/bindings/grammar-bindings.ts::slotNamesOf`

Each model slot a set of field edits names (`slotOfRequest`), with the field name the edit gives it. Over the candidate edits it gives the accessor every slot would take, which keeps a flag's layer name where another storage already holds that accessor; over the edits `fieldRequestsOf` applies it gives the name the bound grammar gives each slot, under which `mergeShapeOf` compares kinds for a merge. A slot no edit names keeps its grammar field name.

### `packages/codegen/src/bindings/grammar-bindings.ts::splitSlotsOf`

The model slots the given field edits split: a slot two edits name, and, for an added field, every slot holding its child or token when more than one does, or the one that does when it holds more than that child or token. An added field wraps every unfielded occurrence of its child in the owner's rule, so a child standing alone in one slot and in a choice in another changes both (an implicit route wraps each member of a choice). The bound grammar holds such a slot as several fields, which no single name says, so `mergeShapeOf` gives its kind no merge shape and the derivation keeps that kind apart.

### `packages/codegen/src/bindings/grammar-bindings.ts::slotsHolding`

The owner's model slots that hold a field edit's target: by the slot's terminals for a token, by its kinds for a child kind, in record order.

### `packages/codegen/src/bindings/grammar-bindings.ts::shownCopiesByKind`

The copies each kind has that are shown under its name, by the kind. A field rename or a wrap the derivation writes for a kind is written for these too, in the same row, since a copy whose fields keep their upstream names no longer has its source's slots and is refused as a fold.

### `packages/codegen/src/bindings/module.ts::bindingsModulePath`

Where `bindings-inventory --write` writes a grammar's generated layer: `grammars.ts::BINDINGS_MODULE` in the grammar's package, beside its `grammar.smtree.ts`.

### `packages/codegen/src/bindings/module.ts::printBindingsModule`

The generated `grammar.bindings.ts`, the layer above `grammar.smtree.ts`: `grammarBindingsEmitInput`, written by `emitters/pinned/grammar-bindings.ts::emitGrammarBindings` and formatted. A gap of the pinned builders throws and names the grammar.

It exports the hash of the sources it was derived from (`hash`, which `loadBindingsHash` reads) and the kind renames as data (`renames`, each kind to its vocabulary name, which no layer applies), and its default export is `grammar(enrich(semmetree), wire({ generated: true, edits }))` over the layer it imports (`editSets`). `generated` marks it as its generator's, so the generator checks it is enrich's fixpoint, not the compile (`dsl/layer.ts::completeLayer`). It is erasable syntax only, since tree-sitter's run of the grammar evaluates it too. Codegen reads the binding facts from `bindings.scm` through the pinned reader, never from this module.

### `packages/codegen/src/bindings/module.ts::grammarBindingsEmitInput`

The generated layer as data for its emitter: the command that writes it, the layer it imports, the hash, the renames, and each kind's edit sets (`editSets`).

### `packages/codegen/src/bindings/module.ts::loadBindingsHash`

The hash a package's generated layer exports, read through the pinned TypeScript reader (the `exportedStrings` mode, `pinned-typescript.ts::exportedStringsInProcess`) without evaluating the layer; `undefined` when the package commits no layer or the layer exports no hash. Reading the file rather than importing it keeps `assertPackageBindingsFresh` from evaluating a stale layer before `hash.ts::assertBindingsFresh` reports it.

### `packages/codegen/src/bindings/module.ts::patchSet`

One rule's patch set: each patch path with the field it names.

### `packages/codegen/src/bindings/module.ts::editSets`

The edit sets of each kind the generated layer edits. A kind's sets apply in order, each at paths written against the upstream rule, and they stand in this order:
1. its relax set (`relaxSets`);
2. its patch sets (`patchSet`);
3. the merge it leads, at the kind itself (`.`);
4. one set per lead on it, at the list kind itself. A lead's names are the base's; the layer pass reads them through the layer's own field edits (`dsl/verbs/lead.ts::applyLeads`);
5. one set of the splits it owns.

The relax goes first because it only appends arms to a choice, so no later set's path moves under it. A patch that renames the field a relaxed slot sits in would instead leave a relax after it with a path that no longer resolves.

A split set maps each site's path to its edit. A copy is named for its source and its owner, not for the route that reaches it, so two routes may pass through one copy with the same steps and edit after it. The edit inside that copy is written once, on the first route. A later route is written only as far as the copy, with an edit that leaves it unchanged (`($, member) => member`). Walking that route still copies and repoints each holder on the way to the copy, and the copy already carries the edit, so no route applies the edit to a site an earlier route has already replaced.

Kinds follow the derived patches' order, then the kinds with only merges, leads, splits or a relax, in that order.

### `packages/codegen/src/util/string-literal.ts::stringLiteral`

A string as a double-quoted TypeScript literal, written by `asciiJson`: a character past ASCII becomes a `\u` escape.

### `packages/codegen/src/bindings/pinned-reader.ts::module`

The `bindings.scm` reader, over the pinned `@semmetree/scm` build (`bootstrap/pinned.ts::loadPinnedBuild`). It imports `@semmetree/scm` and `@semmetree/common` for types only: every value it uses comes from the pinned build, so the facts depend on the pin and not on the workspace's packages.

### `packages/codegen/src/bindings/pinned-reader.ts::ready`

Loads the pinned build once and keeps its kinds, its engine and the span helpers for every later read; a failed load is forgotten so the next read tries again.

### `packages/codegen/src/bindings/pinned-reader.ts::readBindingsInProcess`

```text
Reads a bindings file into binding facts. The file is parsed with the scm
engine into the query grammar's typed tree, and each top-level pattern (a named
node, a token or a grouping) is read; a top-level alternation reads as one
pattern per option, each carrying the alternation's captures. In a pattern, a
dotted capture, or a capture on the top node that does not start with `_`, is
in claim position. There, a capture in the `keyword` or `punctuation`
namespace is a token class, which names no vocabulary kind; any other is a
claim: its kind is the node's (`_` for a wildcard), a grouping's first
child's, and none on a token, and it records the kinds enclosing it, nearest
first, which place a claim made below the top. Another capture names a
member. On a child of the top node, or on any node of a grouping, it renames
the member its slot selector finds, or, on an unfielded token, marks that
token's presence; deeper inside a named top it is a nested member of the top
kind, routed through the kinds in between. A second single-segment member
capture on a node is the presence of that node's kind in the slot the first
names (a flag: `name: (private_property_identifier) @name @private`), and the
first then names the whole slot. A pattern that captures
`@unclaimed` declares each captured kind unclaimed, with the reason its
`#set! reason` gives, and says nothing else. A pattern whose top node (the
pattern, or the one node of a grouping that also holds the pattern's
directives) carries no claim and that captures `@element` is a container; a
child it captures `@dropped` is a slot the container leaves out on purpose,
and the pattern's `#set! reason` is recorded as the reason, and a capture on a
token keeps the token's text. A `#match?` whose regex is
anchored and has named holes is a template. Inside a node, a field's literal
pins that field, an unfielded and uncaptured literal is a pin candidate the
derivation resolves by the slots' terminals, and an alternation's options take
the alternation's field, captures and quantifier.
```

A file is refused with `BindingsSyntaxError`, naming the lines, when its parse root names a region that did not parse (`$errors`, each `ERROR` and `MISSING` region with its span), or when a non-blank file parses to no pattern; a malformed pattern the parse absorbs without a trace passes here and is caught by the compile gate (`compileQuery`).

The scm engine behind it is the pinned build's (`ready`), created by the first read and shared by the rest. The module runs only in the reader's own process (`pinned-reader.child.ts`); codegen and the inventory read through `read.ts`.


It runs only in the reader's child process; everything else reads through `read.ts::readBindings`, which sends the request there. The `InProcess` names keep the two apart at an import.
### `packages/codegen/src/bindings/pinned-reader.ts::kindPresence`

The flag a further single-segment capture on a node makes: the presence of the node's kind in the slot the node's first member capture names, owned by that member's owner. A node whose first capture is a token's presence has no slot to name, so its further captures are read as ordinary members.

### `packages/codegen/src/bindings/pinned-reader.ts::slotNamed`

A node's member captures with the first naming its whole slot when a flag follows it: a fielded rename drops its kind selector, since the flag, not the first capture, says which arm of the slot is present.

### `packages/codegen/src/bindings/pinned-reader.ts::parsedPatterns`

`patternsIn` over the file's parse (`parsedBindings`). `readBindingsInProcess` reads the patterns of the same parse, so a container's facts record the line and text given here, and `bindingPatternsInProcess` summarizes each one for the inventory's issue check.

### `packages/codegen/src/bindings/pinned-reader.ts::bindingPatternsInProcess`

Each top-level pattern as a `BindingPattern`: its line, its source text and every field, node kind and token it references (`referencesIn`).

### `packages/codegen/src/bindings/pinned-reader.ts::predicateFact`

A pattern's `#…?` predicate as a fact: its operator (the name between `#` and `?`), the capture it tests when its first parameter is one (a property predicate such as `#is-not? local` tests none, so its capture is `null` and every parameter is an argument), and its arguments, each a capture or text (a string's value, or a bare identifier). A directive (`#…!`, `#set!`) is not a predicate and gives none. Every operator is kept, known or not; the derivation reports the ones it does not know. Its `subject` depends on the claim, so the pattern's predicates are read once without it and each claim places them (`captureSite`).

### `packages/codegen/src/bindings/pinned-reader.ts::captureSite`

A predicate capture's `CaptureSite` for one claim. It walks from the claimed node outward, through the pattern's named nodes only, to the first node that holds the capture, counting each step up, and records the selectors from there down to the capture. It is `null` when the capture names no node in the pattern, or when only a group holds both.

### `packages/codegen/src/bindings/pinned-reader.ts::siteOf`

The `CaptureSite` of a visited node below a claim: like `captureSite`, it walks out from the claimed node through named nodes only, counting each step up, to the first that holds the node, and records the selectors from there down, skipping groups. It is `null` when no enclosing node holds it.

### `packages/codegen/src/bindings/pinned-reader.ts::mayBeAbsent`

Whether a visited node may be missing from a match: it, or an alternation enclosing it, carries a `?` or `*` quantifier. Such a node states no condition.

### `packages/codegen/src/bindings/pinned-reader.ts::leadsToPresence`

Whether a visited node is, or leads down to, a captured token: the path to a presence member, which the member's own route tests, so it states no child condition.

### `packages/codegen/src/bindings/pinned-reader.ts::placesClaim`

Whether a visited node is, or holds, a capture of a vocabulary path that is not a token class: a claim placed below this one, which is read as its own claim rather than tested as a condition of the outer one.

### `packages/codegen/src/bindings/pinned-reader.ts::capturesSlot`

Whether a visited node carries a member capture: a name that is not a vocabulary path, not hidden (`_`-prefixed) and not `element`.

### `packages/codegen/src/bindings/pinned-reader.ts::siblingsOf`

A pattern node's node children in order, through its groupings: no token, no alternation's option, and no node the pattern makes optional, since tree-sitter matches each of the others to its own child node.

### `packages/codegen/src/bindings/pinned-reader.ts::childFacts`

The `ChildFact`s a claim's pattern states below the claimed node, walked in pattern order. Each node walked, the claimed one included, first states its `siblingsOf` in order when it has more than one or one is anchored. A node that may be absent, leads to a presence capture or places another claim states nothing. An alternation's options give one fact listing their kinds, and each option must be a named node with nothing below it. An option with tests below it is refused everywhere: a read test is a conjunction over slots, so no route could say one arm's test without saying it of every arm. A token under a field gives a text fact; a token with no field gives a token fact at the node holding it, whose slot the routes resolve (a token directly under the claimed node is a claim token instead). A named child gives a kinds fact and is walked into; a wildcard gives a presence fact unless it captures a member, whose own route then stands for it. A node below the claimed one that negates a field gives an absence fact at that field's site (`absentAt`); the claimed node's own negated fields stay on the claim (`absent`).

### `packages/codegen/src/bindings/pinned-reader.ts::negatedFields`

The names of the fields a pattern node negates, none on a grouping.

### `packages/codegen/src/bindings/pinned-reader.ts::absentAt`

An absence fact for each field a pattern node negates, at the site of that field below the node's own site.

### `packages/codegen/src/bindings/pinned-reader.ts::roundTripBindingsInProcess`

Parses a `bindings.scm` with the pinned engine and renders the parsed root back (`BindingsRoundTrip`). The test over every grammar's `bindings.scm` is the gate a change of pin runs.

### `packages/codegen/src/bindings/pinned-reader.ts::Kinds`

The pinned scm build's kind-id table, whose members the reader compares `$type` against.

### `packages/codegen/src/bindings/pinned-reader.ts::Engine`

The scm language engine type, over the `ScmAPI` the type-only import names.

### `packages/codegen/src/bindings/pinned-reader.ts::K`

The pinned build's kinds, set by `ready`. Every kind comparison in the reader goes through it, so the ids come from the pin and not from the workspace's `@semmetree/scm`.

### `packages/codegen/src/bindings/pinned-reader.ts::engine`

The pinned build's scm engine, created once by `ready` and shared by every read.

### `packages/codegen/src/bindings/pinned-reader.ts::sourceSpans`

The pinned build's span helper, which converts UTF-8 byte spans to string indices for slicing a pattern's text and counting its line.

### `packages/codegen/src/bindings/pinned-reader.ts::spanOf`

The pinned build's span of a parsed node or trivia item.

### `packages/codegen/src/bindings/pinned-reader.ts::loaded`

The pending load `ready` shares across reads; cleared when the load fails so a later read retries it.

### `packages/codegen/src/bindings/pinned-reader.ts::Expression`

What a named node's or grouping's group holds: a definition, a negated field, or an alternation arm.

### `packages/codegen/src/bindings/pinned-reader.ts::PatternNode`

A node the reader visits as part of a pattern: a named node, an anonymous token or a grouping.

### `packages/codegen/src/bindings/pinned-reader.ts::ParsedPattern`

A top-level definition with its origin (line and source text).

### `packages/codegen/src/bindings/pinned-reader.ts::Visit`

One visited pattern node: the node, the field it sits under, the anchor that pins it to an end of its parent's children, whether an anchor joins it to the sibling before it (`adjacent`), its parent visit, the alternation it is one option of (`alternation`, the alternation expression, so its sibling options are found by identity; `null` outside one), the list elements (captures, quantifiers) an enclosing alternation hands it (`inherited`), and its child visits in order.

### `packages/codegen/src/bindings/pinned-reader.ts::Anchored`

An expression of a pattern node's group with the anchor its position gives it, and whether an anchor joins it to the expression before it.

### `packages/codegen/src/bindings/pinned-reader.ts::Pattern`

A pattern as read: its top visit, every visit in order, and the predicates it carries.

### `packages/codegen/src/bindings/pinned-reader.ts::Facts`

The mutable fact lists `readBindingsInProcess` fills, one per fact kind, returned as `BindingFacts`.

### `packages/codegen/src/bindings/pinned-reader.ts::stringValue`

A query string's value, with escape sequences resolved to the characters they stand for.

### `packages/codegen/src/bindings/pinned-reader.ts::lineOf`

The 1-based line a byte offset falls on, counted over the string index the span helper converts it to.

### `packages/codegen/src/bindings/pinned-reader.ts::parsedBindings`

The file parsed to full depth by the pinned engine: the root whose `$errors` name the regions that did not parse, and whose definitions are the file's patterns.

### `packages/codegen/src/bindings/pinned-reader.ts::patternsIn`

Each top-level definition of a parsed root with the line it starts on and its source text, sliced by the node's byte span through `sourceSpans` (spans count UTF-8 bytes, and the bindings files carry multibyte comment rules).

### `packages/codegen/src/bindings/pinned-reader.ts::captures`

The capture names on a visit, its own and those an enclosing alternation hands it.

### `packages/codegen/src/bindings/pinned-reader.ts::quantified`

Whether a visit repeats: a `*` or `+` on it or handed to it.

### `packages/codegen/src/bindings/pinned-reader.ts::kindOf`

The kind a visit names: a named node's name (`WILDCARD` for `(_)`), a supertyped node's subtype, `WILDCARD` for an anonymous `_`, and `null` for a token or a grouping.

### `packages/codegen/src/bindings/pinned-reader.ts::namedKind`

`kindOf` with a wildcard read as no kind.

### `packages/codegen/src/bindings/pinned-reader.ts::tokenText`

An anonymous token's text, or `null` for anything else.

### `packages/codegen/src/bindings/pinned-reader.ts::isGroup`

Whether a visit is a grouping.

### `packages/codegen/src/bindings/pinned-reader.ts::atTop`

Whether a visit is the pattern's top node, or a direct child of a top-level grouping: the positions where a single-segment capture is a claim.

### `packages/codegen/src/bindings/pinned-reader.ts::UNCLAIMED`

The capture that declares the captured kind unclaimed.

### `packages/codegen/src/bindings/pinned-reader.ts::DROPPED`

The capture that marks a slot as left out on purpose: a container's, or, in a claim, the slot of the node it sits under.

### `packages/codegen/src/bindings/pinned-reader.ts::isPath`

Whether a capture names a vocabulary path (it has a `.`).

### `packages/codegen/src/bindings/pinned-reader.ts::TOKEN_CLASSES`

The capture namespaces that classify tokens (`keyword`, `punctuation`) and name no vocabulary kind.

### `packages/codegen/src/bindings/pinned-reader.ts::inClaimPosition`

Whether a capture sits where it would claim a kind: a path anywhere, or a non-`_` single segment at the top.

### `packages/codegen/src/bindings/pinned-reader.ts::isTokenClass`

Whether a capture classes a token and claims nothing: its first segment is a token class (`TOKEN_CLASSES`), or its first is a sub-grammar (`SUB_GRAMMARS`) and its second is one (`@type.keyword.operator`).

### `packages/codegen/src/bindings/pinned-reader.ts::isClaim`

Whether a capture is a claim: in claim position and not a token class.

### `packages/codegen/src/bindings/pinned-reader.ts::placement`

The `SlotSelector` that finds a visit's slot in its parent, with its edge anchor: its field, else its named kind, else (a wildcard or grouping) the placement of the nearest earlier sibling that is not a token, as `after`, or no `after` at all when nothing precedes it.

### `packages/codegen/src/bindings/pinned-reader.ts::neighbour`

A sibling's `placement` without its anchor: what an `Adjacent` names it by.

### `packages/codegen/src/bindings/pinned-reader.ts::selector`

A visit's `placement`, with `adjacent` naming the siblings an anchor joins it to, when one does.

### `packages/codegen/src/bindings/pinned-reader.ts::joined`

Whether an anchor joins a visit to the sibling before or after it.

### `packages/codegen/src/bindings/pinned-reader.ts::refuse`

Throws the reader's refusal of a pattern that parses but states something no fact expresses, naming the pattern's line.

### `packages/codegen/src/bindings/pinned-reader.ts::SIBLING_ANCHOR`

The refusal of an anchor between two grouped patterns (`((a) . (b))`): a grouping's patterns share no parent node below a claim, so no slot holds them.

### `packages/codegen/src/bindings/pinned-reader.ts::anchorAt`

The anchor of the expression at `index` in a named node's group: `first` for the first one when the group opens with `.`, `last` for the last one in the anchored-last variant, and `only` for a parent's one child anchored on both sides.

### `packages/codegen/src/bindings/pinned-reader.ts::Joined`

An expression of a named node's group in sibling order, and whether an anchor joins it to the one before it.

### `packages/codegen/src/bindings/pinned-reader.ts::joinedOf`

A named node group's expression as the sequence of sibling expressions it stands for: an arm (`left . right`) is its left side's sequence, then its right side's, whose first expression an anchor joins to the one before it.

### `packages/codegen/src/bindings/pinned-reader.ts::expressionsOf`

The expressions a pattern node holds, each with its anchor (`anchorAt`) and whether an anchor joins it to the one before: a named node's group (with the anchored-last variant's `last` appended, its arms flattened by `joinedOf`), a grouping's group expressions, and none for a token. A grouping's anchors sit between siblings and are refused (`SIBLING_ANCHOR`).

### `packages/codegen/src/bindings/pinned-reader.ts::readPattern`

A pattern as a tree of visits, each carrying the anchor its position gives it. A field definition places its definition under the field, and an alternation places each option as an alternative carrying the alternation's elements, both keeping the anchors; predicates are collected; a negated field and a missing node place nothing. An arm between grouped patterns is refused (`SIBLING_ANCHOR`), as is an anchor on a predicate, a negated field or a missing node, which pins no child, and an anchor on a token, a grouping, an alternation or an optional node (`refuseLooseAnchors`).

### `packages/codegen/src/bindings/pinned-reader.ts::refuseLooseAnchors`

Refuses an anchor on a child that is a token, a grouping, an alternation's option or a node the pattern makes optional: tree-sitter's anchor names the nodes it ties together, and none of these is one node that is always there.

### `packages/codegen/src/bindings/pinned-reader.ts::templateOf`

A `#match?` predicate as a template, when its regex is anchored at both ends and has named holes: the regex with each hole replaced by `${string}`, and the hole names in order.

### `packages/codegen/src/bindings/pinned-reader.ts::claimFact`

The `ClaimFact` for a claim capture on a visit: its kind (a grouping's first child's), field, the pattern's predicates placed for this claim (`captureSite`), whether it is at the top, the kinds enclosing it (nearest first) and what its node tests (`testsOf`). The nodes on the way to a capture a pattern predicate tests (`carried`) that stand outside the claimed node give their negated fields as absence facts too (`absentAt`), each at its site above the claim. A claimed node with tests below it carries its `match` when `matchOf` reads one that restricts it.

### `packages/codegen/src/bindings/pinned-reader.ts::slotFact`

The `SlotFact` for a member capture on a visit. The capture belongs to its home: the nearest claimed node above it, or the top when none is claimed in between (`claimedHome`). A `@dropped` capture drops the slot its selector finds on its parent's kind; on a token it also preserves the token's spelling, so an unfielded token identifies the slot holding that text rather than the next node slot. On a child of the home (or under a top grouping) it renames the slot its selector finds, or marks an unfielded token's presence. Deeper, it is a nested member of the home's kind (or the presence of a token) routed through the selectors of the nodes between. A capture directly under a grouping names no member. The fact carries the claims on its owner's node (the parent for a direct capture, the home for a deeper one) as `claims`, and, for a capture on a node anchored first, the lead match its caller read (`leadMatch`).

### `packages/codegen/src/bindings/pinned-reader.ts::claimedHome`

The node a member capture belongs to: walking up from the capture's parent, the first node that carries a claim, or the pattern's top when no node below it does. A capture below a placed claim (`(impl_item_body (declaration_list (function_item … @scope) @declaration.member.method))`) is a member of the claimed `function_item`, not of the `impl_item_body` the pattern starts at.

### `packages/codegen/src/bindings/pinned-reader.ts::refuseConstrainedPlacement`

Refuses a claim whose own node or an enclosing node is anchored, at an edge or to a sibling, and a placed claim (one below its pattern's top) whose enclosing node tests anything besides the path to it, naming that test (`placementTest`). A claim's placement is read upward, as the kinds enclosing it, and no fact states an enclosing node's position or tests: the lowering keeps only the path, as a placement split at the enclosing kind. An anchor therefore constrains only a step below the claimed node. A test on an enclosing node would be dropped and the claim would hold wherever its path does: `(instanceof_expression final: (_) (instanceof_expression_arm) @declaration.variable.constant)` would read every arm as constant. The path to a capture a pattern predicate tests (`carried`, every node from such a capture up) stays, since the predicate's site keeps it and the claim is read through that predicate. The site keeps that path and the fields its nodes negate, so any other test on a carried node off the claim's own chain is refused the same way. `(holder (decorator !value (identifier) @_d) (item) @…)` keeps `!value`, which the read tests on the same decorator; `(holder !value (decorator (identifier) @_d) (item) @…)` names `!value at holder`, since the holder is on the claim's own chain (`refusePlacementTest` names each).

### `packages/codegen/src/bindings/pinned-reader.ts::containerFact`

The `ContainerFact` for a container pattern: the container kind, its element's selector, each other capture (its name, token text, quantifier and selector), the selectors of the `@dropped` slots, the reason, and the pattern's origin. A container reads every child of its kind, so an anchor in its pattern is refused.

### `packages/codegen/src/bindings/pinned-reader.ts::reasonOf`

The text of a pattern's `#set! reason "…"`, or `null`.

### `packages/codegen/src/bindings/pinned-reader.ts::patternFacts`

Reads one pattern into the fact lists. An `@unclaimed` pattern only declares kinds unclaimed. A pattern whose single top owner carries no claim and captures `@element` is a container. Otherwise every template predicate is a template over the pattern's vocabulary captures; the claims are read first, each visit's in order, so each member knows the claims on its owner's node; then each visit's member captures in order, a further single-segment member on a node being that node's kind presence (`kindPresence`, `slotNamed`), with the claims of the member it follows.

### `packages/codegen/src/bindings/pinned-reader.ts::patternsOf`

The patterns a top-level definition holds: itself, or each option of a top-level alternation carrying the alternation's elements.

### `packages/codegen/src/bindings/pinned-reader.ts::referencesIn`

Every node kind, token and field an expression references, in order, for the inventory's check against the parser. `ERROR` and the wildcard are not references.

### `packages/codegen/src/bindings/pinned-reader.ts::groupReferences`

The references in a named node's group, its anchored-last `last` included.

### `packages/codegen/src/bindings/pinned-reader.child.ts::module`

The pinned build's process. It reads requests from stdin, one JSON `PinnedReaderRequest` per line, answers them in order with the run their mode names, and writes each reply as `PINNED_READER_MARKER` and one JSON `PinnedReaderReply` line on stdout. A `BindingsSyntaxError` is replied as its lines and any other failure as its stack, so one bad file does not stop the reads after it. It exits once stdin closes and the last reply is written.

### `packages/codegen/src/bindings/pinned-reader.child.ts::READS`

The run each request mode names in the child process, typed by its row of `PinnedReaderModes`.

### `packages/codegen/src/bindings/pinned-reader.child.ts::run`

Runs one request's mode on its input.

### `packages/codegen/src/bindings/pinned-reader.child.ts::answer`

One request's reply: its value, the syntax error's lines, or any other error's stack, so the parent can rebuild the error it would have thrown in process.

### `packages/codegen/src/bindings/pinned-reader.child.ts::queue`

The chain of pending answers, so replies leave in request order and the process exits only after the last one when its input closes.

### `packages/codegen/src/bindings/read.ts::module`

The public face of the pinned build: codegen's every run of a semmetree package on its own inputs goes through it. The runs happen in a child process because tsx resolves the root `tsconfig.json` paths for every file it loads, inside the bootstrap directory too, so an in-process import of the pinned build would load the workspace's `@semmetree/common` beside the pinned one. The child runs under `tsconfig.pinned.json`, which maps no paths. A process starts one child, on its first read, and sends every later read to it, so a run pays the start-up once (`bootstrap/bootstrap.ts::module` records the cost) whatever grammars and modes it reads.

### `packages/codegen/src/bindings/read.ts::PinnedReaderRequest`

One run sent to the child: the id its reply carries, the mode and the mode's input.

### `packages/codegen/src/bindings/read.ts::PinnedReaderReply`

The child's answer to one request, by its id: the read's value, the lines of a `BindingsSyntaxError`, or another failure's stack.

### `packages/codegen/src/bindings/read.ts::childFlags`

The flags that make the running host load the child's TypeScript with `tsconfig.pinned.json`, which maps no `@semmetree/*` name to source. Node loads it through `tsx`, which takes the config from `TSX_TSCONFIG_PATH`. Bun runs TypeScript itself and ignores that variable; without its own flag it would apply the nearest `tsconfig.json`, and the pinned build would load the `src` of the packages it imports beside their `dist`.

### `packages/codegen/src/bindings/read.ts::startReader`

Starts the child and routes its marked stdout lines to the reads waiting on them (`settle`). The child's stdio is piped, so its streams are sockets; the cast to `ChildProcessByStdio<Socket, Socket, Socket>` exposes their `ref`/`unref`, which `hold` needs. When the child fails or exits, every waiting read is rejected with what it wrote to stderr, and the next read starts a new child.

### `packages/codegen/src/bindings/read.ts::Holdable`

What can keep the process open or be left out of what does: a child process or one of its streams.

### `packages/codegen/src/bindings/read.ts::hold`

Keeps the child and its streams referenced while a read is waiting and unreferenced while none is, so an idle reader never holds the process open and a waiting read always does. It acts only when that changes, from the held state a new child starts in, because Bun counts the references to a child's stdout and stderr where Node sets or clears one. The calls are optional because the child's stdin has neither on Bun, where it does not hold the process open.

### `packages/codegen/src/bindings/read.ts::settle`

Resolves the read a reply answers, rethrowing a reply of syntax lines as `BindingsSyntaxError`.

### `packages/codegen/src/bindings/read.ts::PINNED_READER_MARKER`

Marks where the reply starts on the child's stdout, so anything the pinned build prints before it is skipped.

### `packages/codegen/src/bindings/read.ts::askReader`

Sends one run to the process's child, starting it on the first run, and waits for its reply, typed by the mode's row of `PinnedReaderModes`. The reply crosses the process as JSON, so its value is the mode's output by the child's contract, not by a check.

### `packages/codegen/src/bindings/read.ts::PinnedReaderModes`

Every mode the child runs, with its input and its output: one row per run, which `READS` implements in the child and `runPinned` calls in the parent. A mode's input and output are plain JSON values.

### `packages/codegen/src/bindings/read.ts::PinnedInput`

A mode's input (`PinnedReaderModes`).

### `packages/codegen/src/bindings/read.ts::PinnedOutput`

A mode's output (`PinnedReaderModes`).

### `packages/codegen/src/bindings/read.ts::readBindings`

A `bindings.scm` read into `BindingFacts` by the pinned reader.

### `packages/codegen/src/bindings/read.ts::bindingPatterns`

A `bindings.scm`'s top-level patterns as `BindingPattern`s, read by the pinned reader.

### `packages/codegen/src/bindings/read.ts::roundTripBindings`

A `bindings.scm` parsed and rendered back by the pinned engine (`BindingsRoundTrip`).

### `packages/codegen/src/bindings/read.ts::PinnedReaderMode`

Which run a request asks the child for: a row of `PinnedReaderModes`.

### `packages/codegen/src/bindings/read.ts::PendingRead`

A request waiting on its reply: its mode, which a failure names, and the promise callbacks it settles.

### `packages/codegen/src/bindings/read.ts::PinnedReader`

The running child: the process, the requests waiting by id, whether it holds the process open (`hold`), the next id, and the stderr it has written, which a failure reports.

### `packages/codegen/src/bindings/read.ts::requireFromHere`

A `require` resolved from this module, used to locate the files the child is started with.

### `packages/codegen/src/bindings/read.ts::reader`

The one child every read shares, started by the first read and replaced if it exits.

### `packages/codegen/src/bindings/read.ts::runPinned`

One pinned read: the stored answer for this mode and input when the code the child would run is unchanged (`readsMemo`), and otherwise the child's (`askReader`), which is then stored. The input is keyed by its JSON, the text the child is sent.

### `packages/codegen/src/bindings/read.ts::readsMemo`

The process's store of pinned reads (`pinnedMemo`), made on the first read: in `PINNED_READS_DIR` under the pinned build's directory (`bootstrapDir`), for the digest (`readerDigest`) of the child's entry, its tsconfig and the lockfile, which stands for installed dependencies as it does for the closure. The child keeps the code it loaded for the whole process, so the digest is taken once as well.

### `packages/codegen/src/bindings/read.ts::PINNED_READS_DIR`

The directory under the pinned build's directory that holds the stored pinned reads.

### `packages/codegen/src/bindings/read.ts::CHILD_ENTRY`

The path of the child module the pinned reader runs in: `pinned-reader.child.ts`, resolved beside this file.

### `packages/codegen/src/bindings/read.ts::EMITTERS_ENTRY`

The pinned emitters' table (`emitters/pinned/index.ts`), as the URL the pinned child imports it from. TypeScript doesn't follow a URL specifier, so codegen's own program never types an emitter against the workspace builders, and that directory stays typed by the pinned build alone. The pinned-read memo digests its module closure beside the child's, so an emitter edit invalidates a stored emit.

### `packages/codegen/src/bindings/facts.ts::bindingsPathIn`

The `bindings.scm` of the grammar package in a directory. The one spelling of the file's name; compile and generate reach it through the package they were given.

### `packages/codegen/src/bindings/facts.ts::bindingsPath`

The `bindings.scm` of a grammar by name, in its package directory.

### `packages/codegen/src/bindings/facts.ts::bindingGrammars`

The grammars that ship a `bindings.scm`, in `allGrammars` order.

### `packages/codegen/src/bindings/module.ts::hasPortableApi`

Whether the package in a directory has a portable API: its `bindings.scm` claims the root (`facts.ts::claimsRoot`). Only that written source decides. Whether the generated `grammar.bindings.ts` is there says nothing, so a package whose layer isn't written yet is still one of them.

### `packages/codegen/src/bindings/module.ts::portableAmong`

The grammars of a list whose packages have a portable API (`hasPortableApi`), in the list's order.

### `packages/codegen/src/bindings/module.ts::portableGrammars`

The stable grammars with bindings that have a portable API. A tool that reads the portable output, or the vocabulary's use across languages, walks these; `bindingGrammars` also names regex, whose bindings only say what its digits are.

### `packages/codegen/src/bindings/facts.ts::claimsRoot`

Whether bindings claim the grammar's root, which is the path `file`. Bindings that don't only say what some kinds mean: they are stamped on the model (`stamp-claims.ts::stampClaims`), and nothing is renamed and no portable API is made.

### `packages/codegen/src/bindings/names.ts::module`

The naming rules the bindings share: `snake` and `camel` between a grammar's field and slot spellings and member names, and `tsname` for a vocabulary path segment as a type name.

### `packages/codegen/src/bindings/names.ts::snake`

A camelCase name in snake_case: a member's field name.

### `packages/codegen/src/bindings/names.ts::camel`

A snake_case name in camelCase, leading underscores dropped: a slot or capture name as a member name.

### `packages/codegen/src/bindings/names.ts::tsname`

A snake_case path segment as a PascalCase type name.

### `packages/codegen/src/bindings/routes.ts::module`

One grammar's route resolution: how each claimed kind reads as the vocabulary kinds it can be, which members it has and where each one reads from, how each kind unwraps to its element, and the path each member is built back through. `derive` folds member types from these routes, and the portable namespaces and builders read them, so the decisions are made once. The low-level build's own routing (the seat table and its mounts in the node model) is not a route: the validation lanes build through the low-level API, whose nodes carry their concrete kind.

### `packages/codegen/src/bindings/routes.ts::GrammarInput`

One grammar as the bindings derivation sees it: its binding facts (bound to the grammar's kind names), its slot model, its minted text tokens and its layout slots (`LayoutSlot`: an options-block address or the separator, by owner kind or any).

### `packages/codegen/src/bindings/routes.ts::ReadEntry`

A grammar kind read as one vocabulary kind: the kind the claim captured (`claimed`; the kind itself unless the reader stores the captured node as a member's kind id, `readKinds`), the claim, its position in `bindings.scm` (`index`), the pins that tell its nodes apart (`Pin`), the tests on the nodes below it (`ChildTest`), the template it builds from when its predicate has named holes, and its own member routes (`slotsOf` under the entry's `guaranteedBy`). `spelled` marks an enum member the claim's tests of its own text were decided on (`readKinds`): those tests always hold on it, so its read test leaves them out and a flag the claim carries holds on every node of the member. `emptySlots` names the list slots of its path that the kind never holds, as `bindings.scm` states them (`EmptySlotFact`).

### `packages/codegen/src/bindings/routes.ts::SlotRoute`

Where a member of a claimed kind reads from: a `slot` of the kind; the `presence` of a token in a slot reached through the `via` kinds; the presence of a `kind` in the slot another member of the kind names (a flag, its `path` that slot's); the claimed node itself (`self`, its `path` empty); or a `nested` slot of a `parent` reached through the `via` kinds, found by its selector. A slot one of whose arms a deep member routes through keeps its other arms: its `slot` lists only those, and `except` the arms the deep members take; a slot every arm of which they take is left out. Where the arm a route of the same slot takes sits under a supertype, only the supertypes that hold it open: typescript's loop body keeps `declaration` and the statement supertype's other subtypes whole, and only `statement_block` leaves. `via` lists the kinds between the owner and the member nearest first, as the facts give them (the convention a claim's `within` follows). `path` is the build inverse: the slots, owner by owner, from the claimed kind to the member's slot. It is `undefined` when a step holds many nodes or a kind on the way has no slot for the next, since a single member cannot be built back through it, and for a flag the kind's own form spells; `slotsOf` refuses a `nested` route without one. `flag` marks a member that is a vocabulary flag (`SlotFact.flag`, or for an uncaptured slot its name in `BindingFacts.flagsByPath` at a path the kind is read under), so a consumer tells a flag from data without the vocabulary. `spelled` marks a flag the kind's own form spells, so it holds on every node of the kind: a presence member whose token no slot of its owner holds, or a capture on a variant form whose selector no slot of that form holds (`spelledFlagRouteOf`). On a `kind` route that is no flag it marks a member the form spells as one word: a capture on a field the form spells (`spelledFieldOf`), where the entry's path declares the member, whose value is that kind's text (`spelledMemberText`), with no `path`. It is stamped where the route is made, never inferred from a missing `path`. A `nested` route's `kinds` lists the kinds it captures where the captures of one slot at one path were joined (`oneRoutePerPath`); `capturedKinds` reads a nested route's kinds whether joined or not. `readOnly` marks a route the read takes and no build does: a form of a list slot that holds one node (`oneBuildPerSlot`). `readsAsList` marks a route of a slot the path declares as one value or a list, on a kind where only a list can come out: two routes of the slot fill different slots of one node (go's `make([]int, n)`, whose type and sizes are both `arguments`), or every route holds a list in a container that is always written and may hold nothing (go's `g()` reads `arguments: []`). Where the container itself may be missing, the slot stays out of the read. A `slot` route's `kinds` lists the kinds its captures name where it holds one node beside a form holding the list: it reads and seats only those, and builds the slot's only item when that item is one of them (`oneBuildPerSlot`).

### `packages/codegen/src/bindings/routes.ts::GrammarRoutes`

A grammar's routes: per claimed kind, its read entries (most specific first, each with its own members) and the union of their member routes: the first entry's, then each other route an entry adds; per kind, the vocabulary kind it reads as by default (`vocabOf`); and per kind with one, its container unwrap.

### `packages/codegen/src/bindings/routes.ts::slotFor`

The slot a selector names: by field (`slotByField`: the slot's name, or its property name in snake case), else by kind (`slotByKind`), else the first slot holding nodes after the slot the selector follows (`after`).

### `packages/codegen/src/bindings/routes.ts::slotByKind`

The slot that holds a kind: the first slot naming it, else the first slot naming a supertype that reaches it through its subtypes (`reaches`). A route through `declaration_list` to `function_item` steps through the slot that admits `_declaration_statement`. The one test of whether a slot holds a kind, for selectors and build paths alike.

### `packages/codegen/src/bindings/routes.ts::modelNode`

The model node of a kind, named as the grammar names it or as the parser shows it: rust's `let_chain` is the hidden rule `_let_chain`, which the model stamps with the name it is shown as (`ModelNode.shownAs`). Where several rules are shown under one name, it is the one the others are folded into (`foldedInto`), and none where they are apart, as typescript's three rules shown as `string_fragment` are.

### `packages/codegen/src/bindings/routes.ts::SlotNames`

The names the bindings give a kind's slots, by slot name: a capture's name, or `null` where a claim marks the slot `@dropped`. A capture that names a kind gives the slot its name only where no capture of any kind names it and no claim drops it, whatever their order.

### `packages/codegen/src/bindings/routes.ts::slotNameOf`

A slot's member name: the capture that renames it, else its property name, in camel case. A slot that reads under another name is captured under it: rust's `(foreign_mod_item (extern_modifier) @extern)`.

### `packages/codegen/src/bindings/routes.ts::isLayout`

Whether a slot is layout and never a member: an options-block address or the separator names it, or every kind it admits is unclaimed and it has no terminals.

### `packages/codegen/src/bindings/routes.ts::containerOf`

A kind's container unwrap: a kind the bindings declare with `@element` unwraps through the slot its element selector finds; an undeclared list through its element kinds; an envelope, alias or polymorph through its one non-layout slot when that slot holds nodes. A branch is never a container implicitly, since a kind with its own structure (`impl !Trait`) loses a fact when read as its content.

### `packages/codegen/src/bindings/routes.ts::specificity`

The order read entries are tried in: a claim both placed (made below enclosing kinds) and tested by a predicate, then a predicate claim, then a placed claim, then a claim that pins a literal or tests the nodes below it (a pin, a token the claimed node holds, or a child test), then the plain claim. A claim stated by an item of the node's own list (`ReadEntry.stated`) ranks with the first group: a decorator written above a method says what the method is, and goes before what its name or its first parameter look like. `resolveRoutes` breaks a tie first by trying a form's own entry before one a supertype's claim gives it, then by more tests the claim states (`testCount`), then by position in `bindings.scm`. Python's `__init__` inside a class reads as `declaration.member.constructor` (a predicate claim) before `declaration.member.method` (a placed one).

### `packages/codegen/src/bindings/routes.ts::testCount`

The tests a read entry's claim states: its field literals, held tokens, child facts, predicates and placement steps. Among entries of one `specificity`, more tests go first, so a read classifies to the deepest kind: a claim whose tests include another's (a refinement that adds a child test, as `declaration.member.accessor.getter.public` adds the accessibility modifier to `declaration.member.accessor.getter`) has strictly more of them, and the count never puts it after the claim it refines. The count is a total order, where including is only partial: a comparator that asked "includes?" and otherwise fell back to file order would not be transitive. Inclusion never crosses classes, since an including claim keeps the other's placement and predicates. The count reads the claim's own facts, not the entry's derived pins and child tests, because a derived test the model guarantees drops out and would break the strict count. Two claims no node matches together (a single comparison against a chain, a method in a class body against one under a decorator) may swap by the count; neither order changes a read.

### `packages/codegen/src/bindings/routes.ts::guaranteedBy`

What a read entry's own tests guarantee about the slots they reach, as `slotsOf` asks it: an entry routes what its own tests guarantee. A member whose build path steps through a slot's only value, a node or a unit, is routed only by an entry whose positive tests (kinds or text) reach that same step, so they hold only where the slot holds exactly one value. A slot that such a member leads through is routed as a member only by an entry whose excludes test over the slot's only value guarantees it does not hold exactly one that the test names. A step to a first or last value is no count and filters nothing. A test for an exact count of two or more tells that the slot's step past its first value (`rest`) reaches one, of any kind the slot holds (`present`): python's setter counts two parameters, so its value is never absent. A `#eq?` on a `_` capture pins its text at the path it reaches, at any depth (python's getter pins `self` as the only item of its parameters). A slot a test says is absent, on the entry's own node or below it, is absent at its path (`absent`), so no member is routed from it. A path is told when its tests fix the whole node there: one kind, and either its text pinned on a kind with no slots, or each of its slots told in turn.

### `packages/codegen/src/bindings/routes.ts::Guaranteed`

An entry's guarantees: whether a build path's steps to an only value all hold (`holds`), whether a step's slot holds other than exactly one value its test names (`many`), whether a test says that the node, or a node of the list, at a path is one of the kinds the caller names (`holdsOneOf`), and whether its tests fix the whole node at a path (`told`).

### `packages/codegen/src/bindings/routes.ts::enumWordRoutes`

The routes of a flag whose capture names one word of an enum that a slot of the kind holds: the presence of that word's own kind in that slot, a `kind` route, since the slot stores the word as its kind id and no node stands around it (java's `requires static transitive m;`, whose modifiers are one enum). None where the capture is no flag, or its last step holds no enum with that word, and the capture then routes as any other.

### `packages/codegen/src/bindings/routes.ts::namedKindsOf`

The kinds a route's own capture names for its slot, or undefined where it names none: a slot route's `kinds`, and a nested route's captured kinds unless it captures any kind. The portable build seats a route's slot with these and no others.

### `packages/codegen/src/bindings/routes.ts::DeepSlot`

A member fact reached through a child: a `presence` or a `nested` member.

### `packages/codegen/src/bindings/routes.ts::SlotShare`

What one name reads of a grammar slot: the slot, the name, the captures that give it (with the slot's flags, where the share is the slot's own), the concrete kinds that read under another name (`elsewhere`), and the bare tokens it holds, which go to the slot's own share only. A slot with one name is one share with nothing elsewhere, and routes as the whole slot does. The entry's own tests come first: where they say which kinds the slot holds, only those are divided, so a claim that tests its capture's kind (`(where_predicate left: (lifetime) @lifetime)`) leaves nothing for a kind-wide capture beside it. A capture of any kind left with no kind, where no test says so, is refused as a capture that reaches no slot.

### `packages/codegen/src/bindings/routes.ts::slotsOf`

A read entry's member routes on its kind, as the entry's `Guaranteed` admits them: one `slot` route per slot of the model node, then its flags (`flagRouteOf`), then the member facts the bindings state for it (`kind`, `presence`, `nested`). A slot routes no member when only flag captures hold it, when it is a layout slot, when a claim drops it (`SlotNames` gives it `null`), when the read already tells its value (`toldByRead`, over the values the kind's read entries test on it: their pins, and their child tests on a node directly below: a text test's text, or the text of each fixed-text kind a kinds test names), when the entry's own tests fix its whole node and no capture names it (`Guaranteed::told`: python's getter tests a lone `self`, so it has no `parameters`), or when it holds only text on a kind read as an identifier (`facts.ts::isIdentifierPath`, `holdsOnlyText`: an identifier's text is its own value, while a compound identifier's node slots stay members); a slot is also told when the kind's read entries test, one step below it, every kind the node in it can hold (`toldBelow`: rust's visibility levels test `(visibility_modifier (visibility_modifier_public))` and `(visibility_modifier (crate))`, so the `visibility_modifier` slot is no member), unless a capture the entry inherits names the slot, since a kind leaves its node's content open (`pub(in path)` carries a path), and never over content no claim captures (`toldByRead`); the entry routes the `presence`, `nested` and `kind` members captured by member-only patterns and by the claims it inherits (`inheritedClaims`), never a sibling's or a descendant's; the presence of a kind routes only where the slot it names can hold that kind, so a copy whose slot leaves the kind out has no such member; neither has a copy a `nested` member whose route the kind it was copied from holds and its own slots leave out, so of a capture with several routes the copy reads the ones it holds (typescript's arrow function, whose signature takes no receiver, reads `parameters` through the plain list alone); the kinds a deep route reaches through, on every entry (the kind's shape: any claim's `presence` or `nested` route, where the entry guarantees the path), are taken out of their slot, which keeps every other kind it holds and the read then tells as optional, and a slot left with no kind routes nothing; a kind a data capture on the slot names stays in it, so the slot reads that node whole and the deep route reads through the same node (java's call reads its `method_invocation_member` as `function` and the arm's type arguments as the call's `typeArguments`), while a kind a claim drops always goes; a route of the same slot through a concrete kind the slot holds by a supertype takes that kind out too, and the slot then lists the concrete kinds left, so the forms of one grammar slot read apart (typescript's `for (;;) x();` against `for (;;) { x(); }`), while a route of another slot through such a kind leaves it in (python's docstring, read inside a `def`'s block); a slot holding several kinds whose member captures all name kinds keeps only the captured kinds (`keptKinds`), so its member reads only the arms of those kinds and answers absent on the others; and a slot a member counts through (a step to its only value) is routed only where the entry guarantees it holds other than exactly one (`guaranteedBy`). A flag capture whose selector no form of its owner holds (a field the model does not have) is refused, naming the kind, the flag and the selector. A path that leaves a modifier out (`vocabulary.ts::leavesOut`) gets no route for it. Where every claim of a path pins a captured slot to one lexed kind that has a part of its own to read (`interiorPart`), the slot's route goes on into that part: typescript's `#x` reads as the name `x` at `declaration.member.field.private_name`. A capture that names a slot routing no member for one of these reasons (layout, only text on an identifier, counted through, the path of a deeper member, told by the read) is refused, naming the capture, the kind, the slot and the reason: a capture reaches a member, a flag or `@dropped`, never nothing. So is a `nested` capture the entry routes whose route has no `path` (it enters one of the many nodes a grammar slot holds with no anchor, or names a node no grammar slot on its way holds), naming the capture and the kind: neither build could place it, and the read would drop it while its slot gives up the kinds the route passes through. It is refused only where the model holds every kind the route names: the model the inventory reads is compiled without the bindings, so it lacks the copies they name (rust's `extension_declaration_body`), and the bound model judges those routes. A capture only a predicate tests is named with a leading `_`, which makes it no slot (`pinned-reader.ts::patternFacts`). A leaf alias envelope (`isLeafAlias`) takes no slot routes. A list's item slot is its container content (`containerOf`), a step a path may take but no member, unless the list is a form of a supertype, whose items route as its sibling forms name them (`listFormItems`). Nested routes of one slot that land on one path join into one route (`oneRoutePerPath`) before the check that a slot has one route through a grammar slot, and the routes of a slot through different forms of one grammar slot are then marked for the build (`oneBuildPerSlot`). Where several captures name one grammar slot, each kind the slot holds reads under the most specific capture that takes it, whatever their order in the bindings file, so captures of different names divide the slot by kind (`SlotShare`): java's `(switch_expression_rule body: (throw_statement) @statements)` beside `(switch_expression_rule body: (_) @body)` reads a `throw` as `statements` and any other body as `body`. Where every capture names a kind, a kind none of them names reads under the last. Most specific first: A list kind routes its items and its separator's flag alone, so any other capture on it is refused with the claim's line, as a capture that reaches no slot is on every other kind.
1. the entry's own claim's capture;
2. a capture on a claim the entry inherits;
3. a kind-wide line;
4. a capture only the vocabulary's declared slot makes the entry's.

Among captures of one rank, one that names the kind goes before one that names none, and then the last line wins. So `(where_predicate left: (lifetime) @lifetime) @element.predicate.lifetime` names its slot `lifetime` even when a kind-wide `(where_predicate left: (_) @type)` is written below it.

### `packages/codegen/src/bindings/routes.ts::spelledFlagRouteOf`

A flag captured on a variant form whose selector no slot of the form holds, as a route marked `spelled`: the presence of the kind it names, or of the token it captures. The variant's own form spells it (rust `reference_expression_mutable` spells `mut`), so the flag holds on every node of that kind. A capture with neither a kind nor a token gets none and is refused.

### `packages/codegen/src/bindings/routes.ts::flagRouteOf`

A flag capture as a fact route on the slot it captures, marked `flag`: the presence of the kind it names (`kind`), the presence of the token it captures (`presence`), or, for a wildcard on a slot that holds one token, that token's presence. A flag never names its slot, so pins and other members keep the slot's own name. A wildcard on a slot that holds more than one token is refused: a flag tests one token. A capture whose selector no form's slot holds is refused too (a field that is not there, or an owner that is no variant form), unless the owner is a variant form and the selector names a node or a token: the form spells it (`spelledFlagRouteOf`).

### `packages/codegen/src/bindings/routes.ts::holdsOnlyText`

Whether a slot holds text and nothing else: no kinds, no fixed terminals, and not a boolean.

### `packages/codegen/src/bindings/routes.ts::heldElements`

The element kinds a slot holds many of: the kinds of a slot that repeats, and the element kinds of a list kind it holds (`containerOf`).

### `packages/codegen/src/bindings/routes.ts::listFormItems`

The member route of a list kind that is a form of a supertype (`formsOf` of its `variantOf` owner reaches it): its item slot, named as the first sibling form names the slot that holds all of the list's element kinds (`heldElements`), renames included. Python's bare `with a, b:` thus routes its items as the parenthesised form's `withItems`. A list that is no form, or whose siblings hold its elements nowhere, routes nothing.

### `packages/codegen/src/bindings/routes.ts::viaPath`

The slots from an owner kind outward through the `via` steps (walked farthest first, since `via` is nearest first), each found by `slotFor` and anchored by `slotAnchor`, and the model node it ends at; `undefined` when a step's slot is missing, or holds many and the step is not anchored to one of them.

### `packages/codegen/src/bindings/routes.ts::resolveRoutes`

Resolves one grammar's routes. A claim on a kind reaches the kind and each of its forms (`formsOf`), a form with claims of its own included: a refinement path extends its parent path and never replaces it, so a supertype's claim stays every form's least specific entry, and a form whose own claims all test something still reads by the supertype's path when none holds. Slot names (`SlotNames`: renames, a claim's `@dropped` slots, and the slots a capture names through a list container, `slotNamedThroughContainer`, whose facts then route no slot of their own) are collected first on every kind their claim reaches, since a pin's member name and a slot route's name both follow them, so a supertype claim's field rename or drop applies to the field on each form. An unfielded dropped token finds its slot through `slotHoldingText`, the same lookup used for literal pins; a fielded capture keeps its explicit slot selector. A claim's read entries go on the kinds the reader produces for each kind it reaches (`readKinds`), so a claim on an enum kind is entered on its members' kinds; an entry's `claimed` is the kind the claim names. A kind's default vocabulary kind is its own first top-level claim with no predicate, no pin and no child test, in file order; else the first such claim it inherits as a form of a supertype; else the parent its own refining claims' paths share (`refinedParent`), or its inherited ones' when it has none of its own. The read entries are then sorted by `specificity`. Member routes are resolved for each read entry of every claimed kind, from the kind's sorted read entries and the entry's own guarantees (`guaranteedBy`); the kind's member routes are their union, the first entry's routes as they are and then each route another entry adds, since several routes may share a member's name; and container unwraps for every kind of the model. A container whose kind, or a slot fact whose owner, has no form in the model is not checked for what it selects or captures: the bindings inventory resolves the routes over the unbound model, which has none of the kinds the bindings make.

### `packages/codegen/src/bindings/routes.ts::refinedParent`

The vocabulary kind of a kind whose top-level claims all refine: the parent path they share, so each refining claim sits under its own path's parent and none is promoted to name the kind. A claim that refines another of them doesn't count towards the parent: a metavariable's `.expression` and `.expression.edition_2021` sit at two depths under the one path `.type` shares with the first. Where every other claim refines one of them, that claim's path names the kind: each claim holds its own form, and none reads the others' form. Claims under different parents, or a single-segment path with no parent, are refused with a diagnostic naming the paths, since nothing then says which vocabulary kind the kind reads as.

### `packages/codegen/src/bindings/input.ts::module`

How one grammar's routes input is assembled, for codegen and the inventory alike. Codegen hands it the node-model record it is about to write and its evaluated grammar; the inventory hands it the committed `node-model.json5` and the grammar it evaluates. One assembly, so the routes codegen writes are the routes the inventory folds.

### `packages/codegen/src/bindings/routes.ts::formsOf`

The forms a node of the kind takes in the tree, which a claim on the kind reaches: the kind; when it is a supertype, every kind the model stamps as its owned variant (`ModelNode.variantOf`), with the forms of each variant that is itself a supertype; and each split copy that is a form of the kind (`formOfItsSource`), with its forms. A copy with no display of its own (`noDisplayOfItsOwn`) also takes its source's forms, since a claim naming it names its source. A clone does not, so a claim written on the clone stays on it. A supertype also reaches each subtype it lists that is a copy of one of its variants (`copyOfAVariantAmong`): the copy stands where its variant stands, so a claim on the supertype or its holder reaches it as it reaches the variants, while the claims of the variant it copies don't. A variant of a branch or polymorph sits under its owner as a part, so a kind that is not a supertype and has no such copy is its only form.

### `packages/codegen/src/bindings/routes.ts::unenteredForms`

Every form left with no read entry for a claim of its supertype, as a line naming the form, the supertype and the claim's path. It looks only at the forms a claim reaches (those `readsByKind` reads it on). `resolveRoutes` enters every supertype claim on each of them, so in the routes it gives the list is empty; the inventory derivation reports any line (`Derivation.unenteredForms`) and fails the run, since such a form reads by no path when no claim of its own holds, and every other check passes it.

### `packages/codegen/src/bindings/routes.ts::unreadClaims`

The claims no read reaches, each as the first read entry it gives. Where a claim's holder names the node at one site, the grammar bindings give the node a kind of its own there and the claim stands on that kind with no holder left, so it reads. A claim that still has a holder is read only by its container, through a test on another item in it (`facts.ts::readsAbove`): python's `@staticmethod` is told by the decorator beside the method. One left with neither, since its own tests or its site kept the grammar from splitting it, would pass every other check and read as the path it refines. Both the generation (`portable-claim-unread`) and the bindings check refuse it, naming its line (`unreadClaimText`).

### `packages/codegen/src/bindings/routes.ts::unreadClaimText`

Why a claim of `unreadClaims` is refused, with its line and the two ways out.

### `packages/codegen/src/bindings/routes.ts::uncapturedKinds`

The kinds a read would leave out without a word: for each read entry, every grammar slot one of its routes enters or ends in, with the kinds that slot can hold and nothing accounts for. A kind is accounted for where a route lands on it or goes on through it, a `@dropped` capture names it (a dropped token names its own text alone, not the other kinds of its slot), the claim bars it with `#not-kind-eq?`, the claim's own test says the slot holds another, every text it can have is captured as a token, it holds layout alone, or a route that ends further up takes the whole node. A capture below the claimed node reads only the kinds it names (`(names name: (identifier) @names)`), so where the slot holds more, the others vanish from the list with nothing left to show it: Go's `iota, x := 0, 1` read as `x := 0, 1`. A slot of the claimed node that no capture names keeps its own name for the rest, so nothing is lost there. Both the generation (`portable-kind-uncaptured`) and the bindings check refuse it, naming the claim's line (`uncapturedKindsText`). A kind with a fixed text, in a slot that also holds bare keywords, is left to `unreadTokens`: the read tests for it, so the claim stands.

### `packages/codegen/src/bindings/routes.ts::UncapturedKinds`

One slot of `uncapturedKinds`: the read entry, the slot's holder and name, the names its routes read it as, and the kinds none of them takes.

### `packages/codegen/src/bindings/routes.ts::unreadTokens`

The keywords a read would leave out without a word: for each kind and path, every slot that holds keywords beside other content, with the keywords no route, flag, test or `@dropped` capture of that path accounts for. A keyword's value in a node is its kind id, a number, which the read can't tell from an option's unless it is told which slots hold what. A single slot that holds nothing but tokens is an option or a flag and is not listed: another claim's test of it is what makes it matter (`lostIn`). A list of tokens is listed, since each of its words says something of its own (a modifier list's `extern`). A claim that adds only a test of the keyword accounts for it at the path it refines, and so does a test of the slot's kind where the slot holds one value. The claim is not refused, since most of these keywords are ones the language itself refuses there, such as java's `private` on an interface's constant: the build table stamps them on the arm (`PortableBuildArm::unreadTokens`) and the read keeps the node when it meets one.

### `packages/codegen/src/bindings/routes.ts::UnreadTokens`

One slot of `unreadTokens`: the kind and the path it reads as, the steps from the kind to the slot, the texts of the keywords, and whether a route of the claimed node's own slot takes it whole (`routed`). The build table may leave such a route off an arm, so there the arm decides whether the keywords are read.

### `packages/codegen/src/bindings/routes.ts::uncapturedKindsText`

Why a claim of `uncapturedKinds` is refused, with its line, the kinds left out (the first eight, then a count) and the three ways out.

### `packages/codegen/src/bindings/routes.ts::unwrittenModifierText`

Why a claim is refused whose modifier the read tests and no builder writes (`portable-modifier-unwritten`), with its line and the two ways out.

### `packages/codegen/src/bindings/routes.ts::undeclaredSlotText`

Why a claim or a wrapper is refused that reads a slot the vocabulary doesn't declare on its path in the features the language composes (`portable-slot-undeclared`), with its line and the three ways out. The map leaves such a slot out of the language's types, so without the refusal a read would carry a member no type shows.

### `packages/codegen/src/bindings/routes.ts::unreadSlotText`

Why generation stops where the vocabulary requires a slot on a path and one of its claims reads none (`portable-slot-unread`): the type of a read would promise a member the read lacks. It names the kind, its claim's line and the three ways out. A single value counts as read only where every node of the kind gives it, by a route with no optional step, by a capture the claim tests (`read-tests.ts::slotsTestedPresent`), as a list that reads empty (`readsEmptyWhenAbsent`), or by a text the form spells. A slot declared a list is held to the same: it counts as read where its absence reads `[]`, not where a missing container is kept apart from an empty one (`keptApart`), so such a slot has to be declared optional. Each claim is asked by itself, and a slot a wrapper adds doesn't count: the kind also stands without the wrapper.

### `packages/codegen/src/bindings/routes.ts::WrappedSlot`

A slot a wrapper's claim gives to what it wraps: the wrapper's claim (`container`), the read entry it adds the slot to, and the slot's name.

### `packages/codegen/src/bindings/routes.ts::wrappedSlots`

Every `WrappedSlot` of a language: for each wrapper its bindings declare, each path its element can read as (`envelopeTargets`) with each slot the wrapper captures. Python's `decorated_definition` gives `decorators` to its functions and classes. The generator checks these names against the vocabulary, and the feature guard counts them as held.

### `packages/codegen/src/bindings/facts.ts::readsAbove`

Whether a claim tests a node above or beside the claimed one: a predicate or a child fact whose site climbs at least one step.

### `packages/codegen/src/bindings/routes.ts::readKinds`

The kinds the typed reader produces for a node of `kind`: the kind, or its members when it is an enum, and every kind the parser shows by `kind`'s name (`shownKinds`), since a claim names what the parser shows. A kind with no enum members is read as itself. An enum kind is stored as one member's kind id, so a node of it reads as that member's kind (`ModelNode.enumMembers`): every member whose fixed text the claim's tests of the node's own text admit (`ownTextAdmits`), decided here once, so no read tests that text again. A member kept by such a test is stamped `spelled` (`ReadEntry.spelled`); a claim with no test of its own text keeps every member unstamped. The claim itself is entered unchanged, so its specificity is that of the claim as written.

### `packages/codegen/src/bindings/routes.ts::ReadKind`

A kind `readKinds` produces for a claim, and whether the member's fixed text decided the claim's tests of its own text (`spelled`).

### `packages/codegen/src/bindings/routes.ts::comparedText`

The one text an `eq` predicate compares its capture with, or undefined for a predicate that compares two captures, takes several texts or uses another operator. A capture so compared always holds that text on the claim's nodes: `guaranteedBy` pins it where the capture is private (`_self`).

### `packages/codegen/src/bindings/routes.ts::comparesOwnText`

Whether a predicate compares the claimed node's own text: an `eq` or `match` whose subject is the claimed node itself (`up` 0, no step down) and that compares it with one text. `readKinds` decides such a predicate on an enum member's fixed text, and the read test leaves it out where it did (`read-tests.ts::readTestOf`).

### `packages/codegen/src/bindings/routes.ts::ownTextAdmits`

Whether a claim's tests of the node's own text admit `text`: each token equals it, each `eq` (`comparesOwnText`) equals it, and each `match` finds it as tree-sitter's `#match?` does (an unanchored JavaScript regular expression).

### `packages/codegen/src/bindings/input.ts::slotModelOf`

The slot model of a node-model record: per kind its slots, with each slot's kinds from its values (`slotKindsOf`), its property name as the record stamps it (`propertyName`) and whether it stores a list (`isWrittenListStorage`, so a count is one value), a slot's terminals being the values it stores as terminal text, and an enum's members as `enumMembers`, with the record's omissions filled (`branch`, not required, single, `verbatim`, no members, no `variantOf`, not hidden, not a clone), and each kind's `shownAs` from `shownNames`, the `subtypes` of a merge the kinds it merges, without the copies of a kind the merge has too, which it shows under its display as forms of that kind (`routes.ts::formsOf`), so such a copy's `shownAs` names its source though a merge gives both the merge's name. A kind that is one of the kinds folded into it, a copy's source or an external another external shows as, has no subtypes: a read stores the kind itself for every one of them, so a test for it asks for that kind alone. The model also holds a compound's `templateLayout` as the record holds it. A list's `elementKinds` here are the bound names of its repeated slot's written values (a value's `name`, else its parse kind), which differ from the record's own `elementKinds` (parse kinds) at aliased values; the model's `elementKinds` is a different fact and is not read here.

### `packages/codegen/src/bindings/input.ts::renamedFromOf`

Each kind the grammar bindings renamed, mapped to its base kind, from the record. `bindFacts` names the facts' base kinds by it (`boundNameOf`).

### `packages/codegen/src/bindings/input.ts::layoutSlots`

The layout slots of a grammar: each slot an options block's `_labels` address names as `owner/field:` (`_` for any owner). A separated list's separator is no slot of the model, so no slot is layout by its name alone.

### `packages/codegen/src/bindings/input.ts::grammarInput`

A grammar's `GrammarInput`, or `undefined` when it ships no `bindings.scm`: its facts read by the pinned reader, bound to the record's kind names and to the field names the bindings' renames give them, and with flags resolved against the vocabulary (`vocabulary.ts::resolveFlags`; the authored vocabulary unless one is passed), the record's slot model (a claim written on a name only an alias shows reads the kind shown under it, whose own renames apply), the grammar's minted text tokens, and its layout slots.

A capture names its owner's field as the grammar layer spells it. An alias kind's fields are those of the kind it is stored as (the record's `aliasStorage`), so its captures take that kind's renames. For example, rust's `(macro_pattern macro: (_) @function)` binds to `function`, as `macro_invocation`'s own capture does. The inventory's unbound pass, whose effects rename nothing, reads the same layer names, so a capture resolves in both passes or in neither.

### `packages/codegen/src/bindings/input.ts::nodesOf`

The serialized model's kinds, whether it stores them as a list or keyed by kind.

### `packages/codegen/src/bindings/input.ts::EvaluatedGrammarFacts`

The evaluated grammar facts needed beside its node model: text tokens, options, and the canonical binding effects emitted while its binding patches applied.

### `packages/codegen/src/bindings/routes.ts::admittedKinds`

The kinds a wildcard claim (`(holder (_) @path)`) reads: the concrete named kinds its nearest enclosing kind admits where the wildcard sits. Under a field, that field's slot; otherwise every slot holding nodes and, for a list, its element kinds. Supertypes expand to their concrete subtypes (`concreteKinds`). `resolveRoutes` enters the claim once on each, so a wildcard claim takes its place in each kind's ruled order like any other, except on a kind that claims the same path itself, where the kind's own claim already reads it. A wildcard claim names a role by position, not a shape, so its entries take part in read dispatch and `is` but fold no members into the path (`derive.ts::derive`); a path's members come from its explicit claims. A wildcard claim with no enclosing kind has nothing to read its kinds from and fails resolution.

### `packages/codegen/src/bindings/routes.ts::concreteKinds`

The concrete kinds of a list of kinds, deduplicated and sorted: each kind itself, or its subtypes' concrete kinds when it is a supertype (`concreteKindsOf`, which visits each kind once). A kind is named as the model names it, so a claim's `automatic_semicolon` and a slot's `_automatic_semicolon` compare as the one kind they are.

### `packages/codegen/src/bindings/routes.ts::concreteKindsOf`

One kind's concrete kinds, skipping kinds already in `seen`, so a supertype cycle ends.

### `packages/codegen/src/bindings/routes.ts::ChildTest`

A test a read entry runs on a node below the read node, at its `CaptureSite`: the node is one of `kinds`; or it is absent or none of `excludes`; or its text is `text`; or the slot at the site holds nothing (`absent`).

### `packages/codegen/src/bindings/routes.ts::Reached`

What `reachedAt` finds: the slots at the last step, the kinds owning each of them (`owners`, in step), and the kinds that can be the node the site names (`holders`).

### `packages/codegen/src/bindings/routes.ts::countsOne`

Whether a site's last step narrows a slot that holds many nodes to its only one (`slotAnchor`): the model then guarantees no count, though it may guarantee the node's kind.

### `packages/codegen/src/bindings/routes.ts::reachesThrough`

Whether one site steps through another: the same placement, and the other's steps as its first ones.

### `packages/codegen/src/bindings/routes.ts::reachedAt`

The model slots a `CaptureSite` below a kind reaches, one per possible holder at the last step, with the kinds owning them, and the kinds that can hold the node the site names: each step finds its slot on every kind the previous step can hold: a named step's `matchedKinds`, a wildcard step's slots' concrete kinds. Nothing when the site starts above the kind or some holder has no such slot.

### `packages/codegen/src/bindings/routes.ts::tokenSite`

The site of a token fact's node: the site of the node holding the token, one step further into the slot that holds the token's text on every kind that can be that node (`slotHoldingText`, the resolver `pinsOf` uses for a claim's own tokens). When no slot holds it but every such kind's own text admits it (`textsOfKind`, a slotless enum or fixed-text node), the site is the holding node itself, and the test is on its text: `(method_definition (accessibility_modifier "private"))` tests the modifier's text. Codegen stops with a diagnostic when neither holds or the holders place the token in different slots.

### `packages/codegen/src/bindings/routes.ts::slotHoldingText`

The slot among these that holds a text: by its terminals, or by a fixed-text kind it holds (`textOfKind`).

### `packages/codegen/src/bindings/routes.ts::guarantees`

Whether the model already makes a child condition true on a slot: the slot is required and either its one fixed value is the condition's text, or it can hold no anonymous token (`anonymousTokens`) and the condition is presence, or every concrete kind it holds is one the condition's kinds match (`matchedKinds`). A required slot that can hold a token may hold no node at all, which a query's child condition needs.

### `packages/codegen/src/bindings/routes.ts::slotAnchor`

The narrowing a selector's step takes to its slot in a holder kind: to the slot's first value, a node or a unit, when the pattern pins the child to its parent's first named child, or an anchor joins it to a sibling in an earlier slot; to the last likewise at the other end; to the only one when both hold. A child named by its position alone, after the anchored first one of the same list slot, takes every value after the first (`rest`). Any other child joined to a sibling of its own slot narrows nothing: `siblingTestsAt` counts them.

### `packages/codegen/src/bindings/routes.ts::refuseAnchoredTests`

Refuses a claim whose anchors or counts would read a slot that can hold an anonymous token, naming the claim, the slot and the token (`refuseToken`). A query's anchor skips an anonymous token, while a read counts every value the slot holds, so the two would name different nodes: with an anchor on the first statement of java's `block`, `{ ; return; }` matches in the query and not in the read. It checks the claim as the bindings write it, before `childTestsOf` drops what the model guarantees, once a form is chosen to hold the claim (`claimFormsOf`):

- an anchored child in a slot of many (`anchoredSteps`): every child the pattern names, captures or drops, and every capture its predicates compare, on an enclosing kind too, followed through a wildcard or a supertype as `reachedAt` follows them;
- an anchor past a slot that can hold a node or a token (`siblingPlaces`), whatever it holds at most: the query skips the token and stops at the node;
- two children in one slot of many, which a read counts even where no anchor joins them.

An anchor the grammar layer turned into a slot of its own leaves no step here and is the parser's to decide. In a slot of one value an anchor narrows nothing.

### `packages/codegen/src/bindings/routes.ts::refuseAnchoredCaptures`

The same refusal for the path of a capture a read entry routes, naming the capture. A capture's pattern need not be the claim's own, so the message names the capture and not the entry's path. A capture of a direct child has no path of steps: its route is the whole slot, so `resolveRoutes` checks its selector where it gives the slot its name.

### `packages/codegen/src/bindings/routes.ts::anonymousTokens`

The texts of the tokens a slot can hold that a query's anchor skips: its fixed texts, the kinds the parser issues as anonymous, and the anonymous members of an enum the parser hides, since the slot stores the member (`storedKinds`). An enum the parser shows is a node, whatever its members are. `namedKinds` is the slot's stored kinds without the anonymous ones.

### `packages/codegen/src/bindings/routes.ts::siblingPlaces`

The slot each of a holder's sibling selectors takes (`placed`), and the slots an anchor steps over that can hold a node (`skipped`): from the start of the node to a child anchored first, from a child anchored last to the end, and between two children an anchor joins. A slot that can hold only anonymous tokens is not among them, since the anchor skips whatever it holds. `undefined` when a sibling has no slot there.

### `packages/codegen/src/bindings/routes.ts::siblingTestsAt`

The `ChildTest`s a holder kind's node children, in order, need beyond each child's own, as tree-sitter matches them: each child in a slot no earlier than the one before; an optional slot an anchor steps over (`siblingPlaces`) holds no node (`excludes` every kind it holds); and two children in one slot need two nodes there, tested as `exactly` two when an anchor joins them and anchors bound the pair at both ends (`slotEdges`), and otherwise as the slot not holding exactly one (`excludes` over the slot's `only` node), which with the child's own condition leaves two or more. A claim the kind can never match gives the reason as a string (children out of slot order, a required slot stepped over, two children in a slot of one node): another form of the claimed kind may match it (`holdsChildTests`), and codegen stops with the reason only where it builds an entry. It stops at once for a claim no read test can count (two children of one slot that state their own tests or a kind narrower than the slot's, or three or more).

### `packages/codegen/src/bindings/routes.ts::siblingTests`

`siblingTestsAt` on every kind the site's node can be; codegen stops with a diagnostic when they differ, and a claim none of them can match keeps its reason.

### `packages/codegen/src/bindings/routes.ts::holdsNoSlotFor`

Whether every node at a site's parent lacks a slot for the site's last step: a field negated there is always absent. False for a site above the read node, whose holders the entry's kind does not give; the test then stays, and `readTestOf` refuses it when the slot is missing.

### `packages/codegen/src/bindings/routes.ts::childTestsOf`

A `ChildFact` narrowed to the `ChildTest`s a read entry runs, none when the model guarantees it on every slot it reaches. A step to a slot's only node (`countsOne`) is a count the model never guarantees, so its test stays unless another of the claim's conditions steps through that node (`reachesThrough`, or a token held there), which already needs the node to be the slot's only one. A siblings fact gives its `siblingTests`. An absence fact stays as it is, except where no node at its site has a slot for the field (`holdsNoSlotFor`), which the model guarantees. A token fact first becomes a text condition at its `tokenSite`. A text condition tests the text, and a presence condition tests the slot's named kinds (`namedKinds`). A presence condition no slot can meet, such as a second `(_)` after the last slot's first, gives a reason as a string, as `siblingTestsAt` does. A kinds condition tests the kinds, except on an optional slot whose node the pattern captures as a member: matching that pattern does not need the node, so the test only excludes the slot's kinds the condition's kinds do not match, and is dropped when there are none. A kinds test names the kinds as the pattern does.

### `packages/codegen/src/bindings/routes.ts::LayoutSlot`

A slot the options block addresses as layout (or every list separator, `kind: null`): not content, so no member names it.

### `packages/codegen/src/bindings/routes.ts::stepOf`

A `SlotStep`, carrying `anchor` only when the step is anchored, so an unanchored path keeps its shape.

### `packages/codegen/src/bindings/routes.ts::slotByField`

The slot a field name finds: by the slot's name, or by its property name in snake_case.

### `packages/codegen/src/bindings/routes.ts::shownKinds`

A name and every grammar kind the parser shows by it at an alias site (`ModelNode.shownAs`): the kinds a pattern naming it matches, since a pattern names what the parser shows.

### `packages/codegen/src/bindings/routes.ts::matchedKinds`

The concrete kinds a pattern naming these kinds matches: each name's `shownKinds`, each expanded to its concrete kinds.

### `packages/codegen/src/bindings/routes.ts::holdsNodes`

Whether a slot holds nodes: it is not a presence flag and it admits at least one kind.

### `packages/codegen/src/bindings/routes.ts::TRANSPARENT_MODEL_TYPES`

The model types whose single content slot stands for the kind itself when it is a container's element.

### `packages/codegen/src/bindings/routes.ts::pinsOf`

A claim's pins on its kind: each field literal, plus each unfielded token a slot admits (`slotHoldingText`), unless that field is already pinned, as the member, slot and text the read tests.

### `packages/codegen/src/bindings/routes.ts::holdsClaim`

Whether a kind can hold what a claim says of it: its unfielded tokens each have a slot that takes them, its child tests can hold, and no required slot is left with only kinds the claim's `not-kind-eq` predicates rule out. A lead copies a claim onto a variant of the claimed kind only where the variant holds it (`projectLead`); a claim copied onto a variant that can't hold it would be a read entry no node reaches, and a route whose slot has no kind left.

### `packages/codegen/src/bindings/routes.ts::inheritedClaims`

The claims whose captures a read entry routes: every read entry of the same grammar kind whose vocabulary path is the entry's own or an ancestor of it. A refinement inherits its interface's members, so it routes what its own claim captured and what the claims it refines captured; a sibling's or a descendant's captures never reach it, and a claim on another grammar kind never transfers. An inherited route keeps every condition its pattern put on the path (its `via` kinds and anchors), so on a node the parent pattern would not match the member reads nothing.

### `packages/codegen/src/bindings/routes.ts::textOfKind`

The text of a kind that is one fixed text (`facts.ts::isFixedText`), else nothing.

### `packages/codegen/src/bindings/routes.ts::textsOfKind`

Every text a kind's own node can be: the one text of a fixed-text kind (`facts.ts::isFixedText`), or each member's text of an enum kind (typescript's `accessibility_modifier` is `public`, `private` or `protected`), else none. A token tested on such a node is its own value, not a token in one of its slots.

### `packages/codegen/src/bindings/routes.ts::fixedValues`

Every value a slot can hold when each is a fixed text: its terminals and the texts of each kind it holds (`textsOfKind`: a fixed-text kind's text, an enum kind's member texts). A slot that holds any other kind has no such list.

### `packages/codegen/src/bindings/routes.ts::toldByRead`

Whether the read already tells a slot's value, so the slot is no member. The slot holds one value at a time from a fixed list (`fixedValues`), and either a read entry of the kind pins every value, or the slot is required and has one value only. When every value is pinned, an optional slot is told too: a node that matches no pinned entry holds none. An optional one-value slot is a presence, which the read does not tell, so it stays a member. A capture naming the slot never overrides this, as it does a slot told one step below (`slotsOf`, `toldBelow`): a fixed text is the whole value, while a kind tested below leaves the node's content open. So a slot told below may hide no content: each kind it covers there is a fixed text or an enum, or each of that kind's slots is a layout slot, dropped, captured by a claim on the owner, or told by the owner's tests on it; otherwise `resolveRoutes` stops with a diagnostic naming the owner, the slot, the covered kind and its open slots. A covered kind with no slots and no fixed text still carries its text, which counts as open content.

### `packages/codegen/src/bindings/routes.ts::keptKinds`

The kinds a slot route reads. A slot holding several kinds whose non-flag captures all name a kind (none by field or wildcard) keeps the captured kinds, and every kind of the slot whose concrete kinds a captured kind covers; any other slot keeps all its kinds. `slotsOf` lists the kinds it drops as the route's `except`.

### `packages/codegen/src/bindings/derive.ts::wildcardContainers`

Every wildcard claim that lands on a list kind or a declared container, one line each with the pattern and the kind. Such a claim reads the list or container node, which stands between its enclosing kind and the members the claim means, as when the grammar's enrich lifts a group into a list node the bindings do not name. The inventory prints them and fails. An explicit claim on a list or a wrapper is deliberate and not reported.

### `packages/codegen/src/bindings/facts.ts::ClaimFact`

A vocabulary capture on a node: its path, its grammar kind (`_` for a wildcard), the field it sits under in its enclosing node (`null` for none), its predicates, whether it is top-level, the kinds enclosing it nearest first (`within`), the field literals and tokens it pins, the conditions its pattern states on the nodes below the claimed node (`children`, `ChildFact`), the line its pattern starts on in `bindings.scm` (`line`), the flag of its path it sets when its last segment is one (`modifier`, `vocabulary.ts::modifierSegment`), and, when its pattern restricts the claimed node in a way `match` can say, that restriction as a match tree (`match`, `pinned-reader.ts::matchOf`): the fact the lead derivation joins a narrowed kind to, to name its variant. A wildcard claim's kinds are read from its enclosing kind and field (`routes.ts::admittedKinds`).

### `packages/codegen/src/bindings/facts.ts::ChildFact`

One condition a claim's pattern states on a node below the claimed node, at its `CaptureSite`: the node is one of `kinds` (a named child, or an alternation of named children), and `captured` says whether the pattern also captures it as a member; or the node's text is `text` (a token under a field); or the node holding a token with no field is at the site, and the token is its `token` (`routes.ts::tokenSite` finds the token's slot); or the node is present (a wildcard under a field); or the field at the site is `absent` (a negated field of a node the pattern reaches other than the claimed one); or the node at the site holds these node children in this order, with their anchors (`siblings`), which tree-sitter matches to distinct nodes in sibling order. The routes narrow each against the model into `ChildTest`s.

### `packages/codegen/src/bindings/facts.ts::WILDCARD`

The kind a wildcard pattern node (`(_)`, `_`) stands for in the facts: any kind its position admits.

### `packages/codegen/src/bindings/facts.ts::PredicateArgument`

One argument of a predicate: a capture by name, or text.

### `packages/codegen/src/bindings/facts.ts::EmptySlotFact`

A list slot of a kind's path that the kind never holds, stated in `bindings.scm` with `#set! empty` (`((annotation_type_element_declaration) (#set! empty parameters))`), with its line. The read gives the slot as an empty list, and the build takes the list empty or left out for that kind.

### `packages/codegen/src/bindings/facts.ts::UnclaimedFact`

A kind `bindings.scm` declares unclaimed (`@unclaimed`), with the pattern's `#set! reason`.

### `packages/codegen/src/bindings/facts.ts::SlotFact`

A member capture as read. `rename` names the slot its selector finds on the owner; it keeps the token it captures, when it captures one, and is routed as a fact instead when it is a flag (`routes.ts::flagRouteOf`). `flag`, set by `resolveFlags` on any named member, says the member's name is a flag of a path its owner's claims carry. `dropped` marks the slot its selector finds on the owner as no member, from a claim's `@dropped` capture. `presence` marks an unfielded token's presence on the owner, through the steps in `via` when it sits deeper. `kind` is the presence of a node's kind in the slot another member names (a flag). `nested` is a member of the top kind that sits below a child, reached through `via`, in `parent`'s slot the selector finds, repeated when `multiple`. Its `holds` lists the kinds its child tests name (`pinned-reader.ts::heldKinds`), and its `follows` the member capture written before it among the same node's children in its pattern (`pinned-reader.ts::followedCapture`). Each `via` step is the selector of a node between, nearest first, so an anchored step keeps its anchor. `claims` lists the claims, by their position in the facts, that the member's owner node carries in its pattern; a member captured in a pattern whose owner carries no claim (a member-only pattern) has none and belongs to every read entry of its owner. A capture on a node anchored first carries `leadMatch`: the claim's line and either the match tree its pattern states below the node or the reason `match` cannot say it (`LeadMatchFact`).

### `packages/codegen/src/bindings/facts.ts::NamedSlotFact`

A member fact that names a member: every route but `dropped`.

### `packages/codegen/src/bindings/facts.ts::isNamedSlot`

Whether a member fact names a member (`NamedSlotFact`). The grammar-bindings derivation reads only these: a dropped slot asks for no grammar change.

### `packages/codegen/src/bindings/facts.ts::ContainerCapture`

A capture in a container pattern other than `@element`: its name, its token text when it captures a token, whether it repeats, and the selector of its slot.

### `packages/codegen/src/bindings/facts.ts::PatternOrigin`

Where a pattern sits in `bindings.scm`: its first line and its source text.

### `packages/codegen/src/bindings/facts.ts::ContainerFact`

A container pattern as read: the container kind, the selector of its element slot, its other captures, the selectors of the slots it drops on purpose, the reason it gives, and where the pattern sits.

### `packages/codegen/src/bindings/facts.ts::TemplateFact`

An anchored `#match?` with named holes as a template: the vocabulary paths the pattern claims, the capture it tests, the regex as a template literal with each hole `${string}`, and the hole names.

### `packages/codegen/src/bindings/facts.ts::isFixedText`

Whether a model node is one fixed text (`FIXED_TEXT_MODEL_TYPES`, with its text known).

### `packages/codegen/src/bindings/facts.ts::IDENTIFIER`

The vocabulary root whose kinds are identifiers.

### `packages/codegen/src/bindings/facts.ts::isIdentifierPath`

Whether a vocabulary path is `IDENTIFIER` or beneath it. A kind with a read entry at such a path routes no member through a slot that holds only text (`routes.ts::slotsOf`).

### `packages/codegen/src/bindings/facts.ts::ModelNode`

A kind of the node model as the bindings read it: its model type, its slots, its supertype arms, a list's element kinds, an enum's members, a fixed leaf's text, a pattern leaf's pattern, the kind it is an owned variant of (`variantOf`), whether it is hidden, the kind it was split from (`splitFrom`) and whether it is a clone of it (`clone`), and the names the parser shows it by at an alias site (`shownAs`).

### `packages/codegen/src/bindings/facts.ts::SlotModel`

The node model as the bindings read it, keyed by kind.

### `packages/codegen/src/bindings/facts.ts::BINDINGS_FILE`

The name of a grammar package's bindings file. The bindings path, compile, generate and the manifest check all spell it through this.

### `packages/codegen/src/bindings/derive.ts::wildcardUnrouted`

Every required member of a path that a kind reached by a wildcard claim of that path has no route for, one line per claimed kind and path: the kinds a claimed node is read as share its line. A read through such an entry still owes the path's interface, so each line is a gap in the bindings; the ratchet test in the tools inventory pins the list.

### `packages/codegen/src/bindings/facts.ts::MatchRead`

What reading a pattern as a `match` tree gives: the tree (`dsl/verbs/effects.ts::LeadMatch`, with no `as`, which only the derivation adds), or the reason the pattern says something `match` cannot.

### `packages/codegen/src/bindings/facts.ts::LeadLeadMatch`

A `MatchRead` with the line of the `bindings.scm` pattern it was read from, which a `lead-refused` record names.

### `packages/codegen/src/bindings/facts.ts::bindSlot`

Binds a member owner and its selectors. A nested route binds its path from the owner and its final selector against its recorded parent; presence and lead-match facts retain their declared meaning.

### `packages/codegen/src/bindings/facts.ts::bindLeadMatch`

A lead match with its tree's kinds bound; a refusal names no kind.

### `packages/codegen/src/bindings/pinned-reader.ts::leadsList`

A node anchored first that captures a member: the capture a lead may be derived from, whose pattern below it is a match tree.

### `packages/codegen/src/bindings/pinned-reader.ts::within`

Whether a node is at or below another.

### `packages/codegen/src/bindings/pinned-reader.ts::predicateReason`

The refusal a predicate on a node of a match tree gives: `match` states kinds as nodes, so it says no negated kind (`#not-kind-eq?`), no kind predicate, and no text test.

### `packages/codegen/src/bindings/pinned-reader.ts::matchOf`

Reads a node's pattern as a `match` tree: its kind, and the one restriction its tests state, a field (or no field) and the kinds it admits, each read in turn. An alternation (of options with nothing below them, as `childFacts` requires) gives one restriction admitting each option; any other child is a restriction of its own. A kind narrowed two ways is written as one claim per way, which the derivation unions (`leads.ts::unionMatch`). It refuses what `match` cannot say: a predicate on any node of the tree (`predicateReason`), a quantified child, a negated field, a token (a text test), a wildcard, a grouping, a second restriction on one kind, and an alternation whose options sit under different fields. The one reading of a pattern as a match tree, for a member's lead match and a claim's own.

### `packages/codegen/src/bindings/pinned-reader.ts::leafText`

The text of a leaf the bindings reader meets, in either form a leaf takes: the method `$text()`, or the `$text` string of a pinned build that predates the method. The reader runs on the pinned build and loads no current source, so it cannot use `nodeText` and reads the two forms itself. A leaf with no text is refused rather than read as empty.

### `packages/codegen/src/bindings/pinned-reader.ts::testsOf`

What a visit tests when it is the claimed node, as `claimFact` records it. That is the literal each field pins (none in a grouping), its negated fields, its unfielded uncaptured tokens and the `childFacts` below it (none in a grouping). An alternative's tokens are not pins. `placementTest` reads the same tests of a placed claim's enclosing nodes, so one reading says what a pattern node tests, whether it is claimed or encloses a claim.

### `packages/codegen/src/bindings/pinned-reader.ts::NodeTests`

The tests part of a `ClaimFact` (`fieldLiterals`, `absent`, `tokens`, `children`), as `testsOf` reads them from one visit.

### `packages/codegen/src/bindings/pinned-reader.ts::placementTest`

The first test a placed claim's enclosing node makes besides the path to the claim, as pattern text, or nothing. It checks a field literal first, then a token, then a negated field, then a child fact, preferring any child fact over a sibling order. A grouping's members count as child facts. The child that leads to the claim places it, so `childFacts` already leaves it out. A child fact whose subject is `carried`, on the way from the enclosing node to a capture that a pattern predicate tests, does not count: the predicate's site keeps it. Neither does a field such a node negates, unless the node is on the claim's own chain (`chain`).

### `packages/codegen/src/bindings/pinned-reader.ts::selectorText`

A slot selector as pattern text: its field, then what it selects, which is its kind in parentheses (`_` for a wildcard) unless the caller gives the text.

### `packages/codegen/src/bindings/pinned-reader.ts::childTestText`

A `ChildFact` as the pattern text of its test, written at its subject's last step: a kind, or an alternation of kinds, a field's text, a token in the node holding it, a wildcard's presence, a negated field, or the order of a node's children.

### `packages/codegen/src/bindings/pinned-reader.ts::heldKinds`

The kinds a nested capture's child tests name: each child that captures nothing, is no group and spells no token, by its named kind, a wildcard left out. `(case_pattern (keyword_pattern)) @fields` holds `keyword_pattern`, so the capture reads only the items whose seat holds a keyword pattern; an alternation of children lists each of its kinds. Stamped as the nested fact's `holds`.

### `packages/codegen/src/bindings/pinned-reader.ts::followedCapture`

The member capture written before a nested capture among the children of one node in one pattern, if any: the nearest earlier sibling that captures a slot, by its first capture name that is no vocabulary path, no `_` name and no `@element`. Stamped as the nested fact's `follows`. Siblings in one pattern state their order, which is the one order fact `routes.ts::inStatedOrder` builds two captures that fill one list by.

### `packages/codegen/src/bindings/leads.ts::LeadDerivation`

What the lead derivation gives: the leads, sorted by list, and the `lead-refused` records for every claim it could not turn into one.

### `packages/codegen/src/bindings/leads.ts::LeadClaim`

One capture's contribution to a list's lead: the list's item field, the captured name (the lead's field), the claim's line and its match tree.

### `packages/codegen/src/bindings/leads.ts::Named`

A match tree with its variants named, or the reason they cannot be.

### `packages/codegen/src/bindings/leads.ts::matchKey`

A match tree's structural identity: its kinds, fields and admits in order, without `as`. Two trees with one key say one restriction.

### `packages/codegen/src/bindings/leads.ts::unionMatch`

The union of two claims' match trees: one kind, restricted on one field (or neither restricted), admitting what either admits, an admit of one kind on both sides unioned in turn. So rust's receiver, `self_parameter` or a `parameter` named `self`, is two claims, each with an exact route, whose union is the lead's tree. Two different kinds, or one kind restricted on different fields (or restricted on one side only), do not union and are refused.

### `packages/codegen/src/bindings/leads.ts::nameVariants`

Names each node of a match tree that narrows its kind (one with a restriction) by the claim that classifies the same pattern: a top-level, unplaced claim whose own `match` has the node's key. The name is that claim's path's bound kind name (`names.ts::boundKindName`), hidden when the narrowed kind's rule name is (`isParserHiddenName`), so `(required_parameter pattern: (this)) @parameter.this` names the variant `this_parameter`. Each admit of a restriction joins its own claim. A node no claim classifies keeps no `as`, and the edit gives it the variant convention's name. Two claims that classify one node with different paths are refused. A node that narrows nothing is no variant and needs no name.

### `packages/codegen/src/bindings/leads.ts::deriveLeads`

The leads of a grammar's facts against its grammar evaluated without its bindings. A capture on the first item of a separated list (`leadMatch` on a member whose list, the parent of the captured node, is a head-form list whose element is a field, `rule-patterns.ts::fieldedHeadListOf`) contributes to that list's lead; a capture anchored first anywhere else derives nothing and stays what it was. The captures on one list derive one `lead`: the list, its item field, the captured name as the lead's field, and the union of their match trees (`unionMatch`) with its variants named (`nameVariants`). They must capture one field, and their trees must union. Each refusal is a blocking `lead-refused` grammar diagnostic naming the `bindings.scm` file and the claim lines: a match tree `match` cannot say (`matchOf`'s reason), captures of two fields, trees that do not union, and a variant two claims name. A lead its edit cannot make is refused too, with the edit's own reason: each lead is applied by the lead verb (`dsl/verbs/lead.ts::applyLead`) over one verb context of the grammar, on top of the leads accepted before it in the order the edit applies them, and a refused one is undone (`dsl/verbs/copy.ts::refusalOf`): one hidden rule narrowed two ways, an owner holding the list other than as a field's content, owners holding it under different fields, and a minted name the grammar already holds. A capture deeper in the item than the item itself stays a position (no `leadMatch`), and `match` cannot say several top-level admits, so a lead derived here admits one tree.

### `packages/codegen/src/bindings/facts.ts::bindField`

Maps one non-null field through its known owner; an unknown owner preserves the field spelling.

### `packages/codegen/src/bindings/facts.ts::bindPath`

Binds a selector path in order, using each original selected kind as the owner of the next step.

### `packages/codegen/src/bindings/facts.ts::bindVia`

Binds a member's `via` path. `via` lists the nearest enclosing kind first, so its outermost step is the one the owner holds: the path is bound from the owner outward and returned in its original order, each field read against the kind that holds it.

### `packages/codegen/src/bindings/facts.ts::siteRootKind`

The claimed kind when no upward step is taken, otherwise the counted enclosing kind; an unavailable enclosing kind remains unknown.

### `packages/codegen/src/bindings/facts.ts::siteTargetKind`

The original kind reached by a capture site, used to scope the selectors of sibling conditions.

### `packages/codegen/src/bindings/facts.ts::bindClaim`

Binds one claim, including its parent field, literal fields, predicate and child sites, sibling selectors and lead match.

### `packages/codegen/src/bindings/lead-facts.ts::projectLeadFacts`

Projects portable facts through the canonical `LeadEffect` records produced by
parser wiring. Only captures owning the lead field identify receiver claims;
an unrelated first-child capture is not evidence of a receiver. Claim indices
are remapped when a source claim also applies to a minted visible variant.
Plain-list member routes remain available, with an additional receiver-form
route through the exact minted rest group and its original list field.

### `packages/codegen/src/bindings/lead-facts.ts::headPath`

Maps a downward capture path through the receiver form. The list step becomes the receiver form; the step directly below it is either the lead, which becomes the receiver field with its visible variant, or an ordinary item, which crosses the canonical group and the original rest-list field and keeps its kind. Steps below the lead take the effect's visible variants; steps below an ordinary item do not. Nested member facts store their `via` paths innermost first, so their boundary reverses the path before and after this operation.

### `packages/codegen/src/bindings/lead-facts.ts::isLead`

A step directly below the list is the lead exactly when it is anchored first, the same test the reader uses to give a capture its lead match.

### `packages/codegen/src/bindings/lead-facts.ts::receiverSelector`

The lead's selector in the receiver form: the effect's receiver field, holding the lead's visible variant. The receiver is a field of its own there, so the list position, anchors and neighbours it held among the list's items no longer apply.

### `packages/codegen/src/bindings/lead-facts.ts::restSelector`

An ordinary item's selector in the rest list. An `after` that names the lead is dropped, since the lead is no longer a sibling there.

### `packages/codegen/src/bindings/lead-facts.ts::restPrefix`

The canonical group and the original list under its rest field: the steps between the receiver form and an ordinary item.

### `packages/codegen/src/bindings/lead-facts.ts::siteRoot`

The kind a capture site starts from: the claimed kind, or its counted enclosing kind.

### `packages/codegen/src/bindings/lead-facts.ts::headChild`

Projects one child test of a receiver claim. Kind, text and presence tests follow their projected path. A sibling-order test on the list itself splits: the lead's place is now the receiver field, so only the ordinary items' order remains, tested on the rest list; a test that orders the lead alone disappears.

### `packages/codegen/src/bindings/lead-facts.ts::guaranteedHeadChild`

Discharges a kind test only when the lead restriction guarantees every admitted
alternative at that exact position; a test below an ordinary item is never discharged. It retains tests distinguishing receiver
alternatives and unrelated constraints. This matters when a narrowed fixed
terminal becomes a scalar slot rather than a separately navigable child.

### `packages/codegen/src/bindings/lead-facts.ts::headClaim`

Projects receiver child and predicate subjects into the transformed grammar,
retaining constraints except the kind tests proved by the lead itself. Minted
visible variants receive their source's applicable claims without changing
ordinary alias builder policy. A kind named by a kind predicate
(`KIND_PREDICATE_OPERATORS`) gains the variant that kind became, so
`(#not-kind-eq? @type "parameter")` still rules the parameter out once a lead
has renamed it.

### `packages/codegen/src/bindings/pinned-memo.ts::module`

Pinned reads kept on disk. A pinned read is a function of the pinned build, its mode, its input and the workspace code the child runs, so while all four are unchanged a stored answer stands in for the child's, and a process that finds every read stored never starts the child. The entries live in the pinned build's directory, which the pin sha names, so a new pin starts with none and the old pin's go with its directory.

### `packages/codegen/src/bindings/pinned-memo.ts::PinnedMemo`

The store under `dir` for code whose digest is `reader`. A read's entry is `<dir>/<mode>/<sha256 of input>.json`. It answers when its `reader` is this digest and it holds a value; otherwise `run` answers and its value replaces the entry (`writeFileAtomic`), so each mode and input has one entry, the latest code's answer. A rejected `run` stores nothing, so a failure is never memoized. Two checkouts whose reader code differs replace each other's entry for the same input, each paying one child start.

### `packages/codegen/src/bindings/pinned-memo.ts::MemoEntry`

One stored read: the digest of the code it was answered under (`readerDigest`) and the value the child returned. The value reached the parent as JSON over the child's pipe, so storing it as JSON loses nothing.

### `packages/codegen/src/bindings/pinned-memo.ts::readerDigest`

The identity of the code the child runs: the content hashes (`contentHashes`) of `entry`'s import closure (`moduleClosure`, the derivation the generated manifest and the native build freshness use) and of `inputs`, files that change what that code does without being imported by it. Paths are relative to `root`, so two checkouts holding the same code get the same digest and one's stored reads serve the other.

### `packages/codegen/src/bindings/pinned-memo.ts::storedEntry`

The entry stored at `file`, or nothing when there is none or its bytes are not a JSON object. An entry that does not parse, half-written by a process that died or edited by hand, is never trusted: the read runs and the entry is rewritten. A read error other than a missing file is thrown.

### `packages/codegen/src/bindings/pinned-memo.ts::pinnedMemo`

The store under `dir` for code whose digest is `reader`. A read's entry is `<dir>/<mode>/<sha256 of input>.json`. It answers when its `reader` is this digest and it holds a value; otherwise `run` answers and its value replaces the entry (`writeFileAtomic`), so each mode and input has one entry, the latest code's answer. A rejected `run` stores nothing, so a failure is never memoized. Two checkouts whose reader code differs replace each other's entry for the same input, each paying one child start.
### `packages/codegen/src/bindings/stamp-claims.ts::stampClaims`

The start of vocabulary-driven coercion: a kind's path decides which JavaScript value its default builder takes. Puts on each kind of the model the paths its bindings claim (`SurfacedNode::claims`), so the emitters of the direct API know what a kind means without reading the bindings or guessing from its name, its text or its pattern. A kind that claims nothing takes what the supertypes that hold it claim: go's two octal forms are claimed through `int_literal_octal`. The kind that several kinds are folded into takes what they claim, as rust's `qualified_identifier` does. The slots of a kind that takes a number are marked with it (`AssembledNonterminal::spellsNumber`). A model takes the claims of one run: what the emitters work out from it is kept per model, so a second stamp throws, and a run with other bindings gets a model of its own (`compile.ts::withOwnModel`).

### `packages/codegen/src/bindings/module.ts::assertPackageBindingsFresh`

`assertBindingsFresh` for a grammar package: the hash its generated layer exports (`loadBindingsHash`) against its `bindings.scm` (`facts.ts::bindingsPathIn`). `generate.ts::compileForGeneration` runs it before it evaluates the package's top layer (`dsl/evaluate-package.ts::readsGrammarBindings`); `compileGrammar` and `evaluatePackage` do not, so the tools that read a package while its grammar bindings are stale still evaluate it. Whether there has to be a layer is decided by `bindings.scm` alone (`hasPortableApi`): where it claims the root, a missing layer is refused as a stale one is; where it doesn't, the package has no layer, and one left over is refused.

### `packages/codegen/src/bindings/lead-facts.ts::headSite`

Projects one capture site onto the lead. Its `down` path is rewritten by `headPath`, rooted at the enclosing kind that `siteRoot` finds for the site, and every other field of the site is kept, so the capture reads the same slot from the receiver side.

### `packages/codegen/src/bindings/lead-facts.ts::matchesNamed`

Lists every admit in a lead's admits tree whose kind is the given kind, descending into each admit's `within` admits. The admits are nested by enclosing kind, so a lookup by kind has to walk the nesting; matches come back in tree order.

### `packages/codegen/src/bindings/lead-facts.ts::ClaimIndices`

The positions one claim takes in a projected claim list, split by side: `plain` is the claim as its unprojected kind, `head` is the claim as the receiver's head. `projectLead` records both sides so `slotWithClaims` can keep a member's claims on the side that member reads.

### `packages/codegen/src/bindings/lead-facts.ts::slotWithClaims`

Maps a member's claim indices through the projection and keeps the ones on the requested side (`plain`, `head`, or `both`). A member with no claims passes through unchanged, and a member whose claims all fall away returns undefined so the caller drops it. Why: each step below a parameter list is classified on its own, so an ordinary parameter's constraints stay on the rest list rather than being redirected to the receiver.

### `packages/codegen/src/bindings/lead-facts.ts::projectedSlots`

Builds the member list after a lead projection. A member the lead heads contributes its head projection, plus its plain projection unless it is the receiver member itself. A member whose owner is a variant kind contributes a plain projection and a head projection taken from the variant bindings. Any other member keeps both sides.

### `packages/codegen/src/bindings/lead-facts.ts::projectLead`

Applies one lead effect to a facts record. The facts are rebound through the effect's variant map. Each claim is projected: a claim the receiver owns keeps only its head form, and a claim on a variant kind keeps its plain form and gains a head form. The indices are recorded, and members, containers and unclaimed facts for variant kinds are projected to match. A claim is copied onto a variant only where the variant can hold it (`holdsClaim`). Why: a lead composes the head's admits in the context of the field and the rest in the context of the item.

### `packages/codegen/src/bindings/lead-facts.ts::headSlots`

Projects a capture whose route crosses the list by appending its own selector to its `via` path and projecting both through `headPath`: a receiver capture lands on its new singular field, a rest capture crosses the receiver form, canonical group and original rest-list field, and the projected step above the capture is its parent. Every name comes from the realization record; no naming convention is reconstructed.


Lead projection uses one `bindFacts` projection for the minted variants. Besides owned captures, it preserves explicit container declarations and unclaimed-kind declarations on their cloned owners, including the container's element, captured slots, and dropped layout. Without that projection a receiver wrapper loses its declared content route even though its parser shape is correct.

### `packages/codegen/src/bindings/pinned-memo.ts::read`

Returns the value for an input in a mode, from an on-disk memo, and computes it only when no entry exists. The entry is keyed by the mode directory and the sha256 of the input, and it records the reader that produced it, so an entry written by a different reader is recomputed. Writes go beside the target and are renamed into place, so a reader never sees a partial entry. Why: pinned reads are stored on disk so that they survive across processes.

### `packages/codegen/src/bindings/pinned-typescript.ts::Reader`

The state a pinned typescript read needs: the kinds, the engine over the typescript API, and the pinned build. The module keeps one promise of it, so the pinned build loads once per process.

### `packages/codegen/src/bindings/pinned-typescript.ts::Span`

A readonly range in the typescript source, given by its `start` and `end` offsets. It is the span type a pinned typescript read reports for a region of the source.

### `packages/codegen/src/bindings/pinned-typescript.ts::Kinds`

The kinds of the pinned typescript engine.

### `packages/codegen/src/bindings/pinned-typescript.ts::Span::end`

The end offset of the span.

### `packages/codegen/src/bindings/pinned-typescript.ts::Span::start`

The start offset of the span.

### `packages/codegen/src/bindings/pinned-typescript.ts::Statement`

A statement node of the parsed typescript program.

### `packages/codegen/src/bindings/pinned-typescript.ts::TypescriptSource::K`

The kind table of the pinned typescript source.

### `packages/codegen/src/bindings/pinned-typescript.ts::TypescriptSource::engine`

The engine over the typescript API.

### `packages/codegen/src/bindings/pinned-typescript.ts::TypescriptSource::span`

The span of an item in the source, or `undefined` when it has none.

### `packages/codegen/src/bindings/pinned-typescript.ts::TypescriptSource::spelled`

The source text an item spells.

### `packages/codegen/src/bindings/derive.ts::Derivation::stoppedReads`

The reads the derivation stopped at, which a later pass does not extend.

### `packages/codegen/src/bindings/derive.ts::Derivation::unreadClaims`

The claims no read reaches (`routes.ts::unreadClaims`), one line each naming the grammar, the path and the claim's line. Any line fails the inventory's run.

### `packages/codegen/src/bindings/derive.ts::vocabularyDisagreements`

Where the bindings and the authored vocabulary disagree, one sorted line each: every line of `undeclaredClaims` and of `undeclaredSlots`. The vocabulary is authored, so a disagreement is fixed on whichever side is wrong: a feature adds the kind or member, or the binding drops it. The bindings inventory's `--check` prints these lines, and `vocabularyDiagnostics` raises the same two lists in `generate`.

### `packages/codegen/src/bindings/derive.ts::undeclaredClaims`

The claimed paths no vocabulary interface has as its `$kind`, one sorted line each. A grammar's claims are canonicalized before they reach the derivation, so a path spelled by a synonym is checked as the path it resolves to.

### `packages/codegen/src/bindings/derive.ts::undeclaredSlots`

The members the bindings route to a declared path whose interface (its own members and its parents') does not declare them, and the template holes it does not declare, one sorted line each. A refinement's pinned slot needs no declaration: the read tells it, so it is no member, and the bindings claim is the one source of the refinement's spelling. A path no interface declares is reported by `undeclaredClaims`, so its slots add no line here.

### `packages/codegen/src/bindings/derive.ts::vocabularyDiagnostics`

One `vocabulary-disagreement` record per disagreement between a grammar's bindings and the vocabulary composed for it. A line of `undeclaredClaims` is blocking and a line of `undeclaredSlots` is a warning. A layer cannot expect the code; a run can allow it by name. The refusals of `placeDiagnostics` come with them.

### `packages/codegen/src/bindings/derive.ts::placeDiagnostics`

Checks the names the kinds of each path have for their forms (`ClaimFact::place`): `place-alone` for a name on the only kind of a path, `place-repeated` for one name on two kinds, and `default-form-unclaimed` where several kinds claim a path whose default form has a name (`defaultPlaceOf`) and none of them has it. Without the last one, a forgotten or misspelt name would drop the path's own build from a language, and nothing would say so. It runs on facts whose paths are resolved, since two claims may spell one path by different synonyms (`identifier.scoped`, `identifier.qualified`).

### `packages/codegen/src/bindings/facts.ts::ClaimFact::absent`

Whether the claim asserts the absence of its member.

### `packages/codegen/src/bindings/facts.ts::literalClaimOf`

The literal claim a pattern makes, or `undefined` when it makes none.

### `packages/codegen/src/bindings/facts.ts::LiteralText`

The literal text a claim matches.

### `packages/codegen/src/bindings/facts.ts::ModelNode::aliasStorage`

The storage the model node's alias envelope holds.

### `packages/codegen/src/bindings/facts.ts::ModelNode::splitFrom`

The kind this node was split from, when the bindings split it.

### `packages/codegen/src/bindings/facts.ts::PatternReference::at`

The position in the pattern the reference sits at.

### `packages/codegen/src/bindings/routes.ts::aliasContentSlot`

The slot an alias envelope's content lands in.

### `packages/codegen/src/bindings/routes.ts::capturePaths`

The paths each capture takes through the model.

### `packages/codegen/src/bindings/routes.ts::captureReaches`

Whether a slot fact written on one kind, its owner, reaches another kind. A list's delimiter reaches the kind that holds the list. A rename, a capture inside a claim, and a capture written on a supertype whose variant the kind is (`variantOf`), reach the owner's forms: a form that holds what the capture names, or every form where none does. Any other capture reaches only its owner and the kinds the parser shows under the owner's name (`ModelNode.shownAs`), never a copy or a form that the owner's name does not show.

### `packages/codegen/src/bindings/routes.ts::envelopeStorage`

The storage of an alias envelope, by its kind.

### `packages/codegen/src/bindings/routes.ts::EnvelopeStorage`

The storage an alias envelope holds.

### `packages/codegen/src/bindings/routes.ts::EnvelopeStorage::storage`

The storage the envelope holds.

### `packages/codegen/src/bindings/routes.ts::envelopeTargets`

The vocabulary paths a container's captures attach to: those of every form (`formsOf`) of each kind the container's element can be. Those kinds are the ones its element slot holds on each form of the container, or only the named kind when the element pattern names one. An ordinary supertype's subtypes are not its forms, so they are no targets; a supertype split into variants reaches its variants and the copies of them it lists.

### `packages/codegen/src/bindings/routes.ts::GrammarRoutes::stopped`

The routes the derivation stopped at.

### `packages/codegen/src/bindings/routes.ts::HeldStep`

A step of a route that a node holds.

### `packages/codegen/src/bindings/routes.ts::heldSteps`

The steps of a route each node holds.

### `packages/codegen/src/bindings/routes.ts::kindVocabs`

The vocabulary of each kind.

### `packages/codegen/src/bindings/routes.ts::slotTargets`

The targets each member routes to.

### `packages/codegen/src/bindings/routes.ts::ReadEntry::decided`

Whether the read has already been decided.

### `packages/codegen/src/bindings/routes.ts::readsByKind`

The reads grouped by kind. A claim reaches its claimed kind and those of the kind's forms (`formsOf`) that hold every child test the claim makes on them, as `heldStepsDown` walks it, or that are clones deciding the claim by their own kind (`decidedOn`, which marks the read `decided`; a decided read tests no children). So a copy that cannot hold a claim's child test reads by the claim's other paths, not by that one. When no parsed form is left, the claim reaches every form, and the portable read test refuses it.

### `packages/codegen/src/bindings/routes.ts::shownSlots`

The slots a route shows under a display name.

### `packages/codegen/src/bindings/routes.ts::StoppedRead`

A read the derivation stopped at, with the reason.

### `packages/codegen/src/bindings/vocabulary.ts::canonicalFacts`

The facts of a vocabulary member in its canonical spelling.

### `packages/codegen/src/bindings/vocabulary.ts::canonicalPaths`

The paths of a vocabulary member in its canonical spelling.

### `packages/codegen/src/bindings/vocabulary.ts::lineageOf`

The chain of kinds a vocabulary member descends from.

### `packages/codegen/src/bindings/vocabulary.ts::DeclaredSlot::literals`

The literal spellings a vocabulary member accepts.

### `packages/codegen/src/bindings/vocabulary.ts::pathChildren`

The child paths of a vocabulary path.

### `packages/codegen/src/bindings/vocabulary.ts::Synonyms`

The synonyms a vocabulary resolves, by canonical name.

### `packages/codegen/src/bindings/vocabulary.ts::SYNONYMS`

The synonym tables the bindings vocabulary resolves.

### `packages/codegen/src/bindings/vocabulary.ts::Synonyms::levels`

The levels of synonyms a name is resolved through.

### `packages/codegen/src/bindings/vocabulary.ts::SynonymTable`

A table mapping each synonym to its canonical name.

### `packages/codegen/src/bindings/vocabulary.ts::Vocabulary`

The vocabulary the bindings read claims against. Its `namespaces` (`vocabularyNamespaces` of its kind paths), the ones a bound name leaves out (`shortened`, `vocabularyShortened` of its kind paths and their members) and the sub-grammars' sub-namespaces a bound name puts after its sub-grammar (`subNamespaces`, `vocabularySubNamespaces` of its kind paths) are computed once when it is read and are the same in every composition's view, since a kind's bound name never depends on a language's composition.

`aliases` lists the aliases of the view: all of them in the whole vocabulary, and in a composition's view the base's and those its features own.

### `packages/codegen/src/bindings/vocabulary.ts::Vocabulary::nestedValues`

The values of a path's facts that stand under another value of the same fact, each as the two segments, such as `private.protected`. A guard takes such a pair as one value (`pathHasFacts`).

### `packages/codegen/src/bindings/vocabulary.ts::Vocabulary::synonyms`

The synonyms the vocabulary resolves.

### `packages/codegen/src/bindings/vocabulary.ts::Vocabulary::slotsOfEveryComposition`

The slots of a path with no composition applied, which a composed view keeps beside its own `slots`. A language's build needs it to name a slot another language's structure states and it lacks.

### `packages/codegen/src/bindings/vocabulary.ts::Vocabulary::emptyListsKeptApart`

By path, the list slots whose `[]` some grammar tells apart from no slot, as `vocabulary/empty-lists-kept-apart.json` lists them. A vocabulary directory without the file has none.

### `packages/codegen/src/bindings/vocabulary.ts::EMPTY_LISTS_KEPT_APART`

The vocabulary file that states `Vocabulary::emptyListsKeptApart`. `tool vocabulary-features --write` generates it from every grammar's build table, and `--check` fails when it is out of date, so a grammar change that adds or removes an empty form is followed by the tool and one more codegen. Codegen output depends on it, so the generated-output manifest counts it as a source of every bound grammar. `grammar.bindings.ts` does not, so the bindings hash leaves it out.

### `packages/codegen/src/bindings/vocabulary.ts::VocabularyKind`

The kind of a vocabulary entry. `fact` names the fact its last segment is a value of: the fact a derived path was made by, or the one its declaration marks (`ModifierOf`).

### `packages/codegen/src/bindings/vocabulary.ts::pathAbove`

A path without its last segment, or the empty text for a top path.

### `packages/codegen/src/bindings/kind-modifiers.ts::kindModifiersOf`

The modifiers of each kind that has some, from the paths a language builds: what its paths keep and what they list in `$modifiers`. A path belongs to the nearest kind above it that is no value of a fact, so `declaration.member.method.static.private` belongs to `declaration.member.method` and `…signature.private` to `…signature`. A name that a kind both keeps and lists is refused, since a step has one name.

### `packages/codegen/src/bindings/kind-modifiers.ts::keptPathOf`

A path taken apart into the vocabulary kind it belongs to and the values it keeps, in the path's order.

### `packages/codegen/src/bindings/kind-modifiers.ts::KeptPath`

The vocabulary kind of a path and the values the path keeps.

### `packages/codegen/src/bindings/kind-modifiers.ts::pathValueName`

The name of a kept value as a condition or a step gives it: its segment, or `public.restricted` for one that stands beneath another value of its fact.

### `packages/codegen/src/bindings/vocabulary.ts::VocabularySlot`

A member of a vocabulary kind.

### `packages/codegen/src/bindings/vocabulary.ts::VocabularySource`

Where a vocabulary is read from.

### `packages/codegen/src/bindings/vocabulary.ts::VocabularySource::synonyms`

The synonyms the vocabulary source declares.

### `packages/codegen/src/bindings/vocabulary.ts::VocabularySlot::admitsNull`

`true` where the slot's declared type admits `null`: an arm of it is `null` or `unknown`, by itself or behind a feature (`gate.In<G, F, null>`). A list slot that admits it can hold a hole.

### `packages/codegen/src/bindings/vocabulary.ts::GATED`

The type that gates an arm by a feature (`utils.ts::In`), as the vocabulary's files write it.

### `packages/codegen/src/bindings/vocabulary.ts::VocabularySlot::excluded`

`true` on a vocabulary member excluded from the vocabulary's own reads.

### `packages/codegen/src/bindings/vocabulary.ts::textValued`

Whether a vocabulary path carries a text-valued `$value`: the path is a kind that is not itself a text kind, and its `$value` member is marked text. Callers share this one test for text-valued paths.

### `packages/codegen/src/bindings/vocabulary.ts::declaredModifiers`

The flags a path declares in the vocabulary: its slots typed as a flag, or none when the vocabulary has no such kind. It is the one derivation of a path's declared flags: the flag paths, the portable emitter's input, the build table's `PortableBuildPath.flags` and the feature guard all read it. The build table carries it whether or not an arm builds the flag, so a refused key can say it is a flag of the path.

### `packages/codegen/src/bindings/vocabulary.ts::headOf`

The path above `path`, where the vocabulary names `path` as that one's default form (`DefaultForm`), or undefined. A build takes the head's path for the form, at the root (`PortableValueBuild::text`) and in a slot (`mapTailsOf`). A default form that is a form of the bindings has no path, so it gives no head (`defaultPlaceOf`).

### `packages/codegen/src/bindings/vocabulary.ts::defaultPlaceOf`

The name of the form a path builds on its own, as the bindings write it (`ClaimFact::place`): `Path` for `identifier.qualified`. Undefined for a path without a default form, and for one whose default form is a path beneath it (`headOf`).

### `packages/codegen/src/bindings/vocabulary.ts::isDefaultForm`

Whether a claim has the name of its path's default form: of the kinds that claim one path, this is the one a structure of the path builds where no slot decides the kind (`build.identifier.qualified({ … })` on its own). The other kinds stay with the slots that hold them. A path that one kind claims needs no name, so there this is false.

### `packages/codegen/src/bindings/vocabulary.ts::VocabularyKind::defaultForm`

What a build of the path makes where nothing else decides, when the kind's namespace has a `DefaultForm`.

### `packages/codegen/src/bindings/vocabulary.ts::DefaultForm`

A path's default form: a path right beneath it (`identifier` builds `identifier.simple`), or the name the bindings give one of the grammar kinds that claim it (`ClaimFact::place`).

### `packages/codegen/src/bindings/vocabulary.ts::defaultFormsOf`

Each path's default form, from the `DefaultForm` types of the vocabulary's namespaces, base and features together. Refuses one in a namespace that is no kind, two on one path, and a kind that isn't right beneath the path.

### `packages/codegen/src/bindings/vocabulary.ts::DEFAULT_FORM`

The name of the type that gives a namespace's default form. The reader takes it before it looks for aliases, so it is no path (`pinned-vocabulary.ts::declareText`).

### `packages/codegen/src/bindings/vocabulary.ts::textKind`

Whether the vocabulary declares a path a text kind: its type is `Text<G, P>`, so it has no slots, no forms and no structure input, only its text. In a family whose default form holds a text (`identifier`), a text kind takes its text as its `$value` too, as the plain name does: `{ $path: 'identifier.receiver', $value: 'self' }`. The grammar map gives such a path no slot overrides or forms, and the generated build gives it no structure case. `textValued` excludes it.

### `packages/codegen/src/bindings/vocabulary.ts::takesLists`

Whether a vocabulary slot takes a list: its arity is `list`, or `either` for one value or a list. Where a language holds one value in such a slot, its build takes a list of one.

### `packages/codegen/src/bindings/vocabulary.ts::composedFeatures`

The features a composition holds, read from a vocabulary source: the features its heritage names, each composition it names in turn, and every feature those extend. `readVocabulary`'s `featuresOf` is this function over the source it read; the vocabulary-features tool calls it on the source it has already read. It throws on a composition `compositions.ts` does not declare, and on a name that is neither a feature nor a composition.

### `packages/codegen/src/bindings/vocabulary.ts::BoundNameCollision`

Two vocabulary kinds that bind to one name: the `name`, the `kind` the refusal is on, and the `other` kind that has the name too.

### `packages/codegen/src/bindings/vocabulary.ts::boundNameCollisions`

The kinds of the whole vocabulary whose bound name another kind has too, by the names `boundKindName` gives with what the vocabulary's names read (`BoundNaming`). A kind's name must never depend on a language's composition, so the check spans every kind, not one grammar's. A collision is on a kind whose name was shortened: a shortened name may not take one another kind already has, and the other kind keeps it. Where no kind sharing a name was shortened, each one after the first by code point is refused. `deriveGrammarBindings` turns each into a `bound-name-collision` diagnostic that stops generation.

### `packages/codegen/src/bindings/vocabulary.ts::vocabularyNamespaces`

The namespaces among a set of kind paths: every proper prefix of a kind path that is itself no kind, such as `declaration.member` where the vocabulary declares `declaration.member.method` and nothing at `declaration.member`. A level is a kind, so it is never one. `readVocabulary` stamps the set on the vocabulary once (`Vocabulary::namespaces`). `boundKindName` leaves out the segment of each one whose every name beneath it is unique within its parent (`vocabularyShortened`), `emitPortableSurface` gives a namespace's kinds node no `$path`, and `emitVocabularyPaths` writes the set into the generated path list, where `portableTrees` reads it rather than deriving it again. Give it every kind path of the vocabulary: a partial set makes a level or any other undeclared parent look like a namespace.

### `packages/codegen/src/bindings/vocabulary.ts::vocabularyShortened`

The namespaces a bound name leaves out: each of `vocabularyNamespaces` whose every name beneath it is unique within its parent namespace, among the parent's members and flags in snake case (`membersOf`) and the kinds directly beneath the parent. A namespace with one name beneath it that is not unique keeps its segment for all its children, so a family reads alike: `left` is a slot of `expression.binary`, so `expression.binary.shift` stays in `left_shift_binary_expression` and `right_unsigned_shift_binary_expression`, while `expression.binary.arithmetic.add` binds as `add_binary_expression`. A namespace at the root has no parent, so only a root kind can make a name beneath it not unique. `readVocabulary` stamps the set once (`Vocabulary::shortened`), passing each kind's members in any composition, inherited ones included, so a bound name never depends on a language's composition. Give it every kind path of the vocabulary, as `vocabularyNamespaces` needs; without `membersOf` only the kinds beneath the parent count.

### `packages/codegen/src/bindings/facts.ts::ModelNode::unit`

Whether the model node is a unit.

### `packages/codegen/src/bindings/facts.ts::ClaimFact::value`

The value the claim states with `#set! value`: a boolean or a number.

### `packages/codegen/src/bindings/facts.ts::ClaimFact::exact`

Set by `#set! value exact`: the language takes the literal by its exact value, as go does a constant, so the portable read gives a number only where the number is that value (`exactFloatFrom`). Only a float's claim may say so.

### `packages/codegen/src/bindings/input.ts::resolvedModelNodes`

The node model's entries with each alias answered by its storage's shape under the alias's identity; builder paths, seating and provenance are the alias's own, never inherited. Throws on an alias whose storage has no entry. A reader of node-model.json5 that reads shapes asks it.

### `packages/codegen/src/bindings/routes.ts::containerCaptureSlot`

The slot a container capture reads. When the capture has a token, it is the slot whose terminals include that token; otherwise it is the slot `slotFor` picks for the capture.

### `packages/codegen/src/bindings/routes.ts::ContainerSlot`

One capture of a container: the capture, its camel-cased name, the slot it reads when it reads one, and whether it is a flag.

### `packages/codegen/src/bindings/routes.ts::ContainerSlot::capture`

The container capture the member was made from.

### `packages/codegen/src/bindings/routes.ts::ContainerSlot::modifier`

Whether the member is a flag: the capture has a token, or its name is a flag at every target that carries it.

### `packages/codegen/src/bindings/routes.ts::ContainerSlot::name`

The camel-cased name the capture is given.

### `packages/codegen/src/bindings/routes.ts::ContainerSlot::slot`

The slot the capture reads, or undefined when no slot does.

### `packages/codegen/src/bindings/routes.ts::containerSlots`

The members of a container's captures, with the envelope targets they reach. A capture whose name is a flag at some targets and data at others is refused, since one name must name one thing.

### `packages/codegen/src/bindings/routes.ts::GrammarRoutes::claims`

The refined claims the grammar's routes resolved, each as a `RefinedClaim`.

### `packages/codegen/src/bindings/routes.ts::Guaranteed::absent`

Whether a path is guaranteed absent: the guarantee that no value sits at it.

### `packages/codegen/src/bindings/routes.ts::holdsCapture`

Whether some form the capture's owner holds has the captured slot, or spells the captured field as one word (`spelledFieldOf`).

### `packages/codegen/src/bindings/routes.ts::holdsContainer`

Whether every selector of a container is held by the container's kind. A container with a selector no held form reaches is not held.

### `packages/codegen/src/bindings/routes.ts::layoutDefaultsOf`

The layout default for each seated variant with no read entry of its own: the default subtype of its parent variant, where the variant holds only layout (`holdsLayoutAlone`): every slot of it is a layout slot, or it has no slot and writes one layout token.

### `packages/codegen/src/bindings/routes.ts::listItems`

The item slot of a list node: the one slot that holds nodes and is multiple. Throws when the list's items sit in more than one slot.

### `packages/codegen/src/bindings/routes.ts::SlotRoute::delimiter`

The delimiter of a `delimiter` route.

### `packages/codegen/src/bindings/routes.ts::SlotRoute::items`

The step to a `delimiter` route's items, set where one item alone still writes the separator: there the separator reads as the flag only beside a second item, or beside one item of a kind in `singleElementNoTrailingKinds`.

### `packages/codegen/src/bindings/routes.ts::MountHolder`

A kind whose slot mounts another kind: the holder kind and the name of the mounting slot.

### `packages/codegen/src/bindings/routes.ts::MountHolder::holder`

The kind whose slot mounts the kind.

### `packages/codegen/src/bindings/routes.ts::MountHolder::slot`

The name of the slot that mounts the kind.

### `packages/codegen/src/bindings/routes.ts::mountHoldersOf`

The holders that mount a kind. The table is built once per model and cached on it.

### `packages/codegen/src/bindings/routes.ts::ReadEntry::absent`

The slot names that must be absent for the entry to match.

### `packages/codegen/src/bindings/routes.ts::ReadEntry::empty`

`true` when the entry matches an empty container.

### `packages/codegen/src/bindings/routes.ts::ReadEntry::present`

The slot names that must be present for the entry to match.

### `packages/codegen/src/bindings/routes.ts::ReadEntry::separated`

`true` when the entry's items are separated by the list's separator.

### `packages/codegen/src/bindings/routes.ts::entryRoutes`

The routes a read entry offers: its member routes, followed by its value route when the entry has a value. An entry without a value offers its members alone, and the array is the entry's own members array when there is no value to add.

### `packages/codegen/src/bindings/routes.ts::VALUE`

The field name `$value` under which a read entry keeps its own value, beside its members. `entryRoutes` appends the value route under this name after the member routes.

### `packages/codegen/src/bindings/facts.ts::ModelList`

A list's facts: its trailing delimiter, its separator, whether a single element still takes a trailing separator, and the kinds whose lone element does not.

### `packages/codegen/src/bindings/facts.ts::ModelList::separator`

The list's separator token, when it has one.

### `packages/codegen/src/bindings/facts.ts::ModelList::singleElementNeedsTrailing`

`true` when a list with one element still takes a trailing separator.

### `packages/codegen/src/bindings/facts.ts::ModelList::trailing`

The list's trailing delimiter: `mandatory`, `optional`, or `none`.

### `packages/codegen/src/bindings/facts.ts::ModelNode::defaultSubtype`

The subtype the kind defaults to, or null when it has none.

### `packages/codegen/src/bindings/facts.ts::ModelNode::layout`

Whether the node is a layout node.

### `packages/codegen/src/bindings/facts.ts::ModelNode::list`

The list facts of a list node. Present only on a list.

### `packages/codegen/src/bindings/facts.ts::ModelNode::seated`

Whether the node is seated.

### `packages/codegen/src/bindings/facts.ts::ModelNode::anon`

Whether the kind is anonymous. A quoted token claim (`"default" @identifier`) resolves only among anonymous fixed-text kinds, as a query's quoted token matches only those: a named kind with the same text takes no part.

### `packages/codegen/src/bindings/facts.ts::RefinedClaim::mountedIn`

The holder kind a claim is mounted under, or null when the claim is not mounted.

### `packages/codegen/src/bindings/facts.ts::SlotFact::tested`

Whether the member's claim is tested, rather than left untested by the read.

### `packages/codegen/src/bindings/facts.ts::ContainerCapture::tested`

Whether the capture is tested by the container's read.

### `packages/codegen/src/bindings/facts.ts::ModelNode::spelledFields`

The fields the kind's form spells as one fixed word, by the kind that spells each: a field that holds no slot because simplify stripped its word. A capture on one routes as a spelled member (`routes.ts::spelledFieldOf`).

### `packages/codegen/src/bindings/facts.ts::ClaimFact::part`

The path whose part the claimed kind's text reads as, from the pattern's `#set! part "<path>"` directive at its top. A part claim names no kind: an outer claim of the same path already names the kind its pattern captures, and the part claim says only how that kind's text reads. So kind renames and merges leave it out.

### `packages/codegen/src/bindings/pinned-reader.ts::refuseUncarried`

Refuses `#set! part` or `#set! value` on a pattern with no top-level claim, naming the line: the claim carries the mark, so without one it would say nothing. Such a pattern names only members, marks a kind as `@unclaimed`, gives a container's elements, or claims a node below its top.

### `packages/codegen/src/bindings/facts.ts::ClaimFact::place`

The final PascalCase segment of a top-level claim, when present. The claim `(scoped_type_identifier) @identifier.scoped.TypePath` contributes `identifier.scoped` to the vocabulary and names the kind's form `TypePath`. It tells the kinds of one path apart: the vocabulary names the one built on its own by it (`vocabulary.ts::isDefaultForm`), and a merged kind that reads narrower has its type under it (`QualifiedIdentifier.TypePath`). The claims of one kind cannot name two (`place-ambiguous`), and `derive.ts::placeDiagnostics` checks the names of each path.

### `packages/codegen/src/bindings/facts.ts::isPlaceName`

Whether a segment names a form: PascalCase, as the bindings write it at the end of a claim and the vocabulary in a `DefaultForm`.

### `packages/codegen/src/bindings/pinned-reader.ts::claimName`

Separates a claim's optional final PascalCase name from its vocabulary path. A lowercase segment, including a lower camel case name, stays in the path.

### `packages/codegen/src/bindings/facts.ts::ModelList::singleElementNoTrailingKinds`

The kinds whose element, alone in the list, is written without the trailing separator every other lone element takes. Absent when the list has none.

### `packages/codegen/src/bindings/facts.ts::ModelNode::hidden`

Whether the record stamps the kind hidden: not a named node (`AssembledNodeBase.hidden`).

### `packages/codegen/src/bindings/facts.ts::ModelNode::clone`

Whether the record stamps the kind a clone of its `splitFrom` (`AssembledNodeBase.clone`): a copy a path's `(kind as name)` segment made.

### `packages/codegen/src/bindings/facts.ts::basePathOf`

The base path a tested claim refines from outside it, by path facts (`pathHasFacts` over the vocabulary's namespaces, which `refineClaims` passes): among the untested claims on the claim's kind in its placement, less those whose paths already have the claim's facts (they refine it, so a link back would make two entries refine each other), the paths no other of them refines. A claim at or under one of their paths is not outside its base and has none. One such path is the base; none is no base. Two at different paths are refused, since either could be the reading the claim replaces. go's `(unary_expression operator: "&") @expression.reference` has `expression.unary`.

### `packages/codegen/src/bindings/routes.ts::readEntriesLookup`

The read entries that claim a kind: the entries on the kind itself, else those of the nearest supertype that has any. The one lookup the typed reads, the exact slots and the build table ask, so no emitter keeps its own list of claimed kinds.

### `packages/codegen/src/bindings/routes.ts::portableClaims`

Whether the portable layer claims a wrapper kind: a read entry claims it, or, on a single-valued slot, a container unwrap does. A path step whose slot ends its wrapper chain on a claimed wrapper reads the holder's stored slot, so the portable read sees the wrapper the claim tests, not the content the hoisted accessor returns. A list slot is read item by item, so a container unwrap does not claim there.

### `packages/codegen/src/bindings/routes.ts::slotNamedThroughContainer`

The holder slot a nested capture names, when the capture reads that slot through a list container: a slot read through a list container takes the hoist's route, so a holder holds its body's contents directly under the capture's name, with the same seats, empty-list handling, requiredness and form typing the field's hoist gives it. The test reads the slot's stamped chain (`ModelSlot.chain`, the hoist's own), not the containers. A capture qualifies when it steps once, by the holder's field, into a slot whose chain starts at the captured container; every wrapper on the chain is unclaimed and the hoist reads the slot as a list (the stamp's `list`, from `chainReadsAsList`, so the two layers share one list test), so the hoist's route reads the items the capture names, through one wrapper or several; the capture takes the first wrapper's slot whole (a wildcard, with no kind, anchor, `after` or adjacency); and no other nested capture goes through the same holder slot. A slot the hoist does not hoist has no chain and no such route: a hidden holder, an optional holder whose chain can be empty, a wrapper of tokens. `resolveRoutes` enters the capture's name for the slot in `SlotNames`, through the check a rename takes (`namesEvery`), and drops the fact, so no second route reads the same items. The grammar's field keeps its name: only a capture on the field itself renames it. `(switch_statement body: (switch_body cases: (_) @cases))` names the holder's `body` slot `cases`.

### `packages/codegen/src/bindings/routes.ts::NestedRoute`

The `nested` form of a `SlotRoute`: a slot of a `parent` reached through the `via` kinds and found by its selector, with `kinds` where captures of one slot at one path were joined, or where `oneBuildPerSlot` keeps a named capture built beside a list, `holds` where its capture's child tests name the kinds its items' seats hold and a route of another name lands on its path (the fact's `holds`, kept by `splittingHolds`), and `except` where it captures any kind and its siblings take some (`excludingSiblings`).

### `packages/codegen/src/bindings/routes.ts::capturedKinds`

The kinds a `nested` route captures: its `kinds` where captures of one slot at one path were joined (`oneRoutePerPath`), else its selector's kind, or `null` where the selector names no kind (a capture by field or position, which takes whatever its slot holds). The build table's `reads`, the exact read sets, the derived level facts, the flag tests and `landedKinds` all read a nested route's kinds through it, so a joined route reads every kind its captures name.

### `packages/codegen/src/bindings/routes.ts::oneRoutePerPath`

Joins the `nested` routes of one slot that land on one path with one arity, each capturing a named kind, into one route whose `kinds` lists them all. A capture of alternatives (`(holder body: (list item: [(short) (full)] @fields))`) gives one fact, and so one route, per alternative; as separate routes the build table refuses them, since a slot lands on one grammar slot by one route, and a read through each would lose the order of items of different kinds, while one route reads the items in order whatever their kinds. A route that captures by field or position, or any kind (`_`), is never joined. The joined route `holds` the kinds every joined route holds, together, and holds no list of kinds when any of them holds none, so no pattern's child test is lost by the join. A presence slot (boolean storage) is read by one route too: where a flag's claim (a token's `presence`, or a `kind`) lands on the slot's own path, the slot's `slot` route goes, whatever the slot is named, and the claim takes its place. So the build table sets the flag by one preset, no member reads the slot beside the flag, and the flags keep the order of the slots that hold them. A slot on that path that holds other content keeps its route.

### `packages/codegen/src/bindings/routes.ts::oneBuildPerSlot`

Marks the routes of a slot that the read takes and no build does. A slot's routes form a group when each comes from a capture of its own and they part at one grammar slot, each through kinds the others don't reach: the forms that grammar slot holds. A route holds a list when the vocabulary takes the slot as a list (`listed`, from the slot's declared arity) and its grammar slot holds many nodes, directly or through a chain to a list. Where one of them holds a list, every route that holds one node is `readOnly`: typescript's `for (;;) x();` reads `statements: [x()]` through the bare route, and every build makes the block that the other route reads through. A `slot` route that holds one node and whose captures name kinds (`named`, the kinds `slotsOf` finds those captures land on, each name standing for its `shownKinds`, so go's `parameter_declaration` finds the copy its result slot holds) splits instead: a route of those kinds stays built, stamped with them (`kinds`), and the slot's other kinds go to a route that is `readOnly`, so the slot reads every kind it read before. The other kinds are counted by their concrete forms: a supertype whose forms are all named leaves nothing over, and one whose forms are named in part leaves the rest of them. The built route builds the slot's only item when it is one of those kinds (`portable-seats.ts::buildsOnlyItem`): rust's `else if c {}`. A `nested` route takes the same split from its captures. A route that captures named kinds stays built, stamped with them, and a route that captures any kind (`capturesAny`) is `readOnly`, with its siblings' kinds already excluded (`excludingSiblings`). So typescript's `(if_statement alternative: (else_clause body: (if_statement) @alternative))` builds an else-if bare, and beside it the wildcard capture still reads `else x();` and builds it braced. A slot the vocabulary takes as one value has no list form, so all its routes stay built: typescript's `importClause` places the `import_clause` node whole, though that node holds the list of specifiers. One thing is still split there: a capture of any kind gives up, for the build, the kinds the other captures name, and a second route of it reads them (`readOnly`). Rust's restricted level captures `(super)` in `pub(super)` and any path in `pub(in …)`, so `super` builds as `pub(super)` and both spellings read alike. The split is left out where another slot goes through one of the forms, since that slot decides the form. Routes that each hold a list all stay built, and the build picks among them by what the items fit (rust's parameter list and its receiver form; python's indented and inline suites, where the grammar slot's default subtype breaks a tie). Several routes from one capture (a slot held through a split copy and the kind it shows as) are no group.

### `packages/codegen/src/bindings/routes.ts::droppedForms`

The concrete kinds a `@dropped` capture takes out of one grammar slot while the slot's other forms stay routed. It answers only for a capture that names a kind on a grammar field, as rust's `(closure_expression_expr body: (block) @dropped)` does. It returns nothing for a wildcard, a token or a position, and nothing when the named kind covers every form the slot holds, so those captures still drop the whole slot. `slotsOf` feeds the result into the slot route's `except`, opening any supertype that holds a named form.

### `packages/codegen/src/bindings/routes.ts::Guaranteed::told`

Whether the entry's own tests fix the whole node at a path, so the slot that reaches it routes no member for that entry: python's getter tests a lone `self` in its parameters, so it has no `parameters`, while a method on the same kind keeps them. A slot that holds one node is told by a test of that node; a list is told only by a test anchored at both ends of it, since an unanchored test fixes one item and leaves the others to read.

### `packages/codegen/src/bindings/routes.ts::spelledFieldOf`

The kind a capture's field holds where `form` spells that field as one fixed word (`ModelNode.spelledFields`), or undefined. Only a slot capture on a field counts, and its selector must name that kind or no kind (`_`): java's `(qualified_super field: (super) @property)` gives `super`, and a capture naming another kind there is still refused as a field no form holds. `holdsCapture` takes such a capture as held, and `slotsOf` routes it as a member of that kind, marked `spelled`, where the path the kind reads as declares the member: a receiver reads by `declaration.parameter.receiver`, which declares no `name`, so the `name` its parameter claim captures routes nothing there, while the base path's `declaration.parameter` entry reads it as `'self'` (rust) or `'this'` (typescript).

### `packages/codegen/src/bindings/routes.ts::spelledMemberText`

The text of a member the kind's own form spells: for a `kind` route marked `spelled` that is no flag, its kind's one text, else undefined. `slotsOf` makes such a route only for a fixed-text kind, so every one has a text. A read states it as the member's value and a build tests it, both from this one text: the build table's `{ spelled, value }` pick test (`emitters/overlays/portable/build.ts::portableBuildTable`) and the typed read's member (`emitters/overlays/portable/typed.ts`).

### `packages/codegen/src/bindings/routes.ts::ReadEntry::splitCopy`

The split of the entry's literal claim (`facts.ts::literalClaimOf`), on an entry read on any other form. The split is the kind the claim's path names (`names.ts::boundKindName`) when the model has it as a split (`ModelNode.splitFrom`). python's `((method_declaration name: (identifier) @_name) @declaration.member.constructor (#eq? @_name "__init__"))` claims `method_declaration`, an alias of `function_definition`, and its split `constructor_declaration` is a `copy()` of `function_definition` re-shown under its own name, so the claim's forms never reach it (`formOfItsSource`): it reads through its own claims. The parser reads the claimed text only as the split. So the entry keeps its read test, but it builds no arm on a path where the split has one (`portableBuildTable`).

### `packages/codegen/src/bindings/routes.ts::excludingSiblings`

Gives a `nested` route that captures any kind (`capturesAny`) the `except` a `slot` route gets: the kinds its sibling routes take where it lands, whatever name they have. That means the kind a deeper sibling of the same slot enters at the next step, and the kinds a data capture at the same path names, whatever slot it fills, so no node is read through two routes. A sibling of any name at the same path whose capture `holds` seated kinds gives those kinds too: python's class pattern reads `item: (_) @arguments` beside `item: (case_pattern (keyword_pattern)) @fields`, so `arguments` excepts `keyword_pattern`, a kind its items' seats hold rather than the items themselves. The table emitter applies such an except to the route's seats. Typescript's else body reads `if_statement` through the else-if capture, `statement_block` through the block's statements, and any other statement through `(_)`, which excludes the first two. It runs after the check that refuses a slot routed both through a kind and deeper through it, and before `oneBuildPerSlot`, which then tells the routes' forms apart.

### `packages/codegen/src/bindings/routes.ts::exceptOf`

The kinds a route leaves to its siblings: a `slot` or `nested` route's `except`, and none for any other route. The build table's `reads`, the exact read sets and the typed read take it from here, so both route forms exclude alike.

### `packages/codegen/src/bindings/routes.ts::SeatedKinds`

What a `nested` route says of the kinds inside its slot's items: `only` those kinds, or every kind `apart` from those.

### `packages/codegen/src/bindings/routes.ts::seatedKindsOf`

The kinds a `nested` route takes from inside its slot's items, given the kinds the slot holds: `only` the kinds its `holds` names, or every kind `apart` from the `except` kinds that are not items themselves. It is undefined where the route takes its items whole. The build table's seats and the exact read sets both read it, so a slot's type lists what its route reads: python's class pattern holds one list of `case_pattern`, and its `fields` take only the keyword patterns inside while its `arguments` take the rest. Each caller expands the kinds in its own names, which `named` maps to.

### `packages/codegen/src/bindings/routes.ts::holdsChildTests`

Whether a kind can pass every child test of a claim: no child of the claim is one the kind can never hold (`childTestsOf` gives a reason), each tested slot exists on the kind, and where the test names kinds, the slot admits one a pattern naming them matches (`matchedKinds`), so a slot that lists a hidden copy by the copy's own name holds the kind the parser shows it as. A test above the kind passes, since the kind doesn't decide it, and so does one on a slot that holds tokens. A read entry whose kind fails it is one no node reaches: typescript's `(required_parameter pattern: (this))` holds only on the receiver's own kind, so an ordinary parameter never reads as a receiver.

### `packages/codegen/src/bindings/routes.ts::capturesAny`

Whether a `nested` route takes whatever its slot holds: it captures no named kind (a capture by field or position) or the wildcard `_`. Such a route is the one `excludingSiblings` narrows, and the one `oneBuildPerSlot` makes read only beside a route that holds a list.

### `packages/codegen/src/bindings/routes.ts::heldStepsDown`

The walk down a capture site's selectors from `holder`: for each selector the steps `heldSteps` finds in the current holder, then on to the kind the selector names. It answers whether a kind holds what a claim's site selects, for both the portable read test (`emitters/overlays/portable/read-tests.ts::stepsOf`, which numbers the steps) and the forms a claim reaches (`claimFormsOf`), so the two never disagree. It refuses with the reason the read test reports: the walk reaching no kind or the wildcard ("its capture sits under a wildcard"), or a selector no slot of the holder takes ("no slot of X holds …"). `heldSteps` picks a slot by its field first, so a form whose slot keeps another field name does not hold a selector by field, whatever kinds that slot admits.

### `packages/codegen/src/bindings/routes.ts::HeldDown`

What `heldStepsDown` gives for a site it holds: `held`, one list of held steps per selector (two steps where the holder is an envelope), and `kind`, the kind the last selector names, absent when it names none.

### `packages/codegen/src/bindings/routes.ts::ReadGuards`

The tests a read entry holds because it inherits another claim's route: a route to the items after a tested first item is only sound where that item's test holds. They are kept beside the entry's own claim, and a modifier is tested without them, whether its own node or its container spells it: `@staticmethod @override def f()` sets `override` though its first parameter is no `self`.

### `packages/codegen/src/bindings/routes.ts::StatedTests`

The tests of a claim on an item of the node's own list: the list, the predicates and the child tests. They all speak of one item, so they stay together: of `@a.setter @x.foo`, no decorator is both dotted with the method's name and called `setter` unless one is both. Which claims have them is read off the claim: it compares a text, or matches one, inside an item of a list of its own kind, and the item is unanchored (`statedByItem`). A claim with several tests on one such item and no text among them is refused, since a read test would find each of them on any item.

### `packages/codegen/src/bindings/routes.ts::guardedOf`

The entry with its guards merged into its claim's predicates and child tests, which is what a test of the entry has to hold.

### `packages/codegen/src/bindings/routes.ts::testedFactsOf`

The facts a read entry's test is lowered from, selected once for every reader (`TestedFacts`): its pins, absent slots and separated mark as they are; its claim's predicates, less a comparison of the node's own text an enum member's fixed text already decided (`ReadEntry.spelled`, `comparesOwnText`) and less a predicate comparing captures in a contained claim; and its child tests. A decided entry (`ReadEntry.decided`) keeps no predicates and no child tests, since the parser already chose it. The captures a contained claim compares are kept apart (`compared`): they become the entry's container fact, not its test. `read-tests.ts::readTestOf` lowers the test from these facts and `read-tests.ts::portableFactOf` the comparison, and `read-tests.ts::distinctReadEntries` keys the entries an emitter writes by them.

### `packages/codegen/src/bindings/routes.ts::TestedFacts`

What `testedFactsOf` selects from a read entry: the `pins`, `absent` slots and `separated` mark its test checks, the claim `predicates` and child tests (`children`) it compiles, and the capture comparisons (`compared`) that become its container fact instead. `stated` are the tests on an item of the node's own list, which it compiles to one step into that list.

### `packages/codegen/src/bindings/routes.ts::ReadEntry::inherited`

Set when the entry's claim names another kind than the one it reads (`claimed` is not `kind`): a claim on a kind whose form this is, or on the name this kind is shown as. `resolveRoutes` orders such an entry after the kind's own claims at the same specificity, and does not count it as one of the kind's own unconditional claims that stop a clone's inherited reads. Stamped on the entry when it is made, so the order a lifted kind takes keeps it.

### `packages/codegen/src/bindings/routes.ts::inStatedOrder`

Orders the built routes of one read entry that fill one list, so a build appends each route's items in the order the bindings state. Routes fill one list when they share a path, hold many (a repeated capture or a list slot, `holdsMany`), and are neither flags nor read-only. Where such routes have two or more names, the names must form one chain through their facts' `follows`: one name follows none of the others, and each next name follows the one before. The routes keep the positions the group held and take the chain's order there. Any other group is refused with an error naming the captures, since a build that places them by the bindings file's line order would silently reorder a parse: python's `Point(1, x=2)` must not rebuild as `Point(x=2, 1)`. Swapping the order of two separate patterns therefore changes nothing a build does: both orders are refused.

### `packages/codegen/src/bindings/routes.ts::holdsMany`

Whether a model slot holds many values: a repeated slot, or a slot whose chain ends in a list. `oneBuildPerSlot` and `inStatedOrder` both read it.

### `packages/codegen/src/bindings/routes.ts::splittingHolds`

Keeps a `nested` route's `holds` only where a route of another name lands on the same path, the one place a child test has to tell two captures' items apart; any other route drops it and reads every kind its slot admits, as before the fact was stamped. A child test on a capture alone at its path restates what the grammar slot admits there, and names the kind as the pattern writes it rather than as the slot stores it: rust's method receiver tests `(parameter name: (self))`, whose seat stores `receiver_parameter_declaration`, and typescript's tests `pattern: (this)`, a slot of the receiver itself rather than a kind its seat holds. Narrowing by such a test would drop those receivers. It runs before `excludingSiblings`, which reads the kept `holds`.

### `packages/codegen/src/bindings/routes.ts::partsOf`

Each read kind whose claim declares a part, to that part's path. The build table's seat stamp and the exact slot sets both read this one derivation.

### `packages/codegen/src/bindings/routes.ts::SlotRoute::singleElementNoTrailingKinds`

On a `delimiter` route with `items`, the list's kinds whose element, alone, is written without the separator. One such element followed by the separator reads as the flag; one element of any other kind always writes the separator, so it is no flag.

### `packages/codegen/src/bindings/routes.ts::delimiterRouteOf`

Routes a capture of a list's own optional separator after its last item (`"," @flag .`) as a `delimiter` route for the Trailing bit, at the chain's steps when the capture sits below the claimed kind. Where one element alone still takes the separator, the route carries the step to the list's items and the kinds whose lone element writes none, so the flag reads the separator only where it is optional. An anchored token that is not the list's own optional separator, or that sits on no list, is refused.

### `packages/codegen/src/bindings/routes.ts::formOfItsSource`

Whether a split copy is a form of its source, so that a claim on the source reaches it: a clone (`ModelNode.clone`), which the claims written on its source along its path made, or a copy with no display of its own (`noDisplayOfItsOwn`). A copy re-shown under its own name, a `copy()` such as a literal claim's split, is its own kind: it reads only through its own claims, or, as a list kind, through its holder.

### `packages/codegen/src/bindings/routes.ts::noDisplayOfItsOwn`

Whether a split copy has no display besides its source's: it is hidden (`ModelNode.hidden`), or it is shown as its source (`shownAs` names its `splitFrom`). A claim naming such a copy's display names its source, so the copy takes its source's forms as well as being one (`formsOf`). A clone has a display of its own, so a claim written on it stays on it.

### `packages/codegen/src/bindings/routes.ts::copyOfAVariantAmong`

Whether a kind is a split copy (`ModelNode.splitFrom`) of a variant (`ModelNode.variantOf`) among the given forms. `formsOf` asks it of each subtype a supertype lists, over the forms the supertype already reaches, so typescript's `constructor_declaration`, a `copy()` of `method_definition_plain` that the class body's clone of `method_definition` lists beside the getter, plain and setter variants, is one of the clone's forms. A copy of an ordinary supertype's subtype is not, since that subtype is no variant. Both facts come from the model; nothing is read from names.

### `packages/codegen/src/bindings/routes.ts::stampRefinements`

Each of a kind's read entries with the paths it refines (`ReadEntry.refines`): the closure, over the kind's entries, of path nesting (an entry whose path has the facts of another's, `pathHasFacts` over the vocabulary's namespaces, so a path with several modifiers refines each path holding some of them) and the claim's link to its base (`RefinedClaim.basePath`). `resolveRoutes` runs it on the final entries, after mounted reads are lifted and layout defaults copied.

### `packages/codegen/src/bindings/routes.ts::ReadEntry::refines`

The paths of the kind's other read entries this one refines: where both hold, this one reads. Stamped once by `stampRefinements`; every consumer reads it and none re-derives it from the paths: the read table carries it as `PortableReadEntry.refines` for `readableEntries` and `entriesHolding`, and the emitters' exact sets (`refinedBy`), family coverage, build forms, projection guards and the surface's exact check take it from here.

### `packages/codegen/src/bindings/routes.ts::ReadEntry::stated`

The tests on an item of the node's own list that state this entry's path or modifier (`StatedTests`), taken out of the claim's other tests.

### `packages/codegen/src/bindings/read-entries.ts::reachedBy`

The items a condition's `via` steps reach from the given items: each step keeps the nodes among them (`PlanItems.isNode`) and reads each one's items in the slot the step numbers, narrowed by the step's anchor (`anchoredValues`).

### `packages/codegen/src/bindings/read-entries.ts::conditionHolds`

Whether a portable read entry's condition holds for a value: its plan, run by `holds` over the subjects (`planSubjects`) of everything its `via` steps reach from the value (`reachedBy`). An empty reach leaves every subject empty, so a negated plan over it holds.

### `packages/codegen/src/bindings/read-entries.ts::portableKindOfPath`

The part of a path that names its kind, without the facts after it (`kindOfPath` over the generated `vocabularyNamespaces`).

### `packages/codegen/src/bindings/read-entries.ts::portablePathHasFacts`

Whether a read path names every fact in a guard path (`pathHasFacts`), over the generated `vocabularyNamespaces` and `vocabularyNestedValues`. Namespace kind admission and the paths each guard holds for ask it at generation; no guard compares paths by their parts at run time.

### `packages/codegen/src/bindings/read-entries.ts::portableRowHasFacts`

Whether a read lands at or under a path: at or under the path itself (`portablePathHasFacts`), or at or under one of its `targets`, what the aliases the language holds at or beneath the path reach. The guards' paths are listed by it (`guardedPathsOf`), so a guard and `ofType` read an alias one way.

### `packages/codegen/src/bindings/read-entries.ts::readableEntries`

The read entries a kind can read as, in entry order: the unplaced ones, less any an unconditional entry refines (it always holds, so they never read), stopping after the first unconditional entry nothing refines. Refinement is each entry's `refines` stamp, never path nesting. The path functions, the guards and the emitters' exact and coverage checks are written from it.

### `packages/codegen/src/bindings/read-entries.ts::decidesKindId`

Whether a bare kind id decides a read entry: every condition reads the value itself, with no `via` step and only `self` subjects (`readsItself`). An id shows no slot, so an entry that reads one is passed over for it; otherwise an empty slot would make a negated slot test hold, and python's `comparison_operator` id would read as a comparison chain. Such an id reads by the first entry it can decide, `expression.binary` for that one: less specific, never wrong.

### `packages/codegen/src/bindings/read-entries.ts::entriesHolding`

The read entries that hold for a value, every condition of each (`conditionHolds`), less those another holding entry refines (its `refines` stamp, never path nesting), in entry order. A value reads as the first one's path. The path of a bare kind id is decided through it at generation (`idPathOf`), and the family coverage check (`covered.ts::familyCoverageOf`) runs it over each case a kind's slots allow, so a family path it finds covered is one the generated path functions never return.

### `packages/codegen/src/bindings/vocabulary.ts::DeclaredAlias`

An alias as the vocabulary reader finds it: a type alias in a namespace whose right side is a `V.`-qualified name, such as `type If<G> = V.Statement.If<G>`. `target` is that name as written, `.Any` included.

### `packages/codegen/src/bindings/vocabulary.ts::VocabularyAlias`

An alias resolved against the vocabulary: `name`, its qualified name; `path`; `targetName`, the target as written; `target`, the target's path; and `feature`, its owner, undefined for the base.

### `packages/codegen/src/bindings/vocabulary.ts::isAlias`

Whether a declaration is an alias, by its `target`. An alias is no kind: it has no `$path` and no slots.

### `packages/codegen/src/bindings/vocabulary.ts::namePaths`

Resolves a qualified vocabulary name to its path: a declared kind's own path, otherwise its parent's path and its last segment in snake case. The levels and the aliases read their paths through it.

### `packages/codegen/src/bindings/vocabulary.ts::declaredAliases`

Every alias of the vocabulary, the base's and each feature's, resolved and sorted by path. `readVocabulary` narrows the list to what a composition holds.

### `packages/codegen/src/bindings/vocabulary.ts::aliasTargets`

What the aliases at or beneath a path reach: their targets and, through those, the targets of the aliases beneath them, sorted. A portable row stamps it as `targets`, and the planner follows it to refuse a cycle.

### `packages/codegen/src/bindings/vocabulary.ts::ANY_WITH`

The prefix of a shared union's name (`V.Expression.AnyWithLet`). The vocabulary reader marks a type alias so named as `shared`, and the augmentation exports a feature's beside its namespace's `Any`.

### `packages/codegen/src/bindings/vocabulary.ts::BoundNaming`

What a bound name reads from the vocabulary (`boundKindName`): the namespaces it leaves out (`Vocabulary::shortened`) and the sub-grammars' sub-namespaces it puts after their sub-grammar (`Vocabulary::subNamespaces`). Both are the whole vocabulary's, stamped once when it is read, so a caller holding the vocabulary passes it as is; the derivation's steps carry only the pair (`GrammarBindingsInput::naming`, `deriveLeads`, `readsByKind`, `bindFacts`, `projectLeadFacts`).

### `packages/codegen/src/bindings/vocabulary.ts::vocabularySubNamespaces`

The sub-namespaces among a set of kind paths: each two-segment prefix whose root is a sub-grammar (`SUB_GRAMMARS`) and whose second segment is a top-level namespace of the set, when a kind lies beneath it. So `type.expression` is one, since the vocabulary has an `expression` namespace and kinds beneath `type.expression`; `type.literal` is none, since it holds no kind, and `type.primitive` is none, since no top-level namespace is named `primitive`. The test reads the kinds and nothing else, with no list of levels. `readVocabulary` stamps the set once over every kind (`Vocabulary::subNamespaces`), so a bound name never depends on a language's composition; `boundKindName` puts the sub-grammar before a sub-namespace the name keeps.

### `packages/codegen/src/bindings/facts.ts::SUB_GRAMMARS`

The vocabulary's sub-grammars, `type`, `pattern` and `macro`: the top-level namespaces whose kinds form a language of their own inside the host's, with namespaces that mirror the host's. A bound name beneath one puts it before the sub-namespace the name keeps (`vocabularySubNamespaces`, `boundKindName`). The vocabulary check reads a path's level from its root, and lets an alias end in another word than its target when both sit beneath one sub-grammar (`plan.ts::levelOf`, `plan.ts::aliasIssues`).

### `packages/codegen/src/bindings/vocabulary.ts::HOST_NAMESPACES`

The host language's top-level namespaces, `declaration`, `expression` and `statement`: the value language the sub-grammars (`SUB_GRAMMARS`) sit inside. The derivation collapses a slot's kinds beneath one of these or a sub-grammar when the namespace itself is admitted (`derive.ts::derive`), and the vocabulary check reads a path rooted at one as the host's level (`plan.ts::levelOf`).

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitCode`

The portable module emitter's diagnostic codes: a path in a slot's type with no arm that fits the slot's seats in any arm of the slot's owner (`portable-emit-unplaced-path`); a path the slot's type admits that one arm's seats don't place, though another arm of the owner that the same members could pick does (`portable-emit-unplaced-arm`; an arm picked only where a member is absent that the other requires is never picked in its place); a path the emitter can't compile whole, which the module leaves out (`portable-emit-unfit-slot`); a construct the pinned builders can't express (`emit-pinned-gap`); a generated module that fails its type-check (`portable-emit-type`); and a slot's tail that is the full name of another path (`portable-emit-tail-is-path`).

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitDiagnostic`

One portable emit diagnostic: its code, the path it is about, the slot when it is about one, and its message. Gen reports them as grammar warnings. They count only functions the module keeps.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitInput`

What codegen hands the pinned child to emit a grammar's portable build module: the grammar, the map and node type names, the import specifiers, the build table, each path's slots as the slot functions type them (`PortableEmitSlot`), the paths the read views, the text paths, text inputs and text values, the paths the vocabulary declares text kinds, each path's flags as the grammar map types them (the flags its input can state), each path's facts as the grammar map types them (the facts its `$at` can name), the holder and key of each strict list argument that takes a hole, each path's slots that read empty when absent, and each path's decided slots (`MapDecided`). It is generic over the table type and imports nothing: codegen instantiates it with `@semmetree/types`' `PortableBuildTable`, and the emitter with the same declarations through the one workspace file its program admits.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitSlot`

One slot of one path as its generated slot function types the value: the paths it takes, the token texts it takes, the unclaimed kinds it holds, whether it takes bare text, the bare scalars it takes (the scalar inputs of its paths: the types of a number, and `true` or `false` where a path's literal arms read that value), whether it is optional, whether a list in it takes `null` for a hole (`ExactSet::holes`), the path a bare text stands for where it has no text of its own (`ExactSet::textPath`), whether what it holds always reads as a structure (`ExactSet::structured`), and, for each path it takes only some arms of, the names of those arms (`GrammarMapOutput::slotArms`).

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableOwnTextClaim`

A read claim that tests a node's own text, as `ownTextClaimsOf` finds it.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableOwnTextClaim::kind`

The claimed kind's name, as a refusal names it.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableOwnTextClaim::fixed`

The kind's fixed text in order, with a NUL at its text slot (`interiorTextForm`). Absent when the generated build can't check the claim.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableOwnTextClaim::pattern`

The claim's pattern over the node's whole text. Absent when the generated build can't check the claim.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitInput::folds`

The type name of each fold, by kind id. A fold's builder is overloaded, so a build function declares the fold's named built type rather than the builder's return type.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitInput::ownTextClaims`

The read claims that test a node's own text, by path and kind id (`ownTextClaimsOf`).

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitInput::textChoices`

The fixed texts each enum slot of a token's interior admits, keyed by the holder's kind id and the slot's key. A text value bound for a direct builder at such a seat is narrowed to them and any other text is refused, because that builder's parameter is the union of those texts rather than `string`.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitInput::valueBuilds`

The paths no kind reads as, which build by their `$value` alone: for an integer, a float, `true` and `false`, the path under it that takes the value (python's `literal.number` builds `42` as `literal.number.integer`). Of those only the paths whose vocabulary declares a `$value` are here, so each one's function is typed. A family with a default form is here with its `text`: that form's path, which its function builds from a bare text or from a structure with `$value` (`identifier` builds `'x'` as `identifier.simple`), typed by `HeadInput`. A path whose arms pick by the value has a build row of its own instead, as typescript's `literal.number` does.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitInput::readsEmptyWhenAbsent`

Each path's slots that read empty when absent (`readsEmptyWhenAbsent`), worked out in codegen's process: the pinned emitter imports nothing from `@semmetree/common`. The emitter's presence tests and its root refusal leave these slots out of what a form needs.

### `packages/codegen/src/emitters/inputs/portable-build.ts::PortableEmitInput::lackedLists`

By path, the list slots the vocabulary gives the path that this language's build holds in no arm and that no grammar tells apart from no slot (`Vocabulary::emptyListsKeptApart`), each with why a list with items is refused: the features the language lacks, or `null` where the language has the feature but not the slot at this path. An arm takes `[]` at one as nothing and refuses anything else (`unrouted`).

### `packages/codegen/src/bindings/input.ts::ResolvedModelNode`

A node of the record as the bindings read it: the written node, with an alias entry spread into a node that keeps its `storageNode`, so a reader finds an alias by its own kind and the node that stores it.

### `packages/codegen/src/bindings/pinned-rebuild.ts::RebuildLanguage`

The language of a file the pinned child rebuilds: `typescript` or `rust`, each parsed and built by the pinned build's package of that name.

### `packages/codegen/src/bindings/pinned-rebuild.ts::RebuildFileInput`

One file for the pinned child to rebuild: its language and its source.

### `packages/codegen/src/bindings/pinned-rebuild.ts::RebuiltFileItem`

One top-level item of a rebuilt file: its source text, and either the render of what the pinned builders made of it or the first line of the reason they refused.

### `packages/codegen/src/bindings/pinned-rebuild.ts::rebuildFileInProcess`

Parses the file with the pinned engine, reads each top-level item's slots with the accessors the pinned build's `querySlots` table names for its kind, builds the item again through the pinned builders from the item's children built the same way, and renders it. A kind with no slots is built from its source text; a node whose only slot is its items is built from those items as arguments; a node whose one slot is absent is built with no argument, since an empty config would read as that slot's group being present; any other node is built from a config keyed by slot accessor. A kind the pinned builders have no builder for reaches its parent as a bag of its slots tagged with its kind id, or as its source text when it has none. Any error a builder or the render raises refuses that one item.

### `packages/codegen/src/bindings/pinned-rebuild.ts::rebuiltItem`

The answer for one top-level item: its source text beside what `rendered` returns, or beside the first line of the error it throws. A refusal stays with its item, so one builder gap doesn't hide the rest of the file's results.

### `packages/codegen/src/bindings/pinned-rebuild.ts::isBag`

Whether a rebuilt value is such a tagged bag: a plain object with a kind id and no `$render`, which every built node has.

### `packages/codegen/src/bindings/pinned-rebuild.ts::hoistedOf`

The slots of a child's bag that its parent reads as accessors of its own, outside the parent's slot rows. A parent builder that flattens a child takes these under the child's slot keys and replaces whatever stands under the child's own key, so they are added beside it. A builder that doesn't flatten the child ignores them.

### `packages/codegen/src/bindings/read.ts::pinnedLine`

One message of the pinned child's protocol, in either direction, as a line of JSON. Each side splits its input with `readline`, which ends a line at U+2028 and U+2029 as well as at a newline, and JSON leaves both raw inside a string, so both are written escaped.

### `packages/codegen/src/bindings/read.ts::rebuildFile`

`rebuildFile` mode of the pinned child: `rebuildFileInProcess` for one file.

### `packages/codegen/src/bindings/read.ts::emitModule`

Runs one module's pinned emitter in the pinned child (`runPinned`'s `emit` mode) for one grammar. The memo keys the entry by the grammar and the module, so each module of each grammar keeps one stored emit, replaced when its input or an emitter changes. A request names no output file, so a run that writes to another folder reads the same entry.

### `packages/codegen/src/bindings/vocabulary.ts::contractTreePaths`

Every path of a contract's tree: each kind and alias, and each prefix of one. A portable surface needs a guard at each.
