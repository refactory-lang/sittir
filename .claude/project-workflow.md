# Validation and Project Workflow

Use this file for routine validation, branch/spec conventions, and repo-level workflow checks.

## Validation commands

Full dev-command reference: [DEVELOPMENT.md](../DEVELOPMENT.md). Routine checks:

- `pnpm test`
- `pnpm type-check`
- `pnpm lint`
- `pnpm format:check`
- `pnpm build` when the task changes emitted/runtime code broadly enough to justify a full rebuild

Workspace packages use `tsrs` under their local `type-check`/`build` scripts; the root `pnpm type-check` and `pnpm build` commands fan out across the workspace. `pnpm run validate:native` (regen all three grammars + `semmetree validate counts`) is the primary gate for codegen-affecting work; `semmetree validate history [n]` compares runs objectively.

## Diagnostic tools (`@semmetree/tools`)

Developer diagnostics live behind the unified `semmetree` CLI (`@semmetree/cli`). Prefer these over ad-hoc scripts. Invoke as `pnpm exec tsx packages/cli/src/cli.ts tool <tool> [flags]`. Run with `--help` for the full list. Highlights:

- `diff-failures` — per-kind validator failure listing
- `dump-ast-mismatches` — read-render-parse AST gap diagnostic with `--mode diff`, `--cluster` (bug-class histogram), `--filter`, `--all-grammars`, `--format json`
- `probe-kind` — parse → read → render → reparse trace for a single source string
- `probe-stages` — rule shape at every compiler phase (wire/evaluate/link/normalize/assemble)
- `probe-parity` — template coverage for one kind
- `profile` — unified failure aggregation across validators
- `test-failures` — groups a vitest JSON report's failures by error message (`--report <path>`, `--json`); `--against <older report>` lists the new, fixed and unchanged failures by test name and refuses a comparison that does not reconcile
- `test-durations` — per-file durations, the slowest tests and worker-seconds of a vitest JSON report (`--report <path>`, `--slowest <n>`, `--json`)
- `grammar-rule` — prints one rule of a grammar's `.smtree/src/grammar.json` compactly (`-g <grammar> <kind>`); the raw rule, where `probe-stages` shows the rule at each compiler phase
- `type-errors` — counts a type-check log's errors per package (`--log <path>`, `--json`); refuses a log with an error record it does not parse
- `cargo-test-tally` — passed, failed and ignored per binary and in total from a `cargo test` log (`--log <path>`, `--storage <label>`, `--json`); refuses a log whose result lines disagree with its per-test lines
- `check-baseline` / `check-perf` — regression gates
- `propose-14` — signature-conformance ratchet: per-module classification table (`--table`), committed-baseline regression gate (`--update` to lower the baseline in a sweep PR)
- `list-kinds`, `classify`, `phantom-kinds`, `field-provenance`, `grammar-diagnostics`, `assemble-shape-census` (per-modelType histogram of the rule shape each `Assembled*` constructor receives) — discovery tools
- `inspect-type`, `inspect-refs`, `compare-overrides` — inspection tools
- `walk`, `exercise` — round-trip exercise harnesses

Timing tools (`paired-refs`, `trivia-timing`, and `check-baseline --collect --metrics`) measure built code: run `pnpm build`, then `node packages/cli/dist/cli.js tool <tool> [flags]`. Under tsx (which forces esbuild's `keepNames`) or against a build older than its sources, they refuse to run.

Validator entry points live under `semmetree validate` (not `tool`): `validate counts` — per-grammar validator pass/total (rrp / shallow / factory-rp + AST match); `validate history [n]` — objective before/after comparison of recorded runs; `validate probe-factory`; `validate trace-rt`.

When adding a new diagnostic, implement it as `export async function run(opts: <Name>Options)` in `packages/tools/src/<category>/<name>.ts`, re-export it from `packages/tools/src/index.ts` (`export { run as <camelName>, type <Name>Options }`), add a `CommandModule` in `packages/cli/src/commands/tool/<name>.ts` (using the option mixins from `packages/cli/src/framework/options.ts`), and register it in the `toolModules` array in `packages/cli/src/commands/tool/index.ts`. A tool that times work calls `measureBuilt(<name>)` (`packages/tools/src/built.ts`) before it measures.

A tool's documentation changes with it: each new exported declaration gets its entry in `docs/glossary/`, `docs/cli-command-glossary.md` is regenerated, and a tool peers should reach for first gets a line in the list above.

A tool change needs no regen, validation run, native build or full suite (the maintainer, 2026-11-22), unless it changes codegen or a validator, which take the three-way verification in the working standards. It still passes what CI checks: its own tests, the tools build, lint, the glossary keys and the CLI glossary.

## Specs and branches

- Specs and plans live under `docs/superpowers/specs/` and `docs/superpowers/plans/` as dated documents (`YYYY-MM-DD-<slug>.md`). The historical `specs/NNN-feature-name/` tree no longer exists.
- **The plan file on master is the tracker.** A task's PR ticks that task's steps (`- [x]`) and adds a line under its heading: `**Status:** merged as #N (<merge sha>), <date>.` A parked, superseded or reworked task says so in its own status line. The superpowers ledger (`.superpowers/sdd/<plan>/progress.md`, git-ignored) and a session's own task list hold in-progress detail only, and nothing in them is the record.
- **What is finished goes to the archive.** A plan whose tasks are done, and a spec that no longer describes the code, move to `docs/archive/` in the push that finishes them, with the links to them updated. A finished spec that still explains how the code works stays.
- **Spec amendments and the maintainer's rulings go to master directly,** in the spec's Decided section and the plan task, quoting the ruling, in their own docs commit. They never ride a code branch. Fix every other spec or plan that builds on an overturned shape in the same commit.
- Feature branches use short kebab-case names (older branches carry the historical `NNN-short-name` form).

## Conventions for messages, PR bodies and docs

- **A task number names its plan:** "arena plan Task 6", "file I/O plan Task 3", never a bare "Task 6". Several plans run at once, each with its own numbering.
- **"Parse" is a verb.** Write "the parsed tree", "the tree's data" or "the read call", never "a parse" as a thing.
- **A PR body's first line is `Owner: <session>`,** the session that fixes what its checks and reviews find.
- **What can be put right at once is put right** in the change at hand, with no issue and no entry on the board. What someone has to pick up later is an issue, one per item, labeled with a type and an area, and it gets its place on the [backlog board](https://github.com/orgs/refactory-lang/projects/2). A PR body links it and doesn't carry it.
- **Who keeps what:** each session keeps its own plan's ticks and Status line current, and its own entries on the board. smtree-brainstorm merges, on the user's word, and smtree-design coordinates the merges of the PRs Codex works on ([peers.md](peers.md), rule 25). smtree-maint watches CI, the open PRs, the disk and the worktrees: [maint-responsibilities.md](maint-responsibilities.md).

## Quality gate context

`.claude/hooks/quality-gate.sh` is the repo hook path for the stop-hook checks referenced by the project instructions. The key enforced ideas are:

- fix the generator, not generated output
- no type-escape-hatch workaround fixes
- wave-style decomposition for long narrated TS functions
