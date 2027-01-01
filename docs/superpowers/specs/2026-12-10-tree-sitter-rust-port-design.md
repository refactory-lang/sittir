# semmetree's native runtime on ast-grep's Rust port of tree-sitter: design

**Status:** draft, 2026-12-10, not approved. A fork of smtree-brainstorm wrote it at the user's request. Brainstorm checked its claims about the port's activity, its open crash reports and the engine's export list against the repos. Nothing in it was built or measured. The user gave the why on 2026-12-10 (call 1) and held the spikes. Asked which fork (call 2), the user chose "Wait": no fork now, revisited if upstream tree-sitter or ast-grep adopts the Rust core. Calls 3–7 wait with it. Every number about the port is its author's, on ast-grep's workload.
**Scope:** the tree-sitter runtime that semmetree's native crates link (`semmetree-engine`, and through it `semmetree-core` and the grammar crates), the walk probe that measures that runtime, and the gates that prove a swap. The tree-sitter CLI and web-tree-sitter at codegen stay as they are (§ What stays).

## The request

The user, 2026-12-10: "spec 6 (fork this too - with max effort) swap out tree-sitter for the ast-grep's rust port https://github.com/HerringtonDarkholme/tree-sitter - https://ast-grep.github.io/blog/tree-sitter-rust-rewrite".

**Why** (the user, 2026-12-10, call 1): "A runtime semmetree can change", with the question "Is the api/can the api be easier to hook into than rust bindings for the c library?"
- **As shipped, no; it's a little less.** The user asked twice, the second time as "is the api any more expressive/hookable then rust bindings over the c api?". The port's public Rust API is upstream 0.27.1's less three functions: 137 against 140, nothing added, with `Query::deep_clone`, `Language::is_parseable` and `Parser::set_logger_unchecked` gone. Its only callbacks are upstream's parse-progress and query-progress callbacks. The port keeps upstream's API on purpose. Its binding mounts the Rust core as a private module (`mod core_impl` in `lib/binding_rust/lib.rs`), and every public call, `TreeCursor::goto_first_child` and the rest, still goes through the `ffi::ts_*` C-ABI functions, which the core now defines in Rust.
- **It can be.** The core's own modules (`subtree`, `tree`, `tree_cursor`, `parser`) are already `pub` inside that private module. A semmetree fork that exposes them can read the accepted parse in Rust, with no C ABI between, which is approach C.
- **The cost** is a fork semmetree maintains, rebased on upstream, with the core's private layouts moving under semmetree (calls 2 and 3).

## What the port offers

ast-grep's author rewrote tree-sitter's C runtime in Rust. The series is four posts: the overview, then migration and compatibility, GLR and memory layout, and end-to-end performance. In the author's words:

- **The same tables and scanners.** "Existing generated languages and parsers remain compatible." The generated language tables, the public C functions, their layouts and calling conventions are kept, and "existing generated grammars and external scanners had to keep working without regeneration or source changes".
- **Faster parsing and reading,** measured against the C build with each language weighted equally:

| scope | C build | the port | change |
|---|---|---|---|
| parse throughput | 100 | 129.74 | +29.74% |
| parse, peak RSS (range over fixtures) | 8.48–21.41 MiB | 8.42–25.70 MiB | +20.0% at the upper bound |
| tree traversal throughput | 100 | 110.16 | +10.16% |
| traversal, peak RSS | 20.38 MiB | 22.20 MiB | +8.9% |
| ast-grep outline over opencode (2,311 TypeScript files, one worker) | 1.233 s user CPU, 26.52 MiB | 0.960 s, 34.43 MiB | −22.2% user CPU, −21.6% wall, +7.91 MiB peak RSS |
| TypeScript compiler's test baselines, one worker | about 79 MiB | 91.2 MiB | under the project's 150 MiB budget |

- **How it was measured.**
  - The parser gate ran 40 checked-in fixtures across C++, Go, Java, JavaScript, Python, Rust and TypeScript. It used process CPU time over calibrated durations, took medians and standard deviations, and capped the coefficient of variation at 5%.
  - Each change was judged against the Rust revision before it. The C build answered only the overall question.
  - Correctness was checked by the unchanged upstream test suite, an ABI surface test, a Rust-versus-C probe of the API, recovery-heavy fixtures, cursor parity, and byte-identical ast-grep output.
  - The machine isn't stated (not checked).
