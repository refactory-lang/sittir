# Semmetree in a browser worker

Experimental host for the [browser engine and playground design](https://github.com/refactory-lang/sittir/pull/1857).
This does not publish a browser entry point or change the default Node or Bun backend.
The prototype in the design PR remains an offline mockup.

**Use object storage by default.** The comparison also exercises arena storage. The Wasm
adapter makes a detachable JavaScript copy for each live arena buffer. It synchronizes
those copies on every engine call. The native Node and Bun paths do not use the adapter.

## Reproduce

Use a built checkout with matching grammar packages (`dist`, native addons and loaders),
the repository's pinned Rust toolchain and Node 26. Install the Rust target with
`rustup target add wasm32-wasip1` and set `WASI_SDK_PATH` to WASI SDK 35.
This probe's separate npm lockfile pins the N-API runtime and the supporting C archive together.
It sits outside workspace pnpm checks. The probe installs those dependencies and supplies
`EMNAPI_LINK_DIR` to the Rust build. For a standalone build, point that variable at the directory
containing emnapi v2's single-threaded `libemnapi-basic-napi-rs.a` for wasm32-wasip1.
Run from the repository root.

```sh
probe=docs/superpowers/probes/2026-12-29-wasm-runtime
export WASI_SDK_PATH=/path/to/wasi-sdk
bash "$probe/run.sh"
python3 -m http.server 8674 --bind 127.0.0.1 --directory "${CARGO_TARGET_DIR:-target}/wasm"
```

Open [the local worker comparison](http://127.0.0.1:8674/).
Use `?langs=typescript,python` to run just the translation pair.
Each grammar initializes in two fresh dedicated module workers sequentially.
The page compares the order and contents of the results with the native JSON fixtures.
It terminates each worker after its test, on error or after 90 seconds.
Keep workers separate because each grammar statically links its own engine and owns its handles.
The Node harness uses the same browser bundles, and the browser never contacts a running Semmetree service.

## Coverage

- The [build script](../../../../rust/build-wasm.sh) discovers grammar crates and checks WASI reactor and N-API registration exports. Both storage modes are built into each artifact. Rust warns that it skips the engine dylib on this target. The grammar statically links the rlib.
- [Shared cases](cases.mjs) check exact round trips and ordered descendant kinds on TypeScript, Python, Rust, C#, Go, Java, regex and SCM. The six grammars with portable bindings also compare full projected structures. Regex and SCM must refuse portable mode. Compare the exported names with the corresponding native loader, excluding its platform metadata field `__napiBindingTarget`. Matching names alone does not test every method.
- TypeScript exercises a recorded nested predicate, the JavaScript identifier guard, direct and portable selectors, a draft update with a builder, and render and reparse. A separate source preserves a Unicode comment. Python tests recorded argument count against the getter. The known [disagreement](https://github.com/refactory-lang/sittir/issues/1856) is reported even on a matching host.
- TypeScript projects the selected object from `client.request({url: path})`. Its plain structure crosses the worker boundary. [Shared code](map.mjs) lowers one plain-data property with explicit ordering and data assumptions. Python builds and reparses `{"url": path}`. Check refusals for a prototype key and missing permission. This proves one selected literal. Python can build a TypeScript member call such as `client.fetch(url)` with `typeArguments: []`. It rejects `client.fetch<T>(url)` because it lacks generic calls. In `client.request({url: path})`, the object argument still needs the explicit dictionary conversion above.
- [The rule experiment](dogfood.mjs) reads the [actual TypeScript guard](data-map.ts), projects its Boolean function with generated bindings, checks a restricted subset, rebuilds Rust through its generated portable builder, reparses, compiles with rustc, and checks all eight input combinations against both TypeScript and an independent expectation. Two unsupported variations must fail. Only the checked-in function is compiled. This does not translate the dispatcher, map construction or arbitrary user code.
- Rust adds query, build, rename, malformed input and a released edit. The [workload](workload.mjs) parses 128 functions, finds and reads one, renames it and checks exact bytes after reparsing. Grow Wasm memory between selection and read on the warm-up. Report separate phase medians over five further samples. Browser timers may round sub-millisecond work to zero. Initialization excludes network and JavaScript imports. Linear memory is addressable capacity, not process RSS.
- [Negative controls](reject.mjs) reject malformed bytes, a real module for the wrong grammar and reinitialization, and check recovery in between.
- [The ownership test](ownership.mjs) retains a subarray and a view constructed from `.buffer` while collecting their original typed array, growing memory and allocating in two live engines. It checks that writes reach Wasm, that released views of data and metadata detach, that stale writes cannot change a replacement and that disposal invalidates handles. Run it separately with `node --expose-gc "$probe/ownership.mjs" "$PWD" "${CARGO_TARGET_DIR:-target}/wasm"` after the build.
- [The instance test](browser-build.mjs) builds test entries in memory. It passes a live node between two independent regex instances and from TypeScript to Rust. In both object and arena storage, the source renders its node, the receiving engine refuses the foreign node and still renders its own tree, and structured cloning of the live node fails. The cross-grammar check runs when both TypeScript and Rust are selected.

## Boundary and remaining work

The [bundle experiment](browser-build.mjs) substitutes the host-specific imports at bundle time.
A browser package needs to emit that separation at source. Keep process metrics, file hooks and output
outside the worker. The browser test entry accepts only a grammar and fixture data.
It does not evaluate code from the editor. The current ABI and record version are pinned for this experiment.
The loader also checks the grammar's generated render hash.

On native platforms the engine stamp and mapped library path detect addons loading different
engine images in one process. A WASI reactor statically links its own engine, so its stamp has
no library path. Each worker loads one grammar and transfers only plain data. The instance
test exercises actual node ownership separately from wrong-grammar rejection at startup.
A production host that adds remote handles must also check the worker generation on every use.

### Arena lifetime

Direct views into linear memory cannot detach one chunk at a time. Using emnapi's copy
without synchronization also failed on a second TypeScript parse because JS edits never
reached Rust. [The loader](loader.mjs) recognizes arena results by their allocation identity.
It handles typed arrays on the result and replacement metadata on a sealed chunk, independent
of the addon method's name. Check that contract against the generated typings on regeneration.

Each JavaScript buffer keeps its external N-API owner alive while any alias exists. The
registry holds only weak references to these copies. On synchronous entry the adapter copies
the live bytes into Wasm. On exit, including an exception, it refreshes surviving views from
the current linear memory. Before exposing replacements it detaches buffers whose owner has
detached, whose chunk the engine reported freed, or whose metadata was replaced. An engine
can therefore pool its underlying allocation without reusing the old JavaScript views.
The adapter leaves release acknowledgements to the engine's existing JavaScript caller.

This costs roughly two copies of the live arena bytes per call, plus new buffers. It also
requires `WeakRef` and `ArrayBuffer.transfer`. The probe covers synchronous calls in a
single-threaded worker. It does not establish a protocol for concurrent access.

The initial 128 MiB and maximum 2 GiB per worker are experimental settings. This wasm32 build does
not require Memory64. WASI random bytes pass through fixed-size Web Crypto buffers.

Before exposing a production backend, check every binary layout and allocation lifetime, including
release notifications, cross-instance use, cancellation, deep inputs, repeated growth and GC.
Measure copies, peak memory, cold loading, package size and a larger corpus on the other browser engines.
The phase timings are a local smoke check. Repeat on the ARM64 runner with multiple rounds
and report the spread before making performance claims.
Check unsupported file and process operations across the full public surface. Browser worker tests
cover in-memory operations. Bun's executable packaging, file access and CLI process streams have
no direct browser counterpart. The full browser package, editor wiring and general feature dispatcher
remain separate deliverables.
