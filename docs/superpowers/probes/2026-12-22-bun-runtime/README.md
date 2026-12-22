# Sittir on Bun

This probe runs a Rust codemod under Node, Bun and a self-contained Bun executable. All three use the same Sittir JavaScript distribution and native Rust binding. The repository's package manager, build and published API stay unchanged.

**Recommendation.** Keep Node as the default and test Bun as a second runtime for short-lived tools. Across 30 launches per host, median wall time was 283.5 ms for Node, 249.6 ms for Bun and 248.1 ms for the standalone executable. Individual launches overlapped substantially. Bun beat Node in 16 of 30 rounds. The warmed parse/edit/render winner changed between runs in both storage modes. The clearest repeatable advantage was lower resident memory on this workload. Packaging is useful when the target machine lacks a JavaScript runtime, at the cost of a large binary and temporary extraction.

## What worked

- Rust, TypeScript, Python, regex and SCM parsed and round-tripped one fixture each. Traversal order agreed across runtimes and both storage modes. Rust also passed a query predicate, building, renaming, reparsing, malformed input and two worker lifecycles per runtime.
- All 60 codemod checks passed. Each host ran ten cases in both arena and object storage. Success requires the expected bytes, exit status and empty stderr. Refusals require empty stdout, status 1 and the expected diagnostic.
- The Linux x64 GNU executable ran with an empty working directory and no Node or Bun on PATH. It weighs 190,523,920 bytes (181.7 MiB). The native loader expects files beside the JavaScript bundle. The launcher extracts about 29 MiB per invocation to a private temporary directory, then deletes it on normal success or failure. The temporary filesystem must allow loading shared libraries. A hard kill can leave files behind.

## Try it on Linux x64 glibc

Start from the repository root with Node 24, Bun 1.5.0 and a built workspace. A fresh checkout can use `pnpm run setup` and `pnpm build` as described in [Development](../../../../DEVELOPMENT.md). Alternatively, extract the two matching CI archives below into a clean checkout of their source revision and pass that checkout as the workspace argument to `prepare.mjs`. The probe itself can live in a separate checkout.

```bash
probe=docs/superpowers/probes/2026-12-22-bun-runtime
out=$(mktemp -d)
node "$probe/prepare.mjs" "$PWD" "$out/test"
p="$out/test/probe"
printf 'fn greet() {}\n' | bun "$p/expose.mjs" greet
printf 'fn greet() {}\n' | node "$p/expose.mjs" greet object
bun "$p/compile.mjs" "$p/expose.mjs" "$out/expose"
printf 'fn greet() {}\n' | "$out/expose" greet
```

Each command that reads Rust prints `pub fn greet() {}`. The optional second argument selects `arena` (default) or `object`. The tool reads UTF-8 on stdin and writes only to stdout. It never edits the input file.

The codemod requires exactly one top-level function with the supplied name. Existing `pub` is a no-op. It refuses restricted visibility, parse diagnostics and ambiguous source matches. Reprinting the complete statement list changed whitespace in the tested build, including blank lines and trailing newlines. The tool instead renders the edited function, verifies that only `pub ` was inserted, splices it at a unique verbatim match and reparses to check the target. It declines to guess when a multiline function renders with normalized line endings.

## Reproduce the comparison

Use a C++17 compiler and Node 24 headers. Set `NODE_HEADERS` to the directory containing `node_api.h` if it is outside the Node installation. The same small diagnostic addon runs on both hosts.

```bash
headers=${NODE_HEADERS:-"$(dirname "$(command -v node)")/../include/node"}
c++ -std=c++17 -Wall -Wextra -Werror -shared -fPIC -I "$headers" \
  "$p/native/lifetime.cc" -o "$out/lifetime.node"
node "$p/compare.mjs" "$(command -v bun)" "$out/expose" "$out/lifetime.node" \
  > "$out/results.json"
```

`prepare.mjs` stages only the built distributions, manifests, native loaders, Linux bindings and their shared libraries outside the checkout. It applies the publish export maps to these temporary copies so imports use the built JavaScript. `compare.mjs` runs the compatibility checks, native lifetime probe, CLI tests and measurements in sequence. It exits on failed assertions.

## Measurements

Two complete runs on a Linux x64 Xeon Platinum 8573C host used identical packages. The second run started from freshly extracted CI archives. Each pair in the warm timing and RSS tables gives run 1 / run 2.

| Fresh CLI, ms | Run 1 | Run 2 |
| --- | ---: | ---: |
| Node 24.24.0 | 283.7 | 281.9 |
| Bun 1.5.0 | 238.8 | 251.9 |
| Standalone Bun | 258.5 | 246.7 |

