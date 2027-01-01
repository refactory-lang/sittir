# Sharing the Wasm engine between TypeScript and Python

**Keep one lazy, statically linked reactor per active grammar for the playground.**
For a single interactive translation, start both grammars in one browser worker.
Load the target on demand. Keep the two memories independent. When cancellation
or parallel requests matter, put the same modules in separate workers and send
one complete selection or batch over a direct channel.

The native dynamic library boundary also works in Wasm. Sharing its download
saves at most 0.88% of the two-grammar gzip payload here. Sharing the instance
saves no additional download and couples cancellation, failure and heap lifetime. If a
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
| Colocated | Same static TypeScript | Same static Python with independent memory | One worker for both |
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
| Static or colocated | 2,766,679 | 2,090,171 | 4,856,850 | 0 | 35,059,363 |
| Private, full | 2,810,218 | 2,044,125 | 4,854,343 | 2,507 | 35,054,533 |
| Shared, full | 2,810,208 | 2,045,688 | 4,855,896 | 954 | 35,054,548 |
| Private, trimmed | 2,769,937 | 2,044,125 | 4,814,062 | 42,788 | 34,942,140 |
| Shared, trimmed | 2,769,932 | 2,045,688 | 4,815,620 | 41,230 | 34,942,151 |

Colocated uses the exact static artifacts. Changing worker placement adds zero
Wasm bytes. The private engine alone falls from 89,501 to 49,220
gzip bytes when trimmed.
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

## Translating between live engines

[The placement benchmark](translation.mjs) uses the same stripped static Wasm,
generated JS and two independent memories (128 MiB each initially) in both arms.
It changes how the host connects the two grammars.

- **Colocated** calls the destination in the source worker. Each grammar has its
  own JS binding, engine state and heap.
- **Static** uses a dedicated browser worker per grammar. A transferable
  `MessageChannel` joins them directly. Send one plain projection per selection
  or batch by structured clone and return one rendered string with timing data.
  The page coordinates setup and receives the summary outside the timed loop.

The engine work uses public calls. The TypeScript engine parses the source,
queries member calls and projects the selected nodes through `portable.project`.
An unresolved carried node fails the trial. The source scope closes before
handoff. The Python engine lowers only the selected object case, builds a file
through `portable.build.file`, renders it and reparses it to check the resulting
kinds, arguments and key. Each iteration also checks the exact output bytes.
A separate untimed check disposes both TypeScript engines before asking Python
to rebuild a projected object. Native Node runs the same cases and assertions.

| Selection | TypeScript input | Python output |
| --- | --- | --- |
| Direct | `client.fetch(url);` | `client.fetch(url)` |
| Object argument only | `{url: path}` in `client.request({url: path});` | `{"url": path}` |
| Batch | 24 calls to `client.fetch` with distinct arguments | 24 calls in order in one file |

The object case uses the existing [one-property lowering](../2026-12-29-wasm-runtime/map.mjs)
under the plain-data and ordered-map assumptions. It does not translate the
enclosing call. These are explicit projections and destination rebuilds.
Automatic foreign-node attachment, general lowering dispatch and arbitrary
comment or formatting preservation remain outside this experiment.

### Worker placement results

Two fresh headless Chromium 158.0.8127.0 runs on Linux x86-64, each with
13 paired rounds. All 52 layout trials passed. Excluding the first round of
each run leaves 24 paired observations per case (3,456 timed translations).
Each observation is a mean over 12 translations on workers created for that
round. The table shows **median milliseconds per selection or batch**.
The control is a separate two-worker round trip without engine work.

| Storage | Selection | One worker | Two workers | Paired difference | One faster | Control |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Object | One call | 1.917 | 2.513 | +0.538 | 18/24 | 0.225 |
| Object | Object → dict | 2.742 | 4.129 | +0.896 | 16/24 | 0.200 |
| Object | 24 calls | 18.325 | 24.458 | +6.588 | 18/24 | 0.358 |
| Arena | One call | 2.325 | 3.162 | +0.396 | 18/24 | 0.221 |
| Arena | Object → dict | 3.321 | 3.646 | +0.196 | 15/24 | 0.192 |
| Arena | 24 calls | 12.704 | 17.833 | +2.629 | 16/24 | 0.371 |

The paired difference is the median of the two-worker time minus the
one-worker time within each pair. A positive value favors one worker.
Subtracting the two column medians gives a different statistic.

The repeats give a sense of run-to-run variation. Below are median paired
differences in milliseconds within each run, then the range of all 24
paired differences. All observations are retained after the first round.

