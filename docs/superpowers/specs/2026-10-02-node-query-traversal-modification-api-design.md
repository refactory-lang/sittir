# Node Access, Query, Traversal and Modification API

**Query revision approved 2026-12-22.** This updates the October 2 design. The [evaluation contract](2026-10-08-one-query-evaluator.md) defines execution and parity. The [native query plan](../plans/2026-12-22-native-queries.md) tracks delivery, most of it after the TextRef switch. The examples show the target API.

The [TextRef design](2026-12-16-textref-rendered-text-design.md) governs ownership, live reads, model slots and editing. It retires the old `$edit` facet and draft commit lifecycle. The edit material in sections 3.3–3.5 and 8–11, and the corresponding rulings, laws and tests, remains historical. The December 23 amendment below adds project sources, project conditions and batched iteration. The query layer owns batching and the four structural operations. It uses the existing synchronous root editor after the TextRef switch.

## 1. Summary

```ts
const ids = root.$query(rs.kinds.Identifier)
const xs = ids.where('x')
const first = xs.find()
const n = xs.count()
const hasGetter = ids.where(/^get/).some()

const definitions = moduleRoot.$query(py.kinds.FunctionDefinition)
const names = definitions.where(f => f.name.match(/^test_/)).map(f => f.name())

const parameter = fn.$query().parameters.filter(isTyped).find(hasDefault)
```

A direct accessor returns its value. A view describes a selection. Building `xs` records a plan without walking the root. Each terminal runs a fresh traversal. The first asks for at most one occurrence and the count asks for one number. The `map` callback reads only matching definitions. It and the parameter callbacks run in JavaScript.

The same search on the existing lazy surface is `root.$query().$descendants.ofType(rs.kinds.Identifier).filter(id => id.$text() === 'x')`. It needs no intermediate array, but the callback still reads every candidate it reaches.

## 2. Goals and non-goals

Keep direct accessors, the no-argument facet and existing view chains. Share one vocabulary across slot views, direct children and descendants. Apply declarative selection at the data source and return only the result the consumer needs. Preserve the occurrence chosen by traversal, including its placement in a project.

A node walk stays under one receiver. A project walk spans its admitted contributions. Both use the same query operations. The [project](2026-12-22-project-context-design.md) supplies semantic facts to the evaluator and coordinates publication across owners. A structural query requires no resolver or stored parent links.

## 3. Slot facets

### 3.1 `x.slot()` materializes

`fn.parameters()` returns the slot's items as an array; `fn.name()` returns the node or `undefined`. Nothing changes here.

### 3.2 The query facet

| Form | Selection |
| --- | --- |
| `node.$query()` | Lazy descendants with the existing named slot views, `$children` and `$descendants` |
| `node.$query(K)` | Exactly `node.$query().$descendants.ofType(K)`, including narrowing |
| `engine.query(node)` and `engine.query(node, K)` | The same operations through the owning engine, also valid for live leaves |
| `project.$query()` | All admitted roots and their occurrences, in contribution and tree order |
| `project.$query(K)` | Exactly `project.$query().ofType(K)` with the same narrowing |

Accept exactly the kind arguments `ofType` accepts, including a grammar kind, a portable path or a portable namespace. Keep an omitted argument distinct from an invalid one. An unsupported portable path yields the same empty view as `ofType`. No new per-kind methods are necessary.

Expose the forwarding method on live structured reads. A leaf has no node method. Its engine facet has empty walks and the typed shorthand returns an empty view. Check the owning read at entry and on consumption. A draft, a structural copy, a changed `$with` result or a project addition without a live read cannot acquire this capability through the engine. Creation history and byte backing do not determine capability.

