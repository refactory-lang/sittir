# Engine dylib migration: probes

## `waiting-trees.mjs`

What a grammar's corpus batch (parse, then render) costs while other trees are alive. It holds 0 to 16,000 live trees, of the grammar itself or of python (another addon, so another table of live trees), then times the batch with a full GC and a yield after every batch, outside the timed windows, so the only trees alive are the held ones and the batch's own. It prints the median parse, render and pipeline milliseconds, the addons' live-tree counts and the resident set.

It tested the engine's live-tree table (`LIVE_TREES`), which the tree holders work removed: a parsed tree is now freed when its last holder drops it, and nothing looks trees up by id. The paired runner's held-tree kinds (`held-read`, `held-unread`, `held-dropped`) measure what held trees cost in memory; there is no table left for a batch to wait on.

Run from the repository root against a built tree:

```sh
node --expose-gc docs/superpowers/probes/2026-10-23-engine-dylib-migration/waiting-trees.mjs <tree> <grammar> <object|arena> <out.json> <hold-grammar> <held>
```

It last ran in CI on 2026-11-02 (runs 41497125288 and 41497120910, `benchmark=waiting`), with the harness at `731bfef76`, measuring `9cdcd09c6` against master. That run's driver, `run-waiting.py`, ran it for every grammar and version at 0, 2,000, 4,000, 8,000 and 16,000 held trees, of the grammar and of python, in two rounds with the version order reversed on the second, and tabulated each held count against none. It is deleted; `git show 731bfef76:scripts/ci/paired-refs/probes/run-waiting.py` has it.
