# The Sittir engine in a browser worker

Tracked in [Sittir issue 1076](https://github.com/refactory-lang/sittir/issues/1076).

**Status** — Proposal and feasibility tests only. Preserve the ordering in the [native packaging design](2026-10-23-engine-dylib-migration-design.md). The shared library already exists. Settle the outstanding engine ownership and packaging boundary before committing a production Wasm interface. The [playground](2026-12-29-playground-design.md) is its first consumer. The [plan](../plans/2026-12-29-browser-playground.md) separates experiments from shipping decisions.

## What exists

The [probe](../probes/2026-12-29-browser-playground/README.md) compiles the existing grammar modules with `WebAssembly.compile` and inspects their exports. Each exposes a Tree-sitter language and relocation function. Neither provides the Sittir reader, query evaluator, edit support or rendering. A separate probe runs the actual generated TypeScript and Python APIs with native engines. Use that behavior as a baseline, with independent semantic expectations alongside it. The [WASI worker experiment](../probes/2026-12-29-wasm-runtime/README.md) now runs the linked engine on both storages. Its packaging is experimental.

The browser must execute the same grammar, scanner, linked model, generated read and render paths, query semantics and portable modules. A parser-only demonstration, another JavaScript implementation of the renderer or a service running on a developer's workstation does not satisfy this design.

## Host boundary

This diagram shows the proposed call path. The worker contains the normal language API and owns every live view.

```mermaid
flowchart TD
    Page[Editor and inspector] -->|Revision and operation| W[Dedicated module worker]
    W --> L[Generated language hooks]
    L --> JS[Common engine and draft builders]
    JS --> Q[Generated portable guards and projections]
    JS --> A[Wasm adapter]
    A --> G[Generated reader and printer]
    G --> C[Sittir core and engine]
    C --> P[Tree-sitter runtime and linked scanner]
    Q --> T[Target build and lowerings]
    T --> JS
    W -->|Ranges, output and diagnostics| Page
```

Use `LanguageHooks` and `NativeLanguageEngine` in `packages/types/src/engine-api.ts` as the inventory of operations. The [glossary](../../glossary/packages-types-src.md) describes the contract. Today `packages/common/src/create-engine.ts` calls `hooks.createNative`. Keep the language-independent orchestration, builder modes, drafts, guards, ownership checks, trivia, `verifyStructure` and query recorder. Extract host-specific creation and transport behind that boundary. A Wasm implementation must support all behavior it advertises, including slot queries, lazy reads, edits, handle ownership, errors, source ranges, disposal and output options. Inventory dependencies that reach past the hooks, including the arena, query, source and TextRef paths. Replacing only the loader cannot do this.

**Proposed selection** — An explicit browser package export loads the Wasm adapter and its versioned assets. A Node import keeps the current native behavior. The export name is pending package review. Avoid browser detection inside engine operations. A missing, mismatched or unsupported requested backend fails at initialization with a diagnostic. No automatic backend or storage change. A caller instantiates asynchronously, then uses the same synchronous API within the worker. Browser file input supplies in-memory source. Native filesystem reads, file descriptors, process output and persistent file edits are unsupported in that host and must be refused explicitly.

### Generated and common JavaScript

- Split the Node-only imports from `packages/common/src/{native-binding,metrics,pending}.ts` and isolate stdout, Bun detection and other process assumptions. Change the source emitters in `packages/codegen/src/emitters/pinned/engine-modules.ts` and the crate generators, then regenerate. Never patch a generated `backend.ts`, `render-engine.ts` or grammar crate.
- A browser build must resolve the graph without Node built-ins, native addons, CLI dependencies, mocked globals or unresolved external imports. Emit separate asset URLs for the worker, Wasm and per-language code. Support a non-root base URL. Include ABI version, build identity, grammar identity, render module hash, record layout, feature contract and storage capabilities in the generated compatibility check. Validate before admitting handles. Reject a mixed deployment with expected and observed versions and a clean retry.
- Generate the same `portable/project`, `paths`, `is`, `query`, `build` and type modules used by the native host. See [the generated code](2026-12-25-portable-api-design.md#9-the-generated-code). Resolve feature choices and binding routes during generation. Do not ship `.sittir` metadata for runtime interpretation. Generate optional inspector facts and target build checks from the same resolved alternatives. Keep declaration files out of the runtime payload.
- Load a grammar on first use. A direct query need not load the portable build module. Projection-only work should avoid the target builders. Translation needs the source projector, target build with [lowerings](2026-12-30-lowerings-design.md), printer and reprojector. Measure the present portable constructor's eager imports. Split at asynchronous load boundaries or use an internal operation-specific loader. Never suspend a synchronous getter or return a half-initialized public API. Keep a full portable surface available when requested.

### Rust and C

`rust/crates/sittir-engine` provides an rlib alongside its native dylib. `sittir-core` has optional `napi-bindings` and `arena` features. Each grammar crate builds an rlib with defaults disabled. Those are starting points for a compile test, not proof that a Wasm target links. Generated build scripts currently invoke `napi_build::setup`. Gate host-only setup, shared library export logic and native link flags in their sources. Keep the existing Tree-sitter runtime. This proposal does not reopen the [held Rust runtime replacement](2026-12-10-tree-sitter-rust-port-design.md).

Start with the same bindings used on Bun. Statically link the generated parser and scanner, Tree-sitter, engine, core, generated reader and printer in a single-threaded `wasm32-wasip1` module per grammar. Keep N-API enabled using emnapi. Verify the allocator, export set, generated hash, record ABI and storage behavior. A static link needs no library search path or loaded image path. The generator's 64-bit boxing estimate can overestimate wasm32 sizes. Keep the ceiling on unboxed payloads on every target and check the exact size and need to box on the modeled 64-bit layout.

Compare a narrower adapter with N-API disabled separately. Record the alternatives and measurements before changing production crate generation. Treat wasm64 as a separate build requiring a compatible Rust target, C sysroot, Node-API bridge and a measured memory need. Memory64 browser support alone is insufficient.

Test a matching Rust and C `wasm32-wasip1` build with an explicit, minimal host import list and compare the browser-oriented `wasm32-unknown-unknown` route with a compatible C library. The [Rust target notes for WASI](https://doc.rust-lang.org/rustc/platform-support/wasm32-wasip1.html) and [the bare target](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html) explain the different host assumptions. Require no ambient filesystem or network access. Pick the smaller support burden that passes the full suite. A bare `cargo build`, a successful `cargo check` or compiling just the parser is insufficient.

Review native stack growth in `rust/crates/sittir-core/src/stack.rs`, recursive readers, printers and generated paths. Exercise deep and adversarial nesting in a disposable worker. Use an explicit depth/work bound with diagnostics or an iterative equivalent where native stack growth is unavailable. A worker restart recovers a trap. It cannot excuse a silent semantic limit or native regression.

### Packaging experiment

| Shape | What to establish before selecting it |
| --- | --- |
| One statically linked grammar per module | First prototype. Determine total duplicated core bytes and memory for one and two languages. Qualify all identity by instance. |
| One module with the selected grammars | Compare shared runtime and allocator savings against first-load size, idle grammars and rebuild coupling. |
| Shared core plus grammar modules | Consider only with a demonstrated language registration ABI, compatible memory, allocator, table, relocation and lifecycle guarantees. Include scanner costs. |

Keep native packaging intact. The native design shares runtime state between addons. A browser artifact with separate instances must reject raw foreign handles even if both issue the same numeric identifier. Public import and attachment transfer materialized values through the destination build. Do not settle the published artifact layout until the comparison is recorded and reviewed.

## Memory and ownership

Follow the [TextRef lifetime rules](2026-12-16-textref-rendered-text-design.md), including the arena release protocol. The adapter must retain the owner of a live typed array and preserve its data across memory growth. A detached view or unsynchronized copy cannot back a mutable arena. Check actual reads and edits as well as successful instantiation.

An engine is pinned to a worker and instance. Assign an opaque owner and generation to its handles. Live roots and built values follow the engine's real lifetime rules. Reject stale handles, double ownership, cross-engine admission and use after disposal before dereferencing. A restart invalidates the prior generation. Never expose addresses as persistent IDs.

For the first proof use explicit owned copies of UTF-8 input and bounded output, then record the number and size of copies. Document allocation, release, error and cancellation for every exported operation. No leaked reservations on failure. The object route must hydrate live typed views with preserved routes and lifetimes. JSON alone cannot represent them. The arena route needs a replacement for external N-API buffers and detach on free. Never cache a typed view across a call that can [grow the memory](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory/grow). Reacquire it from the current buffer and validate its extent. Copy or pin snapshots that must outlive a call. Test growth, recycling, stale reads, traps and repeated release. A one-storage milestone must advertise precisely that limitation.

Before sending a structure between workers, enforce [fully materialized input](2026-12-25-portable-api-design.md#moving-between-engines) in the source worker. Materialize source-backed text before posting. Send plain values, occurrence routes and warnings, including whether each dependency was resolved. Transfer text by value and validate the complete input again on receipt. No source callback, engine-local TextRef or partial tree may cross. This also applies to two engines sharing one worker. Enter the destination's portable build at the root and rebuild top down, including between instances of one grammar. The first call to each path binds its target function synchronously. Neither that function nor any pending build travels with the data. A restarted worker creates fresh bindings.

Post revisioned requests with worker generation, file, revision, operation ID, language and options. Return serializable facts, spans, bounded child pages, diagnostics and rendered text. Keep the live engine, query functions, draft builders and node handles in the worker. Map UTF-8 byte positions to editor UTF-16 positions against the same revision, including CRLF, combining marks and astral characters. Reject an offset splitting a code point. Dropping a stale result does not cancel CPU work. Coalesce pending edits and check for cancellation between phases. For a wedged synchronous call, terminate the worker, recreate it and replay the latest text. Never publish an earlier result.

## Release bar

Require the same byte output as native on the agreed corpus for every supported language, mode and storage. Compare errors, ordered hits, routes, getter values, comment placement, edit refusals, rollback and normalized portable projections, including known independent negative witnesses. Run with and without shared memory availability. The first design requires neither shared memory nor isolation headers. Benchmark cold acquisition, warm startup, parse, read, query, edit, projection, build, translation, render, transfer and peak memory separately. Report exact versions, compressed bytes, copies, device, browser, rounds and spread. Keep ARM64 as the performance reference and run correctness on both architectures. No speed or size claim follows from the current bundle probe.