Construct the facet only on demand. Keep the shared Proxy handler, reject writes and unknown string keys, and let unclaimed symbols and an unclaimed `then` read as `undefined`. Only slots shared by every arm of a union are visible. A slot view is never callable. A singleton yields zero or one item, including a list node when that is its model value. Preserve the existing items of `x.slot()`, normalized to a sequence, including primitive values. The existing closure measurements are recorded with the [original probes](#17-tools).

A bare `node.$query().where(…)` filters the same sequence as `node.$query().$descendants.where(…)`. Iteration supplies `Symbol.iterator`. Keep existing slot names on a collision with a view verb. Use the explicit `$descendants` view for that verb on such a facet. Generate the type and runtime key resolution together. A project has no synthetic parent, slots or extra `nodes` layer.

#### The project as a source

```ts
const classes = project.$query(ts.kinds.ClassDeclaration)
  .where(p => p.name.eq('Model'))
const declarations = project.$query().where(p => p.isDeclaration('Model'))
const uses = project.$query().where(p => p.isReferenceTo(model))
const inside = uses.where(p => p.inSubtree(root))
```

Here `model` is the chosen declaration and `root` is an admitted subtree. The first search asks for one syntactic shape. The second asks which occurrences declare the name, including forms known only after binding. Continue to use the normal recorder's `eq` and combinators. A JavaScript `===` in a recorder returns a boolean.

- Project sources traverse each admitted placement once, including roots, copied syntax and later symbolic references. They never follow an import or reference edge as a child. Narrowing to a concrete kind excludes unspelled references. A hit keeps just the capabilities of that occurrence. A copied root can be a project hit without gaining a live input read.
- On project views, including navigation and queries on live project subtrees, `where` adds `isDeclaration()`, `isDeclaration(name, options?)`, `isDeclarationFor(node)`, `isReference()`, `isReferenceTo(node)`, `isResolved()`, `isUnresolved()`, `inSubtree(root)` and `isFreeIn(root)`. The [resolver table](2026-12-10-portable-resolver-design.md#what-a-caller-asks) fixes their truth conditions. They compose with existing predicates. Hits are nodes carrying applicable [project data](2026-12-22-project-phase1-calls.md#what-an-answer-holds), with no usage wrapper.
- Require project context at recording and execution. Additional predicates require a [registered feature](2026-09-13-bindings-and-vocabulary-design.md#semantic-predicates) implemented by this grammar. Refuse a missing capability even on an empty selection. A plain engine query retains its syntactic surface and cost.
- `ofType`, `where`, `slice` and `filter` preserve the identity and context of surviving occurrences. `map` and `flatMap` project values. A projection has no guaranteed project context or editable route. It cannot manufacture either by returning a lookalike. A real node returned by a callback retains its own capabilities.

### 3.3 `$with` replaces a slot's whole value

`fn.$with.name(newName)` and `fn.$with.parameters(p1, p2)` build a new parent with that value, as today. Like the readers, `$with` is a member of the node's literal, and this design does not change it.

### 3.4 `$edit` transforms a slot

**Retired** (the user, 2026-12-20, adopting the [TextRef design](2026-12-16-textref-rendered-text-design.md#list-operations-on-drafts)): there is no `$edit` namespace. A list is edited as an ordinary array on the draft of `$with(callback)`, which returns an independent result, or `$update(callback)`, which commits to the live tree. An optional slot is cleared by assigning `undefined` on the draft.

```ts
$edit: handle && (() => handle.current.edit(node))
```

`$edit` is a closure in the literal, guarded by the engine handle as `$query` is, and the engine makes the edit facet when it is called. A node with no engine has neither member. Which nodes carry `$edit`, parsed nodes only or drafts too, is open. The edit facet comes after the query facet. `fn.$edit().parameters.insert(1, p)` returns a new parent with the slot's items transformed (§8). There is no `$edit().slot(value)` synonym for `$with`.

### 3.5 Superseded: slot views as getters on a per-kind class

The rulings in §12 supersede this design, and its measurements stay here as the record. It made `x.slot` a callable view on the node itself: calling it materialized (`fn.parameters()`), and its verbs (§4) built and ran a plan over the slot's items.

Nodes were to be instances of a class per kind. `x.slot` was a getter on the class prototype. On the slot's first read it made the view as one closure over the node and the slot, and kept it in a private field the class declares. The table below measures that against today's method in the literal and the alternatives (`cached-view`: 200,000 nodes with three repeated slots, one shape per process; Node 26, Apple silicon):

| Shape | Build | Heap per node | First `x.slot` | Held per viewed slot | `x.slot()` | Allocated per `x.slot()` |
|---|---|---|---|---|---|---|
| today: a method per slot in the literal | 17–36 ns | 464 B | — | — | 8 ns | 0 B |
| `__proto__` in the literal, a new view per read: closures for the items and the plan, an own property, `setPrototypeOf` | 74–77 ns | 272 B | — | — | 229–250 ns | 616 B |
| `__proto__` in the literal, a new view per read, one closure | 74–77 ns | 272 B | — | — | 55 ns | 96 B |
| `__proto__` in the literal, the view kept in a declared field | 73–79 ns | 296 B | 64–74 ns | 104 B | 8–9 ns | 0 B |
| **a class per kind, the view kept in a private field** | **13–15 ns** | **296 B** | **66 ns** | **104 B** | **9–10 ns** | **0 B** |
| a class per kind, a bound view kept | 14 ns | 296 B | 66 ns | 48 B | 22 ns | 32 B |

Every shape keeps 1,000 of 1,000 nodes in fast mode. A node whose views were made shares its map with a node never read.

- **A getter in the node's literal puts every node in dictionary mode** (`slot-accessor`). V8 gives each literal evaluation its own accessor pair, so no two nodes share a shape: 0 of 1,000 nodes stay fast, and a node takes 936 B. Exactly this getter (`$trivia`) was removed from every node to make nodes fast, so a getter in the literal is excluded, for the views and for `$edit` alike. That still holds (§3.2).
- **Filling a declared field keeps the shape.** That is why a kept view costs nothing after the first read. A private field costs the same as a symbol-keyed one, and no key listing, spread or `Object.assign` sees it.
- **A class constructor builds a node in 13–15 ns.** `__proto__` in a literal costs 73–79 ns, and 76–233 ns at a polymorphic site with computed symbol keys. The class also drops today's per-node member closures: 296 B per node against 464 B.
- **One closure is the cheapest callable to call.** A bound function inherits its target's prototype, so it needs no `setPrototypeOf`, and it holds 48 B instead of 104 B. But V8 does not inline a call through it, so `x.slot()` costs 22 ns and allocates 32 B per call.

**Superseded decision:** the views and `$edit` were getters on the prototype of the node's class. Each view was one closure, made on the slot's first read and kept in a private field the class declares. After that first read (66 ns, 104 B held), `x.slot()` cost 9–10 ns, where today's method costs 8 ns. A kind declared one field per slot, at 8 B per slot per node. A kind with many slots could instead declare one field holding a record of its views: 8 B per node, but 26 ns per `x.slot()`.

The prototype's methods reached the node's tree through the tree token the node already holds (the private symbol `holdParsedTree` stamps), not through a closure.

## 4. The view verbs

| Form | Contract |
| --- | --- |
| `ofType(K)`, `where(condition)` | Narrow by kind, then preserve the current element type when filtering. Either may be chained. |
| `slice(start, end)` | Lazy window over the sequence at this point in the chain. |
| `filter`, `map`, `flatMap` | Ordinary JavaScript callbacks, including type guards. |
| `find()`, `at(i)` | One element or `undefined`. `find()` means the first. |
| `some()`, `count()` | Whether any item remains, or how many remain. Both take account of all preceding steps. |
| `find(fn)`, `findIndex`, `some(fn)`, `every`, `includes`, `reduce` | Existing terminal semantics, with callbacks in JavaScript. |
| `forEach(fn)` | Synchronous terminal returning `void`. Visit in result order and batch node writes until successful completion. |
| Iteration | Pull results as needed. Spread explicitly materializes the view. |

`at` and `slice` use Array bounds, including negative indices, fractional values, `NaN` and infinities. An absent slot source has zero items. A declared boolean accessor that returns `false` yields one value on its view. Its recorder counts zero keyword occurrences. To read a field from the survivors use `map`, as in the example above. A separate projection operator would need a measured case where these reads are too costly.

`includes(node)` compares occurrences under the existing node equality rules. Two occurrences with equal text can be distinct. There is no eager `length`, `first` or `toArray` alias.

### Edits at an occurrence

The [saved route](2026-12-16-textref-rendered-text-design.md#routes-on-borrowed-views) identifies the same occurrence through manual navigation, a forwarded accessor, iteration or a query. The query layer uses that route to translate structural operations into writes on the owning draft. All five methods return `void`. The existing [TextRef editor](2026-12-16-textref-rendered-text-design.md#owner-edits) still commits a successful standalone `$update` before it returns.

Let `d` be the draft of the actual holder, `slot` the destination property, `xs = d.slot` for a list and `i` the original item index. Each structural operation makes the corresponding draft write.

| Operation | Singleton | List item |
| --- | --- | --- |
| `$replaceWith(v)` | `d.slot = v` | `xs[i] = v` |
| `$remove()` | `d.slot = undefined` for an optional slot. Reject a required slot. | `xs.splice(i, 1)` |
| `$insertBefore(...vs)` | Reject | `xs.splice(i, 0, ...vs)` |
| `$insertAfter(...vs)` | Reject | `xs.splice(i + 1, 0, ...vs)` |

The destination write determines accepted inputs, coercion, wrappers, comments and [first placement](2026-12-16-textref-rendered-text-design.md#first-placement). An empty insertion at a valid site stages nothing. Check list minima on the final list. Express restrictions statically where possible. Follow the saved route through hidden holders. Generated code switches on the concrete holder kind and then slot to issue the write directly. Reject missing, stale, ambiguous or incompatible edges.

A root has no incoming edge. Use `$update(fn)` to edit its contents or those of any routed occurrence. An item of a standalone root list still lacks a route. Use `list.$update(d => d.splice(i, 1))` on that list. A standalone structural operation uses one ordinary update on its owner. For project syntax, the project controls publication.

### Batched iteration

```ts
// In f(a, b, c) and g(d, e), suppose the hits are the argument nodes b and d.
hits.forEach(arg => arg.$remove())
// The two calls now read f(a, c) and g(e).
```

**Run the callbacks now.** Query `forEach` opens a synchronous scope for its source owner or project. Visit the normal selection once in result order with the usual indices. Pull pages lazily from the original tree. No deletion shifts a later match, no insertion adds a match, and changing a spelling cannot change this traversal. A walk that calls no edit method creates no draft or candidate.

```ts
// Input contains exactly two identifiers spelled x.
const seen: [number, string][] = []
let next = 0
root.$query(ts.kinds.Identifier).where('x').forEach(id => {
  id.$update(d => { d.text = 'x' + ++next })
  seen.push([next, id.$text()])
})
// seen holds [[1, 'x'], [2, 'x']]. The edited tree contains x1 and x2.
```

**Intercept the operation.** Inside that scope, `id.$update(fn)` dispatches to the query layer. Validate the original token and route, then call `fn(draft, build)` immediately and exactly once on an isolated draft of that occurrence. Capture its changes and input identities by value. Expire the draft, children and builders when `fn` exits. Retain no user callback, draft proxy or scoped builder for later execution. Generated methods can consult the active owner scope at call time. This covers aliases and manually navigated nodes without requiring a JavaScript `Proxy` per hit. An escaped node cannot keep the scope alive. Outside it, ordinary dispatch resumes.

Ordinary reads, nested queries and project lookups see the original input. Only a draft sees its own overrides. Intercept the four structural operations in the same scope and record their original incoming edges. Nested iterations on the same owner or project join the outer scope. Reentrant writes from an active draft callback still fail. Independent owners and external JavaScript effects are outside rollback.

**Compose by occurrence.** Combine the final changes from each independent draft or structural call. Within one draft, assignments and array methods have ordinary JavaScript semantics. Group by original holder, slot and item, never by match index. Apply nested edits inside out. Carry a retained or moved child's edits with it, copy them independently on duplication and drop them with a removed child. A new occurrence at the same index inherits nothing.

Disjoint writes combine. On the same field or original item, coalesce repeated clears, removals and identical assignments. Compare normalized scalar values with `Object.is`. For node replacements require the same original occurrence or construction and the same effective edits, including trivia. Two separately built nodes with equal spelling remain distinct. Reject different assignments and removal paired with replacement. Two insertions always create two placements, even with the same input.

**Merge draft lists by item.** Each callback below sees the original statements. With matches `f` and `g`, the result appends `testFor(f)` followed by `testFor(g)`.

```ts
fns.forEach(fn => root.$update(d => { d.statements.push(testFor(fn)) }))
```

- Capture changes to each real draft list by original item. The selection itself has no shared list or draft array. Track retained items by identity, even through `d.slot = xs.filter(keep)` or removal and reinsertion. Within each changed run, pair deleted originals with new values in order, as in `xs.splice(i, 1, v)`. Record leftover deletions as removals and leftover values as insertions at the gap.
- Keep the requested side for structural calls. For a draft insertion in a gap, anchor it before the next original item or at the tail if there is none. Fold edits to inserted values into that draft's final block.
- Keep explicit head and tail anchors for `unshift` and `push`, even on an empty list. Emit the head block first. For each original item in order, emit insertions before it, the item or its replacement if present, then insertions after it. Emit the tail last. Preserve each draft's final order and combine blocks at the same anchor and side in call order. Removing an anchor keeps both sides.
- If one draft changes the relative order of surviving original items, use its final sequence. Reject any other draft or structural call that inserts, removes, replaces or reorders items in that list. Edits inside retained items still follow them. Validate the composed order and cardinality once.

**Apply once.** Finish the walk, revalidate the owner and surviving inputs, and apply the composed changes in one ordinary `root.$update` for a changed, non-project tree. The internal root callback applies data only. It never replays user code or invokes another live update. TextRef performs its existing validation, token swap and release before that call returns. There is no change to its commit protocol. For a project, pass the edits to the [project transaction](2026-12-22-project-context-design.md#edits-staged-changes-and-saving) for private application and atomic publication across contributions. An explicit enclosing transaction owns the final decision.

Ignore synchronous callback results. Reject async and generator callbacks and thenable results. A throw, refused edit or failed validation aborts the batch, including a failed nested operation caught by the caller. Clean up the scope on every exit. If the batch fails or records no writes, skip publication. Prior views, reads and suspended walks stay usable unless independently released or disposed.

**Ordinary iteration.** Iterators, spread arrays and other query terminals do not open this scope. For a query `ids` outside a batch, `for (const id of ids) id.$update(edit)` commits the first change immediately. On the next pull, check the input token before yielding even a buffered hit. If a commit invalidated the walk, the first change stands and the next pull throws this exact message.

> Query input changed during iteration. Use query.forEach(...) to batch edits or project.transaction(...) for project edits.

## 5. Traversal and execution

### 5.1 Historical read costs

The original prototype read a child one native call at a time, using `readUntypedNode`, JSON, `holdParsedTree` and `wrapNode`. These are historical release measurements in microseconds per named node, median of five runs. Remeasure against the current storage before drawing performance conclusions.

| File | Named nodes | Native | `JSON.parse` | `holdParsedTree` | `wrapNode` | Total | JavaScript share |
|---|---|---|---|---|---|---|---|
| python `json/decoder.py` | 2,481 | 4.59 | 1.03 | 0.49 | 2.71 | 8.82 | 48% |
| python `argparse.py` | 17,509 | 5.41 | 1.02 | 0.50 | 3.37 | 10.30 | 47% |
| typescript `common/src/engine.ts` | 1,873 | 5.37 | 1.26 | 0.35 | 2.69 | 9.67 | 44% |
| typescript `emitters/wrap.ts` | 9,761 | 6.44 | 1.23 | 0.38 | 1.80 | 9.85 | 35% |
| rust `sittir-core/src/render.rs` | 1,382 | 5.36 | 1.29 | 0.44 | 3.27 | 10.36 | 48% |
| rust `read_untyped_node.rs` | 4,566 | 10.06 | 1.23 | 0.36 | 3.23 | 14.88 | 32% |

One deep read of the same trees costs 3.5–8.7 µs per node natively, so a call's fixed cost beyond the node it carries is 1.0–1.3 µs. A node read is about half native and half JavaScript, and the native half is the read itself (slots, trivia, serialization), not the call. A traversal that hydrates every node pays the whole row per node; one that hydrates only what it keeps pays it per result.

### 5.2 Sources

- `$query().slot` follows one accessor in its model order. Read a scalar slot without manufacturing a node.
- `$query().$children` visits direct structural children. The view stores no child array.
- `$query().$descendants` visits all structural descendants in depth-first pre-order. `$query(K)` filters that sequence. Both exclude the receiver and descend through nonmatching parents.
- `project.$query()` is the ordered concatenation of each contribution's root and structural walk. Apply filters, windows and terminal demand across that single sequence.

Follow the [model slot walk](2026-12-16-textref-rendered-text-design.md#model-slots-after-hydration), in generated traversal order and list order. Slot numbers identify fields independently of this order. Apply the named-child and trivia filters. A scalar with no kind contributes no structural child. An alias or hidden holder cannot produce an extra visible occurrence. The walk never follows a reference to another node.

Keep `$descendants` for an unfiltered walk, mixed-kind processing and existing calls. Keep `$children` for depth one. The prefix avoids collisions with model slots such as JSX `children`. No additional `$descendants` is needed in a typed search.

### 5.3 The plan

The [evaluator](2026-10-08-one-query-evaluator.md) consumes the longest declarative prefix on each source. This includes generated portable refinements, predicates, ordered slices and compatible terminals. A `where` callback records a condition for each applicable kind. It never tests individual candidates in JavaScript during native selection.

The first opaque callback starts a JavaScript suffix. Every later step stays in order. In `view.filter((_, i) => i === 1).ofType(K)` the callback sees the original indices. In `view.slice(0, 1).where('x')` only the original first item may pass. In `view.where('x').slice(0, 1)` the first match anywhere may pass. The two plans are different even without a callback.

Each native call owns a temporary cursor. The next batch resumes after the last hit using the returned route and any window counters. An iterator holds the continuation as data in JavaScript. Native code holds no walk open between calls. Every occurrence has its own physical route relative to the receiver. These routes come from traversed slots, independently of the point at which a batch ends. See the [live read rules](2026-12-16-textref-rendered-text-design.md#owner-edits).

### 5.4 Batch size

The following historical measurements motivate the streaming defaults. Aggregates and single-result terminals have their own bounded output. `batch-walk` used Python `argparse.py` (17,509 named nodes). The sparse kind has 112 nodes. The early kind first matches at node 25 and the late one at node 14,960.

| Limit | Calls, all nodes | Native µs per stub | Parse µs per stub | Native µs per match, sparse kind | First batch, early kind | First batch, late kind |
|---|---|---|---|---|---|---|
| 1 | 17,510 | 5.22 | 0.73 | 15.68 | 2.7 µs | 916 µs |
| 4 | 4,378 | 1.50 | 0.38 | 11.43 | 27 µs | 926 µs |
| 16 | 1,095 | 0.55 | 0.31 | 10.48 | 147 µs | 1,100 µs |
| 64 | 274 | 0.31 | 0.29 | 10.06 | 995 µs | 1,106 µs |
| 256 | 69 | 0.23 | 0.28 | 10.00 | 1,126 µs | 1,108 µs |
| unbounded | 1 | 0.21 | 0.27 | 9.80 | 1,108 µs | 1,089 µs |

Two more inputs give the same curve. python `json/decoder.py` (2,481 nodes): 3.18 µs per stub at a limit of 1, 0.28 at 64 and 0.22 at 256. typescript `emitters/wrap.ts` (9,761 nodes): 7.41, 0.40 and 0.30. A call costs more in the deeper typescript tree because each batch re-seeks its resume path from the walk's root.

- **A stub costs about 0.5–0.6 µs in a large batch** (0.2–0.3 native, 0.3 parse), against 9–15 µs for a node read. The native walk costs 0.06–0.09 µs per node visited: a kind filter over all of `argparse.py` costs 1.1 ms natively, while hydrating every node to filter in JavaScript costs about 180 ms.
- **A fixed large batch hurts the first result.** With the limit at 64 or more, a `find` for an early match walks the rest of the tree to fill the batch (1.0–1.1 ms). A limit of 1 returns it in 2.7 µs.
- **Batch limits.** Start at 1, then grow fourfold through 4, 16, 64, 256 and beyond to 65,536 as on the [TextRef branch](https://github.com/refactory-lang/sittir/issues/1215#issuecomment-7979330810). This supersedes the October cap of 256. Relisting the children along a resume path is expensive on a wide list. Larger batches reduce the number of resumes. The cap still matters on very large inputs. Do not hydrate any stub until consumed.

A late first match costs the walk to reach it, whatever the limit (0.9–1.1 ms here). That is the walk, not batching.

## 6. Deferred traversal

`$ancestors`, `within`, `containing`, siblings and a typed parent are deferred until native parent links are designed (§5.2).

## 7. `where`

### 7.1 Whole text and slot predicates

```ts
const ids = root.$query(rs.kinds.Identifier)
ids.where('x')                            // equivalent to the next line
ids.where(p => p.$text.eq('x'))
ids.where(/^get/)                         // equivalent to the next line
ids.where(p => p.$text.match(/^get/))

moduleRoot.$query(py.kinds.FunctionDefinition)
    .where(f => f.name.match(/^_/).and(f.name.match(/^__/).not()))
```

`where('x')` tests exactly `node.$text() === 'x'`. A pattern tests the same complete text. The recorder's `$text` is a subject, so write `p.$text.eq('x')` and `p.$text.match(/^get/)` without calling `$text()`. The prefix leaves a real slot named `match` available, as in Rust match arms.

Only node kinds exposing `$text()` accept these tests. Every member of a union must qualify. Narrow a mixed view first. A kind with token parts requires explicit slot selection, even with just one part. Reject either shorthand or an explicit `$text` test on it in types and at runtime. Name the offending kind and the available parts in the diagnostic.

| Kind | Spelling | Explicit part test |
| --- | --- | --- |
| TypeScript private name | `#p` | `where(n => n.content.eq('p'))` |
| Rust lifetime | `'a` | `where(n => n.name.eq('a'))` |

Neither `where('p')` nor `where('#p')` is valid on the private name above. A slot test such as `p.name.eq('x')` uses the selected slot's text contract. No comparison strips delimiters, decodes a literal, folds case or normalizes Unicode. A boolean keyword slot takes `eq(true)` or `eq(false)` and has no `match`. Numbers and booleans are invalid as standalone `where` operands. Patterns allow no flags or `u`, with ECMAScript Unicode semantics in either case, and hold no look-around, back-references or inline flags ([evaluation contract](2026-10-08-one-query-evaluator.md#4-what-changes-in-meaning)). Keep `p.is` and `p.slot.is` flag tests, including their context restrictions. Expose only shared slots, flags and compatible operations over a union.

### 7.2 Nested conditions

These examples assume the stated model shapes. A parameter item here has a `name`, the members form a repeated slot and the argument at an index can be tested by spelling.

```ts
functions.where(f => f.parameters.some(p => p.name.eq('x')))
classes.where(c => c.members.count().gt(3))
calls.where(c => c.arguments.at(0).eq('x'))
```

- A slot's text `eq`, `match` or kind test succeeds when **some** admitted item passes. Boolean `eq` checks keyword presence on an available slot. An available, unset keyword satisfies `eq(false)`. An unavailable slot satisfies neither boolean test. `slot.some(p => A(p).and(B(p)))` requires both conditions on one child. Two separate existential tests may use different children. `not` negates the complete condition. A negated existential means no match.
- `slot.some()` tests for a hit. `slot.at(i)` restricts the subject to that item in slot order, using the same indexing as a view. An out-of-range selection has no hit. `slot.count()` counts admitted items and supports `eq`, `lt`, `lte`, `gt` and `gte` on nonnegative safe integers. It records a condition operand. A view's `count()` is a terminal.
- An available empty list and an absent optional value each give zero hits. An empty string gives one. An unavailable slot cannot satisfy a count comparison, including zero. Preserve the distinction between unavailable data, an empty subject and a malformed plan as specified in the [evaluation contract](2026-10-08-one-query-evaluator.md).
- Use the element type of the selected slot for the nested recorder. A condition on a slot the item type lacks fails at recording. Generated conditions share the `first`, `last`, `only` and `rest` anchors. The last of these selects every item after the first.

### 7.3 Recording and JavaScript

A recorder callback must return a branded condition assembled with the supported operations, including `and`, `or` and `not`. Refuse unknown slots, invalid kinds or flags, arbitrary calls on a recorder, assignment and plain boolean results. JavaScript operators cannot be overloaded to return plan nodes. In particular `p => p == 'c'` produces a boolean under ordinary evaluation. Write `where('c')` for a text-bearing kind. A captured string `needle` can be passed directly as `where(needle)` or used in `where(p => p.$text.eq(needle))`. The recorded operand belongs to that call. Use `filter` for an arbitrary predicate.

Use `.and()`, `.or()` and `.not()` for composition. A condition object is truthy. In `p => p.name.eq('x') && p.name.eq('y')` JavaScript can discard the first condition and return a valid second one. A returned brand cannot diagnose this. Logical operators and ternaries on recorder conditions are unsupported. A static check can flag them.

**Optional syntax experiment.** For a source-backed function, `Function.prototype.toString.call(fn)` can supply the JavaScript text for a parser. A literal comparison is recognizable. Two closures with the identical source `p => p == needle` can hold different values. A bound function can expose only a native placeholder, and the original TypeScript may have been transformed. Do not inspect function source in the standard API, evaluate strings or guess captured values. If concise operator syntax warrants a separate experiment, lower a restricted expression at the call site before type checking, with the actual lexical operands. Require a node with `$text()`, a string operand, a defined capture time and explicit diagnostics for unsupported syntax. Keep the runtime API independent of a transform.

### 7.4 Historical measurements

`where-cost`, python `argparse.py`: the native walk with the plan, hydrating the matches, against what a `filter` does today (kind filter natively, every candidate hydrated and its slot read through the accessor, the condition tested in JavaScript). Median of 5 runs:

| Kind and condition | Candidates | Matches | Native plan | JavaScript filter |
|---|---|---|---|---|
| definition: `name eq format_help` | 144 | 3 | 1.3 ms | 3.8 ms |
| definition: `name match ^_` | 144 | 107 | 2.5 ms | 3.8 ms |
| definition: `name match ^_ and not ^__` | 144 | 68 | 2.2 ms | 4.0 ms |
| definition: `name eq add_argument or returnType .` | 144 | 2 | 1.2 ms | 3.7 ms |
| call: `function eq isinstance` | 657 | 9 | 1.3 ms | 12.8 ms |
| call: `function match ^self\.` | 657 | 155 | 2.6 ms | 12.7 ms |

Both columns include the same 1.1 ms walk. The JavaScript filter adds about 18 µs per candidate (the candidate read and the slot read). The native plan adds a read only per match, so the saving grows with the candidates a condition rejects: a factor of 10 on calls.

Through the implemented API, on the same file, the native plan takes 1.5–3.0 ms against 4.0–14.9 ms for the equivalent JavaScript `filter`.

## 8. `$edit`

**Retired** (the user, 2026-12-20, adopting the [TextRef design](2026-12-16-textref-rendered-text-design.md#list-operations-on-drafts)): there is no `$edit` namespace. A list is edited as an ordinary array on the draft of `$with(callback)`, which returns an independent result, or `$update(callback)`, which commits to the live tree. An optional slot is cleared by assigning `undefined` on the draft.

### 8.1 Surface, by cardinality

- **Required singleton:** `$with` only. No edit-facet member duplicates replacement.
- **Optional singleton:** `$edit().slot.remove()`.
- **Repeated:** `add(...items)` (append), `insert(index, ...items)`, `removeAt(index)`, `replaceAt(index, item)` and `move(from, to)`.

Operations are generated from the same finalized slot model as the accessors and `$with`, never from a second registry. An index refers to the slot's items as `x.slot()` returns them.

- **`$edit().slot` reaches through a hoisted list kind.** Where the slot holds a list node, the operations edit the list's items, and the list node and its owner are both rebuilt.
- **Below a list's minimum, an edit is refused at run time.** It throws from the one edit function in common every facet calls: `removeAt` on the only item of a non-empty list, for instance. The static types do not carry list lengths.
- **Removal by value is deferred.** `remove(value)` and `replace(value, …)` need value equality, which is not settled; `removeAt` and `replaceAt` target the occurrence by position.
- **Boundary semantics are open.** Negative and out-of-range indices, `remove()` on an absent optional, and whether `move(from, to)` reads `to` before or after removing `from` are not decided. They are settled with the edit facet, which is not in v1.

### 8.2 Where `$edit` lives

`$edit` is a closure in the node's literal, `$edit: handle && (() => handle.current.edit(node))`, guarded by the engine handle as `$query` is (§3.2), and the engine makes the edit facet when it is called. Which nodes carry it is open (§3.4). The logic of every operation is one function in common, and each facet only names the slot.

### 8.3 Results are drafts

On a parsed node, a `$with` or edit result is a draft in the sense of the edit lifecycle. It keeps its tree association, sends no stale span, and leaves its unchanged children as coordinates.

- `$commit()` commits one draft through tree-sitter and returns the node the commit produced, a coordinate of the new tree version, found and verified rather than guessed: the changed ranges lie within the edit, and a node of the rendered kind spans the new range. When the check fails, the commit fails with a diagnostic and leaves the tree at the old version. The rest of the commit's contract belongs to the edit lifecycle (#437).
- `engine.commit(...drafts)` commits several drafts of one tree in one version, and returns the committed nodes.
- `engine.edit(path, fn)` is removed. It bundled parsing, a callback over the whole root, the commit and the write; drafts, `commit` and `save` cover those steps at node grain, and the name `edit` goes to the node's facet.
- `engine.create(path, build => root)` and `engine.write(path, node)` stay as the file verbs.
- `Project.commit()` is renamed `Project.save()`, which writes committed files to disk.

Every result is immutable: `a.$edit().items.add(x)` leaves `a` unchanged and shares `a`'s unchanged substructure.

### 8.4 Aliasing

A held edit facet or view is bound to the node it was read from and never rebases:

```ts
const e = fn.$edit();
const fn2 = e.parameters.add(p); // from fn
const fn3 = e.parameters.add(q); // also from fn
```

## 9. Gaps and trivia after an edit

An edit changes structure, never byte ranges. An item a rebuilt list keeps unchanged is written as its source bytes, and every gap of the list renders from the options, as a built list's gap does: the seat of the kind before it. The rest of what decides a gap is the list's separator and what its items hold, which goes with its item as a built node's `$trivia` does:

- **The blank-line fact of the item before the gap.** An item followed by a blank line in the source holds that fact, and the gap after the item takes the larger of it and the seat (parsed-comments spec, The blank-line fact). A list's last item writes no gap after it.
- **The separator.** The list's separator is the one most of the source list's separator gaps hold, a tie going to the options' arm, and the slot stores it only where it differs from that arm. A list whose grammar gives it one separator stores none. An item owns no separator, as a built list's item owns none (the user, 2026-11-21): every gap between items writes the list's, so among members separated by `;`, `a: string,` renders `a: string;` once its list is rebuilt. A separator after the last item is the list's trailing flank, not the item's: `[1, 2, 3,]` keeps its trailing comma whichever item ends last.
- **The trivia on an item's sides:** its comments and the line breaks beside them.

Nothing records whether an item kept its source neighbour.

So `insert` gives the inserted item the seat and the list's separator. With options that write `, ` between arguments, `f(a,b,c)` with `x` inserted at 1 renders `f(a, x, b, c)`. An item inserted after a set-apart item lands after its blank line: `x();\n\nfn f() {}` with `#[test]` inserted before `fn f` renders `x();\n\n#[test]\nfn f() {}`. `removeAt(i)` takes the removed item's fact with it, so the item before it rules the joined gap with its own. `move` keeps the moved item's fact: `a\nb\n\nc` rebuilt as a, c, b renders `a\nc\nb`, since b, now last, writes no gap after it. `replaceAt` puts in the built item with what it holds, and the replaced item's facts go with it. A removed item takes the trivia on its sides with it, since every extra has exactly one owner, and the list writes one separator fewer.

## 10. Ownership

There is no engine or project ownership check. A node renders by its tree handle: live trees are held per language, and a tree lives while a node names it (#540). A slot may hold a node parsed by another engine of the same language.

## 11. Beside the shared-arena draft

The arena draft makes a parsed node a view: an object holding its tree and its row, with its kind's accessors and methods on a per-kind prototype (its first open ruling, recommended there). The facets do not depend on that choice: `$query` and `$edit` are closures that forward to the engine, as `$engine` is, so either representation of a node carries them.

Under the arena, a stub becomes a row and a batch becomes a range of rows, so the native walk returns rows rather than JSON stubs. The JavaScript half of a node read (§5.1: `JSON.parse`, `holdParsedTree` and most of the wrap) is the cost the arena removes. The arena replaces `wire_slot` with routes stamped at generation. The `where` evaluator matches parser terms and keeps no slot knowledge, so the native side of `where` does not change. The plan, the batch limits and the `where` surface do not change.

## 12. Rulings

1. **Superseded (§3.5): where the getters live.** Every node was to be an instance of a class per kind, with the slot views and `$edit` as getters on its prototype and each view kept per node in a private field the class declares. Rulings 5, 8 and 12 replace it.
2. **Superseded (§3.5): what `x.slot()` costs.** It was to cost 9–10 ns after the slot's first read (66 ns), against 8 ns for today's method. A facet slot is not callable (ruling 9), and `x.slot()` stays today's method.
3. **Occurrence equality retained, representation superseded.** Follow the live occurrence rule in section 4.
4. **Superseded (§5.3): `where` moves ahead of an opaque `filter`, as `ofType` does.** An opaque callback receives an index, so neither moves past one (ruling 14).

Ruled by the maintainer on 2026-10-03:

5. **The query facet is a closure in the literal (§3.2),** one per node, next to `$engine`. The engine owns the query engine, and the node only forwards to it. There is no class, prototype or getter.
6. **Revised.** A node query requires a live read. A project query requires current admitted occurrences. See section 3.2.
7. **Revised.** Native execution for declarative selection. The JavaScript evaluator also supports portable guards and the ordered suffix after a callback.
8. **The facet is made only when called (§3.2).** `engine.query(node)` returns a Proxy with one shared handler. Slot names are a type surface from the slot hints. Unknown string keys are refused; unclaimed `then` and symbols read `undefined`.
9. **A facet slot is a lazy view, not callable (§3.2).** `node.slot()` gives the same items as `[...node.$query().slot]` (§13). Traversal is `$query().$children` and `$query().$descendants` (§5.2).
10. **Revised.** `where` applies to every compatible node view. The model numbers each slot per kind. Parser fields no longer route predicates.
11. **On a union, the facet has only the slots all members share (§3.2).**
12. **Superseded.** The [TextRef owner edits](2026-12-16-textref-rendered-text-design.md#owner-edits) and batched iteration replace the proposed edit facet and public draft commit.

Ruled during the implementation's review:

13. **Revised.** Section 3.2 retains leaf access through the engine and adds the typed descendant overload.
14. **No declarative step moves past an opaque one (§5.3).** `ofType` and `where` stay behind `filter`, `map` and `flatMap`, whose callbacks receive an index. Declarative steps run natively only while no opaque step precedes them.
15. **`slice` and `at` count bounds as `Array` does (§4):** ToIntegerOrInfinity.

Ruled by the maintainer on 2026-10-13:

16. **Boolean comparisons revised.** Read keyword presence through the model slot. On an unavailable form both `eq(true)` and `eq(false)` fail. The negation `eq(true).not()` still succeeds there.

## 13. Laws

- **Read:** `x.slot()` and `[...x.$query().slot]` have the same items.
- **Structure and lifetime** — A node walk requires a live read. A project can select its own placements. Stored bytes confer neither capability.
- **Replacement:** `node.$with.slot(v).slot()` is `v`, canonicalized.
- **Insertion** — A legal insertion beside a list item uses its physical position and preserves unselected occurrences.
- **Narrowing:** a terminal of a narrowed view never returns a value outside the narrowed type.
- **Batching:** a view yields the same items, in the same order, at every batch limit.
- **Order:** an opaque step's callback sees the elements and indices of the view as written, since no declarative step moves past it.
- **Pushdown:** a native `where` selects exactly the nodes the same condition selects in JavaScript.
- **Lifetime** — A changed `$with` preserves the input's views. A changed commit revokes old borrows and suspended walks on that owner. Staging, failure and no writes preserve them.
- **Validity:** every successful `$with` or edit result satisfies the finalized structural contract of direct construction.
- **Locality:** a slot edit changes that relationship and the syntax it owns, not other occurrences of the same node value.
- **Gaps:** in a rebuilt list, an unchanged item renders its source bytes, and every gap renders from the options and what its items hold (§9), never from the source's whitespace.

## 14. Acceptance tests

1. Existing `x.slot()` calls and `$with` are unchanged.
2. `x.$query().slot.filter(p).find(q)` and `x.$query().$descendants.find(q)` return before hydrating the rest of the source.
3. Type-guard `filter` and `ofType` narrow; `where` keeps the narrowed type.
4. Slot views and traversal views share the applicable verbs. Text shorthand requires a kind exposing `$text()`.
5. `$descendants.ofType(k)` hydrates only nodes of kind `k`. Verify growth through and beyond 256 and identical results at forced small limits.
6. A yielded node has the same kind, physical occurrence and project placement as direct navigation, across every batch boundary.
7. The recorder refuses unknown members, calls on slots, a plain boolean and flags other than `u`. `filter` refuses a condition.
8. A native `where` and its JavaScript oracle select the same nodes across the three grammars.
9. Remove an optional value, refuse removal of a required one and reject a final list below its minimum.
10. Select nonadjacent siblings and items of two parents. Remove and insert by occurrence. Check original reads through the last callback, stable indices, no visit to inserted items and one publication.
11. Verify forwarded list items edit their actual slots. A late throw, conflict or thenable leaves all original views usable.
12. Add, insert, remove and move render each gap by §9: the seat, with the blank-line fact of the item before it and the list's separator, wherever its items came from.
13. Test read revocation, no-write preservation, disposal and address reuse under both storage paths.
14. Both `$query` overloads use the existing forwarding closure on a structured live node. Measure the four structural methods separately on reads and builds.
15. An added copy without a read cannot gain query rights from its donor.
16. A draft or a value without a live read cannot start a node query. An escaped child cannot keep a released root's query alive.
17. Refuse unknown strings and writes. Supply the iterator, leave unclaimed symbols and `then` undefined and preserve shared slot names even on a verb collision.
18. A parsed leaf has no `$query`, in its type and at run time, and `engine.query(leaf)` returns an empty facet.
19. `view.filter((_, i) => i === 1).ofType(K)` tests the second element of the view as written, and `slice` and `at` match `Array` on fractional, `NaN` and negative bounds.
20. On a boolean slot, `eq(true)` selects present keywords and `eq(false)` selects available, unset keywords. Neither selects an unavailable slot. Verify both implementations. A `match` on the slot fails to type.
21. Compare typed and explicit traversal, shorthand and recorded text conditions, same-child conjunctions and ordered window results with the [implementation fixtures](../plans/2026-12-22-native-queries.md).
22. Compare the [Phase 1 cases](2026-12-22-project-phase1-calls.md) with the native answers. Include the root of an admitted copy, subtree self, shared roles, empty sources and unsupported features.
23. Check read-only, nested and failing iteration and a two-root transaction. Verify plain Array iteration and a naked iterator still obey immediate invalidation.
24. In the two-identifier example, check the counter immediately after each call. Assert an escaped draft is already expired, both ordinary reads still see `x` and exactly one root update publishes `x1` and `x2`. Repeat with a second callback that throws and verify that neither spelling changes.
25. Merge appends, prepends and splices from separate drafts on one list, including an empty one. Check duplicate removals, equal and unequal assignments, removal versus replacement and a reorder with a second structural edit.
26. Check each structural operation against the corresponding holder draft write. In a two-hit `for…of`, check the exact invalidation message and the surviving first edit with both buffered and paged results.

## 15. Implementation direction

Derive recorder and result types, the runtime rows and the native slot numbers from one model. Preserve the original receiver's route and read token. Implement the [evaluation contract](2026-10-08-one-query-evaluator.md) in the [native query plan](../plans/2026-12-22-native-queries.md). Superseded editing examples confer no new implementation work.

## 16. Deferred

- `$ancestors`, siblings, a typed parent, `within` and `containing`.
- Value-based removal and replacement, and arbitrary graph traversal.

## 17. Tools

The probes live in `scratchpad/node-query/` in the main checkout. Its README says how to run each and which inputs and commits produced the numbers above.

| Probe | Measures |
|---|---|
| `read-cost.mts` | where a node read's time goes: native call, `JSON.parse`, `holdParsedTree`, `wrapNode` (§5.1) |
| `batch-walk.mts` | the native walk's cost per stub and first-batch latency for each batch limit, and that stubs hydrate correctly (§5.4) |
| `slot-accessor.mts` | build, read, call, heap, allocation and V8 fast mode of a getter in the literal and of views made per read (§3.5, superseded) |
| `cached-view.mts` | a view kept per node in a declared field against one made per read, by callable (closure, bound function) and by how the prototype is given (`__proto__` in the literal, a class per kind): build, reads, calls, heap, allocation, fast mode and map sharing (§3.5, superseded) |
| `list-owner-shape.mts` | whether list owners stay in fast mode by how `length` and their indices are defined, and the cost of a parsed list's first read (#611, #612) |
| `list-index.mts` | a list index's cost by where it lives: an own accessor, own data, data a class writes, an accessor on a shared prototype (#611) |
| `where.ts`, `where-cost.mts`, `where-types.ts` | the `where` prototype, its run-time and compile-time soundness checks, and its cost against a JavaScript filter (§7) |
| `prototype-descendants.patch` | the original native walk and `child_slot` used in the batch and predicate probes |