- **Narrower by design.** "Native loading of WebAssembly-compiled languages and incremental old-tree reuse were removed": "this runtime parses fresh". The `old_tree` argument stays for compatibility and is ignored. The author's other caveat: "Compatibility still requires many raw pointers and unsafe blocks".

## What the port is

Read from the repo at its head (`a271a20`, 2026-08-12), crates.io, and the GitHub API.

- **The crate.**
  - The crate is `tree-sitter-sg` 0.27.0, MIT. Its library name is `tree_sitter`, so `use tree_sitter::…` compiles unchanged, and it keeps `links = "tree-sitter"`.
  - It was published once, on 2026-07-29, and has 39 downloads and no dependents. There are no tags or GitHub releases.
  - Its manifest's repository field names upstream tree-sitter.
- **Its base.**
  - It forks upstream master of 2026-02-04 (`c4acd92930`). That base contains v0.26.3 and lacks 379 upstream commits through v0.27.1, which semmetree runs today, and 408 through v0.27.2.
  - The missing commits change `parser.c`, `lexer.c`, `subtree.c`, `tree.c`, `tree_cursor.c`, `node.c`, `language.c` and `api.h`.
  - Among them are error-recovery fixes, each by its upstream title:
    - "sort error recovery reductions for deterministic ordering";
    - "restart recovery for invalid tokens in the error state";
    - "nest error children during recovery";
    - "accumulate error costs through hidden error nodes";
    - "check shifted stack versions during error recovery".
  - The rest are column-dependency fixes in balancing and after failed external scans, state on missing nodes, a cursor fix for later named siblings, and bounds checks on symbol and state ids.
- **What it rewrites.**
  - The Rust core (`lib/src_rust`) is 39 files and 19,867 lines, with 703 `unsafe` tokens.
  - It covers lexing, the parser and its GLR stack, subtree storage in a per-parse arena addressed by four-byte offsets, the tree, nodes, the cursor and changed ranges.
  - All 139 functions `api.h` declares are defined in Rust as `extern "C"`. The four allocator slots (`ts_current_malloc`, `_calloc`, `_realloc`, `_free`) are `#[no_mangle]` statics of the types `alloc.h` declares.
  - The only C left is a variadic lexer-log shim.
  - The query engine is a translated `query.rs` (4,419 lines). The repo's agent guide calls it "legacy/inactive", and its roadmap lists query and wasm as non-goals.
- **The ABI range.** It accepts languages of ABI 13 to 15, the same constants as upstream 0.27.1.
- **A build switch.** `TREE_SITTER_CORE_IMPL=c`, with `TREE_SITTER_C_CORE_SRC_DIR` pointing at a pre-rewrite `lib/src`, builds the C core instead. That C core is the port's base, not 0.27.1.
- **Its test grammars.** The fixture grammars are upstream's: bash, c, cpp, embedded-template, go, html, java, javascript, jsdoc, json, php, python 0.23.6, ruby, rust 0.24.0 and typescript 0.23.2. None is C#, regex or tree-sitter's query language, and none carries semmetree's grammar layers or scanners.
- **Open defects** in its tracker, both filed 2026-11-01, unanswered and unfixed:
  - **SIGSEGV in error recovery when parsing on several threads.**
    - The reporter kept one parser per thread and language, over 198,771 files of 12 grammars, on macOS arm64. The Rust core crashed in 7 of 7 runs; on one thread, and with the C core, the runs were clean.
    - The same report says trees were byte-identical to the C core, in declarations and error flags, over 319k files parsed on one thread.
  - **A process abort on a 4.9 MB file of hex literals** (C++ grammar). A parse whose subtree arena passes its 4 GiB bound calls an allocation-failure abort rather than returning `None`. The C core was still parsing the same file after 15 minutes.
- **Adoption.** ast-grep's own released crates still depend on upstream: `ast-grep-core` 0.51.3 (2026-11-16) on `tree-sitter ^0.27.0`, and so does ast-grep's workspace manifest.

## How semmetree uses tree-sitter today

