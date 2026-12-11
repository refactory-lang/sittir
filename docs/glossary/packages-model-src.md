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
