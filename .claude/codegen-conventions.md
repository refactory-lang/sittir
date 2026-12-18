# TypeScript and Codegen Conventions

Use this file for emitter changes, generated TypeScript work, or any task that edits codegen-adjacent TS.

Repo-wide rules (DRY, root fixes, stamped facts, verification gates,
ratchets) live in [coding-standards.md](coding-standards.md); this file adds
the codegen-specific conventions.

## Core correctness rule

DRY is the main correctness rule for the pipeline:

> Every fact about the program has exactly one source, and exactly one derivation.

Apply it concretely:

- Do not store the same fact in parallel structures.
- Do not add ad hoc tree walkers that duplicate an existing derivation.
- Prefer object references over string re-resolution.
- End discriminated-union switches with `assertNever(...)`; no silent `default:` fallbacks.
- A `NodeRef`'s own per-reference-site stamps (`parseKind`, `parseKindId`, `storageKindId`) are the authoritative alias-aware facts for a field value's kind identity — they know whether THIS occurrence is an alias target. The shared `AssembledKeyword`/`AssembledPunctuation`/etc. model instance's own `resolvedKind`/`resolvedKindId` reflect only that rule's isolated definition and have no per-occurrence alias awareness (the alias fact is stamped onto the SYMBOL REFERENCE by `link.ts`, never onto the referenced rule's own body). Any site consuming a keyword/token/enum field's kind identity should prefer `value.parseKind?.name ?? node.resolvedKind` / `value.parseKindId ?? value.storageKindId ?? node.resolvedKindId`, not the shared instance's fields alone — see `acceptedIdPairsByKindOf` for the established, already-correct pattern.

## Fix the generator, not the generated output

Generated files are derived artifacts. If they are wrong, fix `packages/codegen/src/` or `packages/<lang>/grammar.sittir.ts`, then regenerate.

Never hand-edit, in any grammar package (`pnpm exec tsx packages/tools/src/scripts/list-grammars.ts all` lists them):

- `packages/<lang>/src/*`
- `packages/<lang>/.sittir/*`
- `packages/<lang>/overrides.suggested.ts` (written next to `grammar.sittir.ts` only when there are suggestions)

## Generated-output hygiene

When touching emitters or generated-TS-facing helpers:

1. Do not emit `Object.defineProperty`; use inline object-literal methods/properties plus `withMethods<T>`.
2. Do not use `Record<string, unknown>` bridges when a typed property access or generic preserves the shape.
3. Grammar-specific shared helpers belong in per-grammar `utils.ts`, not `@sittir/legacy-core`.
4. Shared helpers must preserve caller types with generics; do not widen public helper inputs to `object`.
5. Avoid `AnyUntypedNode` in factory/wrap/from code except in genuinely generic shared infrastructure.
6. Do not spread shared method objects into factory literals; use `withMethods<T>(literal)` instead.

## TypeScript rules

- TypeScript is ESM and local imports use `.ts` extensions.
- Prefer `sg`/ast-grep for structural multi-site edits instead of serial text edits.
- Do not use type-escape hatches (`as any`, `as unknown`, `@ts-ignore`, `@ts-nocheck`, `eslint-disable`) as workaround fixes.
- Allowed exceptions:
  - `as const`
  - `@ts-nocheck` in `grammar.sittir.ts`
  - narrow `as unknown as Foo` bridges inside `packages/codegen/src/dsl/*` when guarded by `types/runtime-shapes.ts`, with a one-line reason

## Rule discrimination

For the Rule IR (`packages/codegen/src/types/rule.ts`):

1. Prefer `switch (rule.type)` with `assertNever(rule)`.
2. Use exported type guards (`isSeq`, `isChoice`, `isField`, `isSymbol`, ...) in predicates such as `.find()` or `.filter()`.
3. Use inline `rule.type === 'seq'` checks only for simple one-off cases.

Do not introduce enum/const indirection for rule-type strings.

For DSL runtime-shape bridging, use the dual-case helpers in `packages/codegen/src/types/runtime-shapes.ts` instead of hand-written `'seq' || 'SEQ'` ladders.

## Function-structure rule

When a TS function body grows a 3+ line inline comment block explaining the next chunk, extract that chunk into a named private helper with JSDoc (`@param`, `@returns`, `@throws`, `@remarks`, `@see`) instead of keeping a long narrated body.

## Test layout

- Tests: unit tests live module-adjacent (`<module>/__tests__/*.test.ts`); `src/__tests__/` is reserved for cross-module integration tests. No co-located `*.test.ts` next to source.

## `@forFutureUse` tagging convention

A JSDoc tag mirroring `@deprecated` but with the opposite intent: marks a
symbol that is deliberately kept despite having no current caller, because
it implements (or partially implements) a design that is accepted or
drafted and deferred, not rejected. `@deprecated` says "remove this
despite it having callers"; `@forFutureUse` says "keep this despite it
having none."

Format — always include a one-line reason naming the deferred surface and
what it waits for. Don't cite a spec, plan or ADR: those get archived or
renamed, and the citation stops resolving. State the design itself:

```ts
/**
 * @forFutureUse the `$with` update namespace on a dehoisted node surface.
 * Not yet wired into generated output; scaffolding only.
 */
```

Before deleting any exported symbol with zero (or test-only) callers,
check whether it carries this tag. If it does, do not delete it as part
of a routine dead-code sweep — its disposition (finish wiring it up, or
formally retire it) is a decision for whoever owns the deferred design,
not a mechanical cleanup pass.