```mermaid
flowchart TB
  subgraph codegen["codegen (stays)"]
    cli["tree-sitter CLI 0.27.1: generate"] --> pc["parser.c, grammar.json, node-types.json (ABI 15)"]
    cli2["tree-sitter CLI 0.27.1: build --wasm"] --> wasm["parser.wasm"]
    wts["web-tree-sitter 0.27.1"] --> facts["parser tables, corpus witnesses, tree shapes, generated metadata"]
    wasm --> wts
    wtsq["web-tree-sitter Query"] --> inv["bindings inventory (tools)"]
  end
  subgraph native["native"]
    gc["grammar crate: parser.c + scanner.c, TREE_SITTER_REUSE_ALLOCATOR"] --> addon["napi addon (cdylib)"]
    eng["semmetree-engine dylib: the tree-sitter crate, allocator slots, export list"]:::swap
    core["semmetree-core: read, hydrate, query walk, render"] --> eng
    addon --> eng
    addon --> core
  end
  pc --> gc
  classDef swap stroke-width:3px
```

- **Pins.**
  - The workspace has `tree-sitter = "0.27"` (locked 0.27.1) and `tree-sitter-language = "0.1.7"` (locked 0.1.9).
  - The walk probe has its own workspace and pins `tree-sitter = "=0.27.1"`.
  - npm has `tree-sitter-cli ^0.27.1` and `web-tree-sitter ^0.27.1`, in the root and in codegen.
  - The workspace manifest says the crate's minor version "moves with the npm `tree-sitter-cli` and `web-tree-sitter` pins".
- **One runtime per process.**
  - `semmetree-engine` is the only crate that declares tree-sitter. It re-exports it, and `semmetree-core` reaches it as `semmetree_engine::tree_sitter`.
  - Every grammar addon links the engine `dylib`, which holds the runtime and the allocator slots, per the shared engine library spec.
  - The engine's build script exports the runtime from one list: the `ts_*` functions `api.h` declares that the runtime's C sources define, wasm-only code excluded, plus the four slots. It finds those functions by scanning `DEP_TREE_SITTER_INCLUDE/../src/*.c`.
- **Grammars.** Each grammar crate compiles its `.smtree/src/parser.c` and `scanner.c` with `cc`, defining `TREE_SITTER_REUSE_ALLOCATOR`. All eight grammars ship a scanner, and every `parser.c` is ABI 15. Their sizes run from 98 KB (scm) to 31 MB (csharp).
- **The API semmetree calls** is concentrated in `semmetree-core` (`read.rs`, `nodes.rs`, `engine.rs`, `arena/hydrate.rs`, `arena/built.rs`, `query.rs`) and the parity tests. Generated grammar code names `tree_sitter::TreeCursor` in signatures and calls core's readers.
  - `clippy.toml` already confines kind ids, field ids, descendant indexes and byte offsets to the wrappers in `read` and `types::Span`.
  - Every parse passes no old tree.
  - There's no native use of tree-sitter's query engine, edits, changed ranges, included ranges, timeouts, cancellation or the logger.
  - No native code parses on two threads at once: no thread is spawned outside tests. Not checked: a test runner that loads an addon on worker threads. The arena-trees spec leaves threading to a spec of its own.
- **Storage.**
  - **Arena storage** parses fresh, finds the error regions, hydrates every record in one cursor pass and drops tree-sitter's tree inside the parse call (`Engine::read_records`).
  - **Object storage** keeps the tree (`ParsedTree`) and reads it lazily.
  - In both, a `NodeIndex` is tree-sitter's descendant index. So equal descendant numbering needs equal trees.

## The compatibility census

