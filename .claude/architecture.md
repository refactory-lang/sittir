# Architecture and Data Model

Use this file when the task touches generated packages, runtime data shapes, or public API design.

## Package layers

- `@sittir/types` — zero-runtime TypeScript types such as `AnyUntypedNode`, `ConfigOf<T>`, `TreeNodeOf<T>`, `FromInputOf<T>`, `StringIndexRange`, and `RenderContext`.
- `@sittir/common` — backend-neutral runtime: `readUntypedNode`, the native boundary, and `createNativeEngine` behind the shared engine interface.
- `@sittir/codegen` — the compiler (evaluate → link → normalize → simplify → assemble → emit) and emitters producing the grammar-specific packages.
- `@sittir/cli` — the unified `sittir` binary (`gen`, `tool *`, `validate *`).
- `@sittir/tools` — validator + diagnostic implementations the CLI dispatches to.
- `@sittir/legacy-core` — not a production engine (native is the source of truth; the name signals this); retained only as diagnostic/validator tooling (lower-level Nunjucks renderer, shared engine option types).

## Generated grammar packages

Each generated package (`@sittir/rust`, `@sittir/typescript`, `@sittir/python`) exposes:

- `grammar.ts` — grammar type literal for type projections
- `types.ts` — concrete interfaces, `TSKindId`, config/tree/from projections, unions
- `factories/raw.ts` — plain strict builders
- `factories/coerce.ts` — `.from()` coercers and per-field resolvers
- `factories/loose.ts` / `factories/strict.ts` — the two builder modules: the default engine's (coercers) and the strict engine's (raw builders), each with its seated builders
- `factories/overlays/routes.ts` — one route function per sub-factory, seat and refine form, with the `Routes` type
- `factories/overlays/groups.ts` — the group namespaces' types (`Groups`, `Group`)
- `factories/overlays/ir.ts` — the wiring written once over a builder module (`builderNamespace`), with the `Ir` type
- `ir-strict.ts` — the strict engine's namespace, `builderNamespace` over the strict builder module
- `wrap.ts` — tree node → typed node hydration
- `is.ts` — type guards (`is.*`, `isNode`, `isTree`, `assert.*`)
- `utils.ts` — per-grammar client helpers
- `ir.ts` — the default engine's short-name namespace, `builderNamespace` over the loose builder module
- `consts.ts` — discoverable arrays/maps of kinds, keywords, operators
- `engine.ts` / `backend.ts` / `hash.ts` — native-only `createEngine()`, backend selection, baked render-module hash
- `portable/index.ts`, `portable/build.ts`, `portable/project.ts`, `portable/map.ts` — a bound grammar's portable surface, a build function per path, the projection of a parsed node, and the grammar map, which is types only
- `refused-words.ts` — the words each kind's text refuses
- `index.ts` — barrel exports
- `../.sittir/render-bodies.json` — one render body per renderable kind (the validators' catalog; the same bodies are compiled into the native crate)
- `../.sittir/node-model.json5`, `../.sittir/node-model-portable.json5` — debug snapshot of the assembled model, and a bound grammar's portable routes
- `../.sittir/portable-build-table.json` — a record of the arms, steps and seats the portable build functions are generated from; no code reads it at run time

## Current UntypedNode shape

- UntypedNode is plain data, not an ES class.
- Branch nodes use `{ $type, $source, $named, _<field>..., $children? }`.
- Leaf nodes use `{ $type, $source, $named, $text }`.
- Field storage is top-level `_<raw_name>` data, not `$fields`.
- `$source` is numeric provenance: `0 = ts`, `1 = sg`, `2 = factory`.
- Tree-sitter-facing tree nodes keep the unprefixed API (`type`, `text()`, `children()`, `field()`); only the data/factory surface uses `$` metadata and `_` field storage.

## Public API surfaces

Three equivalent ways to reach a per-kind family:

```ts
import type { FunctionItem, ConfigFor, NamespaceMap } from '@sittir/rust';

FunctionItem.Config;
ConfigFor<'function_item'>;
NamespaceMap['function_item']['Config'];
```

Guarding and narrowing:

```ts
import { is, isNode, isTree, assert } from '@sittir/rust';

if (is.functionItem(v) && isNode(v)) v.name();
if (is.expression(v) && isTree(v)) v.field('name');
assert.functionItem(v);
```

IR namespace access stays tree-shakeable:

```ts
import { ir, expression } from '@sittir/rust';

ir.binaryExpression(config);
ir.expression.binary(config);
expression.binary(config);
```

## Data-flow tiers

- **Factory input** — `Config` uses camelCase ergonomic keys.
- **Factory output** — UntypedNode with pure getters, `$with` setters, and `withMethods<T>` helpers.
- **From input/output** — same shape as factory output, with loose resolution layered on top.
- **readUntypedNode / readNode** — raw tree input mapped into UntypedNode with no ergonomic translation (`readUntypedNode` plain, `readNode` wrapped).
- **Render input** — runtime reads `_raw_name` fields and `$children` directly.

## Design decisions to preserve

- Prefer one shared shape across factory, wrap, from, and render flows.
- Generated clients close over the grammar-specific render/to-edit helpers.
- Supertype unions and namespace aliases are part of the public surface, not just internal codegen details.
