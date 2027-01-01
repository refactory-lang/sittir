# Semmetree on Bun

**Compile short-lived codemods with `semmetree compile`, which writes a stable Bun executable with bytecode. Use `--aot` only when a launch must be faster still or the file smaller: Bun marks that compiler as experimental.** One edit of a small Rust file, from launch to exit, took 53 ms with bytecode, 24 ms with AOT and 198 ms on Node. The stable executable already gives most of that gain, and the remaining 29 ms matters only to a tool that is launched many times.

The napi-rs interface and the native libraries are the same on every host. Semmetree's command line, generator, validators and tests also run on Bun. Node stays the default, and pnpm stays the package manager.

## Try the codemod

Use Linux x64 glibc with Node 24 and Bun 1.5.0. Start at the root of a built Semmetree checkout. See [Development](../../../../DEVELOPMENT.md) for `pnpm run setup` and `pnpm build`. To reproduce the exact build, use a clean checkout of the [tested revision](https://github.com/refactory-lang/sittir/commit/b7db4fcaae5f3ab2ffbaa78918641722a3712280) with both CI archives below extracted at its root. Pass that checkout to `prepare.mjs` and `run.sh` in place of `"$PWD"`. The probe and the `semmetree` command come from the current checkout.

```bash
probe=docs/superpowers/probes/2026-12-22-bun-runtime
out=$(mktemp -d)
node "$probe/prepare.mjs" "$PWD" "$out/test"
pnpm exec tsx packages/cli/src/cli.ts compile "$out/test/probe/expose.mjs" --outfile "$out/expose"
printf 'fn greet() {}\n' | "$out/expose" greet
```

This prints `pub fn greet() {}`. Add `--aot` to compile with Bun's experimental ahead-of-time compiler. The optional second argument selects `arena` (default) or `object`. The tool reads UTF-8 on stdin, writes the result to stdout and reports errors on stderr. It requires exactly one top-level function with the supplied name. Existing `pub` is a no-op. Diagnostics, restricted visibility and ambiguous source matches cause a nonzero exit with empty stdout.

An unedited root prints as its source, with LF line endings. Setting its statement list, even to the same items, lays out every gap in the list again, next to the edited function or not. Each pair of items gets the larger of the printer's own gap and the source's, up to two blank lines. The printer's own gap is one blank line after a function, a struct with braces, an enum, a trait, an `impl` or an inline module, and none after other items such as `use` or `const`. So adjacent functions gain a blank line, adjacent `use` lines stay adjacent, and three blank lines become two. Editing the first or last item also drops the blank lines before or after the list. The codemod renders the edited function, checks that only `pub ` was inserted, replaces a unique verbatim match and reparses to check the target. It declines to guess if the printer normalized bytes inside the original function.

## Run the comparison

Use a C++17 compiler and Node 24 headers for the small diagnostic addon. Set `NODE_HEADERS` to the directory containing `node_api.h` if it is outside the Node installation. Use a fresh output directory on a filesystem that allows loading shared libraries.

```bash
probe=docs/superpowers/probes/2026-12-22-bun-runtime
out=$(mktemp -d)
bash "$probe/run.sh" "$PWD" "$out/run"
cat "$out/run/results.json"
```

The runner stages copies of the distributions, native libraries, loaders and manifests. It applies each package's publish export map to the staged copy so workspace TypeScript is never loaded. The comparison uses local builds from the staged packages. `semmetree compile` prints the compiler's warnings about the codemod itself and leaves out those about Semmetree's own packages. Every program runs in the same new temporary directory, which is also its home, with no Node or Bun on PATH. Bun keeps its default transpiler cache there, so its startup is measured with the cache filled.

- [Compatibility](compat.mjs) compares ordered descendants and exact round trips for one Rust, TypeScript, Python, regex and SCM fixture per storage mode. Rust adds a query predicate, building, renaming, reparsing, malformed input, scope invalidation and two worker lifecycles. All four hosts passed, including the five-grammar executables.
- [CLI checks](compare.mjs) verify stdout, stderr and exit status for ten inputs in each storage mode on Node, Bun and both executables. All 80 cases passed.
- [The workload](workload.mjs) and the [buffer probe](native/lifetime.mjs) are compiled both ways too. The buffer probe loads its own addon, so `run.sh` compiles it with Bun directly.

## Packaging and measurements

`semmetree compile` writes both executables. It embeds each grammar's addon with the engine and Rust standard library that the addon links. The first run writes them side by side to one directory per grammar and build under the temporary directory, and later runs reuse them. Bun alone is not enough: a stable executable unpacks an embedded `.node` file without the libraries beside it. The executable needs writable temporary storage that permits loading native code.

Bytecode is part of Bun's stable `bun build --compile`. AOT is a separate compiler that [Bun marks as experimental](https://bun.com/docs/compiler/compatibility).

| CLI host | End to end, ms | Range, ms | First run, ms | Executable, MiB |
| --- | ---: | ---: | ---: | ---: |
| Node 24.24.0 | 198.5 | 191.7–226.9 | — | — |
| Bun 1.5.0 | 133.7 | 125.8–155.2 | — | — |
| Executable, bytecode | 52.8 | 50.8–68.2 | 81.9 | 188.8 |
| Executable, AOT (experimental) | **23.9** | 22.1–32.3 | **37.3** | **108.3** |

Each time covers a fresh process, from launch to exit, for one verified arena edit. The median and range are of 15 launches, with the four hosts taking turns to go first. By then the libraries were unpacked, and Node and Bun had their files in the filesystem cache. The first-run column is the median of 11 launches that each started with an empty temporary directory but with the executable already in the filesystem cache. So it includes unpacking 22 MiB but not reading the executable from disk. An executable with five grammars unpacks 72 MiB.

| Warm arena operation, µs or MiB | Node | Bun | Bytecode | AOT |
| --- | ---: | ---: | ---: | ---: |
| Parse, µs | 2,038.1 | 2,067.7 | 2,000.7 | 2,090.1 |
| Read, µs | 669.7 | 526.2 | 556.9 | 478.6 |
| Query, µs | 1,266.3 | 1,223.3 | 1,223.2 | 1,045.8 |
| Build and render, µs | 89.5 | 114.8 | 125.5 | **16.5** |
| Edit and render, µs | 359.1 | 461.5 | 398.8 | **212.1** |
| Parse, edit and render, µs | 2,648.7 | 2,338.3 | 2,401.1 | 2,144.2 |
| RSS after workload, MiB | 132.4 | 93.3 | 86.1 | **54.9** |
| RSS after 200 extra cycles, MiB | 133.9 | 89.9 | 85.1 | **55.1** |

A value is bold only where its five samples lie entirely below those of the other three hosts. By that test AOT is faster at building and at editing, and uses the least memory. The samples of parsing, reading, querying and the combined parse, edit and render overlap, so this run shows no fastest host for them. A second run gave bold values in the same places.

The warm input contains 64 Rust functions (2,486 bytes). Each time is the median of five process means, each with 15 warmups and 60 measured iterations. Read visits all names and statement lists. Query counts calls to `log`. Build creates and renders one empty function. Edit renames and renders only the first function. The combined operation parses the whole input first. Isolated read, query and edit receive a fresh parse outside the timer. Scope setup, disposal, assertions and forced collections are untimed.

RSS includes the VM and native allocations. Samples follow forced collection at the end of the workload and after 200 extra parse/edit/render cycles. Two samples cannot establish leak freedom. This synthetic workload gives no throughput guarantee for large projects.

These are local measurements on one Linux x64 machine with four Xeon cores at 2.10 GHz. [Raw samples](results.json) include both storage modes and the native diagnostics.

## What crosses the native boundary

The tested build uses napi-rs (`napi` 3.16.1, Node-API 10). Bun supplies its own [Node-API implementation](https://bun.com/docs/runtime/node-api). We used the same prebuilt grammar addons on every host. The observations below distinguish the installed binding from a separate Node-API diagnostic.

**Actual Semmetree arena.** The root and its function returned the same 1,024-word `Uint32Array` over an ordinary `ArrayBuffer`. A retained four-byte sibling remained attached immediately after scope close. In one trial we then disposed the engine and the sibling detached. In another, attempting to render the released root threw and the sibling was already detached when checked again. The saved name, built function and edited function also rejected access. A standalone built identifier still rendered. These observations matched on Node, Bun and both executables. Detached views alone tell us nothing about when the backing bytes were freed.

**Isolated Node-API diagnostic.** [The C++ addon](native/lifetime.cc) exports a 4 KiB native allocation as an external `ArrayBuffer`, keeps a strong reference, and verifies that native code can observe a typed-array write after collection. It detaches with two live views, checks that both become empty and rejects a stale borrow. Each scenario runs in its own process. Worker shutdown loads the addon in its own environment. No arena is shared between workers.

| Observation | Node 24.24.0 | Bun 1.5.0 | Bytecode | AOT |
| --- | ---: | ---: | ---: | ---: |
| Finalizers observed inside native detachment | 0/128 | 128/128 | 128/128 | 128/128 |
| Freed exactly once by the collection checkpoint | 128/128 | 128/128 | 128/128 | 128/128 |
| JS transfer succeeded with a strong native pin | Yes | Yes | Yes | Yes |
| Pinned buffer finalized before the cleanup marker on shutdown | Yes | No | No | No |
| Pinned buffer finalized by worker exit | Yes | Yes | Yes | Yes |

**Implications for TextRef.** The [lifetime design](../../specs/2026-12-16-textref-rendered-text-design.md#8-separate-native-bytes-buffer-lifetime-and-chunk-id-reuse) separates logical retirement, deallocation and ID reuse. End borrows and stop lookup before detachment. A successful detach does not give Rust permission to free the bytes. The [external buffer finalizer](https://nodejs.org/api/n-api.html#napi_create_external_arraybuffer) owns that release and may have already run when the call returns. It must be independent of the engine and reusable chunk IDs. Do not assume a cleanup hook precedes every finalizer. Keep raw backing views private because pinning does not prevent transfer. A cross-worker `SharedArrayBuffer` would change the concurrency and revocation model. These checks do not validate the in-progress TextRef implementation.

**Next boundary experiment.** Profile a portable UTF-8 byte input path on both hosts. The tested parser accepts strings and rejected `Uint8Array` and Node `Buffer` in a separate manual check. [Bun.file().bytes()](https://bun.com/guides/read-file/uint8array) could supply bytes to a future overload. Borrow them only for a synchronous call and retain private immutable source bytes for long-lived references. [Bun FFI](https://bun.com/docs/runtime/ffi) offers pointer-backed views but is experimental. Its release callback can run on a GC thread. The existing shared view already avoids a per-record copy, so there is no measured case here for a second native interface.

## Build inputs

[CI run 51184097180](https://github.com/refactory-lang/sittir/actions/runs/51184097180) on [b7db4fc](https://github.com/refactory-lang/sittir/commit/b7db4fcaae5f3ab2ffbaa78918641722a3712280), Linux x86-64 glibc. The manifests and native loaders came from the same revision. Both downloaded ZIP checksums matched CI.

| Artifact | SHA-256 |
| --- | --- |
| [workspace-build](https://github.com/refactory-lang/sittir/actions/runs/51184097180/artifacts/17602143927) | `569a7616c74374a1c8586a3169e250e8203808c4e80aca10e690fac948ed6fb4` |
| [bindings-x86_64-unknown-linux-gnu](https://github.com/refactory-lang/sittir/actions/runs/51184097180/artifacts/17603315351) | `354af900d310b019b4c1e0b55cbdc41ae9d848400df40e8235ac6ce32ded0673` |

The measurements use that build of the native API, and the compiler and command line of the current checkout. `bun install`, macOS, Windows, musl and ARM64 remain untested. `tool paired-refs` needs Node.