| what semmetree depends on | where | the port | checked |
|---|---|---|---|
| crate `tree-sitter` 0.27.1, library `tree_sitter`, `links = "tree-sitter"` | workspace dependency, declared by `semmetree-engine` only | `tree-sitter-sg` 0.27.0, library `tree_sitter`, same `links` key | read |
| generated parsers, ABI 15 (CLI 0.27.1) | `packages/<grammar>/.smtree/src/parser.c` | accepts ABI 13–15; its author: generated languages link unchanged | read; not built |
| external scanners, one per grammar, allocating through the runtime's slots | `scanner.c`, grammar crates' `build.rs` | its author: scanners work unchanged; the slots are `#[no_mangle]` statics of `alloc.h`'s types | read; not built |
| the engine's export list | `semmetree-engine/build.rs`, `runtime_functions` | the port's `src/` holds only `lib.c` and the log shim, so the scan finds no runtime function and the list would name only the four slots: the addons would not find the runtime's functions (not built). All 139 `api.h` functions are defined, so the list can come from `api.h` alone | read; **gap** |
| `Parser::new`, `set_language`, `parse(source, None)`, `language` | `engine.rs`, `arena/built.rs`, `query.rs` | same signatures; an old tree is ignored | read |
| `Tree::root_node`, `walk` | `engine.rs`, `nodes.rs` | same | read |
| `Node`: `kind_id`, `grammar_id`, `kind`, `id`, `is_named`, `is_extra`, `is_missing`, `is_error`, `has_error`, `parent`, `next_sibling`, `named_child_count`, `descendant_count`, `start_byte`, `end_byte`, `child_by_field_id` | `read.rs`, `nodes.rs`, `arena/hydrate.rs`, `engine.rs` | same signatures; `kind` returns `&'static str` where 0.27.1 ties it to the tree, which only widens | read |
| `Node::child_count` | two parity tests | returns `usize`; 0.27.1 returns `u32` | read; the two tests' types change |
| `TreeCursor`: `node`, `field_id`, `goto_first_child`, `goto_last_child`, `goto_next_sibling`, `goto_parent`, `goto_first_child_for_byte`, `descendant_index`, `goto_descendant`, `clone` | `read.rs`, `nodes.rs`, `arena/hydrate.rs` | same signatures | read |
| `Language`: `node_kind_for_id`, `id_for_node_kind`, `field_name_for_id`, `node_kind_is_named`, `field_count`, `From<LanguageFn>` | `read.rs`, `engine.rs`, grammar crates | same; names come back `&'static str` | read |
| `tree-sitter-language` 0.1 | grammar crates | depends on 0.1 | read |
| `Send` and `Sync` on `Parser`, `Tree`, `Node`, `TreeCursor`, `Language` | — | same impls | read |
| identical trees, and so descendant indexes | records, coordinates, `NodeIndex` | its author's fixtures and one outside report agree, on upstream grammars; it lacks 0.27.1's recovery fixes | not checked on semmetree's grammars |
| a parse on two threads at once | not done today | SIGSEGV in error recovery, per its tracker | read; not reproduced |
| an input that exhausts a parse's arena | — | aborts the process | read |
| tree-sitter's query engine | not used natively; tools use web-tree-sitter's | translated, called legacy/inactive | read |
| incremental parse, edits, changed ranges, included ranges, timeouts, cancellation, logger | not used | incremental reuse removed; the rest present (not checked how they behave) | read |
| wasm grammar loading in the native runtime | not used | removed | read |
| `Language::is_parseable`, `Parser::set_logger_unchecked`, `Query::deep_clone`, `QueryMatch::captures` | not used | absent | read |
| the tree-sitter CLI and web-tree-sitter at codegen and in tools | codegen, tools | out of scope; they stay upstream (call 5) | — |
| the walk probe's pin, `=0.27.1` | corpus reference run | must pin the runtime the addons link | read |

## Goals

1. semmetree's native runtime is the port. Every grammar's trees are identical to today's on every corpus file: kinds, ranges, fields, the named, extra, missing and error flags, and descendant indexes. Any difference is listed per file and ruled by the user.
2. No validator row moves, the JavaScript surface and the generated code are unchanged, and every record is word-identical.
3. The effect on parse, whole read, render, edit and peak RSS is measured per grammar on ARM64, and the user rules on it against call 1's answer.

## Non-goals

- Incremental parsing. semmetree never uses it, and the port removed it.
- The port's query engine.
- The tree-sitter CLI, the grammar DSL and how `parser.c` is generated.
- Threading. It has a spec of its own, and the port's thread defect is a risk to that spec (§ Risks).

## Anti-goals

- A tree that differs from today's without being reported.
- A process abort reachable from a parse, because it takes the whole Node process with it.
- Two runtimes linked into one process.
- A runtime semmetree forks and maintains, unless the user decides to (call 2).
- A corpus-run or validator row that moves without being reported, the walk probe's floor included.

## Approaches

**A. Swap the crate.**
- One line in the workspace manifest: `tree-sitter = { package = "tree-sitter-sg", version = "=0.27.0" }`. Then:
  - the engine's export list taken from `api.h`'s declarations, plus the four slots;
  - the walk probe's pin moved with it;
  - the two parity tests' `child_count` types.
- The comparison is two builds, today's and the swap's, run through the paired runner and the corpus reference run, which already compare two builds.

| source | what changes | what is measured | what can go wrong |
|---|---|---|---|
| today's tree | one dependency line, the engine's export list, one probe pin | both builds over every corpus | trees differ in error recovery; the A/B is two builds, not one |

