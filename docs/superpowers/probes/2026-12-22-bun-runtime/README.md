# Sittir on Bun

**Use Bun AOT for short-lived Rust codemods on Linux x64 where startup matters. Keep the existing napi-rs interface.** The same JavaScript distributions and native libraries ran on Node, Bun and a standalone executable built with `bun compile`. This experiment changes no published package, native engine, CI job or package manager.

## Try the codemod

Use Linux x64 glibc with Node 24 and Bun 1.5.0. Start at the root of a built Sittir checkout. See [Development](../../../../DEVELOPMENT.md) for `pnpm run setup` and `pnpm build`. To reproduce the exact build, use a clean checkout of the [tested revision](https://github.com/refactory-lang/sittir/commit/b7db4fcaae5f3ab2ffbaa78918641722a3712280) with both CI archives below extracted at its root. Pass that checkout as the workspace argument in place of `"$PWD"`. The probe can live in a separate checkout.

```bash
probe=docs/superpowers/probes/2026-12-22-bun-runtime
out=$(mktemp -d)
node "$probe/prepare.mjs" "$PWD" "$out/test"
(
  cd "$out/test"
  bun compile probe/expose.mjs --asset=packages/rust/native --outfile="$out/expose-aot"
)
printf 'fn greet() {}\n' | "$out/expose-aot" greet
```

This prints `pub fn greet() {}`. The optional second argument selects `arena` (default) or `object`. The tool reads UTF-8 on stdin and writes only to stdout. It requires exactly one top-level function with the supplied name. Existing `pub` is a no-op. Diagnostics, restricted visibility and ambiguous source matches cause a nonzero exit with empty stdout.

Reprinting the whole statement list changed blank lines and trailing newlines in this build. The codemod renders the edited function, checks that only `pub ` was inserted, replaces a unique verbatim match and reparses to check the target. It declines to guess if the printer normalized bytes inside the original function.

## Run the comparison

Use a C++17 compiler and Node 24 headers for the small diagnostic addon. Set `NODE_HEADERS` to the directory containing `node_api.h` if it is outside the Node installation. Use a fresh output directory on a filesystem that allows loading shared libraries.

```bash
probe=docs/superpowers/probes/2026-12-22-bun-runtime
out=$(mktemp -d)
bash "$probe/run.sh" "$PWD" "$out/run"
cat "$out/run/results.json"
```

The runner stages copies of the distributions, native libraries, loaders and manifests. It applies each package's publish export map to the staged copy so workspace TypeScript is never loaded. The comparison uses local builds from the staged packages. Compiler warnings about optional fallback packages and dynamic paths are possible. Each binary must run from an empty working directory with an isolated home, no Node or Bun on PATH and no disk transpiler cache.

- [Compatibility](compat.mjs) compares ordered descendants and exact round trips for one Rust, TypeScript, Python, regex and SCM fixture per storage mode. Rust adds a query predicate, building, renaming, reparsing, malformed input, scope invalidation and two worker lifecycles. All three hosts passed, including the five-grammar AOT executable.
- [CLI checks](compare.mjs) verify stdout, stderr and exit status for ten inputs in each storage mode on four targets. All 80 cases passed.
- [The workload](workload.mjs) and the [buffer probe](native/lifetime.mjs) each have their own AOT entry. The ordinary launcher is a CLI-only baseline.

## Packaging and measurements

[Bun's AOT compiler](https://bun.com/docs/compiler/compatibility) needs explicit assets for linked workspace packages. Without the native directory, this staged build found the addon and failed to load `libsittir_engine.so`. With the asset, Bun materialized the addon, engine and Rust standard library under the temporary directory and reused them. This cache occupied about 22 MiB. The executable needs writable temporary storage that permits loading native code.

[The earlier launcher](compile.mjs) uses `bun build --compile` to embed a JavaScript bundle, loader and libraries. It extracts about 29 MiB on each invocation, imports the JS and removes the files on ordinary exits. A hard kill can leave them behind. The timing gap below includes both compilation and packaging differences.

| CLI host | End to end, ms | Executable, MiB |
| --- | ---: | ---: |
| Node 24.24.0 | 266.2 | — |
| Bun 1.5.0 | 244.1 | — |
| Bun launcher | 232.5 | 181.7 |
| Bun AOT | 36.5 | 108.6 |

Each CLI cell measures a fresh process through exit for one verified arena edit. Each median covers 15 launches in rotating order on a warm filesystem with tmpfs temporary storage. The AOT median with a new empty temporary directory for each launch was 32.2 ms over 11 additional launches. The warm and empty-cache samples overlap, so this does not isolate an extraction cost. These are local measurements on a Linux x64 Xeon Platinum 8573C host. [Raw samples](results.json) include both storage modes, runtime versions and the native diagnostics.

| Warm arena operation | Node | Bun | Bun AOT |
| --- | ---: | ---: | ---: |
| Parse, µs | 2,195.2 | 2,290.2 | 2,405.8 |
| Read, µs | 762.3 | 734.4 | 576.2 |
| Query, µs | 1,223.5 | 1,456.9 | 1,462.8 |
| Build and render, µs | 53.2 | 177.7 | 23.8 |
| Edit and render, µs | 370.4 | 623.6 | 247.6 |
| Parse, edit and render, µs | 2,853.6 | 2,958.8 | 2,375.0 |
| RSS after workload, MiB | 111.9 | 93.2 | 71.6 |
| RSS after 200 extra cycles, MiB | 120.8 | 89.4 | 71.9 |

In this run AOT reduced end-to-end time, read time and edit time. Node had lower medians for isolated parsing and queries. The warm input contains 64 Rust functions (2,486 bytes). Each time is the median of five process means, each with 15 warmups and 60 measured iterations. Read visits all names and statement lists. Query counts calls to `log`. Build creates and renders one empty function. Edit renames and renders only the first function. The combined operation parses the whole input first. Isolated read, query and edit receive a fresh parse outside the timer. Scope setup, disposal, assertions and forced collections are untimed.

RSS includes the VM and native allocations. Samples follow forced collection at the end of the workload and after 200 extra parse/edit/render cycles. Two samples cannot establish leak freedom. This synthetic workload gives no throughput guarantee for large projects.

## What crosses the native boundary

The tested build uses napi-rs (`napi` 3.16.1, Node-API 10). Bun supplies its own [Node-API implementation](https://bun.com/docs/runtime/node-api). We used the same prebuilt grammar addons on every host. The observations below distinguish the installed binding from a separate Node-API diagnostic.

**Actual Sittir arena.** The root and its function returned the same 1,024-word `Uint32Array` over an ordinary `ArrayBuffer`. A retained four-byte sibling remained attached immediately after scope close. In one trial we then disposed the engine and the sibling detached. In another, attempting to render the released root threw and the sibling was already detached when checked again. The saved name, built function and edited function also rejected access. A standalone built identifier still rendered. These observations matched on Node, Bun and Bun AOT. Detached views alone tell us nothing about when the backing bytes were freed.

**Isolated Node-API diagnostic.** [The C++ addon](native/lifetime.cc) exports a 4 KiB native allocation as an external `ArrayBuffer`, keeps a strong reference, and verifies that native code can observe a typed-array write after collection. It detaches with two live views, checks that both become empty and rejects a stale borrow. Each scenario runs in its own process. Worker shutdown loads the addon in its own environment. No arena is shared between workers.

| Observation | Node 24.24.0 | Bun 1.5.0 | Bun AOT |
| --- | ---: | ---: | ---: |
| Finalizers observed inside native detachment | 0/128 | 128/128 | 128/128 |
| Freed exactly once by the collection checkpoint | 128/128 | 128/128 | 128/128 |
| JS transfer succeeded with a strong native pin | Yes | Yes | Yes |
| Pinned buffer finalized before the cleanup marker on shutdown | Yes | No | No |
| Pinned buffer finalized by worker exit | Yes | Yes | Yes |

**Implications for TextRef.** The [lifetime design](../../specs/2026-12-16-textref-rendered-text-design.md#8-separate-native-bytes-buffer-lifetime-and-chunk-id-reuse) separates logical retirement, deallocation and ID reuse. End borrows and stop lookup before detachment. A successful detach does not give Rust permission to free the bytes. The [external buffer finalizer](https://nodejs.org/api/n-api.html#napi_create_external_arraybuffer) owns that release and may have already run when the call returns. It must be independent of the engine and reusable chunk IDs. Do not assume a cleanup hook precedes every finalizer. Keep raw backing views private because pinning does not prevent transfer. A cross-worker `SharedArrayBuffer` would change the concurrency and revocation model. These checks do not validate the in-progress TextRef implementation.

**Next boundary experiment.** Profile a portable UTF-8 byte input path on both hosts. The tested parser accepts strings and rejected `Uint8Array` and Node `Buffer` in a separate manual check. [Bun.file().bytes()](https://bun.com/guides/read-file/uint8array) could supply bytes to a future overload. Borrow them only for a synchronous call and retain private immutable source bytes for long-lived references. [Bun FFI](https://bun.com/docs/runtime/ffi) offers pointer-backed views but is experimental. Its release callback can run on a GC thread. The existing shared view already avoids a per-record copy, so there is no measured case here for a second native interface.

## Build inputs

[CI run 51184097180](https://github.com/refactory-lang/sittir/actions/runs/51184097180) on [b7db4fc](https://github.com/refactory-lang/sittir/commit/b7db4fcaae5f3ab2ffbaa78918641722a3712280), Linux x86-64 glibc. The manifests and native loaders came from the same revision. Both downloaded ZIP checksums matched CI.

| Artifact | SHA-256 |
| --- | --- |
| [workspace-build](https://github.com/refactory-lang/sittir/actions/runs/51184097180/artifacts/17602143927) | `569a7616c74374a1c8586a3169e250e8203808c4e80aca10e690fac948ed6fb4` |
| [bindings-x86_64-unknown-linux-gnu](https://github.com/refactory-lang/sittir/actions/runs/51184097180/artifacts/17603315351) | `354af900d310b019b4c1e0b55cbdc41ae9d848400df40e8235ac6ce32ded0673` |

The experiment covers a consumer of the native API. The full repository CLI, generator, test runner, package installation and other operating systems remain untested under Bun.
