# Development

Contributor workflow for the semmetree monorepo. This file is the single
source for dev commands; other docs link here instead of restating them.

## Setup

Prerequisites: a Node release inside the root `package.json`'s
`engines.node` range, [pnpm](https://pnpm.io), and a Rust toolchain
(the native render engines are N-API crates built with `napi`). On Linux,
also [lld](https://lld.llvm.org) with `ld.lld` on `PATH`: the shared engine
library links with it, because GNU ld refuses the second version script its
exports need. On x86_64 glibc the Rust toolchain's own rust-lld serves.

```bash
pnpm run setup
```

`setup` installs dependencies, installs the tracked git hooks from
`.githooks/` (the generated-output pre-commit gate, and a post-checkout hook), and
builds every grammar's native binding. Git never copies hooks into a clone, so
a fresh clone runs it once by hand; after that, every new worktree sets
itself up on checkout when its commit is already on a local or origin branch. A
worktree of anything else, such as a fork's pull request, skips it until you
have reviewed the code and run `pnpm run setup` yourself. Set
`SMTREE_NO_SETUP=1` to skip it for a throwaway checkout, and re-run
`pnpm run setup` by hand after pulling a lockfile or native crate change.
An existing hook semmetree does not manage is kept as `<name>.pre-semmetree`.

`pnpm exec tsx packages/cli/src/cli.ts tool sync-base [--base origin/master]` brings a branch up to date with its base: it merges, and when the only conflicts are generated files it takes the base's side; after any merge it verifies every grammar and regenerates the grammars whose files conflicted or went stale, then commits the merge. Any other conflict, or a regeneration that changes a file outside the generated roots, stops it for review.

## Everyday commands

```bash
pnpm test                     # all vitest suites (records test history)
pnpm test:watch               # watch mode
pnpm type-check               # tsrs --noEmit across the workspace
pnpm run type-check:examples  # type-check the example modules
pnpm run type-check:pinned-types   # type-check the portable emitter against the pinned build's declarations (bootstraps first)
pnpm lint                     # oxlint
pnpm format:check             # oxfmt
pnpm build                    # full workspace build
pnpm exec tsx packages/cli/src/cli.ts bootstrap  # build the pinned reader and write scratchpad/pinned-types/tsconfig.json; once per fresh clone, before validate:native
```

## Running on Bun

Node is what releases run on. The runtime, the CLI, the generator and the
test suites also run on Bun 1.5 or later, from the same install and the same
native bindings; pnpm stays the package manager. `engines.bun` in `package.json`
declares that version, and the CLI refuses an older one. CI runs
the test suites on that version too, on Linux x64 (glibc). On macOS arm64 the
generator, the rust package's tests and compiled executables have been tried by
hand; no other platform has been tested.

```bash
bun packages/cli/src/cli.ts gen --grammar rust --all --output packages/rust/src
bun node_modules/vitest/vitest.mjs run packages/rust   # `pnpm exec vitest` runs on Node
```

On Bun, tree-sitter evaluates grammars with the `bun` on `PATH`, which it can
start only by that name; set `TREE_SITTER_JS_RUNTIME=node` to have it use Node.
Either writes the same `grammar.json`, and either host generates the same files.
Scripts that start `tsx` through pnpm, `regen:all` among them, still run their
children on Node. Tests of V8's hidden classes are skipped, and
`tool paired-refs` needs Node: Bun reports no garbage collections, and it fills
in the times of `os.cpus()` only when they are first read, so the tool's check
for an idle machine fails. In this repository Bun also follows the `paths` of
`tsconfig.json` from built files, so a script in `dist` gets the other packages'
sources there.

Deriving the C# join seams takes about 11 GB of memory on Bun, twice what it
takes on Node. The generator derives them when the C# parser has changed, and
`packages/codegen/src/__tests__/join-seams-fresh.test.ts` always does. On Bun,
run that file on its own and leave it out of the full run with `--exclude`.

### Compiling a codemod

```bash
pnpm exec tsx packages/cli/src/cli.ts compile codemod.ts --outfile codemod   # needs `bun` on PATH
```

writes one executable holding Bun, the codemod and the grammars it imports. It
runs on this platform with neither Node nor Bun installed. The first run writes
the native libraries to `semmetree-<uid>-<digest>` in the temporary directory, and
later runs reuse them; set `TMPDIR` where that directory forbids loading
libraries. `--aot` uses Bun's ahead-of-time compiler instead of bytecode. It
starts faster and is smaller, but Bun marks it experimental.

Import each grammar by a literal name, with one `import()` for each if the
codemod chooses among them. By default a grammar behind a computed name, such as
`import('@semmetree/' + lang)`, is left out, and the command warns only when that
leaves the executable with no grammar at all. The same warning means the codemod
carries semmetree already bundled, which can't be embedded. Bun's warnings about
the codemod go to standard error; only `--aot` warns of a file it reads that the
executable does not hold.

## Documentation gates

Two acceptance tests keep the documentation honest, and both run under `pnpm test`:

- `tests/acceptance/examples-run.test.ts` calls every function the compile-checked `examples/` export and renders every node they return. A function that takes an argument needs a sample input in that test.
- `tests/acceptance/readme-snippets.test.ts` runs and type-checks every `ts` snippet in the root README and the four package READMEs. A statement `expr; // "text"` (or `// true`, `// false`) is asserted to equal that value. A snippet that shows a shape rather than a program is marked with `<!-- snippet: illustrative -->` on the line above its fence and is skipped; nothing else is.

The snippet type-check resolves `@semmetree/*` through `node_modules`, so a git worktree needs its own `pnpm install`. A `node_modules` symlinked to another checkout resolves the packages to that checkout's sources and reports unrelated type errors.

## Regenerating grammar packages

Generated packages (`packages/<lang>/src` for every grammar, and its
`.smtree/`) are derived outputs — never hand-edit them; fix
`packages/codegen/src/` or `packages/<lang>/grammar.smtree.ts` and
regenerate.

```bash
pnpm run regen:all            # regenerate every stale grammar, skipping the fresh ones
pnpm run regen:all --force    # regenerate every grammar (also SMTREE_REGEN_FORCE=1)
pnpm run regen:all --verbose  # stream every child's full output (also SMTREE_REGEN_VERBOSE=1)

# One grammar via the unified semmetree CLI
pnpm exec tsx packages/cli/src/cli.ts gen --grammar rust --all --output packages/rust/src
```

`regen:all` generates every stale grammar at once, then builds their native
bindings one at a time. A grammar is skipped only
when its generated files verify against its sources (the check below), its
binding was built from the current native inputs under the `gate` profile,
the current rust toolchain and the current build flags (`RUSTFLAGS`,
`CARGO_PROFILE_*`, `CC`/`CFLAGS`, any cargo config file cargo would read,
and the like), and its last regeneration ran to the end, workspace check
included. A run that fails anywhere regenerates those grammars again next
time. When no grammar needs regenerating, `regen:all` still runs the
workspace `cargo check` once, and fails when it does. Each of these records what it read as the work started, so a file
edited while `regen:all` runs is picked up on the next run. When only the
parity fixtures are out of date (the corpus under
`packages/codegen/fixtures/<grammar>/`, the extractor's code, or the fixture
files themselves changed), the grammar is not regenerated; its
fixtures are re-extracted, with a `re-extracting fixtures` line saying why.
By default the run is quiet: each generation's stdout is kept and printed
only if that child fails, its stderr (warnings and errors) passes through
prefixed with the grammar, and cargo runs with `CARGO_TERM_QUIET`. The run
ends with one line per grammar: what it did and why (regenerated, fixtures
re-extracted, or skipped), and its diagnostic counts by severity from
`.smtree/grammar-diagnostics.json`. `--verbose` streams everything, as each
child prints it.
Anything that gates a pull request runs with `--force`
(`SMTREE_REGEN_FORCE=1 pnpm run validate:native`), so a skip never stands in
for the gate's own regeneration.

### The local generated-output check

Validators, probes and the pre-commit hook refuse to run on generated files
that did not come from the current source. Nothing about this is committed.
`gen` records what it produced in
`node_modules/.cache/semmetree/generated-manifest/<grammar>.json`: a hash per
generated file and the last eight (source, output) pairs it has seen. The
check passes when the tree is one of those pairs, or when its source inputs
and generated files equal HEAD (or, during a merge, the commit being merged;
both must equal the same one). So a fresh clone, a branch switch, and a merge
of a base that regenerated all pass without regenerating. Editing codegen
source, the shared runtime it executes (any `packages/common` module codegen
imports at run time, directly or not), a grammar, or a generated file by hand does not,
nor does an upstream grammar or tree-sitter CLI upgrade or any other change to
`pnpm-lock.yaml`, nor a new wasi-sdk or binaryen, until you regenerate. A
toolchain is identified by the version tree-sitter records in its cache
(`~/.cache/tree-sitter`), or, for one `TREE_SITTER_WASI_SDK_PATH` or
`TREE_SITTER_BINARYEN_PATH` names, by what its `clang` or `wasm-opt` prints
for `--version`. Generation installs a missing cached toolchain itself; a
check without one reports the grammar stale. Each grammar's committed
`.smtree/upstream.json` names the toolchain its parsers were built with, so a
fresh clone with another toolchain installed is told the toolchain moved
and to regenerate; one with none installed is trusted, since nothing there
can have built its parsers.

The file is per worktree and survives `pnpm install`. Deleting it, or
`node_modules`, loses nothing: the tree is compared with HEAD instead.

### The CI drift check

The `generated output drift` job regenerates every grammar and fails when the
tree differs from the commit: a changed generated file, or an untracked one.
So a pull request that changes codegen source or a grammar must commit its
regenerated output. Regeneration is deterministic across platforms, so output
generated on macOS matches the Linux runner.

The job runs on pull requests against the merge result, and on master after
each merge. Two pull requests that each change generated output can merge
cleanly and still leave master stale for the combined source; the master run
catches that. A red master run is fixed by a pull request that regenerates.
CI never commits.

## Validation

```bash
pnpm run validate:native      # regen all grammars + native validator counts
pnpm run validate:history     # compare recorded validation runs (objective before/after)
cargo test --workspace --no-default-features   # every crate's tests, grammar crates included
```

`cargo test -p semmetree-core` alone misses the grammar crates' own tests
(`rust/crates/semmetree-<lang>/tests/`), which build against the generated
nodes; `--no-default-features` is what lets their test binaries link
without a Node runtime.

`validate:native` is the primary gate for codegen-affecting work. For
corpus-affecting changes report raw per-grammar counts (from, cov,
read-render-parse and its shallow run, factory-storage, ir-storage,
built-render-parse; `pnpm run validate:history` prints them), compared
against a recorded baseline — not eyeballed.

Runs are recorded only on the recording branches (`master` and
`feat/bindings`, `RECORDING_BRANCHES` in `packages/tools/src/history-recording.ts`):
there a validation run appends its rows to
`packages/tools/validation-history.jsonl`, and a recorded test run its row to
`test-history.jsonl`, and commits them. On any other branch a run writes
nothing, so a pull request's tree stays clean for merges from the
integration branch; the pull request reports its rows in its body instead.
`SMTREE_HISTORY_COMMIT=1` records and commits on any branch;
`SMTREE_HISTORY_NO_COMMIT=1` appends without committing on a recording branch.

Two committed ratchets back the run (both only ever tighten):

- `packages/tools/baselines/native.json` — exact per-grammar validator
  floors (pass counts, AST-match counts, parity fixtures, per-validator
  `failingKinds` = the documented exclusions). Refresh with
  `semmetree tool check-baseline --collect --backend native`; CI diffs a fresh
  head collection against the base commit's copy via
  `semmetree tool check-baseline --base <base.json> --head <head.json>`.
- `packages/tools/diagnostic-ceilings.json` — per grammar, the most
  fail-, error- and warning-severity rows each diagnostic code may have in
  `validation-report.json`, counting validator rows and the grammar rows
  that can proceed. Every `validate counts` run fails when a code exceeds
  its ceiling (new debt); a code a grammar does not list has ceiling 0, so
  every such code is guarded and a cleared code stays cleared, and a code
  with any fatal (`fail`) row has ceiling 0 whatever the file says. A
  missing file means every ceiling is 0, which is the state today. The
  file stores only positive ceilings. A grammar outside the stable ones has
  rows in the report and no ceiling: only its fatal codes are judged, so
  `validate history` shows what moved and nothing else fails. CI's rows job
  validates every grammar, and builds the bindings the napi build leaves
  out. When a run reports a code below its
  ceiling, lower the ceiling in the same commit, or remove the entry once
  the code reaches 0. A grammar row that cannot proceed (`canProceed:
  false`) is never counted: regeneration stops on it unless the grammar's
  `expectDiagnostics:` floor-lists its owner for that code, and that
  per-owner list is its gate.
- `packages/tools/validation-report.json` — the report the committed
  ceilings are checked against (a unit test pins the committed pair). It
  records, per grammar, its `grammar-diagnostics.json` as counts per code and
  severity, with the rows that cannot proceed counted apart as `blocking`,
  plus a digest of its rows, and every validator failure as a row,
  one record per line. Commit it, as `validate` wrote it, in the same commit
  as any change to `diagnostic-ceilings.json` or to the validated rows;
  otherwise leave it out, since every run rewrites it. Compare two reports,
  such as the committed one and a fresh run's, with
  `semmetree validate history --diff <base.json> <head.json>`: it prints
  per-grammar row and per-code count deltas, each grammar whose diagnostics
  moved (read its `grammar-diagnostics.json` `git diff` for the rows), then
  every row only one side has. It reads the older flat-array format too, and
  digests its grammar rows the same way, so a moved row shows across formats. It exits 1 when
  anything moved and 2 when a side is missing, empty or records nothing, so
  an empty side never reads as "nothing moved".

## Native engine build

Each grammar's render engine is a Rust N-API crate under
`rust/crates/semmetree-<lang>/` (shared core in `rust/crates/semmetree-core/`).

```bash
cd rust/crates/semmetree-rust
pnpm run build                # release binding (fat LTO), written into packages/rust/native
pnpm run build:gate           # gate binding (optimized, no LTO): what gen and validation build
pnpm run build:debug          # debug binding (dev only)
```

Both go through `scripts/build-native.mts <lang>`, which writes the loader
(`index.cjs`), its typings (`index.d.ts`) and the host's `.node`, with the
engine and std copies it loads, into `packages/<lang>/native/`. napi reads the
crate's settings from `rust/crates/semmetree-<lang>/napi.json`, which codegen
writes. The grammar package ships the loader and typings; the binaries ship in
the platform packages (see [Published shape](#published-shape)). The loader and
typings are committed; the binaries are git-ignored.

Run the validators on an optimized binding (`gate` or `release`); the
validation load is sized for it. Each build records its profile, its native
inputs and its binary's hash under `node_modules/.cache/semmetree/native-build/`,
and validation refuses a binding that is not what a build from the current
inputs wrote.

Rebuild natives through `pnpm exec tsx packages/cli/src/cli.ts gen --grammar
<lang> --all --output packages/<lang>/src` (or `pnpm run validate:native`), not
by running cargo and copying the dylib: only the `napi build` step regenerates
`packages/<lang>/native/index.d.ts`, so a hand-copied binary leaves it stale.
The workspace `[profile.release] strip = "none"` keeps the binding loadable on
macOS (see the comment in `Cargo.toml`).

### Reader debug diagnostics

The reader routes slots through their field types and generated parser facts.
Required slots and cardinality are always checked. By default, children left
after routing are skipped as fixed syntax. To diagnose parser/model drift,
enable the core's default-off `read-debug-checks` feature: the reader then
checks leftover children against the generated `layout` token list and
reports `ReadError::Unrouted` for an unlisted child.

```bash
cargo test -p semmetree-parity-tests --no-default-features --test typed_read --features semmetree-core/read-debug-checks
```

This feature is independent of Rust's debug/release profile. Generated
language crates share the core switch; they need no matching feature flag.

### Published shape

`@semmetree/<lang>` ships its JavaScript, the native loader and its typings. Each
platform's binary ships in its own package, `semmetree-<lang>-<platform>`
(napi-rs's per-platform packages), with the engine and std copies it loads.
`@semmetree/<lang>` lists every platform package as an optional dependency at its
own version, and npm installs only the one that matches the consumer's
platform. The grammar package's version is the one version: napi reads
`@semmetree/<lang>`'s `package.json` for it when it makes the platform packages,
and writes the optional dependencies into it at release time. Neither is
committed.

Check what would be published with:

```bash
pnpm run build
pnpm run check:published                 # pack, install outside the workspace, type-check @semmetree/types, createEngine + parse + render
```

It packs each grammar package and the host's platform package, which it makes
from `packages/<lang>/native/`. It fails when a grammar pack lacks the loader or
its typings or holds anything else under `native/`, and when a platform pack
lacks its `.node` or a copy the `.node` links, or holds an engine built from
another stamp. It also fails when `.changeset/config.json` leaves a grammar
package out of the one `fixed` group: grammars of different releases refuse each
other's engine at load, so a release that bumps one grammar bumps them all.

The release (`.github/workflows/release.yml`) builds every target in
`NATIVE_TARGETS` (`packages/codegen/src/grammars.ts`), then runs:

```bash
pnpm exec tsx packages/tools/src/scripts/native-packages.ts assemble <binaries>  # napi makes packages/<lang>/npm/<platform>; fill each; declare them on @semmetree/<lang>
pnpm run check:published --release       # every platform pack, and one optional dependency per platform at the grammar's version
pnpm exec tsx packages/tools/src/scripts/native-packages.ts publish             # the platform packages first
pnpm run changeset:publish               # then the @semmetree packages
```

A release run dispatched with `dry-run` runs every step with a dry-run publish
in place of each publish.

Every workflow that builds the native targets (CI's `napi-build`, the release
and the native layout workflow) reads its legs from one table,
`packages/tools/src/native-targets.ts`: the runner each target builds on, the
runner that can run what it builds and, for musl, the Alpine image its
binaries run in. `native-targets.ts [target...]` prints the rows as a job
matrix.

The native layout workflow (`.github/workflows/native-layout.yml`) installs
python and rust the way a release ships them, on each target, three ways:
pnpm's store, npm hoisted and npm nested.

```bash
pnpm exec tsx packages/tools/src/scripts/native-layouts.ts pack <binaries> <packs>                 # <binaries>/ship: python and rust; <binaries>/skew: rust from another commit
pnpm exec tsx packages/tools/src/scripts/native-layouts.ts check <packs> <target> [--container <image>]
```

`pack` needs a binary for every target in `NATIVE_TARGETS`, as napi does.
`check` fails unless, in each layout, loading python then rust maps one engine
and one std image, both from python's platform package (`semmetree tool
native-images --mapped <script>` lists what a process mapped); no addon defines
a `ts_` symbol; tree ids come from one counter, with none kept on `globalThis`;
and rust built from another commit is refused beside python's engine, naming
both stamps.

`@semmetree/types` publishes one declaration file, bundled by tsdown
(`packages/types/tsdown.config.ts`), with the `type-fest` types it uses
inlined, so `type-fest` stays a devDependency. The bundle may take nothing
else from `node_modules` and may import no package. The package's own
`tsrs` build writes to `build/` for the workspace's project references, and
in the workspace its `exports` keep pointing at `src`; `publishConfig`
points them at `dist`. The check type-checks the installed package in a
consumer that has no `type-fest`.

## Diagnostic tooling

Developer diagnostics live behind the unified `semmetree` CLI:

```bash
pnpm exec tsx packages/cli/src/cli.ts tool <tool> [flags]   # tool --help lists all
pnpm exec tsx packages/cli/src/cli.ts validate counts
```

See [docs/cli-command-glossary.md](docs/cli-command-glossary.md) for the
full command reference and
[.claude/project-workflow.md](.claude/project-workflow.md) for tool
highlights and the convention for adding a new diagnostic.

## API docs

```bash
pnpm run docs                 # builds common, then writes the API pages of common, model and types to docs/api (markdown, not committed)
```

## Further reading

- [.claude/coding-standards.md](.claude/coding-standards.md) — repo-wide working standards
- [.claude/codegen-conventions.md](.claude/codegen-conventions.md) — codegen/TS conventions
- [.claude/grammar-workflow.md](.claude/grammar-workflow.md) — grammar, template, and override workflow
- [docs/compiler-phase-glossary.md](docs/compiler-phase-glossary.md) — codegen glossary: DSL layer, dual-pipeline model, phase narrative, function-glossary index
