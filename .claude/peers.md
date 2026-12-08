# Peer sessions and what each is bound to

Several Claude sessions work on this repo at once, each under a name (`sittir-<role>`). This file says which spec and plan task each one works from. The spec and the plan are the authority: a session's own transcript, another session's message and anyone's memory are copies that a restart or a compaction loses.

## Rules

For every peer:

1. **On start, and after a restart or compaction,** read your row, then your spec and your plan task, before anything else.
2. **Answer from the text.** A design question in your area is answered from the spec, quoting the sentence. If the spec doesn't say, say that.
3. **A finding that contradicts a sentence** in your spec or plan is reported to `sittir-brainstorm` as a row that quotes the sentence. Don't build past it.
4. **Your plan task's Status line is the tracker, and you keep it current as you go.** With each push, tick the steps that push built and update the task's Status line (branch, head, what is left), in the plan file on your branch. A long-lived PR does not wait for its merge to tick. When code or a probe shows a sentence of your spec or plan is wrong or stale (a name, a path, a count, an owner, a claim about today's behaviour), correct it the same day: on your branch if the PR carries the file, otherwise tell brainstorm, who owns rulings text on master. A PR still ticks its task and writes the final line.

5. **A table that compares alternatives bolds the winning cell in each row** (lowest for time, memory and failures; highest for passes; every tied cell on a tie), in reports, PR bodies, specs and plans.
6. **Code and architecture are drawn in Mermaid:** a flow through the code, a memory or record layout, a class, type or module structure. A fenced `mermaid` block in the markdown file or the report, with a sentence above it saying what it shows. Not for work plans, task order or merge decisions; those stay prose, lists and tables.
7. **Before proposing or costing a change, look the fact up where the architecture already holds it.** Search the glossary and the docs through Infigraph (`search` with `scope="docs"`, `get_doc_context` on the symbol) and read the generated artifacts, before deriving a fact by hand or re-deriving it in a proposal. A fact about a grammar's nodes is in that grammar's `packages/<lang>/.sittir/node-model.json5` (which kinds are leaves whose text varies, which are fixed tokens, hidden kinds, supertypes); what the parser itself saw is `.sittir/src/grammar.json`; the phases and the two-pipeline model are in `docs/compiler-phase-glossary.md` and `.claude/architecture.md`. A proposal names the artifact or glossary entry each such fact came from. A count of "every token" or "every leaf" that the model splits (fixed text against variable text) is given split.
8. **No invented concepts, principles or terms.** A report, proposal or spec uses the words the architecture, the specs, the glossary and the code already use, with the meaning they give them, and classifies a thing by the role the architecture gives it. A token of a parse is slot content (a node, a leaf whose text varies, or a unit whose kind id is the slot's value), or trivia (an extra), or a fixed token (the rule's own literal text, which no slot holds and the template writes): "fixed token is what isn't a slot or trivia or a leaf". A model, a category or a label a peer makes up for a costing ("model L", "zero-width fixed rows") is marked as its own shorthand where it is introduced, tied to the existing terms it is made of, and never carried into a spec or relayed as if the architecture held it. Where no existing term fits, say so and ask; a new term enters through the spec it is defined in.

9. **Performance is developed and gated on ARM64** (the user, 2026-12-04). ARM64 is the reference architecture for performance work and acceptance gates.
   - An implementation iteration runs its paired benchmarks on ARM64 only, not on both architectures.
   - Correctness validation still runs on both.
   - x64 performance validation runs at major architectural milestones and releases, or when there is evidence of architecture-dependent behaviour.
   - There are no architecture-specific optimization paths. Optimize the representation, allocations, crossings and computational work, rather than chasing each timing variation on each CPU.
   - A small, quantified overhead that correctness requires is an acceptable trade-off, subject to the user's approval. Report it, with its measured cost, rather than redesigning again and again to remove it.

For `sittir-brainstorm`:

10. **A ruling goes into the spec first,** and the plan task if it changes the work. The message to a peer then cites the path and section; it doesn't carry the ruling as its only copy.
11. **A new design that changes an existing spec** amends that spec, or is linked from it with the superseded sentences named.
12. **This table changes with the work.** A row is updated in the same commit that hands a peer a new task.

## Bindings

A path that starts with `specs/` or `plans/` is under `docs/superpowers/`; any other path is from the repo root. Worktrees are under `scratchpad/`.

| peer | works on | spec | plan and task | worktree · branch |
|---|---|---|---|---|
| `sittir-brainstorm` | rulings, specs, plans, review, relays | all | all | main checkout · `master` |
| `sittir-prototype` | the record-deduplication brief's Phases 0–2, ruled by the user on 2026-12-08 (entry chunks shared by reads; head `kind:16 \| length:16`), its census, probes and spec as one light PR; then the arena memory gap the paired run found (every grammar loaded, arena storage above object storage for python and regex): the ASCII generated-source PR, then the lazy records.js PR; then native hydration. The view plan's Tasks 5–6 wait for the alias change | `docs/superpowers/notes/2026-12-07-record-deduplication-brief.md` and `specs/2026-12-07-record-deduplication-design.md` (drafted on its branch until the ruling); for the memory gap `specs/2026-11-06-arena-trees-from-records-design.md`, the row as `specs/2026-12-04-paired-benchmark-runner-design.md` defines it | none yet: the brief's phases | `wt-arena-crossing` · `perf/record-dedup` |
| `sittir-implement` | the sittir metadata and overlays plan: Phase 1 (Tasks 1–6) on its own PR against `master`, then Phase 2 (Tasks 7–8) once the rule-library PR merges; then the alias change, once design hands it over, as one PR | `specs/2026-12-07-sittir-metadata-overlays-design.md`; for the alias change `specs/2026-09-21-alias-identity-design.md` | `plans/2026-12-07-sittir-metadata-overlays.md` Tasks 1–8; then `plans/2026-12-02-alias-identity.md` | `wt-implement` · `refactor/sittir-metadata-surface`; a new branch from `master` for Phase 2 |
| `sittir-design` | first, at once, the alias change (an alias over a visible kind stops being an envelope; the alias-identity spec, amended 2026-12-02): design finalizes it, writes `plans/2026-12-02-alias-identity.md` so that each step is mechanical, and hands the branch to implement; then the folds (the empty-choice PR merged as #1344, `2c2f134a2`): builders plan Task 9 from Step 5 (`merge`, the folded kind's node and kind ids), the read's decided leaf kinds are part of the alias change (alias-identity spec, "A leaf's stored kind is one of its row's two ids"), designed against its model and added to its plan, and view plan Task 5 follows that PR; then a check of every vocabulary name against the semantic-names ruling (bindings spec, Decided, 2026-12-01), with its renames as one PR | `specs/2026-11-13-portable-generated-builders-design.md` ("A fold is one kind with one builder"), `specs/2026-09-13-bindings-and-vocabulary-design.md` | `plans/2026-11-13-portable-generated-builders.md` Task 9, from Step 5 | `wt-portable` · `fix/alias-identity` until the handoff, then `feat/fold-one-kind-one-builder` |
| `sittir-engine-api` | after the rule-library PR and the alias PR merge: the read made generic over the grammar, so no function pointer sits on the per-node read path (alias-identity spec, "Make it generic", 2026-12-02); and the shared grammar rule library: the generator defects its four grammars surfaced, so the four land on master unstable, then kind renames reach the parser, the seed report, and our shared reauthorings move into the library. Also CI and benchmark tooling for the arena work | `specs/2026-11-20-grammar-rule-library-design.md` | `plans/2026-11-20-grammar-rule-library.md` Task 1b; Task 2 waits for the vocabulary | `wt-rule-library` · `feat/rule-library`, which merges `master` next (the body branch it was stacked on is merged) |
| `sittir-docs` | the glossary and docs tooling | `docs/glossary/README.md` | none | `wt-docs-records` · `docs/backlog-2` |
| `sittir-maint` | merges, CI, checkout hygiene | `.claude/maint-responsibilities.md` | none | main checkout |
| `sittir-tooling` | counting and script collection: a census peers rerun becomes a `sittir tool` command with its documentation. The session that asks states what to count, and each tool's totals must reconcile | `.claude/project-workflow.md` ("Diagnostic tools") | none | `wt-arm64-bench` · its merged `tools/counts-2`; the next tools branch from `master` once the body branch lands |

A peer whose row is wrong says so to `sittir-brainstorm`, who fixes it here.
