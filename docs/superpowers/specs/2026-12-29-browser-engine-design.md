# The Sittir engine in a browser worker

**Status** — Proposal and feasibility tests only. Preserve the ordering in the [native packaging design](2026-10-23-engine-dylib-migration-design.md). The shared library already exists. Settle the outstanding engine ownership and packaging boundary before committing a production Wasm interface. The [playground](2026-12-29-playground-design.md) is its first consumer. The [plan](../plans/2026-12-29-browser-playground.md) separates experiments from shipping decisions.

## What exists

The [probe](../probes/2026-12-29-browser-playground/README.md) compiles the existing grammar modules with `WebAssembly.compile` and inspects their exports. Each exposes a Tree-sitter language and relocation function. Neither provides the Sittir reader, query evaluator, edit support or rendering. A separate probe runs the actual generated TypeScript and Python APIs with native engines. Use that behavior as a baseline, with independent semantic expectations alongside it.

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
    Q --> T[Shared feature rules and target build]
    T --> JS
    W -->|Ranges, output and diagnostics| Page
```

Use `LanguageHooks` and `NativeLanguageEngine` in `packages/types/src/engine-api.ts` as the inventory of operations. The [glossary](../../glossary/packages-types-src.md) describes the contract. Today `packages/common/src/create-engine.ts` calls `hooks.createNative`. Keep the language-independent orchestration, builder modes, drafts, guards, ownership checks, trivia, `verifyStructure` and query recorder. Extract host-specific creation and transport behind that boundary. A Wasm implementation must support all behavior it advertises, including slot queries, lazy reads, edits, handle ownership, errors, source ranges, disposal and output options. Inventory dependencies that reach past the hooks, including the arena, query, source and TextRef paths. Replacing only the loader cannot do this.

**Proposed selection** — An explicit browser package export loads the Wasm adapter and its versioned assets. A Node import keeps the current native behavior. The export name is pending package review. Avoid browser detection inside engine operations. A missing, mismatched or unsupported requested backend fails at initialization with a diagnostic. No automatic backend or storage change. A caller instantiates asynchronously, then uses the same synchronous API within the worker. Browser file input supplies in-memory source. Native filesystem reads, file descriptors, process output and persistent file edits are unsupported in that host and must be refused explicitly.

### Generated and common JavaScript

- Split the Node-only imports from `packages/common/src/{native-binding,metrics,pending}.ts` and isolate stdout, Bun detection and other process assumptions. Change the source emitters in `packages/codegen/src/emitters/pinned/engine-modules.ts` and the crate generators, then regenerate. Never patch a generated `backend.ts`, `render-engine.ts` or grammar crate.
- A browser build must resolve the graph without Node built-ins, native addons, CLI dependencies, mocked globals or unresolved external imports. Emit separate asset URLs for the worker, Wasm and per-language code. Support a non-root base URL. Include ABI version, build identity, grammar identity, render module hash, record layout, feature contract and storage capabilities in the generated compatibility check. Validate before admitting handles. Reject a mixed deployment with expected and observed versions and a clean retry.
- Generate the same `portable/project`, `paths`, `is`, `query`, `build` and type modules used by the native host. See [the generated code](2026-12-25-portable-api-design.md#9-the-generated-code). Resolve feature choices and binding routes during generation. Do not ship `.sittir` metadata for runtime interpretation. Generate optional inspector facts and target build checks from the same resolved alternatives. Keep declaration files out of the runtime payload.
- Load a grammar on first use. A direct query need not load the portable build module. Projection-only work should avoid the target builders. Translation needs the source projector, the applicable rules, target build, printer and reprojector. Measure the present portable constructor's eager imports. Split at asynchronous load boundaries or use an internal operation-specific loader. Never suspend a synchronous getter or return a half-initialized public API. Keep a full portable surface available when requested.

### Rust and C

`rust/crates/sittir-engine` provides an rlib alongside its native dylib. `sittir-core` has optional `napi-bindings` and `arena` features. Each grammar crate builds an rlib with defaults disabled. Those are starting points for a compile test, not proof that a Wasm target links. Generated build scripts currently invoke `napi_build::setup`. Gate host-only setup, shared library export logic and native link flags in their sources. Keep the existing Tree-sitter runtime. This proposal does not reopen the [held Rust runtime replacement](2026-12-10-tree-sitter-rust-port-design.md).

The first link test should use the pinned Rust toolchain, a small wrapper crate and one grammar with default features off. Prefer a static Wasm link including the generated parser C, external scanner, matching Tree-sitter runtime, core and generated reader and printer. Do not link the existing relocatable parser again into that artifact. Verify the C sysroot, allocation hooks, scanner imports, integer widths, alignment and symbol names with an actual link and worker instantiation. Exercise both storage features. Record the exact failure before changing a generator.

Test a matching Rust and C `wasm32-wasip1` build with an explicit, minimal host import list and compare the browser-oriented `wasm32-unknown-unknown` route with a compatible C library. The [Rust target notes for WASI](https://doc.rust-lang.org/rustc/platform-support/wasm32-wasip1.html) and [the bare target](https://doc.rust-lang.org/rustc/platform-support/wasm32-unknown-unknown.html) explain the different host assumptions. Require no ambient filesystem or network access. Pick the smaller support burden that passes the full suite. A bare `cargo build`, a successful `cargo check` or compiling just the parser is insufficient.

Review native stack growth in `rust/crates/sittir-core/src/stack.rs`, recursive readers, printers and generated paths. Exercise deep and adversarial nesting in a disposable worker. Use an explicit depth/work bound with diagnostics or an iterative equivalent where native stack growth is unavailable. A worker restart recovers a trap. It cannot excuse a silent semantic limit or native regression.

### Packaging experiment

| Shape | What to establish before selecting it |
| --- | --- |
| One statically linked grammar per module | First prototype. Determine total duplicated core bytes and memory for one and two languages. Qualify all identity by instance. |
| One module with the selected grammars | Compare shared runtime and allocator savings against first-load size, idle grammars and rebuild coupling. |
| Shared core plus grammar modules | Consider only with a demonstrated language registration ABI, compatible memory, allocator, table, relocation and lifecycle guarantees. Include scanner costs. |

Keep native packaging intact. The native design shares runtime state between addons. A browser artifact with separate instances must reject foreign values even if both issue the same numeric identifier. Do not settle the published artifact layout until the comparison is recorded and reviewed.

## Memory and ownership

An engine is pinned to a worker and instance. Assign an opaque owner and generation to its handles. Live roots and built values follow the engine's real lifetime rules. Reject stale handles, double ownership, cross-engine admission and use after disposal before dereferencing. A restart invalidates the prior generation. Never expose addresses as persistent IDs.

For the first proof use explicit owned copies of UTF-8 input and bounded output, then record the number and size of copies. Document allocation, release, error and cancellation for every exported operation. No leaked reservations on failure. The object route must hydrate live typed views with preserved routes and lifetimes. JSON alone cannot represent them. The arena route needs a replacement for external N-API buffers and detach on free. Never cache a typed view across a call that can [grow the memory](https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory/grow). Reacquire it from the current buffer and validate its extent. Copy or pin snapshots that must outlive a call. Test growth, recycling, stale reads, traps and repeated release. A one-storage milestone must advertise precisely that limitation.

Post revisioned requests with worker generation, file, revision, operation ID, language and options. Return serializable facts, spans, bounded child pages, diagnostics and rendered text. Keep the live engine, query functions, draft builders and node handles in the worker. Map UTF-8 byte positions to editor UTF-16 positions against the same revision, including CRLF, combining marks and astral characters. Reject an offset splitting a code point. Dropping a stale result does not cancel CPU work. Coalesce pending edits and check for cancellation between phases. For a wedged synchronous call, terminate the worker, recreate it and replay the latest text. Never publish an earlier result.

## Release bar

Require the same byte output as native on the agreed corpus for every supported language, mode and storage. Compare errors, ordered hits, routes, getter values, comment placement, edit refusals, rollback and normalized portable projections, including known independent negative witnesses. Run with and without shared memory availability. The first design requires neither shared memory nor isolation headers. Benchmark cold acquisition, warm startup, parse, read, query, edit, projection, build, translation, render, transfer and peak memory separately. Report exact versions, compressed bytes, copies, device, browser, rounds and spread. Keep ARM64 as the performance reference and run correctness on both architectures. No speed or size claim follows from the current bundle probe.
