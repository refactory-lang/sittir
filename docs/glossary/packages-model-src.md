# `packages/model/src` — Glossary

The facts codegen shares with the runtime. `@sittir/common` forwards each one from the subpath the runtime and generated code import it from.

### `packages/model/src/arms.ts::armsDiffer`

Whether a choice's arms differ: some arm holds or needs a different set of keys than the first. It reads the arms as `[holds, needs]` pairs, as `armsRequireSlot` does, so the compiler's `stampArms` asks it over each arm's slot names and required names, to decide whether to stamp the choice, and codegen's `exclusiveArmsOf` asks it over each arm's keys other than flags and its needed keys, to decide whether a config can tell the arms apart. One rule then decides both.

### `packages/model/src/arms.ts::armsRequireSlot`

Whether a choice's arms require a slot: no node an arm admits with the slot filled is admitted by any arm once the slot is cleared. That holds unless some arm A holding the slot and some arm B, the same arm or another, have A's needs other than the slot within B's holds and B's needs within A's holds other than the slot; then A's node filled with both needs, cleared of the slot, is B's. A slot no arm holds is not required. It reads the arms as `[holds, needs]` pairs of any key, so codegen's `armRequiredSlot` asks it over the config keys `exclusiveArmsOf` reads, when it types a setter that takes no empty value, and a caller holding a structure row asks it over the row's `arms`. One rule then decides both.

### `packages/model/src/blank-arm.ts::BLANK_KIND_ID`

The id the blank arm stores and crosses as: 0, which no parser kind holds. The builder, the wrap, the options table and the native slot enum all use it, and the render core's `KindId::BLANK` is the same number.

### `packages/model/src/delimiter.ts::Delimiter`

The bitflag encoding of a separated list's optional flanks: the wire's `_delimiter` key and a list factory's `delimiter` option. `Leading` and `Trailing` are one bit each, `Both` is their union and `None` is zero. Mandatory flanks are template text and never encoded, so a list slot admits exactly the members for the flanks its grammar makes optional. The values are the same for every grammar, so this is the only declaration: generated code, the codegen render-options emitter and tools all import it from `@sittir/common/utils`. It is written as a `const` object with a type and a type-only namespace of the same name, so `Delimiter.None` works as a value and as a type without a TypeScript `enum`.

### `packages/model/src/error-kind.ts::ERROR_KIND_ID`

tree-sitter's builtin `ERROR` symbol: the kind of the node error recovery wraps unparsable source in. tree-sitter issues it, not a grammar, so every grammar's kind table carries it under this id and name.

### `packages/model/src/error-kind.ts::ERROR_KIND_NAME`

The name every grammar's kind table carries for `ERROR_KIND_ID`.

### `packages/model/src/render-body.ts::Body`

`text` is literal token text; adjacent texts merge in `concat`. `indent`
and `dedent` are a NEWLINE-carrying depth move — an INDENT/DEDENT rule, or
the fixed text of a hidden kind that is exactly the depth arms' stamped
identity (`isDepthText`) — printed as `w.indent()`/`w.dedent()` sink calls,
never as text; `printStatements`'s payload rule folds a following literal's
leading whitespace into the call. `tokenSeam` is the fixed text of a
hidden kind that is nothing but whitespace and not depth text (the newline
external): printed as `w.token_seam(...)`, which coalesces like a seam but
is never dropped, since it is a token the source holds. None of the three
merge with `text`, and all read as an expression at a seam.
`slot` references a slot by storage name. `space` is a statically resolved
spaced seam. `adjacent` prints as `w.adjacent()` before the next sink call,
which reads it as "no seam space here". `seam` names a token seam site
(`lparen_before`) whose whitespace is a node field resolved at render
time; it prints directly as `w.site(node.<field>.unwrap_or(0))` — no local
is bound for it — and, like `slot`, reads as an expression at a seam. `if`
tests its arms for presence in order and takes the literal `fallback` when
none holds.

### `packages/model/src/render-body.ts::SeamNode`

A token seam site in a body, named by its node field
(`lparen_before`); `seam()` builds one. It carries no text of its own:
`printStatements` prints it directly as `w.site(node.<field>.unwrap_or(0))`,
resolved from the node field at render time — no local is ever bound
for it.

### `packages/model/src/render-body.ts::WordSeamNode`

A seam whose payload is one space, written as a plain (non-token) seam: it
coalesces with its neighbours like a site's space arm and drops at the render's
edges, so a keyword that opens a standalone render gets no leading space.

### `packages/model/src/render-body.ts::IfArm::or`

Further slots whose presence also opens the arm, for a test on a choice of slots: the arm is taken when its `test` or any of these is present, printed as one `||` of `is_present()` calls. Absent unless set, and never set with `kinds`. An arm with `or` is not a bare slot gate, so the readers that fold or lift a single-slot gate (`isBareSlotGate`, `liftGates`, `selfGatedBody`, `selfGatedSlotUnits`) leave it as it is.

### `packages/model/src/render-body.ts::IfArm::requires`