| Storage | Selection | First run | Repeat | Min to max |
| --- | --- | ---: | ---: | ---: |
| Object | One call | +1.121 | +0.479 | -5.650 to +4.125 |
| Object | Object → dict | +0.742 | +0.946 | -3.042 to +19.383 |
| Object | 24 calls | +5.429 | +7.567 | -19.583 to +51.525 |
| Arena | One call | +0.550 | +0.333 | -1.525 to +3.125 |
| Arena | Object → dict | +0.538 | +0.092 | -2.950 to +5.825 |
| Arena | 24 calls | +7.904 | +2.300 | -15.558 to +40.892 |

One worker had the lower median paired time in both runs for every case.
It won 15–18 of 24 pairs per case. Every range includes reversals. In the
24-call batches the message-only controls took 0.358 and 0.371 ms, much
less than the paired differences. Scheduling, garbage collection, compilation
and engine work may also vary. This comparison does not isolate their effects
or measure parallel throughput. Keep worker placement a host decision.

### How the comparison works

The placement-only run alternates which layout goes first, switches storage
order and rotates the three cases. It omits the extra one-worker lifetime stress
so both arms perform the same fixture work before translation. Each trial loads
fresh workers, then reuses its engines for three warmups and twelve measured
iterations per case per storage. One request is in flight at a time.

Total time runs on the source worker's clock from parsing TypeScript to receiving
the verified Python result. It includes scope cleanup. Load, compilation,
initialization, engine creation and the page round trip are excluded. Source and
target phases use local elapsed times. No timestamps are compared across workers.
The separate control replays the last projected selection with the same reply
size while bypassing engine work. It includes messaging and scheduling. Never
subtract this control from the measured total.

### Cross-check across all four layouts

Five additional rounds with the trimmed engine exercised the four layouts
together, including the extra one-worker ownership and growth checks. Two
more rounds used the full engine export list, equal initial capacity and
standalone copy counters. All 28 trials matched the original native fixtures.
The runs with counters skip translation. The remaining 20 also passed the
translation assertions. They are separate from the placement study.

Both static configurations had exactly the same gzip size (4,856,850 bytes for
the pair), combined linear capacity (272.3125 MiB at the original settings,
176.3125 MiB at the smaller settings), and standalone arena copy totals.
Putting the engines in one worker does not itself share an allocation or
remove any arena synchronization. Buffer lengths do not measure resident memory.

## Original three-layout browser results

These earlier measurements predate the colocated arm. They cover the standalone
parse, query and render workload on headless Chromium 158.0.8127.0 using loopback,
fresh workers per trial and rotating layout order. For each export policy we
ran 10 rounds, 4 with equal initial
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
predicate gives `[1, 2]` in native and all four layouts.

In the full comparison both single-worker layouts keep TypeScript roots alive in
both storages while adding Python. The probe checks that only the shared layout
uses the same memory, forces growth in each distinct memory,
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

Open [the placement comparison](http://127.0.0.1:8000/compare.html?rounds=13&placement)
or [all four layouts](http://127.0.0.1:8000/compare.html?rounds=5&trim).
The page reports measured translation times separately from the modeled gzip
costs and lets you include or exclude the first round.
Remove `&trim` for the full export list. Use `&equal` for equal initial capacity
or `&count` for standalone workload counters (skips translation).
Save the JSON and run `node "$probe/summary.mjs" comparison.json 1` to skip
the first round. The summary prints minimum, median and maximum. Append more
files from the same configuration to pool separate runs. It matches the layouts
by run and round before calculating paired differences. The build records
individual file sizes and ranges in `sizes.json`.

For automation, install Python Playwright and its Chromium browser in a virtual
environment. The optional runner serves only the built site on loopback and
prints the observed Wasm requests. Pass `--chromium /path/to/chromium` to use a
local binary. The placement-only run uses no split engine, so the export
policy does not affect that comparison.

```sh
python3 "$probe/browser.py" "$site" placement.json --rounds 13 --placement
python3 "$probe/browser.py" "$site" repeat.json --rounds 13 --placement
node "$probe/summary.mjs" placement.json 1 repeat.json
python3 "$probe/browser.py" "$site" timing.json --rounds 5 --trim
python3 "$probe/browser.py" "$site" copies.json --rounds 2 --equal --count
node "$probe/summary.mjs" timing.json 1
node "$probe/summary.mjs" copies.json
```

The placement runs reused the original stripped binaries and matching JS
bundles. The measurements used development native addons and JS emitted
without type checking. To iterate on the linker we replayed the actual gate link inputs
captured with wasm-ld's `--reproduce`. The static TypeScript result matched
the original build byte-for-byte. The build, relinks, audit, fixtures, bundles
and browser runs were exercised in stages. A clean one-shot invocation of the
combined build script remains to be verified.
