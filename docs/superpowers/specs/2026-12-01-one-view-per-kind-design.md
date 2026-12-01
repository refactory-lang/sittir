# A parsed node is the same view as a built one: design

**Status:** approved by the maintainer, 2026-12-01. Plan: `docs/superpowers/plans/2026-12-01-one-view-per-kind.md`.

## Intent

The maintainer, 2026-12-01: "Parsed nodes should be identical to built nodes with the exception of ranges", and "wrap just needs to follow the same pattern that built nodes do … attach the 'prototype' for the kind as known to native storage … it should be the exact same view, built or parsed".

A node's view is its position and its kind's members. The members are written once per kind and shared by every node of the kind, parsed or built, in both storages. A parsed record differs from a built one only in what it records about its source (its ranges, rows and errors), and the members read those from the record.

## Today

- **Arena storage's views are already per kind.** Both origins reach a kind's record view through `wrapNode` and `_viewTable`: a built record through `Arena.#view`, a parsed one through `Arena.#readView`. The view (`viewWherePredicate` in `packages/rust/src/wrap.ts`) is a plain literal of the record's position (`$tree`, `$at`, `$words`, `$cache`, `$_layout`) and own properties naming functions written once for the kind (`viewWherePredicate$left`, `handleRender`, `handleQuery`, …). Only its `$with` and `$trivia` objects, each pointing back at the node, are made per node. A parsed arena view held 856 B of heap per rust `function_item` read, registry entry included.
- **Object storage's nodes are made per node.** Its parsed nodes go through the kind's wrap (`wrapWherePredicate`), and its built nodes through the kind's object builder (`buildWherePredicate` in `packages/rust/src/factories/objects.ts`). Both write a literal whose accessors, `$render`, `toString`, `$engine` and, on a parsed node, `$query` and `$snapshot` are closures over the node and its handle, so every node gets its own function objects, beside its `$with` and `$trivia` objects. A parsed object node held 3,231 B of heap per rust `function_item` read.
- **Parsed nodes alone go through a registry.** `Arena.#readView` and object storage's hydration call `wrapRegistered` (`packages/common/src/identity.ts`), which keeps one view per parsed node for each tree, so every route to the node returns that object. A built view is made afresh by each read. A holder keeps the views its reads made (its cache), so reading one slot twice through one holder returns one object, built or parsed. Object storage's accessors also write a hydrated child back into its holder's slot, so within one route the registry adds nothing there. The registry serves four other things:
  - **a read it skips:** `hydrateWith` returns a registered view for a coordinate without reading it again (`arena.named` in arena storage, `readNode` in object storage);
  - **query results:** a query looks the registry up first, so its result is `===` the accessor's node;
  - **an alias envelope and its content,** which share one parser node, keep two views under one index by role (`aliasContent`);
  - **a root's `$errors`,** attached when the root is registered. Only roots carry them.
- **What the registry costs.** Under a weak registry, every wrapped node pays for a `WeakRef`, and each lookup pays for a `deref()`, which keeps its target alive until the job ends. Under a strong per-tree registry, a tree that is never released keeps every view read from it until the engine is disposed. With every corpus file parsed and fully read, then dropped without release, arena storage kept rust 5.02 MiB against object storage's 2.14, python 6.21 against 1.93, and typescript 3.65 against 1.83, about 1 KB a node read. The registry is also why a built child read through its root is not the node its builder returned in arena storage, while it is in object storage.

## Rulings

The maintainer, 2026-12-01:

1. **A plain literal.** A view names its kind's member functions by own properties, as the thin-handle ruling of 2026-10-27 has it for built nodes: "a plain literal naming per-kind member functions over the record address", no ES prototypes.
2. **Parsed follows built in each storage.** "If object storage built nodes are per kind, so should be parsed nodes."
3. **Equality is by address, spelled `a.$equals(b)`.** "I guess it has to be address based", then "$equals". It is a member of every kind, like the rest, and compares the two nodes' addresses. JavaScript cannot give `===` or `==` between two objects another meaning, and making `===` hold again would need one view per address, which is the registry. An API row in the PR.
4. **`$with()` and `$trivia()` are methods.** Each is a member of the kind that makes its object on first call and keeps it in a field the literal declares, so every node stays in fast mode. Every `$with.` and `$trivia.` call site, generated and hand-written, becomes `$with().` and `$trivia().`: an API row in the PR.

## Design

### The view

- **Its position.** In arena storage, the kind, the tree, the record's address and the record's words: `RecordPosition`, which both origins already make. In object storage, the node's own fields, as today.
- **Its members.** One own property per member, each naming a function written once for the kind. A member reads the node through its receiver (`this`), and finds its engine and tree from the position. It closes over nothing per node.
- **One member set per storage.** Arena storage's parsed and built views already share their kind's members; what still differs between them is the registry. Object storage's parsed and built nodes take their kind's members the same way, as shared functions reading the node's own fields through `this`, by ruling 2. The per-node closures its wrap and builders write today go.
- **What a parsed record adds.** Its ranges, rows and errors are read from the record by the same members. `$query` and `$snapshot` are the kind's functions on a parsed node and `undefined` on a built one, as arena's views declare them today, and `engine.query` refuses a built node as today ("$commit() it, then $query()").
- **One accessor for both origins.** In object storage a parsed node hydrates its slot lazily through its tree and a built node holds it stored, so the kind's one accessor tests which it is on each call, as arena's record views do today: a property load and a branch per object-storage accessor call. Arena's reads are unchanged.