The slots the arm's own form requires that the node holds only optionally, named where a choice's partition chain lowers it (`ChoicePartition`'s `required`, less the slots the node requires anyway). The arm writes them ungated, and the boundary walk takes them as present on the arm's path, so a coordinate at the node's edge reads the arm as the grammar derives it. Absent unless the chain names one; a built node that omits such a slot is malformed text and renders without it.

### `packages/model/src/render-body.ts::IfNode::fallbackRequires`

`IfArm::requires` for the arm a chain leaves as its fallback, which has no test of its own.

### `packages/model/src/render-body.ts::RepeatNode`

A render body node that writes `body` once for each occurrence the count slot `test` holds: a counted keyword with the seams around it (`gateOptionalSlotSeams` folds the slot's before and after seams into the body). The native render module prints it as a `for` loop over the slot's value. A boundary walk reads it as a gate on the slot, since zero occurrences write nothing.

### `packages/model/src/render-body.ts::IfArm::kinds`

When present, the arm also asks that the slot's value be one of these kinds (a supertype names its members): a literal that only some arms of a choice put beside the slot is printed under such a gate.

### `packages/model/src/render-body.ts::IfNode::padded`

The gate holds a padding seam beside its slot, so it also stays open for inner trivia at the slot's gap.

### `packages/model/src/conflict-resolutions.ts::PolicyStep`

Whether a derived conflict is one upstream declared: `upstream-declared` when the conflict's rules, each mapped to its upstream source and deduplicated, are exactly a set upstream listed in its own `conflicts`; otherwise `default`. Every conflict is resolved with AddConflict either way; the step is a record, not a choice between resolutions.

### `packages/model/src/conflict-resolutions.ts::ConflictResolutionRecord`

One entry of `resolutions.json` as the JSON reads: `DerivedResolution` with the resolution kind and the policy step widened to strings, the type a grammar's import infers. The diagnostics read these.

### `packages/model/src/conflict-resolutions.ts::DerivedResolution`

One entry of `resolutions.json` as the derivation writes it: the AddConflict set, the policy step, the conflict it resolved (symbol sequence, lookahead, and the rules of each interpretation), and `sourceChains`, for each rule of the set the chain from its name to its upstream source (`dsl/conflict-resolutions.ts::sourceChain`), so a reviewer can see why a set counted as declared upstream.

### `packages/model/src/conflict-resolutions.ts::ConflictResolutionsFile`

The shape of `.sittir/resolutions.json`: two `ResolutionSection`s. The top-level one holds the base sets, derived against the grammar without its bindings and named in base names. `bound` holds the sets only the bound grammar needs, derived against the bound grammar and named in bound names. One store keeps both, so a grammar imports one file and the driver writes through one writer.

### `packages/model/src/conflict-resolutions.ts::ResolutionSection`

One derived resolution list and its stamp. `grammarHash` is the hash of the evaluated grammar the list was derived for, as tree-sitter sees it and without its conflicts (`transpile/evaluate-for-derivation.ts::grammarHash`): the base grammar's for the base section, the bound grammar's for `bound`. It is the verified stamp: written only once the list has generated cleanly, so a section with a matching hash always held a list that built.

`withdrawn`, in a section above the first, lists the inherited sets that the section's own clean run reported unnecessary; the file holds them sorted (`transpile/conflict-resolutions-file.ts::sortedSection`). The key is absent when there are none (`resolutionSection`).

### `packages/model/src/portable-seats.ts::setsOn`

The flags a container sets on an element of `kind`: its `sets.flags`, unless its `sets.elements` names the kinds it sets them on and leaves `kind` out. The read lifts them onto the element it walks down to, and both builds place an element that states them in a seat whose containers set them: the interpreter through `seatSets`, the generated build through each seat's group of containers. The root takes its containers from `flagContainersOf`, which asks this same predicate.

### `packages/model/src/portable-seats.ts::flagContainersOf`

The containers that wrap a node of `kind` given on its own, so that it carries the flags its seats' containers set on it. For each seat that holds `kind`, the chain runs from the outermost container that sets a flag on `kind` (`setsOn`) inward, and each distinct chain is kept once. A chain whose outermost container is built only inside its holder is left out: one with no builder of its own, one mounted on the holder, or one flattened into it. A flag only such a chain sets is therefore refused at the root, never built as something other than a node. Both builds take their root choices from it, the interpreter's root seats (`portableBuilder`) and the generated build's root groups (`emitPortableModule`), so a structure whose flag the read lifted from a container builds back in that container whichever build runs it: rust's `a!();` reads `expression.call.macro` with `terminated` and builds back as the statement that holds the call. It and `setsOn` import nothing: each parameter is typed by the members the function reads, and the chains it returns are the caller's own containers. The pinned emitter types its table input from the checkout's build table while a model module it imports resolves `@sittir/types` to the pinned build, so a model function typed by `PortableContainer` would read the pin's older container there and hand the emitter containers of the wrong type.

### `packages/model/src/portable-forms.ts::flagFormOf`

The flag that picks the form a route's steps build through, and the state the route needs it in. A flag's preset whose every step names a builder places that form, as rust's kind-tested `negative` places `impl_item_negative_clause` at an impl's `trait`. A route whose steps start at the same keys through the same builders needs the flag `set`; one whose steps reach those keys through another builder needs it unset, since one step holds one form. A preset with a step that names no builder places a keyword, not a form, and decides nothing. It imports nothing: each parameter is typed by the members it reads, so the interpreter and the table emitter pass their own steps. The interpreter's owner choice (`portableBuilder`) takes a route only where the structure's flags agree with it, and the table emitter does not report two owners as undecided when a flag tells them apart (`portable-owner-undecided`).
