# Sharing the Wasm engine between TypeScript and Python

**Keep one lazy, statically linked reactor per active grammar for the playground.**
The native dynamic library boundary works in Wasm. Sharing its download saves at
most 0.88% of the two-grammar gzip payload here. Sharing the instance saves no
additional download and couples cancellation, failure and heap lifetime. If a
larger set of grammars changes the economics, try the separately cached engine
with private instances first.

This is an experiment against `549bb4e3d4d66fc01ee735ba67e4c52cae8c6a8a`.
It extends the [browser worker probe](../2026-12-29-wasm-runtime/README.md) in
an isolated build directory. It leaves generated bindings, native loading,
`createEngine`, the existing probe and deployment unchanged. Use an explicit browser
entry if this becomes a package. A native load error must stay visible.

## What runs

| Layout | First request | On demand | Failure boundary |
| --- | --- | --- | --- |
| Static | TypeScript with its own engine | Python with its own engine | One worker per grammar |
| Private | Engine and TypeScript in parallel | Python and another instance of the same cached engine file | One worker per grammar |
| Shared | Engine and TypeScript in parallel | Python imports the live engine in the same worker | One serialized worker for both |

[The linker](link.py) runs the ordinary link and reuses its actual object files.
The split links remove Tree-sitter's bundled C members from a temporary Rust
archive. The engine links the same C runtime and the existing `sittir-engine`
Rust archive. The grammars import parser operations, tree ID allocation and the
stamp function. [The glue](abi.c) routes scanner allocation through the runtime's
allocator slots. Heap allocation goes to a single allocator per instance.
Each grammar keeps its parser tables, scanner, `sittir-core` logic, generated
readers and printers, N-API registration and JS binding. The size comparison applies only to the
existing native library boundary.

There are two engine export policies. The control uses the generated runtime
export list plus allocator and Rust entry points. The trimmed build takes the
union of the two modules' actual wrapped imports (45 per grammar). Linker
garbage collection can then discard unused functions. It keeps the same
public grammar surface. A different set of grammars may require a new engine.

The split modules import one ordinary wasm32 memory and indirect function table
per runtime. A grammar gets a fixed 72 MiB region including its 64,000,000-byte
stack, plus 16,384 table entries starting at index 4,096. In the shared worker
Python uses the second region and table range. The engine uses the low table
indices and places its data, 1 MiB C stack and heap above the grammar regions.
[The audit](audit.mjs) checks imports, heap boundaries and occupied table ranges
before running the reactors. Substituting the private Python binary in the
shared slot failed this check. A shared instance reserves space for Python
before Python is requested. No threads or SharedArrayBuffer are involved.

## Measured bytes

Linux x86-64, Rust 1.100.0, WASI SDK 35, `wasm32-wasip1`, gate profile with
arena enabled, LLVM strip-all, Node 26.15.1 default gzip on each stripped file.
All columns are **Wasm bytes**. Count the engine once per pair. The first column
includes the engine when split. JavaScript, headers and protocol costs are
excluded. The HTTP test served raw files, so gzip here is computed offline.

| Layout | First TS gzip | Added Python gzip | Pair gzip | Saved vs static | Pair stripped |
| --- | ---: | ---: | ---: | ---: | ---: |
| Static | 2,766,679 | 2,090,171 | 4,856,850 | 0 | 35,059,363 |
| Private, full | 2,810,218 | 2,044,125 | 4,854,343 | 2,507 | 35,054,533 |
| Shared, full | 2,810,208 | 2,045,688 | 4,855,896 | 954 | 35,054,548 |
| Private, trimmed | 2,769,937 | 2,044,125 | 4,814,062 | 42,788 | 34,942,140 |
| Shared, trimmed | 2,769,932 | 2,045,688 | 4,815,620 | 41,230 | 34,942,151 |

