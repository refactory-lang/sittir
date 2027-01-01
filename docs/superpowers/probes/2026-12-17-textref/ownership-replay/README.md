# Record ownership and list copying

The [editing API](../../../specs/2026-12-16-textref-rendered-text-design.md#owner-edits) separates two costs. The [full-copy model](exclusive.md) estimates the record and run payload of a changed `$with` result, which owns the complete surviving receiver independently. The original stays usable. [`$update`](../../../specs/2026-12-16-textref-rendered-text-design.md#updating-an-existing-owner) commits replacements to the existing tree and immediately releases displaced records on success. A fixed-width replacement can preserve the run and all unaffected items. Resizing can transfer surviving items. The timing replay below measures earlier sharing policies.

**Historical comparison.** Both policies below share structure. The earlier recommendation to count every record is withdrawn. Relative to counting every record, counting only file roots and compound list items saved 6.88 counter bytes per edit and added 133.79 payload bytes. The extra copying also increased edit and release time in a standalone Rust replay. Neither policy measures the time or peak memory of exclusive ownership.

## Inputs and assumptions

The capture used Semmetree `ef805f1d2397d0c8b0bff5f84bd557f7c7509ee3` on macOS arm64. [capture.mjs](capture.mjs) starts a fresh arena engine for each input, skips files with diagnostics and checks for zero live allocations after release. The 57 exclusions apply to both policies.

| Language | Accepted / attempted | Records | Compound list items | Text positions | Arena bytes |
|---|---:|---:|---:|---:|---:|
| Rust | 237 / 242 | 707,298 | 262,786 | 318,355 | 57,550,320 |
| TypeScript | 965 / 982 | 1,063,611 | 393,395 | 606,426 | 91,636,720 |
| Python | 209 / 244 | 538,188 | 181,905 | 291,999 | 43,703,552 |
| Total | 1,411 / 1,468 | 2,309,097 | 838,086 | 1,216,780 | 192,890,592 |

- Rust includes all `.rs` files recursively under the `src` directories of Semmetree core, serde_json 1.0.154, bytes 1.12.1, anyhow 1.0.104, regex 1.13.1, memchr 2.8.3 and syn 3.0.9.
- TypeScript includes all `.ts` files recursively under the codegen, common and model packages’ `src` directories, including tests.
- Python includes `.py` files directly in the Python 3.9.6 standard library root and directly in asyncio, email and multiprocessing.

[replay.rs](replay.rs) edits every eligible leaf or captured text position independently. Both policies count the 637,447 nonempty list runs covering 1,109,597 items. Both copy a changed flat run and retain an unchanged run. With all records counted, an edited parent can retain unchanged siblings. With only roots counted, it copies fixed descendants up to the next list boundary.

## Storage

Counting 839,497 roots removes 1,469,600 record counters (63.64%). Parsed chunks reserve count storage by capacity. Skipping increments saves zero allocated bytes under that layout. Perfect packing would save 1.40 MiB, or 0.762% of the summed per-file arena capacities. Those capacities include 21,317,420 bytes of count metadata. Each engine was measured separately.

| Mean additional storage while both versions live | All records | Roots only |
|---|---:|---:|
| Record and run payload | 858.77 B | 992.56 B |
| Logical counters including runs | 17.23 B | 10.35 B |
| Total | 876.00 B | 1,002.91 B |

Roots only added 126.91 B per edit on average (+14.49%). The median difference was +85 B, p95 +344 B and p99 +616 B. Of the edits, 1,149,912 used more space, 1,169 used equal space and 65,699 used less. Logical sizes omit capacity rounding, rank tables, backing bytes, side payloads and allocator overhead.

[logical.py](logical.py) checks the structural totals per file and models batching. It samples distinct positions mathematically, weighting eligible files by their number of positions. A run is copied once if the batch hits any of its descendants. These are expected bytes, independent of the timing replay.

| Positions per batch | Separate list copies per edit | One copy per affected list per edit |
|---:|---:|---:|
| 1 | 645.90 B | 645.90 B |
| 2 | 645.90 B | 388.85 B |
| 8 | 645.98 B | 151.93 B |

## Replay timings

The main run uses three processes with six measured passes each. Each pass alternates policy order in batches of up to 32 independent versions. The harness then drops those versions in reverse order. The table shows median pass means and median paired changes, with a separate four-pass exhaustive measurement for original release.

| Operation | All records | Roots only | Paired change |
|---|---:|---:|---:|
| Build one edit | 423.20 ns | 553.27 ns | +30.73% |
| Release edit, keep original | 436.69 ns | 469.17 ns | +7.70% |
| Build and release edit | 860.59 ns | 1,022.31 ns | +19.03% |
| Release original, keep edit, sampled | 246.49 ns | 267.53 ns | +8.45% |
| Release original, keep edit, exhaustive | 498.34 ns | 555.78 ns | +11.49% |
| Last owner of an unedited file | 8.18 µs | 8.38 µs | +2.43% |

The combined change ranged from +18.65% to +19.30%. With one edit per timed batch the combined change was +20.54%. Last-owner teardown varied in direction across builds. The sampled check uses eight original releases per nonempty edit set, cycling through short files. The exhaustive check weights every edit position equally and resets surviving trees outside the timer.

The replay uses synthetic addresses, preallocated words and opaque spelling and side dependencies. It excludes parsing, JS calls, path discovery, actual render and text work, asynchronous cleanup and OS allocations. See the [JS draft probe](../draft/README.md) for a separate engine measurement.

## Reproduce

Use a little-endian machine, a built Semmetree checkout with all three arena bindings, Node 26.15.0, rustc 1.100.1 and Python 3.9 or later. For matching inputs, set `CRATES` to the Cargo registry source directory containing the six versions above and `PYTHON_STDLIB` to the Python 3.9.6 library directory. Use absolute paths. From the checkout root run this block in a shell with those two variables exported.

```sh
set -e
export SMTREE="$PWD"
export SMTREE_ALLOW_DEBUG_VALIDATE=1
export OUT="$(mktemp -d)"
probe="$SMTREE/docs/superpowers/probes/2026-12-17-textref/ownership-replay"
for language in rust typescript python
do
  node "$probe/capture.mjs" "$language"
done
cd "$OUT"
rustc --edition 2024 -O -C target-cpu=native -C codegen-units=1 "$probe/replay.rs" -o replay
./replay 6 0 9999 > trial0.csv
./replay 6 1 9999 > trial1.csv
./replay 6 2 9999 > trial2.csv
python3 "$probe/summary.py" trial0.csv trial1.csv trial2.csv
python3 "$probe/logical.py"
```

For the two additional checks, continue in the same shell. The exhaustive run rebuilds and tears down a tree per position and can take several minutes.

```sh
rustc --edition 2024 -O -C target-cpu=native -C codegen-units=1 --cfg single "$probe/replay.rs" -o one
./one 6 1 9999 > single.csv
rustc --edition 2024 -O -C target-cpu=native -C codegen-units=1 --cfg all_old "$probe/replay.rs" -o all-old
./all-old 4 2 9999 > replace.csv
python3 "$probe/summary.py"
```

The capture writes relative file manifests, arena totals and numeric snapshots into the temporary directory. Source files and original spellings stay outside the snapshots. The original snapshot SHA-256 values let you check the corpus before comparing results.

```text
1eb2e48d75a0ef71dc139cc6996c8d1a9ee9c7169e1a972f67136402efece405  rust.bin
59467b9accf10cbd0d312d40f9a3e9713b19b2fd01c749a50e67a7deddc50596  typescript.bin
1e257ba8ee397548fb5ec2c981d8f5f9600873e9eda022e5662768bb8195e2a5  python.bin
```