**B. Both runtimes behind one interface.**
- **Not both in one image.** Each crate declares `links = "tree-sitter"` and defines the same `ts_*` symbols, so they can't link into one image. Both-at-once means a build-time choice, which is A's two builds again.
- **The cheap form lives in the engine.** A cargo feature chooses which crate the engine re-exports as `tree_sitter`, so one commit builds either runtime. Not checked: whether Cargo accepts two optional dependencies that each declare `links = "tree-sitter"` while only one is enabled.
- **The trait form costs more.** A trait in `semmetree-core` over parser, tree, node and cursor would reach every reader, generated code included. It buys nothing that two builds don't.
- `seam` already names the compiler's join seams, so this spec doesn't use it for this.

| source | what changes | what is measured | what can go wrong |
|---|---|---|---|
| one commit | an engine feature that chooses the crate | the same two builds, from one tree | Cargo may refuse the `links` pair even when optional (not checked) |

**C. Records straight from the port's parse.**
- semmetree would read the accepted parse out of the port's subtree storage into its records, skipping the public tree and cursor.
- **What it saves.** GLR and balancing still build the subtree tree, so the saving is the cursor walk and the published tree's bookkeeping. In ast-grep's profile, cursor traversal was 11.6% of worker CPU.
- **What it costs.** semmetree would either rewrite the cursor's rules for hidden nodes, aliases and fields over the port's internals, a second copy of one rule, or keep a fork of the port that exposes them. Either couples semmetree to private layouts of a runtime nobody has touched since August.

| source | what changes | what is measured | what can go wrong |
|---|---|---|---|
| a semmetree fork of the port | a private visit API, and hydrate over it | hydrate time and peak RSS | a second copy of the cursor's rules; private layouts move under semmetree |

**Recommended.**
- Spike S1 and S2 first (§ Proposed spikes).
- Then A, in B's engine-feature form if Cargo accepts it, so both builds come from one commit. A alone otherwise.
- C waits until A's numbers show the cursor walk matters to semmetree.

## What stays and what changes

- **Stays:**
  - the grammar DSL, `grammar.json`, and `parser.c` and `wasm` generation by the CLI;
  - the scanners;
  - web-tree-sitter at codegen and in the tools;
  - the napi layer, the records, the JavaScript API and the generated code.
- **Changes:**
  - the workspace dependency;
  - the engine build script's export list, from `api.h` instead of a scan of C sources (the rule it implements, every `api.h` function plus the slots, is unchanged);
  - the walk probe's pin;
  - two parity tests.
- **One fact, two pins.** The runtime version is pinned in the workspace and again in the walk probe's manifest. A check that they agree, or one derived from the other, keeps the probe measuring the runtime the addons ship.
- **Two runtimes in the system.** Codegen still parses with upstream (web-tree-sitter 0.27.1) for corpus witnesses, tree shapes and join seams, while the addons parse with the port. Codegen's facts assume the two build the same trees. Verification step 1 covers the witness sources too, and call 5 decides whether codegen moves.

## Verification

```mermaid
flowchart LR
  s1["walk probe A/B: per-file tree hash, node count, time, RSS"] --> s2["semmetree builds and loads on the port"]
  s2 --> gate["unit suite, validate:native, validate:history"]
  gate --> corpus["corpus reference run: 8 grammars x 3 copies, both builds"]
  corpus --> paired["paired runner on ARM64"]
  paired --> ruling["the user's ruling against call 1"]
```

1. **Identical trees.**
   - Parse every file of the eight corpora, every grammar's test corpus and codegen's corpus witnesses with both runtimes.
   - Hash each node in cursor order: grammar id, kind id, start and end byte, field id, the four flags and descendant index.
   - List each differing file with its first differing node.
   - Files with `ERROR` or `MISSING` regions are compared too, since the recovery fixes the port lacks live there.
2. **The pipeline gates.** The three-way verification the working standards require for a change to what the pipeline parses:
   - targeted probes;
   - `validate:history` across all grammars, compared by numbers;
   - the full unit suite, with any new failure isolated.

   A gate that fails stops the work for review.
3. **The corpus reference run,** with both builds. Fidelity, the share of files admitted, doesn't fall. Render and edit hashes agree across rounds and copies as today, and node counts agree between the deep read and the walk.
4. **The paired runner on ARM64,** the performance reference.
   - Three interleaved pairs, an A/A floor, and builds from the build store; benches run dist.
   - Like for like: the same semmetree commit, with only the runtime differing.
   - Rows: parse, whole read, render, edit, `$query`, deep read, the walk probe and peak RSS, per grammar.
   - x64 is measured at milestones.