### Identity and equality

- **No registry.** `wrapRegistered`, the registry it keeps, and every lookup through it go. So does every place that exists only to keep it: the strong per-tree registry, the per-tree token, and the sweep's drop of a chunk's group.
- **A holder keeps what it read.** A holder's cache returns the same view for a later read of one slot, as it does for built nodes today. In arena storage, a built child read through its holder is a view of its record, `$equals` the node its builder returned but not `===` it. Keeping the builder's object would add a cache, and its children's lifetime, to every build. In object storage the holder's field holds the builder's object itself. The shared-arena spec's "A read of a child cell returns the node its builder returned while anything holds it" needed a weak map to keep, and goes with the registry.
- **Two routes are equal by address.** A query result and an accessor read of one node may be two views. They compare equal by the node's address: a record's address in arena storage, with its holder and site for a leaf or a unit, and its tree and row for a parsed node in object storage. A built node in object storage is its own object, so its address is the object itself; a `$with` draft is built, so it is never `$equals` the parsed node it was made from. An alias envelope and its content are not equal. In arena storage they already have different addresses (the envelope's record, the content's holder and word). In object storage they share a tree row, and their kinds differ (the display against the storage), so equality there compares `$type` too, an own field read at no cost. This reverses the typed-reader identity ruling, that identity is `===` through the registry.
- **What the registry did otherwise.** A root's `$errors` are read from its record (arena storage) or kept on the root (object storage), with no registration. A query result is a new view: in arena storage that is a position over words already read; in object storage it is a native read the registry used to skip, which the object rows measure.

### Lifetime

- **A view lives as long as what holds it.** Nothing engine-wide holds a view, so a view nothing references is collected, released or not. Records still follow the explicit-release contract: a tree never released keeps its records until its engine is disposed, and how a caller bounds them is the arena plan's Task 7b.
- **After a release.** In arena storage today, rendering a released record refuses, but its accessors and its leaves' text still answer from its words until its chunk is freed (`fn.body()`, `fn.name().$text()` after its root's release), against the ruling that a node named only by a view stops answering at its root's release. That gap is older than this design. It closes with a released bit in the record's header (the maintainer, 2026-12-01: "Tombstone + flag check"): the release writes the bit into each record whose count reaches zero, and every accessor tests its record's header word, and the arena's waiting-release flag so that a read in the job of the `release()` call refuses too. Object storage's dispose drops nothing and cuts nothing, and reads after it keep working (the maintainer, 2026-12-01: "No cut; reads keep working").

## Approaches considered

| approach | rejected because |
| --- | --- |
| a strong per-tree registry | a tree never released keeps every view read from it (2.3–3.2× object storage on that pattern) |
| a per-tree token on every view, from the view a read went through | a parsed record shared into a built root would get one view per root, breaking the identity the registry gives today; two read paths have no parent view to take it from |
| a group per parsed root, found from the source entry the record names, held weakly | a weak dereference on every read, kept only to serve the registry |
| the weak registry, in arena storage only | gives back the read saving, and a parse-and-dispose loop is no longer flat |
| dropping the source text after the parse | the text is not what is kept: the views are |

Each of these kept the registry and changed how it is held. The registry is the one way a parsed node differs from a built one, and this design removes it.

## Performance

- **What is measured.** Bytes per node, untouched and after reaching every member, for one kind in both storages; read, render, edit and build rows against master; the parse-and-dispose loop; and the never-released probe above.
- **The gate.** No arena row slower than master's on any CI CPU. Arena memory below object storage's on every row, the never-released probe included.
- **Earlier evidence.** The shared-arena transport probe (2026-10-12) built a `function_item` view's members as methods over its address in 5 184 B, against 5 637 B for the object form. Writing `$with` and `$trivia` on first access brought it to 1 929–2 057 B, depending on the form. Those forms wrote their methods in the literal, not as shared functions, and were not measured against this design.

## Left to the builder

- How a member finds the engine and the arena from the position.
- The order of the work across the generated wrap, the object builders and the arena's views, and how a grammar's generated code moves from per-node literals to shared members.

## Verification

- A parsed and a built node of one kind name the same function object for each of the kind's members, in both storages.
- A slot read twice through one holder returns one view, parsed and built, in both storages.
- A built child read through its root is `$equals` the node its builder returned, in both storages, and in object storage is that object.
- A `$with` draft of a parsed node is not `$equals` that node.
- A query result and an accessor read of one parsed node are `$equals` in both storages; a node from another tree, another node, and an alias envelope against its own content are not.
- `$with()` and `$trivia()` return one object per node across calls, and a node that never calls them holds neither.
- A tree never released and dropped by the caller keeps no view after a forced collection, in both storages.
- After an arena root's release, its nodes' renders refuse; once the released bit is built, their accessors and text reads refuse too, in the same job as the release and after it, while another tree keeps the chunk live. An object-storage read after dispose works.
- `$query` on a built node refuses as it does today.
- Rendered bytes and validation rows unchanged on every grammar.
