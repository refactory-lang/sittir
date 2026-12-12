# Phase 6 items: link records under edits, and what released reads leave held

Two of the items the record-deduplication spec's § Measured at Phase 6 lists beside the paired rows, counted in arena storage over the paired corpora (`scripts/ci/paired-refs/corpus-<grammar>.json`). Both are counts, not times, so machine load does not move them.

```sh
pnpm exec tsx docs/superpowers/probes/2026-12-11-phase6-items/probe.mts [<grammar>...]
# master: run from master's checkout, so its own sources resolve
(cd <master checkout> && SITTIR_TREE=$PWD pnpm exec tsx <this tree>/docs/superpowers/probes/2026-12-11-phase6-items/probe.mts)
```

Measured at the deduplication branch's head `6a01cb706` and on master `aaf76d583`, whose runtime is master's at `c7f2d5644`.

## Link records under the corpus edit

The paired corpus edit sets each of a root's editable members to its own value, which rebuilds every root around its parsed children. `probe.mts` counts the link records it writes at `Arena.linkRow`.

| grammar | roots | edits | link records, head | link records, master | arena bytes the edits add, head and master |
|---|---|---|---|---|---|
| rust | 149 | 298 | 0 | 0 | 32,530 |
| python | 116 | 116 | 0 | 0 | 14,038 |
| typescript | 119 | 238 | 0 | 0 | 32,555 |

Every child the edit places has a record of its own, which the built record adopts, so none takes a link. A link is written for a parsed node with no record of its own placed in a built record; the placement-parity test classifies those paths, and no paired workload exercises one.

## What released reads leave held

An engine parses a whole corpus, then releases every read but each eighth. The arena's chunk bytes (`arenaMemory().chunks`) are read before and after, and beside them those of an engine that parsed only the kept reads.

| grammar | reads, kept | all reads, head | after the release, head | kept reads alone, head | all reads, master | after the release, master | kept reads alone, master |
|---|---|---|---|---|---|---|---|
| rust | 149, 19 | 269,232 | 269,232 | 53,896 | 321,576 | 321,576 | 92,688 |
| python | 116, 15 | 269,232 | 269,232 | 53,896 | 397,872 | 397,872 | 92,688 |
| typescript | 119, 15 | 192,936 | 176,544 | 53,896 | 245,280 | 245,280 | 92,688 |

- Keeping one read in eight keeps nearly every chunk, on master as on the head: reads share chunks, and a chunk frees only when nothing in it is live.
- What the head holds after the release is 16 to 32% below master's in each grammar, and typescript's frees a chunk where master's frees none.
- The spec's item is the source bytes live TextRef chunks keep after their reads' release. Chunk bytes cannot tell a source kept by a TextRef chunk from one kept by a record chunk the same kept read pins, so this measures the whole retention, TextRef chunks' sources among it, and finds it no larger than master's. Separating the sources needs a native count by chunk kind.

## Not measured

- Retention by chunk kind (sources, records, TextRef chunks).
- A placement that writes links under an edit workload.
- Corpora larger than the paired ones, whose reads span more chunks each.
