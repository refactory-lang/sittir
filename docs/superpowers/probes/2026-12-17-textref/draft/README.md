# Lazy JS drafts

This historical prototype explores callback syntax, staged builders and lazy reads. Its adapter demonstrates the [copy-returning `$with` contract](../../../specs/2026-12-16-textref-rendered-text-design.md#owner-edits). It retains unchanged structure through counts. The proposed result owns its structure exclusively. The adapter does not implement `$update`.

```ts
const renamed = fn.$with.name(engine.build.identifier('renamed'))

const edited = fn.$with((draft, build) => {
  draft.name = 'renamed'
  draft.parameters.splice(0, 0, build.parameter({ name: 'count', type: build.identifier('Count') }))
})
```

## Try it

Only the direct setter above ships on the experimental baseline. The standalone adapter `editable(fn)` supplies the experimental callback through `edit.$with`. Its second argument is already bound to this invocation. You can ignore it for a rename or destructure the builders you need, as in the example below. The adapter leaves the engine, generated nodes and native binding untouched.

With the Rust grammar built, run this example from this directory as an ES module.

```js
import rust from '../../../../../packages/rust/dist/index.js'
import { editable } from './draft.mjs'

const engine = await rust.createEngine({ nodeStorage: 'arena' })
try {
  const file = await engine.parse('fn foo(a: i32, b: i32) {}')
  const fn = file.statements()[0]
  const edit = editable(fn)
  const result = edit.$with((draft, { parameter, identifier }) => {
    const second = draft.parameters[1]
    draft.parameters.splice(0, 1, parameter({ name: 'count', type: identifier('Count') }))
    second.name = 'value'
    draft.name = 'renamed'
  })
  console.log(fn.$render())      // fn foo(a: i32, b: i32) {}
  console.log(result.$render())  // fn renamed(count: Count, value: i32) {}
  console.log(edit.stats)
} finally {
  engine.dispose()
}
```

**Adapter behavior.** The callback returns nothing. A read-only call returns the receiver itself. A changed call returns a regular handle of the receiver's kind. Getters expose properties inside the callback. A view follows its occurrence across index changes. Replacing or removing that occurrence invalidates the view and its descendants. All views expire on exit, including when the callback throws. Lists expose length, indexed reads, indexed replacement and `splice(start, count, ...items)` with integer bounds. Splice returns nothing so deleting a range never has to hydrate the removed items.

## When nodes are created

- Assigning a string to an eligible `name` validates it and stores the spelling. Reading `draft.name.text` then creates a temporary leaf view. A write alone needs no leaf. The destination check matters. TypeScript's identifier builder accepts `class`, while the function name setter rejects it.
- A scoped builder returns a symbol backed by invocation-local data. A symbol can be placed more than once. Each occurrence has its own changes. Unplaced or discarded values never reach the arena. The scoped builder, extracted methods and tokens expire on exit.
- `engine.build.identifier('x')` still creates a real, engine-bound JS leaf. The baseline allocates its text in the arena on placement. A regular object-mode parameter has node methods and cannot be inserted directly into an arena-engine list.
- The probe uses the generated slot layout and reads the tracked grammar model once per language in [rules.mjs](rules.mjs). It covers identifiers in Rust, TypeScript and Python plus Rust parameter and let-declaration construction. It snapshots those flat configs and checks required fields on construction and child placement on insertion.

The probe handwrites this small set of builders. The [production design](../../../specs/2026-12-16-textref-rendered-text-design.md#generated-builders-and-internal-binding) shares object data construction and emits thin `factories/draft.ts` entry points in the existing factory pass. The runtime binds those functions internally and publishes the surviving values through the selected storage. The experiment leaves codegen and the engine's storage options unchanged.

The [builder checks](builder.test.mjs) compare the stored fields of Rust object parameters with the draft's values for both `arg: Count` and `mut arg: Count`. They also verify the attributed wrapper and the rendered result. An ordinary object's first `name()` read replaces its stored literal with a view. The draft keeps views separate from the staged data. These checks establish equivalent values for the example. The shared generated constructor remains implementation work.

## What gets copied

The 21 prototype tests cover the existing arena writer. The steps below describe that experiment. It still retains unchanged structure through counts.

1. Pin the receiver once. Derive shared accessor prototypes from the grammar's query slots and builder places. A field read uses the original word or a local override. A child view is keyed by its parent and slot or original item position. Two cells pointing to the same record can change independently.
2. Indexing into an unchanged list reads one cell. Point replacements use a sparse map. The first structural change creates an ordering of original ranges and inserted tokens. Later reads resolve against this order. Lookup is linear in the number of pieces. Removing items also invalidates any cached occurrences.
3. After successful return, check edited paths, then use the existing JS arena scope, record and run allocators, ownership operations and list options. Write reachable changed holders once, reuse unchanged cells with holds, and create the ordinary result view at the root. The native renderer sees a regular arena record. No JS draft crosses the binding.
4. A changed flat run still costs a linear pass over its final items. The result's public wrappers can also materialize data. The counters cover the prototype's own reads, views and structural writes. Factory calls inside user code, runtime wrappers, text allocations and memory retained by existing backing rules are outside those counters.

### Current ownership rules

- Both editors use the same lazy fields, coercion rules and scoped builders. The [proposed array API](../../../specs/2026-12-16-textref-rendered-text-design.md#list-operations-on-drafts) preserves ordinary array return values and keeps saved items usable through callback exit. The editors ignore synchronous callback results and reject async callbacks. The historical adapter above implements a smaller interface with different splice and removal behavior.
- A changed `$with(callback)` or `$with.slot(value)` creates an [independently owned result](../../../specs/2026-12-16-textref-rendered-text-design.md#exclusive-structural-ownership). Copy the surviving receiver, including untouched records, runs and sides inside it. Editing a function copies that function and its descendants. Its enclosing file and the original function remain usable with their existing capabilities. A callback without writes keeps the identical receiver and lifetime.
- `$update(callback)` [changes the existing owner](../../../specs/2026-12-16-textref-rendered-text-design.md#updating-an-existing-owner). A successful batch with writes commits once and immediately frees the removed records and their displaced descendants. A throw or validation failure leaves the live tree intact. A fixed-width replacement can keep the run and unaffected items in place. A resize can transfer each surviving edge once.
- Both operations allow sharing only immutable text and context-free TextRef descriptors. Child views borrow from their owner. There is no public `$copy()` or `scope.keep()`.

The [full-copy model](../ownership-replay/exclusive.md) estimates the record and list payload for a changed `$with` result. The checks and timings below use the earlier adapter with shared structure.

## Checks

From the repo root, use a built checkout with the JS packages and arena-enabled native bindings. The extra language checks need the Python and TypeScript bindings as well.

```sh
D=docs/superpowers/probes/2026-12-17-textref/draft
export SITTIR_ALLOW_DEBUG_VALIDATE=1
node --test "$D"/*.test.mjs
node "$D/compare.mjs"
```

The 6,400-item test reads one element and replaces eight. It observes two draft views, one original item read, one published run and two records. The live arena count returns to zero after both versions are released. The order test checks 2,000 deterministic splices against a JS array. The language checks rename a function and release the original before the first render of the result.

### Rebuild timing

The following measurements predate scoped construction and use ordinary built inputs. On macOS arm64 with Node 26.15.0 and a development binding, each cell below is the median of three process medians in milliseconds. Each process alternated the two paths for six warmups and twenty measured calls per row. Both paths publish **one** result. The setter copies the exposed items, applies all substitutions, then calls `$with.elements(...items)`. The draft replaces the same positions by index. The timer includes result construction. Output checks, rendering, release and waiting for cleanup happen afterward.

| Items | Replacements | Setter | Draft |
|---:|---:|---:|---:|
| 64 | 1 | 0.105 | 0.088 |
| 64 | 8 | 0.095 | 0.080 |
| 1,024 | 1 | 0.384 | 0.251 |
| 1,024 | 8 | 0.302 | 0.222 |
| 6,400 | 1 | 1.350 | 0.942 |
| 6,400 | 8 | 1.322 | 0.967 |

This microbenchmark uses repeated built identifiers. It measures two JS publication paths on the experimental baseline. Measure callback work, independent publication for `$with`, live slot replacement for `$update` and release time separately before drawing conclusions about speed.

## Limits

- This exercise uses the private arena codec and trusted grammar values. It covers materialized records with generated slot metadata. Object storage, independent root leaves, count slots, unit edits and a complete set of grammar-specific projections and admission checks are outside its scope. Do not use it as a public validator.
- The Rust parameter example preserves the attributed wrapper on reads and recreates it for inserted plain parameters. The probe handles optional separated lists with an unambiguous item layout. It does not generate adapters for every possible wrapper or form.
- It rejects changed holders with trivia rows or replacement metadata it cannot preserve. Existing unchanged subtrees retain their bytes. The existing renderer formats rebuilt regions. This experiment does not implement exclusive structural copying, live owner updates, trivia editing, replacement tables, source rebasing or asynchronous release.
- The proxy is a small indexed view. It is not an Array. Callbacks must be synchronous and must not manually dispose the engine or release handles during editing. Intermediate node construction by explicit factory calls follows the engine's ordinary lifetime rules.