5. **Robustness.** These are measured and reported, not gated, unless the user gates them in call 7:
   - two threads parsing at once;
   - the tracker's pathological file;
   - each corpus's largest file.

## Risks

- **Maintenance.**
  - The port has one author and no activity since 2026-08-12.
  - It has no releases, one published version, no dependents, and two crash reports unanswered since 2026-11-01.
  - ast-grep itself ships on upstream.
- **A falling-behind base.**
  - The port lacks 379 upstream commits, including recovery fixes semmetree runs today. Trees with errors are likely to differ, and fidelity may move (not checked).
  - Future upstream fixes reach semmetree only by a rebase someone has to make.
  - The runtime would no longer match the CLI and web-tree-sitter pins it is meant to move with.
- **Crashes.** A SIGSEGV when two threads parse at once, and a process abort when a parse's arena passes 4 GiB. A napi addon can't catch either.
- **Memory.**
  - Every peak RSS figure the author reports is higher on the port.
  - Object storage keeps tree-sitter's tree alive, so its memory follows the port's. Arena storage drops the tree in the call, so only its peak does.
  - The arena work's first motive was memory ("Tree-sitter's tree costs about 100 bytes per node").
- **The ecosystem.**
  - Because of `links = "tree-sitter"`, a Rust tool author can't combine the published `semmetree-<grammar>` crates (the Rust API spec) with any crate on upstream tree-sitter, `ast-grep-core` included.
  - On upstream they share one semver-compatible crate today.
- **Different grammars.**
  - The port's fixtures are upstream grammars. semmetree's carry its own layers, scanners and derived conflicts, and include csharp's 31 MB parser, regex and scm.
  - Its "deterministic window" speedup depends on how rarely a parse forks. Not checked how often semmetree's parsers fork.
- **The gain may not transfer.** What share of semmetree's corpus phases is tree-sitter's parse and walk isn't measured. The walk probe floor and a profile give it (S1).

## Calls for the user

1. **What should the swap buy?** Speed, memory, a runtime semmetree can change (C), a Rust-only runtime, or something else. The gate follows from the answer.
2. **The port as it stands, a semmetree fork, or wait?**
   - As it stands: unmaintained, behind upstream, two open crash reports.
   - A semmetree fork: rebased on upstream 0.27, with both crashes fixed.
   - Wait for upstream or ast-grep to adopt it.
   - Recommended: S1 and S2 now; the shipped runtime moves only once both crashes are fixed and the base is current.
3. **The approach.** A, with B's engine feature if Cargo allows it (recommended), or C later.
4. **The acceptance gate.**
   - Identical trees, except listed recovery differences the user rules on.
   - A speed threshold per row.
   - An RSS ceiling, since the port uses more memory in every measurement its author gives.
5. **Codegen's runtime.** Keep upstream web-tree-sitter at codegen, which leaves two runtimes in the system (recommended while S1 runs), or build codegen's wasm from the port's web binding, which is unpublished.
6. **The published Rust crates.** Ship them on the port and shut out crates on upstream tree-sitter, or keep them on upstream.
7. **Abort policy.** Accept that a parse can abort the process, add a guard semmetree owns (an input-size limit, say), or fix the port so the parse returns `None`.

## Proposed spikes

Not yet (the user, 2026-12-10).


- **S1, the walk probe A/B.**
  - Build the walk probe twice against all eight grammars' `parser.c` and `scanner.c`: `=0.27.1`, and `tree-sitter-sg =0.27.0`.
  - Over the eight corpora, compare per-file tree hashes and node counts, and measure parse, walk and drop time and peak RSS.
  - One CI job per grammar. It answers whether the trees are identical, and what the runtime alone gains on semmetree's grammars.
- **S2, semmetree on the port.**
  - On a scratch branch, swap the dependency, derive the export list from `api.h`, and build the eight addons.
  - Run the unit suite, `validate:native` and `validate:history`.
  - It answers whether the engine loads, and whether anything moves.
- **S3, the paired runner on ARM64** over S2's build, if S1 and S2 pass.
- **S4, robustness.** Two threads parsing at once, the tracker's pathological file, and each corpus's largest files, on both runtimes.
