# Proposed portable vocabulary

Try the revised vocabulary without changing a working tree. The [slot audit](../../specs/2026-09-13-bindings-and-vocabulary-design.md#slot-normalization-audit) covers the existing owners. The [path review](../../specs/2026-09-13-bindings-and-vocabulary-design.md#when-a-path-looks-like-a-slot) explains why a kind can share a word with a slot and which names merit a migration.

| Review | What changes |
| --- | --- |
| [Field contracts](read/fields.ts) | `Named` permits absence. `Declaration.Named` requires a name. `HasModule`, `HasResult` and `HasGenericTarget` describe different facts. |
| [Revised interfaces](read/index.ts) | Follow an existing slot with `BoundTo<'property'>`, retain an inherited spelling with `BoundTo<'left', Parent>` or narrow it with a third type argument. The names of the interfaces identify their owners in the vocabulary. |
| [Owner and binding changes](owners.patch) | Edits to 51 handwritten vocabulary files, the TypeScript binding, two TypeScript test files and the glossary. The patch contains only changes to existing files. It preserves the original feature locations. [Browse the initial 50 owner edits before the receiver change](https://github.com/refactory-lang/sittir/tree/3983340ed56cd7c2b396df746fd449a64fb53991/packages/types/src/vocabulary). |
| [Declaration checks](vocabulary-read-fields.test-d.ts) | Verify the module key, the shared field paths, the result annotations, invalid parent keys, invalid widening and grammar-specific shift payloads. |

## Why keep the name slot

A receiver and a lambda have different [name semantics](../../specs/2026-09-13-bindings-and-vocabulary-design.md#when-a-name-has-no-identifier). The proposed receiver drops its physical `name?: never` and retains `name: Name.Receiver` in the declaration. A lambda declares `name: Name.Anonymous`. These unique symbol types are authoring information. The tests keep them distinct and reject a keyword string as a receiver marker. The implementation must compose these declarations before validating inherited slots.

## Run the check

From a checkout with the workspace dependencies installed, run

```sh
node docs/superpowers/probes/2026-12-29-portable-vocabulary/check.mjs
```

[The check](check.mjs) copies the affected inputs to a temporary directory and applies the patch there. It places `read/` under `packages/types/src/vocabulary/` and the declaration test under `packages/types/tests/`. Imports in those files are relative to their destination. It runs TypeScript on the proposed vocabulary, the new assertions and the existing consumer tests. It removes the temporary directory on exit. A patch conflict is a failure. Reconcile the affected owners before running it against a different revision.

## What changes for a caller

In `type T = import("m").Foo`, the proposed portable input and output have `module` containing the literal and `qualifier` containing `Foo`. The grammar keeps `source`. For a getter, `result` follows `type`. On a delegate it follows `returnType`. A Go result list remains `results` even when it contains one item.

The patch keeps the current kind paths. For example, the proposed `Declaration.Import.Assignment` rename would require a separate coordinated migration of the TypeScript import-equals forms.

## Implementation boundary

The current grammar bindings fingerprint the vocabulary source files. Even a type-only edit under that directory invalidates every grammar's binding inventory. The [native plan](../../plans/2026-12-22-native-queries.md#compile-local-bindings-and-shared-interfaces) calls for a coordinated regeneration. The declaration check does not regenerate grammars, run the TypeScript runtime fixtures or implement projected reads. A projected field must never produce another stored child, builder input or edit location.
