# Browser playground reference and feasibility probes

[Playground](../../specs/2026-12-29-playground-design.md) · [Engine](../../specs/2026-12-29-browser-engine-design.md) · [Lowerings](https://github.com/refactory-lang/sittir/blob/master/docs/superpowers/specs/2026-12-30-lowerings-design.md) · [Translation](../../specs/2026-12-29-portable-translation-design.md) · [Plan](../../plans/2026-12-29-browser-playground.md)

## Try the UI offline

Download [Sittir-Playground.html](Sittir-Playground.html) and open it locally in a browser. GitHub's source viewer does not run HTML. The file is a frozen, self-contained example of the design. It bundles Babel, Lezer and a small illustrative mapping of selected syntax to Sittir shapes. It does **not** load Sittir or execute the generated snippets. The browser implementation will remove these substitute parsers and mappings. Do not use the UI's mappings as an oracle. Its collections control illustrates one example. The proposed UI separates a named choice from the facts needed to justify it.

- Translate opens on TypeScript and Python. Inspect the mapping at line 8 and the unsupported optional chain at line 9. Change the collections policy to direct only. Switch APIs and verify that the target stays the same.
- In Query, click line 2, then change the argument from an identifier to any expression. In Transform, compare fixed-key and shorthand output before adding another example. Compare authored After and Preview.
- In Build, parameterize a name or select a call. Switch Tree / JSON between a selected occurrence and the whole file. Explore, Compare, Validate and Extract use the same editors.

Some behaviors in the designs, including project resolution, proof of trivia coverage, complete per-slot evidence and negative-example inference, exceed the reference. The offline file is byte-identical to the reviewed prototype. Its SHA-256 is `0507c095c5993616f7b45f0a80647757d5a4ca2e27457dabf6b51c04ab9abf69`. Parser notices are included in the file. The embedded Daikonic Transit subsets use the [SIL Open Font License](OFL.txt) with [attribution](NOTICE.txt).

## Native baseline

Use a built Sittir checkout with the TypeScript and Python packages and matching native libraries. Follow [Development](../../../../DEVELOPMENT.md) to prepare it. The probes accept the path to a separate built checkout. From this repository's root run the following.

```sh
probe=docs/superpowers/probes/2026-12-29-browser-playground
built="$PWD"
node "$probe/native.mjs" "$built"
```

The [native probe](native.mjs) uses generated engines, performs an edit on one live hit per selector and constructs a target dictionary through a portable builder. It demonstrates one specific mapping with known input, without implementing a rule engine. It checks explicit empty-default evidence before removing a field in that fixture. It does not claim the external calls are semantically equivalent.

On 2026-12-29, macOS ARM64, Node 26.15.1, built checkout `8f6a58e3b`, both `nodeStorage: 'object'` and `nodeStorage: 'arena'` gave the following results. The source trees under `packages/{typescript,python,types,common}/src` and the four relevant Rust crates' `src` directories matched the inspected master revision `fc71d37b9`.

| Check | Observed in each storage |
| --- | --- |
| Direct and portable TypeScript selection | Both found `url` and `path`. Both skipped the other receiver, extra argument and optional chain. |
| Edit and reparse | Both selectors produced the same bytes, with the first call changed to `client.request({ url: url });`. |
| Empty generic list | Python rejected the supplied `typeArguments: []`. Omitting the known absent default let the simple call build. The generic control case populated the slot. |
| Object to map | Building and reparsing `client.request({"url": path})` preserved the intended Python projection. |
| Optional receiver | Python refused the `optionalChain` modifier. |
| Known mismatch | The recorded Python count condition selected argument lengths `[1, 2]`. The getter filter selected `[1]`. |

The Python count discrepancy prints a warning and both observations. It is intentionally **not** a passing conformance expectation. Require `[1]` in the release gate. The probe fails on unexpected edit bytes, selector divergence, a lost generic argument in the control, or an incorrect target round trip.

The empty-list refusal above records the tested revision. The [portable build contract](https://github.com/refactory-lang/sittir/blob/master/docs/superpowers/specs/2026-12-25-portable-api-design.md#4-what-a-build-takes) now specifies direct acceptance for this empty default. Keep the nonempty control and the distinct `@cache()` case in conformance tests.

## Browser graph

[The browser probe](browser.mjs) tests the existing language exports. Install esbuild into a temporary directory to leave the workspace dependency graph untouched.

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" --no-audit --no-fund esbuild@0.28.2
node "$probe/browser.mjs" "$built" "$tools"
```

The first build is an ordinary browser ESM bundle. Both languages fail with **12 unresolved Node imports per graph**. The common metrics, native binding and pending modules import Node facilities. The emitted backend and render-engine modules use Node module, path or URL functions. Fix the imports at their sources. The second build treats `node:*` as external **only to measure JavaScript**. The resulting graph cannot run as a browser application.

| Measurement in bytes | TypeScript | Python |
| --- | ---: | ---: |
| Existing grammar Wasm | 2,105,439 | 563,360 |
| All minified split JS outputs of the diagnostic build | 7,147,262 | 3,780,587 |
| Portable build chunk in those outputs | 4,721,616 | 2,014,817 |
| Projection chunk in those outputs | 382,708 | 201,404 |

These are local, uncompressed component sizes, not initial downloads, engine Wasm sizes or timing predictions. The two graphs were built independently. Do not add them to estimate a shared application bundle. The grammar modules exported `tree_sitter_typescript` or `tree_sitter_python` and `__wasm_apply_data_relocs` only. The probe inspects the existing modules without instantiating a Sittir Wasm engine. The separate [WASI worker experiment](https://github.com/refactory-lang/sittir/blob/master/docs/superpowers/probes/2026-12-29-wasm-runtime/README.md) exercises the linked engine and generated bindings. Its selected-object example and Boolean guard comparison do not establish whole-file translation.

## Rust dependency check

From the root of the inspected master checkout run the following with the pinned toolchain.

```sh
cargo tree --locked -p sittir-typescript --target wasm32-wasip1 --no-default-features -e normal,build
```

The graph retained `napi-build 2.6.0` as a build dependency, `tree-sitter 0.27.1`, `stacker 0.1.25` and `psm 0.1.32`. The normal `napi` dependency was absent. This checks the dependency graph only. See the worker experiment for the later WASI build, sizes and browser checks. The production target comparison remains open.
