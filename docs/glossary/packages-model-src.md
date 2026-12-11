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