The private engine alone falls from 89,501 to 49,220 gzip bytes when trimmed.
For visits starting with TypeScript, expected extra bytes for private / trimmed
are `3258 − 46046 × probability of adding Python`. Break-even is 7.08% for
private and 7.31% for shared. The full versions need 94.56% and 97.86%.
The [comparison page](compare.html) lets you vary that hypothetical mix using
the files you just built. A second engine download wipes out the private saving.

Stripping alone brings static TypeScript from 31,234,506 to 20,590,401 bytes
and Python from 22,737,824 to 14,468,962. Both fit the
[25 MiB per-file limit](https://developers.cloudflare.com/workers/platform/limits/)
for Cloudflare Workers Static Assets. Serve hashed JS and Wasm under
`sittir.daikonic.dev/playground/` with `application/wasm`, a revalidated
release manifest and immutable assets. Keep the previous release available for
open tabs. Load only the selected grammar, then the target on translation intent.
A browser worker executes the engine. Validate streaming, compression, cache
reuse, real asset 404s and rollback on a preview before deploying. Recheck every
grammar separately.

## Browser results

Headless Chromium 158.0.8127.0 on loopback, fresh workers per trial, rotating
layout order. For each export policy we ran 10 rounds, 4 with equal initial
capacity and 2 with copy counters. All **96 paired trials** passed the native
fixtures for both grammars in object and arena storage. The first round of each
timing run is excluded from statistics. There was one server request per engine
URL in each 10-round run and ten per grammar Wasm URL. These are mixed-cache
local measurements. They cannot predict cold network latency.

The table reports **median [min–max] milliseconds** for the trimmed comparison,
nine samples per row. Ready includes concurrent JS import and Wasm fetch/compile
through initialization inside the worker. It excludes worker startup. Python is
added after TypeScript. Each workload value is the per-trial mean for 12 iterations
after two warmups, then summarized across trials.

| Layout | Grammar | Ready | Object | Arena |
| --- | --- | ---: | ---: | ---: |
| Static | TS | 548 [415–748] | 8.09 [6.40–10.02] | 5.00 [4.40–6.76] |
| Private | TS | 528 [345–1013] | 9.67 [5.80–16.68] | 5.00 [3.21–32.14] |
| Shared | TS | 545 [367–825] | 8.48 [6.05–11.29] | 5.85 [3.95–18.13] |
| Static | Python | 498 [281–815] | 10.29 [6.39–12.08] | 5.18 [4.13–7.05] |
| Private | Python | 394 [270–621] | 9.42 [7.33–10.18] | 6.28 [4.80–12.20] |
| Shared | Python | 360 [318–650] | 9.53 [7.04–29.08] | 6.28 [4.63–8.75] |

[The workload](workload.mjs) parses 48 calls, queries portable member calls,
reads and renders one argument, then renders the full source byte-for-byte.
The timer excludes scope disposal. Fixed order (object first), JIT, GC and the
wide overlap limit interpretation. There is no demonstrated latency winner.
The native addons supply correctness fixtures only. No native slowdown ratio
or general corpus parity is claimed.

### Memory and copies

Combined linear memory capacity after both workloads, before deliberate growth,
in MiB. The shared column counts the memory once. The buffer lengths
exclude JS heap and do not measure resident memory or peak use.

| Initial capacity | Static | Private | Shared |
| --- | ---: | ---: | ---: |
| 2 × 128 MiB vs 160 MiB | 272.3125 | 272.2500 | 168.1875 |
| 2 × 80 MiB vs 160 MiB | 176.3125 | 176.2500 | 168.1875 |

Of the apparent 104.125 MiB saving against static, 96 MiB comes from the
starting configuration. The remaining 8.125 MiB warrants measuring actual
resident memory and lifetime under pressure before trading away isolation.

Separate instrumented bundles count the adapter's actual copies. Results per
grammar, including engine creation, both warmups, 12 iterations and disposal,
were identical across layouts and export policies.

| Storage | Wrapped calls | New copy bytes | JS → Wasm | Wasm → JS |
| --- | ---: | ---: | ---: | ---: |
| Object | 619 | 0 | 0 | 0 |
| Arena | 133 | 230,072 | 2,800,584 | 2,570,512 |

Arena made fewer calls and was often faster here, while copying 5,601,168 bytes
through the detachable mirror. Object's zero is specific to that mirror.
Keep object as the conservative starting point. Test navigation, bulk edits and
long-lived trees before choosing by workload. Sharing the runtime leaves
synchronization within each binding intact. Direct linear-memory views cannot
detach individual released chunks. Compare dirty ranges or batched reads behind
the same API only after testing alias retention, exceptions, release, reuse,
metadata replacement and growth.

## Ownership and limits

[The staging script](bundle.mjs) reuses the previous probe's host substitutions,
hash, render ABI and record codec checks, and detachable arena adapter. It
requires each source anchor exactly once. The worker caches the pending start
before awaiting it. Only plain projections cross the worker boundary. The
TypeScript fixture disposes its source engines before Python rebuilds the
projection, checks lowering warnings, renders and reparses it. The 133 public
export names per grammar matched native after excluding loader metadata.
Python's projected argument-count getter still gives `[1]` while its recorded
predicate gives `[1, 2]` in native and all three layouts.

In a separate stress check the shared worker keeps TypeScript roots alive in
both storages while adding Python. It checks memory identity, forces growth,
rejects foreign rendering and cloning a live root, re-renders TypeScript, then
disposes the source and re-renders Python. The distinction between owning
engines survives a shared heap. A failed trial terminates its workers.

These fixed addresses, same-build Rust symbol names and table ranges are an
experiment. They provide no stable dynamic-linking ABI. A production loader must
reject mixed builds before instantiation. Preserve native image and path checks.
A WASI stamp has no mapped library path. Test deep input against the smaller C
stack, allocator and scanner callbacks, stale generations, GC, cancellation,
concurrent starts and retries after failure. Extend to all grammars, the native
corpus, Firefox, WebKit and ARM64 before a backend decision.

## Reproduce

Start with matching built TypeScript and Python packages (`dist`, native addons
and loaders), Node 26, Python 3, Bash, the pinned Rust toolchain, the
`wasm32-wasip1` target and WASI SDK 35. From the repository root run

```sh
export WASI_SDK_PATH=/path/to/wasi-sdk-35
probe=docs/superpowers/probes/2026-12-31-wasm-shared-engine
bash "$probe/run.sh"
site="${CARGO_TARGET_DIR:-target}/shared-wasm-probe/site"
python3 -m http.server --bind 127.0.0.1 --directory "$site" 8000
```

Open [the comparison](http://127.0.0.1:8000/compare.html?rounds=10&trim).
Remove `&trim` for the full export list. Use `&equal` for equal initial capacity
or `&count` for counters. Save the JSON and run `node "$probe/summary.mjs"
comparison.json 1` to skip the first round. The summary prints minimum, median
and maximum. The build records individual file sizes and ranges in `sizes.json`.

For automation, install Python Playwright and its Chromium browser in a virtual
environment. The optional runner serves only the built site on loopback and
prints the observed Wasm requests. Pass `--chromium /path/to/chromium` to use a
local binary. Repeat without `--trim` for the other export policy.

```sh
python3 "$probe/browser.py" "$site" timing.json --rounds 10 --trim
python3 "$probe/browser.py" "$site" equal.json --rounds 4 --trim --equal
python3 "$probe/browser.py" "$site" copies.json --rounds 2 --trim --count
node "$probe/summary.mjs" timing.json 1
node "$probe/summary.mjs" equal.json 1
node "$probe/summary.mjs" copies.json
```

The measurements used development native addons and JS emitted without type
checking. To iterate on the linker we replayed the actual gate link inputs
captured with wasm-ld's `--reproduce`. The static TypeScript result matched
the original build byte-for-byte. The build, relinks, audit, fixtures, bundles
and browser runs were exercised in stages. A clean one-shot invocation of the
combined build script remains to be verified.