Each CLI sample measures process creation through exit for a complete arena-mode edit including verification and output. The table reports medians of 15 launches per host, rotating order, with a warm filesystem, a tmpfs temporary directory and Bun's disk transpiler cache disabled. A fresh process does not imply cold filesystem caches.

| Warm operation, µs | Node arena | Bun arena | Node object | Bun object |
| --- | ---: | ---: | ---: | ---: |
| Parse | 2,253.7 / 2,875.7 | 3,050.6 / 2,926.4 | 1,230.2 / 1,124.8 | 1,225.3 / 1,276.1 |
| Read | 675.9 / 963.2 | 891.8 / 959.0 | 3,199.7 / 3,131.1 | 2,513.4 / 2,688.8 |
| Query | 1,243.8 / 1,601.9 | 1,700.1 / 1,767.8 | 2,099.3 / 2,393.3 | 2,058.7 / 2,054.9 |
| Build and render | 65.0 / 101.9 | 173.8 / 243.8 | 108.6 / 72.7 | 101.6 / 118.8 |
| Edit and render | 383.4 / 452.3 | 469.6 / 592.4 | 2,129.3 / 1,699.3 | 1,760.6 / 1,927.2 |
| Parse, edit and render | 2,781.2 / 3,790.3 | 3,441.5 / 3,397.2 | 3,986.2 / 3,041.8 | 3,674.5 / 3,333.0 |

The warmed workload uses 64 Rust functions (2,486 bytes). Each cell is the median of five fresh process means. Each process warms up for 15 iterations and times 60 per operation, with a new scope for each iteration. Read, query and edit receive a fresh parse outside the timer. Read visits each name and body statement list. Query counts calls to `log`. Build creates and renders one empty function. Edit renames and renders only the first function. The combined case includes parsing the entire input. Scope setup, disposal, assertions and forced collections are outside the timers.

| RSS, MiB | Node arena | Bun arena | Node object | Bun object |
| --- | ---: | ---: | ---: | ---: |
| After workload | 112.1 / 112.2 | 92.6 / 90.8 | 203.8 / 203.7 | 183.3 / 183.7 |
| After 200 more cycles | 114.6 / 114.1 | 89.2 / 89.3 | 204.2 / 203.8 | 180.4 / 182.0 |

RSS is sampled after forced collection at the end of the timed workload and again after 200 extra parse/edit/render cycles and collection. It includes the VM and native memory. These two observations cannot establish leak freedom. Timing and memory are specific to this host, build and workload. See [results.json](results.json) for both reports, one per array element.

## External buffer lifetime

The separate Node-API 10 addon pins an external ArrayBuffer through forced GC, verifies its contents on a later borrow, detaches it with two live typed views and checks that both views are empty and a stale borrow fails. It also leaves a buffer pinned during process and worker shutdown in separate runs.

| Observation | Node 24.24.0 | Bun 1.5.0 |
| --- | ---: | ---: |
| Finalizers inside the detach call | 0/128 | 128/128 |
| Freed exactly once by the collection checkpoint | 128/128 | 128/128 |
| Pinned buffer finalized before environment cleanup on shutdown | Yes | No |
| Pinned buffer finalized by worker exit | Yes | Yes |

This exercises a lifetime pattern in isolation. The in-progress TextRef implementation still needs its own integration run. For that path, finish native borrows before detachment and let the finalizer release its own allocation without depending on environment state or callback order. Treat these results as observed behavior, never a guarantee about future runtime versions.

## Build inputs

[CI run 51184097180](https://github.com/refactory-lang/sittir/actions/runs/51184097180) on [b7db4fc](https://github.com/refactory-lang/sittir/commit/b7db4fcaae5f3ab2ffbaa78918641722a3712280), Linux x86-64 glibc. The manifests and native loaders came from the same revision. Both downloaded ZIP checksums matched CI.

| Artifact | SHA-256 |
| --- | --- |
| [workspace-build](https://github.com/refactory-lang/sittir/actions/runs/51184097180/artifacts/17602143927) | `569a7616c74374a1c8586a3169e250e8203808c4e80aca10e690fac948ed6fb4` |
| [bindings-x86_64-unknown-linux-gnu](https://github.com/refactory-lang/sittir/actions/runs/51184097180/artifacts/17603315351) | `354af900d310b019b4c1e0b55cbdc41ae9d848400df40e8235ac6ce32ded0673` |

The experiment covers a consumer of the native API. The full repository CLI, generator, test runner, package installation and other operating systems remain untested under Bun.
