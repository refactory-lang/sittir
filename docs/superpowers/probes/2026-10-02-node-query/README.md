# Node queries: measurements of October 2026

What was measured while the query API was designed. The [queries spec](../../specs/2026-12-25-queries-design.md) says what holds today. The scripts lie in `scratchpad/node-query/` of the main checkout, which isn't tracked; its README says how to run each. The numbers are from the storage of that time, so measure again before drawing a conclusion.

## Where a view lives

A design that was dropped on 2026-10-03: `x.slot` as a view that can be called, on the node itself.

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

- **A getter in the node's literal puts every node in dictionary mode** (`slot-accessor`). V8 gives each literal evaluation its own accessor pair, so no two nodes share a shape: 0 of 1,000 nodes stay fast, and a node takes 936 B. Exactly this getter (`$trivia`) was removed from every node to make nodes fast, so a getter in the literal is excluded, for the views and for `$edit` alike.
- **Filling a declared field keeps the shape.** That is why a kept view costs nothing after the first read. A private field costs the same as a symbol-keyed one, and no key listing, spread or `Object.assign` sees it.
- **A class constructor builds a node in 13–15 ns.** `__proto__` in a literal costs 73–79 ns, and 76–233 ns at a polymorphic site with computed symbol keys. The class also drops today's per-node member closures: 296 B per node against 464 B.
- **One closure is the cheapest callable to call.** A bound function inherits its target's prototype, so it needs no `setPrototypeOf`, and it holds 48 B instead of 104 B. But V8 does not inline a call through it, so `x.slot()` costs 22 ns and allocates 32 B per call.

**Superseded decision:** the views and `$edit` were getters on the prototype of the node's class. Each view was one closure, made on the slot's first read and kept in a private field the class declares. After that first read (66 ns, 104 B held), `x.slot()` cost 9–10 ns, where today's method costs 8 ns. A kind declared one field per slot, at 8 B per slot per node. A kind with many slots could instead declare one field holding a record of its views: 8 B per node, but 26 ns per `x.slot()`.

The prototype's methods reached the node's tree through the tree token the node already holds (the private symbol `holdParsedTree` stamps), not through a closure.

## What reading a node costs

The original prototype read a child one native call at a time, using `readUntypedNode`, JSON, `holdParsedTree` and `wrapNode`. These are historical release measurements in microseconds per named node, median of five runs. Remeasure against the current storage before drawing performance conclusions.

| File | Named nodes | Native | `JSON.parse` | `holdParsedTree` | `wrapNode` | Total | JavaScript share |
|---|---|---|---|---|---|---|---|
| python `json/decoder.py` | 2,481 | 4.59 | 1.03 | 0.49 | 2.71 | 8.82 | 48% |
| python `argparse.py` | 17,509 | 5.41 | 1.02 | 0.50 | 3.37 | 10.30 | 47% |
| typescript `common/src/engine.ts` | 1,873 | 5.37 | 1.26 | 0.35 | 2.69 | 9.67 | 44% |
| typescript `emitters/wrap.ts` | 9,761 | 6.44 | 1.23 | 0.38 | 1.80 | 9.85 | 35% |
| rust `semmetree-core/src/render.rs` | 1,382 | 5.36 | 1.29 | 0.44 | 3.27 | 10.36 | 48% |
| rust `read_untyped_node.rs` | 4,566 | 10.06 | 1.23 | 0.36 | 3.23 | 14.88 | 32% |

One deep read of the same trees costs 3.5–8.7 µs per node natively, so a call's fixed cost beyond the node it carries is 1.0–1.3 µs. A node read is about half native and half JavaScript, and the native half is the read itself (slots, trivia, serialization), not the call. A traversal that hydrates every node pays the whole row per node; one that hydrates only what it keeps pays it per result.

## Batch sizes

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

## A condition in Rust against a filter in JavaScript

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
