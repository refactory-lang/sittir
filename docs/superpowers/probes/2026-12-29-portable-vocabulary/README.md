# Proposed portable vocabulary

This is the declaration probe for [#1841](https://github.com/refactory-lang/sittir/pull/1841). It stages the vocabulary, portable TypeScript captures and fixtures in a temporary checkout. It leaves the live packages untouched.

## What to review

| Change | Where to look | Expected behavior |
| --- | --- | --- |
| Name defaults and literal keys | [Form decisions](../../specs/2026-09-13-bindings-and-vocabulary-design.md#separate-paths-for-different-name-roles) and [contracts](read/fields.ts) | Ordinary functions and methods retain their bare paths. `f() {}`, `"f"() {}` and `["f"]() {}` declare the same name. `0() {}` and `[0]() {}` supply numeric keys. `[f]() {}` keeps its expression and requires evaluation to obtain a key. |
| Physical data | [Owner and capture patch](owners.patch) | The 53 vocabulary files include the qualified identifier and the slot lookup. The patch also updates the glossary, TypeScript bindings and two fixture files. `segment` and `module` are portable data keys. |
| Shared fields | [Read declarations](read/index.ts) and [slot audit](../../specs/2026-09-13-bindings-and-vocabulary-design.md#slot-normalization-audit) | A named member reads through `property`. A getter's `result` follows `type`. A function's follows `returnType`. Go's `results` stays a list. |
| Inherited spelling | [Declaration assertions](vocabulary-read-fields.test-d.ts) | `BoundTo<'left', Parent>` preserves a shift's `operand` override through the actual binary parent. A third argument can narrow the payload. |
| Name absence | [Typed names](../../specs/2026-09-13-bindings-and-vocabulary-design.md#when-a-name-has-no-identifier) | The receiver and lambda retain different authoring types. Neither has an identifier input or runtime symbol. |

## Run the check

From a checkout with workspace dependencies installed, run

```sh
node docs/superpowers/probes/2026-12-29-portable-vocabulary/check.mjs
```

[The check](check.mjs) applies `owners.patch` only to temporary copies, installs `read/` under `packages/types/src/vocabulary/` and adds the declaration tests under `packages/types/tests/`. Imports use those destinations. A patch conflict fails the check.

1. Read the actual parent bindings in `read/index.ts` and derive the inherited key lookup. The probe handles the literal child paths used here. It checks the six links and inserts the lookup into the temporary type program before TypeScript resolves overrides.
2. Resolve the two inherited condition spellings through that lookup. The model reads ordinary canonical data, a spread and a JSON copy. It checks absence, identity and changes to the canonical operand. There are no forwarding properties on the [portable data](../../specs/2026-12-25-portable-api-design.md#reading-an-inherited-slot).
3. Parse eleven method keys with the TypeScript compiler. Check the name value and its type for each key. The syntax-only examples distinguish identifier syntax, decoded strings, numeric values, bracketed literals and unresolved expressions. They are expected values, independent of the recorder. Escapes and radix prefixes require grammar refinement before support.
4. Run the vocabulary and existing consumer tests under strict TypeScript. Repeat the new declaration tests with exact optional properties. They check both spelling pairs, a separate override, canonical inputs and the distinction between a genuine role and an identically shaped field. Small type fixtures cover a receiver restatement, a misspelled local source and a cycle. Assert the unchanged function and method paths, required roles for both literal types, preservation of the original child types and rejection of an identifier expression as a bracketed literal.

## Reading the results

The physical `identifier.qualified` input now takes `segment`. In `type Q = import("m").x.y` the staged TypeScript examples have `module` for the literal and a qualifier with `qualifier: "x"` and `segment: "y"`. In a query condition `qualifier.name` will test `"y"`. The data exposes only `segment` for that occurrence. Preserve `ImportType.source()` and the ordinary qualified identifier's `name()`. The separate [path naming review](../../specs/2026-09-13-bindings-and-vocabulary-design.md#when-a-path-looks-like-a-slot) remains open.

`read/index.ts` models the identifier family independently of the legacy leaf in the owner patch. Only the `identifier.simple` arm has `$value`. Its `name` condition uses that value. The qualified form declares `segment.name` separately. The head, labels and lifetimes supply no name. Production migration must update the family, default, every binding and generated inventory together. The ordinary expression member and member reference keep their bare paths.

`Declaration.Function` already has a name and needs no name-form modifier. In the mixed method family, `NameForm.Default` is the ordinary concrete form with no path suffix. The parent selector includes the refinements. A quoted or numeric member key, including a direct bracketed literal, supplies a [statically known name](../../specs/2026-12-25-queries-design.md#declared-member-keys). The expression form does not inherit the default.

The type program models representative refinements with `RefinedBy`. The optional symbol key in `Named` lets these assertions distinguish explicit participation from structural compatibility. The compiler must read actual ancestry and validate the winning path. It must strip authoring metadata from public data, inputs and traversal. No symbol, duplicate child or extra edit route is stored.

The probe does **not** run the production vocabulary reader, generate path combinations, compile SCM, run the staged TypeScript package fixtures, regenerate grammar inventories or implement portable conditions. All grammar inventories fingerprint the vocabulary. The [native plan](../../plans/2026-12-22-native-queries.md#compile-local-bindings-and-shared-interfaces) requires coordinated generation, grammar-accessor checks, parsed and built parity, and JavaScript and Rust evaluation before shipping.
